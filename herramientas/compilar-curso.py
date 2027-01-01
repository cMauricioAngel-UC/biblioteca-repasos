#!/usr/bin/env python3
"""Compila cursos modulares en Markdown (.md) o JSON (.json) hacia contenido/repasos.json.

Usa exclusivamente biblioteca estándar de Python y valida fórmulas LaTeX en lote
invocando `node` contra `web/vendor/katex/katex.min.js`.
"""
from __future__ import annotations

import argparse
import copy
import json
import math
import re
import subprocess
import sys
import unicodedata
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit

FAMILIAS_MS = {"exp-log": ("base",), "circulo-unitario": (),
               "sistema-lineal": ("total", "diferencia"), "limite-lateral": ("centro",)}
V2_GRAPH_TYPES = {
    *FAMILIAS_MS,
    "plano-sonda",
    "transformaciones",
    "inversa-reflexion",
    "racional-asintotas",
    "vectores-2d",
}
VECTORES_2D_MODES = {
    "componentes",
    "suma",
    "norma",
    "producto",
    "proyeccion",
}
VECTORES_2D_TWO_VEC_MODES = {
    "suma",
    "producto",
    "proyeccion",
}
LEGACY_GRAPH_TYPES = {
    "recta-vertical",
    "rectas-dominio",
    "rango-acotado",
    "tramos-modelo",
}
NUMERIC_ARRAY_KEYS = {
    "coefs",
    "num",
    "den",
    "numCoefs",
    "denCoefs",
    "domain",
    "range",
    "keyPointsBase",
}
EXEC_PATTERNS = re.compile(
    r"(?i)(\beval\s*\(|\bnew\s+Function\s*\(|\bFunction\s*\(|javascript:|<script|=>|\breturn\s+)"
)
OPENING_PHOTO_SRC_RE = re.compile(r"^/recursos/[a-z0-9_/-]+\.(webp|png|jpe?g)$", re.IGNORECASE)
ATTR_RE = re.compile(r'(\w+)=(?:"([^"]*)"|(\d+)|([^\s}]+))')
FENCE_OPEN_RE = re.compile(r"^```json\s+(meta|graph|parsons)\s*$")
HEADING_RE = re.compile(r"^(#{1,4})\s+(.+?)\s*$")
UNORDERED_ITEM_RE = re.compile(r"^[-*]\s+(.*)$")
ORDERED_ITEM_RE = re.compile(r"^\d+[.)]\s+(.*)$")
CALLOUT_RE = re.compile(r"^>\s*\[!(nota-margen|ejemplo|tabla|figura)(?:\s+([^\]]*))?\]\s*$")
CURRENCY_INNER_RE = re.compile(r"^\d+(?:[.,]\d+)?(?:\s+[A-Za-zÁÉÍÓÚáéíóúÜüÑñ]|[\.,;:]\s)")
CURRENCY_TOKEN_RE = re.compile(r"\$\d+(?:[.,]\d+)?(?=\s|[.,;:)\]]|$)")
DOLLAR_PAIR_RE = re.compile(r"\$([^$\n]+?)\$")
PART_HEADING_RE = re.compile(r"^Inciso\s+([a-zA-Z0-9]+)(?:\s*\(([0-9.,]+)\s*pts?\))?\s*$", re.IGNORECASE)
RANGE_TOKEN_RE = re.compile(
    r"(?i)\b(?:slides?|pp\.|p\.|págs?\.|pags?\.)\s*(\d+(?:\s*[-–]\s*\d+)?(?:\s*,\s*\d+(?:\s*[-–]\s*\d+)?)*)"
)


class CompileError(Exception):
    """Error bloqueante de validación o compilación."""


def _reject_non_finite(val: str) -> Any:
    raise CompileError(f"Constante numérica no finita no permitida en JSON: {val}")


def _parse_json(raw: str, context: str) -> Any:
    try:
        return json.loads(raw, parse_constant=_reject_non_finite)
    except json.JSONDecodeError as exc:
        raise CompileError(f"JSON inválido en {context}: {exc}") from exc


def _slugify(text: str) -> str:
    norm = unicodedata.normalize("NFKD", text)
    ascii_text = norm.encode("ascii", "ignore").decode("ascii").lower()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_text).strip("-")
    return slug or "seccion"


def _parse_attrs(attr_str: str) -> dict[str, Any]:
    out: dict[str, Any] = {}
    for m in ATTR_RE.finditer(attr_str):
        key = m.group(1)
        if m.group(2) is not None:
            out[key] = m.group(2)
        elif m.group(3) is not None:
            out[key] = int(m.group(3))
        else:
            out[key] = m.group(4)
    return out


def _split_heading_attrs(text: str) -> tuple[str, dict[str, Any]]:
    m = re.search(r"\s*\{([^}]+)\}\s*$", text)
    if not m:
        return text.strip(), {}
    title = text[: m.start()].strip()
    attrs = _parse_attrs(m.group(1))
    return title, attrs


def _is_finite_number(value: Any) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _format_pts(pts: Any) -> str:
    if isinstance(pts, float) and pts.is_integer():
        return str(int(pts))
    return str(pts).replace(".", ",")


def _parse_variant_source_ref(raw: Any, context: str) -> dict[str, str]:
    if isinstance(raw, dict):
        sid = raw.get("sourceId")
        rango = raw.get("rango", "")
        if not isinstance(sid, str) or not sid.strip():
            raise CompileError(f"{context}: sourceRef requiere 'sourceId' string no vacío.")
        out = {"sourceId": sid.strip(), "rango": str(rango).strip()}
        if "cita" in raw and isinstance(raw["cita"], str):
            out["cita"] = raw["cita"].strip()
        return out
    if not isinstance(raw, str) or not raw.strip():
        raise CompileError(f"{context}: sourceRef inválido.")
    text = raw.strip()
    if text.startswith("{"):
        return _parse_variant_source_ref(_parse_json(text, context), context)
    parts = [p.strip() for p in text.split(":")]
    if len(parts) < 2 or not parts[0]:
        raise CompileError(f"{context}: sourceRef '{text}' debe usar formato 'sourceId:rango'.")
    source_id = parts[0]
    rest = parts[1:]
    # Normalizar tokens compactos como "p.32" -> "p. 32" y "Ej.2" -> "Ej. 2"
    norm_rest = []
    for tok in rest:
        tok = re.sub(r"^(pp?\.|págs?\.|pags?\.|Ej\.)(\d)", r"\1 \2", tok)
        norm_rest.append(tok)
    return {"sourceId": source_id, "rango": " · ".join(norm_rest)}


def _parse_md_table(lines: list[str], context: str) -> dict[str, Any]:
    if len(lines) < 2:
        raise CompileError(f"{context}: tabla Markdown incompleta.")

    def split_row(row_line: str) -> list[str]:
        s = row_line.strip()
        if s.startswith("|"):
            s = s[1:]
        if s.endswith("|"):
            s = s[:-1]
        return [cell.strip() for cell in s.split("|")]

    columns = split_row(lines[0])
    sep = split_row(lines[1])
    if len(sep) != len(columns) or not all(re.match(r"^:?-{3,}:?$", c) for c in sep):
        raise CompileError(f"{context}: separador de tabla Markdown inválido.")
    rows: list[list[str]] = []
    for row_line in lines[2:]:
        cells = split_row(row_line)
        if len(cells) != len(columns):
            raise CompileError(f"{context}: fila de tabla con {len(cells)} columnas (esperadas {len(columns)}).")
        rows.append(cells)
    return {"columns": columns, "rows": rows}


def _collect_paragraphs(lines: list[str]) -> list[str]:
    paragraphs: list[str] = []
    buf: list[str] = []
    for line in lines:
        if not line.strip():
            if buf:
                paragraphs.append(" ".join(buf).strip())
                buf = []
        else:
            buf.append(line.strip())
    if buf:
        paragraphs.append(" ".join(buf).strip())
    return paragraphs


def _collect_list_or_paragraphs(lines: list[str]) -> list[str]:
    items: list[str] = []
    buf: list[str] = []
    in_list = False
    for line in lines:
        stripped = line.strip()
        if not stripped:
            if buf:
                items.append(" ".join(buf).strip())
                buf = []
            continue
        m_u = UNORDERED_ITEM_RE.match(stripped)
        m_o = ORDERED_ITEM_RE.match(stripped)
        if m_u or m_o:
            if buf:
                items.append(" ".join(buf).strip())
                buf = []
            in_list = True
            buf.append((m_u or m_o).group(1).strip())
        elif in_list and buf:
            buf.append(stripped)
        else:
            buf.append(stripped)
    if buf:
        items.append(" ".join(buf).strip())
    return items


def _parse_theory_step(title: str, attrs: dict[str, Any], lines: list[str], context: str) -> dict[str, Any]:
    step: dict[str, Any] = {
        "id": str(attrs.get("id") or _slugify(title)),
        "title": title,
    }
    if "marker" in attrs:
        marker = attrs["marker"]
        if not isinstance(marker, int) or isinstance(marker, bool) or marker <= 0:
            raise CompileError(f"{context}: 'marker' debe ser entero positivo.")
        step["marker"] = marker

    body: list[str] = []
    pending_table_caption: str | None = None
    para_buf: list[str] = []

    def flush_para() -> None:
        if para_buf:
            body.append(" ".join(para_buf).strip())
            para_buf.clear()

    i = 0
    n = len(lines)
    while i < n:
        line = lines[i]
        stripped = line.strip()
        if not stripped:
            flush_para()
            i += 1
            continue

        # Bloque cercado json graph
        m_fence = FENCE_OPEN_RE.match(stripped)
        if m_fence:
            flush_para()
            role = m_fence.group(1)
            if role != "graph":
                raise CompileError(f"{context}: bloque ```json {role} no permitido dentro de # Teoría.")
            i += 1
            json_lines: list[str] = []
            while i < n and lines[i].strip() != "```":
                json_lines.append(lines[i])
                i += 1
            if i >= n:
                raise CompileError(f"{context}: bloque ```json graph sin cerrar.")
            i += 1
            graph = _parse_json("\n".join(json_lines), f"{context} (graph)")
            if not isinstance(graph, dict):
                raise CompileError(f"{context}: graph debe ser un objeto JSON.")
            if "caption" in graph:
                step["caption"] = graph.pop("caption")
            if "wide" in graph:
                step["wide"] = bool(graph.pop("wide"))
            else:
                step["wide"] = True
            step["graph"] = graph
            continue

        # Callouts > [!nota-margen], > [!ejemplo ...], > [!tabla ...]
        m_call = CALLOUT_RE.match(stripped)
        if m_call:
            flush_para()
            kind = m_call.group(1)
            call_attrs = _parse_attrs(m_call.group(2) or "")
            i += 1
            content_lines: list[str] = []
            while i < n and lines[i].lstrip().startswith(">"):
                raw_q = lines[i].lstrip()[1:]
                if raw_q.startswith(" "):
                    raw_q = raw_q[1:]
                content_lines.append(raw_q)
                i += 1
            if kind == "nota-margen":
                note = " ".join(l.strip() for l in content_lines if l.strip()).strip()
                if not note:
                    raise CompileError(f"{context}: nota-margen vacía.")
                if len(note) > 180:
                    raise CompileError(
                        f"{context}: marginNote excede 180 caracteres ({len(note)}): {note[:60]}..."
                    )
                step["marginNote"] = note
            elif kind == "tabla":
                if pending_table_caption is not None:
                    raise CompileError(f"{context}: bloque '> [!tabla]' anterior sin tabla Markdown asociada.")
                if any(l.strip().startswith("|") for l in content_lines):
                    raise CompileError(
                        f"{context}: las filas de la tabla Markdown no deben llevar prefijo '>' dentro de '> [!tabla]'. "
                        "Coloca la tabla sin '>' debajo del pie."
                    )
                pending_table_caption = " ".join(l.strip() for l in content_lines if l.strip()).strip()
                if not pending_table_caption:
                    raise CompileError(f"{context}: bloque '> [!tabla]' sin pie descriptivo.")
            elif kind == "figura":
                fig_caption = " ".join(l.strip() for l in content_lines if l.strip()).strip()
                if not fig_caption:
                    raise CompileError(f"{context}: figura sin pie descriptivo.")
                step["caption"] = fig_caption
                if "wide" in call_attrs:
                    step["wide"] = str(call_attrs["wide"]).lower() not in ("false", "0", "no")
                else:
                    step["wide"] = True
            elif kind == "ejemplo":
                sep_idx = next(
                    (idx for idx, l in enumerate(content_lines) if l.strip() == "---solucion---"),
                    None,
                )
                plegable = call_attrs.get("plegable")
                titulo_ej = call_attrs.get("titulo")
                if plegable is not None:
                    if sep_idx is None:
                        raise CompileError(f"{context}: ejemplo plegable requiere separador ---solucion---.")
                    prompt_parts = _collect_paragraphs(content_lines[:sep_idx])
                    sol_parts = _collect_paragraphs(content_lines[sep_idx + 1 :])
                    if not prompt_parts or not sol_parts:
                        raise CompileError(f"{context}: ejemplo plegable requiere enunciado y solución no vacíos.")
                    step["example"] = {
                        "title": str(plegable),
                        "prompt": "\n".join(prompt_parts),
                        "solution": sol_parts,
                        "collapsible": True,
                    }
                elif sep_idx is not None:
                    prompt_parts = _collect_paragraphs(content_lines[:sep_idx])
                    sol_parts = _collect_paragraphs(content_lines[sep_idx + 1 :])
                    if not prompt_parts or not sol_parts:
                        raise CompileError(f"{context}: ejemplo con ---solucion--- requiere enunciado y solución.")
                    ej_obj: dict[str, Any] = {
                        "prompt": "\n".join(prompt_parts),
                        "solution": sol_parts,
                        "collapsible": False,
                    }
                    if titulo_ej is not None:
                        ej_obj["title"] = str(titulo_ej)
                    step["example"] = ej_obj
                else:
                    text = " ".join(_collect_paragraphs(content_lines)).strip()
                    if not text:
                        raise CompileError(f"{context}: ejemplo vacío.")
                    if titulo_ej is not None:
                        step["example"] = {
                            "title": str(titulo_ej),
                            "prompt": text,
                            "collapsible": False,
                        }
                    else:
                        step["example"] = text
            continue

        # Tabla Markdown
        if stripped.startswith("|") and i + 1 < n and lines[i + 1].strip().startswith("|"):
            flush_para()
            table_lines: list[str] = []
            while i < n and lines[i].strip().startswith("|"):
                table_lines.append(lines[i])
                i += 1
            table = _parse_md_table(table_lines, f"{context} (tabla)")
            if pending_table_caption:
                table["caption"] = pending_table_caption
                pending_table_caption = None
            step["table"] = table
            continue

        # Lista (ordenada o con viñetas)
        m_u = UNORDERED_ITEM_RE.match(stripped)
        m_o = ORDERED_ITEM_RE.match(stripped)
        if m_u or m_o:
            flush_para()
            numbered = bool(m_o)
            items: list[str] = []
            while i < n:
                cur = lines[i].strip()
                mu = UNORDERED_ITEM_RE.match(cur)
                mo = ORDERED_ITEM_RE.match(cur)
                if numbered and mo:
                    items.append(mo.group(1).strip())
                    i += 1
                elif not numbered and mu:
                    items.append(mu.group(1).strip())
                    i += 1
                elif not cur:
                    break
                elif items and not (mu or mo) and not cur.startswith((">", "|", "```")):
                    items[-1] = f"{items[-1]} {cur}".strip()
                    i += 1
                else:
                    break
            step["list"] = {"numbered": numbered, "items": items}
            continue

        para_buf.append(stripped)
        i += 1

    flush_para()
    if pending_table_caption is not None:
        raise CompileError(f"{context}: bloque '> [!tabla]' sin tabla Markdown asociada.")
    if body:
        step["body"] = body
    else:
        raise CompileError(f"{context}: el paso de teoría debe contener al menos un párrafo de prosa.")
    return step


def _parse_practice_section(
    lines: list[str],
    context: str,
) -> tuple[dict[str, Any], list[dict[str, Any]] | None, dict[str, Any] | None]:
    """Parsea # Práctica en modo directo o modo variants[]."""
    # Detectar subsecciones ##
    sub_sections: list[tuple[str, dict[str, Any], list[str]]] = []
    cur_title: str | None = None
    cur_attrs: dict[str, Any] = {}
    cur_lines: list[str] = []
    parsons: dict[str, Any] | None = None

    i = 0
    n = len(lines)
    while i < n:
        stripped = lines[i].strip()
        m_fence = FENCE_OPEN_RE.match(stripped)
        if m_fence:
            role = m_fence.group(1)
            if role != "parsons":
                raise CompileError(f"{context}: bloque ```json {role} no permitido dentro de # Práctica.")
            i += 1
            j_lines: list[str] = []
            while i < n and lines[i].strip() != "```":
                j_lines.append(lines[i])
                i += 1
            if i >= n:
                raise CompileError(f"{context}: bloque ```json parsons sin cerrar.")
            i += 1
            if parsons is not None:
                raise CompileError(f"{context}: solo se permite un bloque parsons por tema.")
            parsons = _parse_json("\n".join(j_lines), f"{context} (parsons)")
            continue
        m_h = HEADING_RE.match(lines[i])
        if m_h and len(m_h.group(1)) == 2:
            if cur_title is not None:
                sub_sections.append((cur_title, cur_attrs, cur_lines))
            cur_title, cur_attrs = _split_heading_attrs(m_h.group(2))
            cur_lines = []
        elif cur_title is not None:
            cur_lines.append(lines[i])
        i += 1
    if cur_title is not None:
        sub_sections.append((cur_title, cur_attrs, cur_lines))

    if not sub_sections:
        raise CompileError(f"{context}: # Práctica no contiene subsecciones ##.")

    has_variants = any(
        title.lower().startswith("variante") or "level" in attrs or "sourceRef" in attrs
        for title, attrs, _ in sub_sections
    )
    if has_variants:
        variants: list[dict[str, Any]] = []
        seen_variant_ids: set[str] = set()
        for v_title, v_attrs, v_lines in sub_sections:
            v_id = str(v_attrs.get("id") or _slugify(v_title))
            if v_id in seen_variant_ids:
                raise CompileError(f"{context}: variant.id duplicado '{v_id}'.")
            seen_variant_ids.add(v_id)
            variant: dict[str, Any] = {"id": v_id, "label": v_title}
            if "level" in v_attrs:
                variant["level"] = str(v_attrs["level"])
            if "sourceRef" in v_attrs:
                variant["sourceRef"] = _parse_variant_source_ref(
                    v_attrs["sourceRef"], f"{context} (variante {v_id})"
                )

            intro_lines: list[str] = []
            parts_raw: list[tuple[str, list[str]]] = []
            cur_part: str | None = None
            cur_part_lines: list[str] = []
            for ln in v_lines:
                mh = HEADING_RE.match(ln)
                if mh and len(mh.group(1)) == 3:
                    if cur_part is not None:
                        parts_raw.append((cur_part, cur_part_lines))
                    cur_part = mh.group(2).strip()
                    cur_part_lines = []
                elif cur_part is None:
                    intro_lines.append(ln)
                else:
                    cur_part_lines.append(ln)
            if cur_part is not None:
                parts_raw.append((cur_part, cur_part_lines))

            intro_paras = _collect_paragraphs(intro_lines)
            if intro_paras:
                variant["intro"] = " ".join(intro_paras)

            parts: list[dict[str, Any]] = []
            for p_heading, p_lines in parts_raw:
                pm = PART_HEADING_RE.match(p_heading)
                if not pm:
                    raise CompileError(f"{context}: encabezado de inciso inválido '### {p_heading}'.")
                letter = pm.group(1).lower()
                pts_raw = pm.group(2)
                pts: int | float | None = None
                if pts_raw is not None:
                    pts_val = float(pts_raw.replace(",", "."))
                    pts = int(pts_val) if pts_val.is_integer() else pts_val

                p_prompt_lines: list[str] = []
                aids_raw: dict[str, list[str]] = {}
                cur_aid: str | None = None
                for ln in p_lines:
                    mh = HEADING_RE.match(ln)
                    if mh and len(mh.group(1)) == 4:
                        aid_name = _slugify(mh.group(2))
                        if aid_name in ("pista", "hint"):
                            cur_aid = "hint"
                        elif aid_name in ("guia", "guide"):
                            cur_aid = "guide"
                        elif aid_name in ("solucion", "solution"):
                            cur_aid = "solution"
                        else:
                            raise CompileError(f"{context}: ayuda desconocida '#### {mh.group(2)}'.")
                        aids_raw[cur_aid] = []
                    elif cur_aid is None:
                        p_prompt_lines.append(ln)
                    else:
                        aids_raw[cur_aid].append(ln)

                part_prompt = " ".join(_collect_paragraphs(p_prompt_lines)).strip()
                if not part_prompt:
                    raise CompileError(f"{context}: inciso {letter} sin enunciado.")
                aids: dict[str, Any] = {}
                if "hint" in aids_raw:
                    hint_txt = " ".join(_collect_paragraphs(aids_raw["hint"])).strip()
                    if hint_txt:
                        aids["hint"] = hint_txt
                if "guide" in aids_raw:
                    guide_items = _collect_list_or_paragraphs(aids_raw["guide"])
                    if guide_items:
                        aids["guide"] = guide_items
                if "solution" in aids_raw:
                    sol_items = _collect_list_or_paragraphs(aids_raw["solution"])
                    if sol_items:
                        aids["solution"] = sol_items
                part_obj: dict[str, Any] = {
                    "letter": letter,
                    "prompt": part_prompt,
                    "aids": aids,
                }
                if pts is not None:
                    part_obj["points"] = pts
                parts.append(part_obj)

            if not parts:
                raise CompileError(f"{context}: variante '{v_id}' sin incisos ### Inciso ...")
            variant["parts"] = parts
            variants.append(variant)

        # Proyección retrocompatible de variants[0]
        v0 = variants[0]
        prompt: list[str] = []
        if v0.get("intro"):
            prompt.append(v0["intro"])
        hint_parts: list[str] = []
        guide_parts: list[str] = []
        sol_parts: list[str] = []
        for p in v0["parts"]:
            letter = p["letter"]
            pts_suffix = f" ({_format_pts(p['points'])} pts)" if "points" in p else ""
            prompt.append(f"{letter}) {p['prompt']}{pts_suffix}")
            aids = p.get("aids", {})
            if aids.get("hint"):
                hint_parts.append(
                    aids["hint"]
                    if len(v0["parts"]) == 1
                    else f"En {letter}): {aids['hint']}"
                )
            for item in aids.get("guide", []):
                guide_parts.append(item)
            for idx, item in enumerate(aids.get("solution", [])):
                if idx == 0 and not re.match(rf"^{re.escape(letter)}\)\s", item, re.IGNORECASE):
                    sol_parts.append(f"{letter}) {item}")
                else:
                    sol_parts.append(item)
        projected: dict[str, Any] = {"prompt": prompt}
        if hint_parts:
            projected["hint"] = " ".join(hint_parts)
        if guide_parts:
            projected["guide"] = guide_parts
        if sol_parts:
            projected["solution"] = sol_parts
        return projected, variants, parsons

    # Modo directo: ## Enunciado, ## Pista, ## Guía, ## Solución
    direct: dict[str, Any] = {}
    for title, _attrs, s_lines in sub_sections:
        key = _slugify(title)
        if ((key in ("enunciado", "prompt") and "prompt" in direct)
                or (key in ("solucion", "solution") and "solution" in direct)):
            raise CompileError(f"{context}: subsección repetida en # Práctica: '## {title}'.")
        if key in ("enunciado", "prompt"):
            direct["prompt"] = _collect_list_or_paragraphs(s_lines)
        elif key in ("pista", "hint"):
            direct["hint"] = " ".join(_collect_paragraphs(s_lines)).strip()
        elif key in ("guia", "guide"):
            direct["guide"] = _collect_list_or_paragraphs(s_lines)
        elif key in ("solucion", "solution"):
            direct["solution"] = _collect_list_or_paragraphs(s_lines)
        else:
            raise CompileError(f"{context}: subsección desconocida en # Práctica: '## {title}'.")
    if not direct.get("prompt"):
        raise CompileError(f"{context}: # Práctica requiere ## Enunciado no vacío.")
    return direct, None, parsons


INLINE_RE = re.compile(
    r"\[\[(?P<role>t|v|r(?:#(?P<id>[a-z][a-z0-9-]*))?):(?P<text>[^\[\]*\n]+)\]\]"
    r"|\[\[[abhk]\|[^\[\]\n]+\]\]|\*\*[^*\n]+\*\*|\*[^*\n]+\*"
)


def _editorial_rules(steps: list[dict], context: str) -> dict[str, str]:
    """Las marcas se escriben solo en prosa y listas. La matemática es opaca."""
    rules: dict[str, str] = {}
    total = marked = 0
    for step in steps:
        where = f"{context} · {step['title']}"
        for line in [*step.get("body", []), *step.get("list", {}).get("items", [])]:
            masked = line
            for _, expr in _extract_math_from_string(line, where):
                masked = masked.replace(f"${expr}$", "x" * (len(expr) + 2))
            # Mantener los índices para recuperar el LaTeX original de cada regla.
            rest = INLINE_RE.sub("", masked)
            if "[[" in rest or "]]" in rest or "*" in rest:
                raise CompileError(f"{where}: marca sin cerrar, anidada o no reconocida en {line!r}.")
            total += len(re.findall(r"\w+", re.sub(r"\[\[(?:t|v|r(?:#[\w-]+)?):", "", masked)))
            for match in INLINE_RE.finditer(masked):
                if not match["role"]:
                    continue
                start, end = match.span("text")
                value = line[start:end].strip()
                if not value:
                    raise CompileError(f"{where}: marca vacía.")
                if match["role"] == "v":
                    continue
                marked += len(re.findall(r"\w+", match["text"]))
                key = match["id"]
                if key:
                    if key in rules:
                        raise CompileError(f"{where}: identificador de regla duplicado '{key}'.")
                    rules[key] = value
    if total and marked / total > 0.15:
        print(f"Aviso: {context} tiene {marked / total:.1%} de palabras marcadas (referencia 15 %).",
              file=sys.stderr)
    return rules


def _validate_rubric(rubric: Any, context: str) -> None:
    if not isinstance(rubric, list) or not (3 <= len(rubric) <= 5):
        raise CompileError(
            f"{context}: practice.rubric debe ser una lista de 3 a 5 cadenas no vacías distintas."
        )
    seen: set[str] = set()
    for idx, item in enumerate(rubric):
        if not isinstance(item, str) or not item.strip():
            raise CompileError(f"{context}: practice.rubric[{idx}] debe ser una cadena no vacía.")
        norm = " ".join(item.split()).casefold()
        if norm in seen:
            raise CompileError(f"{context}: practice.rubric contiene criterios duplicados ({item!r}).")
        seen.add(norm)


def _validate_source_recall_uncompiled(recall: Any, context: str) -> None:
    if isinstance(recall, list):
        for idx, entry in enumerate(recall):
            if isinstance(entry, dict) and "rule" in entry:
                raise CompileError(
                    f"{context}: practice.recall[{idx}] en la fuente no debe incluir 'rule' compilada."
                )


def _resolve_recall(topic: dict, context: str) -> None:
    rules = _editorial_rules(topic["theory"]["steps"], context)
    practice = topic.get("practice", {})
    if not isinstance(practice, dict) or "recall" not in practice:
        return
    entries = practice["recall"]
    if not isinstance(entries, list) or not entries:
        raise CompileError(f"{context}: practice.recall debe ser una lista no vacía.")

    has_variants = bool(topic.get("variants"))
    # El modo directo también puede presentar incisos, aunque no tenga variantes.
    if has_variants:
        hints = {
            (v["id"], p["letter"]): p["aids"].get("hint")
            for v in topic["variants"]
            for p in v["parts"]
        }
    else:
        hints = {
            (None, m[1]): topic.get("hint")
            for p in topic.get("prompt", [])
            if isinstance(p, str) and (m := re.match(r"^([a-z])\)\s+", p))
        }

    # Ejercicio sin incisos y sin variantes: una sola pregunta de bloque sin letter ni variantId.
    if not has_variants and not hints:
        if len(entries) != 1:
            raise CompileError(
                f"{context}: un ejercicio sin incisos ni variantes requiere exactamente una pregunta en practice.recall."
            )
        entry = entries[0]
        if not isinstance(entry, dict):
            raise CompileError(f"{context}: cada pregunta de practice.recall debe ser un objeto.")
        if "letter" in entry or "variantId" in entry:
            raise CompileError(
                f"{context}: un ejercicio sin incisos ni variantes no debe declarar letter ni variantId en practice.recall."
            )
        if not all(isinstance(entry.get(k), str) and entry[k].strip() for k in ("question", "ruleId")):
            raise CompileError(
                f"{context}: la pregunta de bloque en practice.recall requiere question y ruleId."
            )
        hint = entry.get("hint", topic.get("hint"))
        if not isinstance(hint, str) or not hint.strip():
            raise CompileError(f"{context}: falta la pista para la pregunta de bloque en practice.recall.")
        key = entry["ruleId"]
        if key not in rules:
            raise CompileError(f"{context}: regla desconocida '{key}' en practice.recall.")
        entry["rule"] = rules[key]
        return

    seen = set()
    for entry in entries:
        if not isinstance(entry, dict) or not all(
            isinstance(entry.get(k), str) and entry[k].strip() for k in ("letter", "question", "ruleId")
        ):
            raise CompileError(f"{context}: cada pregunta de practice.recall requiere letter, question y ruleId.")
        variant = entry.get("variantId")
        if has_variants:
            if not isinstance(variant, str) or not variant.strip():
                raise CompileError(f"{context}: cada pregunta de practice.recall con variantes requiere variantId.")
        elif "variantId" in entry:
            raise CompileError(f"{context}: practice.recall sin variantes no debe incluir variantId.")
        part = (variant if has_variants else None, entry["letter"])
        if part not in hints or part in seen:
            raise CompileError(f"{context}: variante o inciso inexistente o repetido en practice.recall: {part}.")
        seen.add(part)
        hint = entry.get("hint", hints[part])
        if not isinstance(hint, str) or not hint.strip():
            raise CompileError(f"{context}: falta la pista para {part}.")
        key = entry["ruleId"]
        if key not in rules:
            raise CompileError(f"{context}: regla desconocida '{key}' en practice.recall.")
        entry["rule"] = rules[key]
    if seen != hints.keys():
        raise CompileError(f"{context}: faltan preguntas de practice.recall para {hints.keys() - seen}.")


def parse_topic_md(
    md_path: Path,
    sources: dict[str, Any],
    archetype: str = "cuantitativo",
) -> dict[str, Any]:
    text = md_path.read_text(encoding="utf-8")
    lines = text.splitlines()
    context = md_path.name

    # Extraer bloque ```json meta
    meta: dict[str, Any] | None = None
    rest_lines: list[str] = []
    i = 0
    while i < len(lines):
        m_fence = FENCE_OPEN_RE.match(lines[i].strip())
        if m_fence and m_fence.group(1) == "meta":
            if meta is not None:
                raise CompileError(f"{context}: solo se permite un bloque ```json meta.")
            i += 1
            j_lines: list[str] = []
            while i < len(lines) and lines[i].strip() != "```":
                j_lines.append(lines[i])
                i += 1
            if i >= len(lines):
                raise CompileError(f"{context}: bloque ```json meta sin cerrar.")
            i += 1
            meta = _parse_json("\n".join(j_lines), f"{context} (meta)")
            continue
        rest_lines.append(lines[i])
        i += 1

    if not isinstance(meta, dict):
        raise CompileError(f"{context}: falta bloque obligatorio ```json meta.")

    # Validar campos obligatorios de meta
    required_str = ("id", "title", "shortTitle", "goal", "keyFact")
    for field in required_str:
        val = meta.get(field)
        if not isinstance(val, str) or not val.strip():
            raise CompileError(f"{context}: meta.{field} es obligatorio y debe ser string no vacío.")
        if field in ("title", "shortTitle") and "$" in val:
            raise CompileError(f"{context}: meta.{field} se muestra como texto plano. Usa Unicode sin '$'.")
    for field in ("unit", "week"):
        val = meta.get(field)
        if not isinstance(val, int) or isinstance(val, bool) or val <= 0:
            raise CompileError(f"{context}: meta.{field} debe ser entero positivo.")
    points = meta.get("points")
    if archetype == "cuantitativo":
        if not _is_finite_number(points) or points <= 0:
            raise CompileError(f"{context}: meta.points debe ser número positivo finito.")
    elif points is not None and (not _is_finite_number(points) or points <= 0):
        raise CompileError(f"{context}: meta.points debe ser número positivo finito si se indica.")
    source_refs = meta.get("sourceRef")
    if not isinstance(source_refs, list) or not source_refs:
        raise CompileError(f"{context}: meta.sourceRef debe ser una lista no vacía.")
    for idx, ref in enumerate(source_refs):
        if not isinstance(ref, dict):
            raise CompileError(f"{context}: meta.sourceRef[{idx}] debe ser objeto.")
        sid = ref.get("sourceId")
        if not isinstance(sid, str) or sid not in sources:
            raise CompileError(f"{context}: sourceId '{sid}' no declarado en curso.json.sources.")
        if not isinstance(ref.get("rango"), str) or not ref["rango"].strip():
            raise CompileError(f"{context}: meta.sourceRef[{idx}].rango obligatorio.")
        if not isinstance(ref.get("cita"), str) or not ref["cita"].strip():
            raise CompileError(f"{context}: meta.sourceRef[{idx}].cita obligatorio.")

    # Dividir por H1 (# Teoría / # Práctica) ignorando bloques cercados
    h1_sections: dict[str, list[str]] = {}
    cur_h1: str | None = None
    in_fence = False
    for line in rest_lines:
        stripped = line.strip()
        if stripped.startswith("```"):
            in_fence = not in_fence
            if cur_h1 is not None:
                h1_sections[cur_h1].append(line)
            continue
        if not in_fence:
            mh = HEADING_RE.match(line)
            if mh and len(mh.group(1)) == 1:
                cur_h1 = _slugify(mh.group(2))
                if cur_h1 in h1_sections:
                    raise CompileError(f"{context}: sección H1 duplicada '{mh.group(2)}'.")
                h1_sections[cur_h1] = []
                continue
        if cur_h1 is not None:
            h1_sections[cur_h1].append(line)

    if "teoria" not in h1_sections:
        raise CompileError(f"{context}: falta sección obligatoria '# Teoría'.")
    if "practica" not in h1_sections:
        raise CompileError(f"{context}: falta sección obligatoria '# Práctica'.")

    # Parsear # Teoría
    theory_lines = h1_sections["teoria"]
    t_subs: list[tuple[str, dict[str, Any], list[str]]] = []
    cur_title: str | None = None
    cur_attrs: dict[str, Any] = {}
    cur_lines: list[str] = []
    in_fence = False
    for line in theory_lines:
        stripped = line.strip()
        if stripped.startswith("```"):
            in_fence = not in_fence
            if cur_title is not None:
                cur_lines.append(line)
            continue
        if not in_fence:
            mh = HEADING_RE.match(line)
            if mh and len(mh.group(1)) == 2:
                if cur_title is not None:
                    t_subs.append((cur_title, cur_attrs, cur_lines))
                cur_title, cur_attrs = _split_heading_attrs(mh.group(2))
                cur_lines = []
                continue
        if cur_title is not None:
            cur_lines.append(line)
    if cur_title is not None:
        t_subs.append((cur_title, cur_attrs, cur_lines))

    steps: list[dict[str, Any]] = []
    seen_step_ids: set[str] = set()
    errors: list[str] | None = None
    for s_title, s_attrs, s_lines in t_subs:
        if s_title.strip().lower() == "errores frecuentes":
            err_items = _collect_list_or_paragraphs(s_lines)
            if not err_items:
                raise CompileError(f"{context}: '## Errores frecuentes' está vacío.")
            errors = err_items
        else:
            step = _parse_theory_step(s_title, s_attrs, s_lines, f"{context} · {s_title}")
            if step["id"] in seen_step_ids:
                raise CompileError(f"{context}: step.id duplicado '{step['id']}'.")
            seen_step_ids.add(step["id"])
            steps.append(step)

    if not steps:
        raise CompileError(f"{context}: # Teoría no contiene pasos.")

    # Proyección retrocompatible de theory.graph (primer step.graph encontrado)
    theory: dict[str, Any] = {
        "layout": "continuo",
        "version": 2,
    }
    if "openingPhoto" in meta:
        theory["openingPhoto"] = meta["openingPhoto"]
    enriched_refs: list[dict[str, Any]] = []
    for ref in source_refs:
        item = copy.deepcopy(ref)
        label = sources[ref["sourceId"]].get("etiqueta")
        if isinstance(label, str) and label.strip():
            item["etiqueta"] = label.strip()
        enriched_refs.append(item)
    theory["sourceRef"] = enriched_refs
    first_graph = next((s["graph"] for s in steps if "graph" in s), None)
    if first_graph is not None:
        theory["graph"] = copy.deepcopy(first_graph)
    for opt_key in ("diagram", "diagramAlt", "viewBox"):
        if opt_key in meta:
            theory[opt_key] = meta[opt_key]
    theory["steps"] = steps
    if errors is not None:
        theory["errors"] = errors

    # Parsear # Práctica
    projected, variants, parsons = _parse_practice_section(h1_sections["practica"], context)

    # Validar sourceRef de variantes
    if variants:
        for v in variants:
            vref = v.get("sourceRef")
            if isinstance(vref, dict) and vref.get("sourceId") not in sources:
                raise CompileError(
                    f"{context}: variante '{v['id']}' cita sourceId '{vref.get('sourceId')}' no declarado."
                )

    topic: dict[str, Any] = {
        "id": meta["id"],
        "title": meta["title"],
        "shortTitle": meta["shortTitle"],
        "unit": meta["unit"],
        "week": meta["week"],
    }
    if points is not None:
        topic["points"] = points
    topic["goal"] = meta["goal"]
    topic["keyFact"] = meta["keyFact"]
    if "boards" in meta:
        topic["boards"] = copy.deepcopy(meta["boards"])
    if "prerequisites" in meta:
        prereqs = meta["prerequisites"]
        if not isinstance(prereqs, list) or not all(isinstance(p, str) and p.strip() for p in prereqs):
            raise CompileError(f"{context}: meta.prerequisites debe ser lista de strings no vacíos.")
        topic["prerequisites"] = prereqs

    if "practice" in meta and not isinstance(meta["practice"], dict):
        raise CompileError(f"{context}: meta.practice debe ser un objeto JSON.")
    practice_cfg = copy.deepcopy(meta["practice"]) if isinstance(meta.get("practice"), dict) else {}
    if parsons is not None:
        _validate_parsons(parsons, context)
        practice_cfg["parsons"] = parsons
    elif "parsons" in practice_cfg:
        _validate_parsons(practice_cfg["parsons"], context)
    if "rubricMax" in practice_cfg and ("rubric" not in practice_cfg or type(practice_cfg["rubricMax"]) is not int
                                          or practice_cfg["rubricMax"] not in (2, 3)):
        raise CompileError(f"{context}: la escala requiere rúbrica y máximo 2 o 3.")
    if "rubric" in practice_cfg:
        _validate_rubric(practice_cfg["rubric"], context)
    if "recall" in practice_cfg:
        _validate_source_recall_uncompiled(practice_cfg["recall"], context)
    if practice_cfg:
        topic["practice"] = practice_cfg

    topic["sourceRef"] = copy.deepcopy(source_refs)
    topic["prompt"] = projected["prompt"]
    if "hint" in projected:
        topic["hint"] = projected["hint"]
    if "guide" in projected:
        topic["guide"] = projected["guide"]
    if "solution" in projected:
        topic["solution"] = projected["solution"]
    if variants:
        topic["variants"] = variants
    topic["theory"] = theory
    _resolve_recall(topic, context)
    return topic


def _validate_json_source_refs(
    refs: Any,
    sources: dict[str, Any],
    context: str,
    *,
    enrich_label: bool = False,
) -> None:
    if not isinstance(refs, list) or not refs:
        raise CompileError(f"{context}: sourceRef debe ser una lista no vacía si se declara.")
    for idx, ref in enumerate(refs):
        if not isinstance(ref, dict):
            raise CompileError(f"{context}: sourceRef[{idx}] debe ser objeto.")
        if "sourceId" in ref:
            sid = ref.get("sourceId")
            if not isinstance(sid, str) or sid not in sources:
                raise CompileError(f"{context}: sourceId '{sid}' no declarado en curso.json.sources.")
            if not isinstance(ref.get("rango"), str) or not ref["rango"].strip():
                raise CompileError(f"{context}: sourceRef[{idx}].rango obligatorio.")
            if not isinstance(ref.get("cita"), str) or not ref["cita"].strip():
                raise CompileError(f"{context}: sourceRef[{idx}].cita obligatorio.")
            if enrich_label and "etiqueta" not in ref:
                label = sources[sid].get("etiqueta")
                if isinstance(label, str) and label.strip():
                    ref["etiqueta"] = label.strip()
        else:
            has_legacy_text = any(
                isinstance(ref.get(k), str) and ref[k].strip()
                for k in ("etiqueta", "cita", "rango", "title", "referencia")
            )
            if not has_legacy_text:
                raise CompileError(f"{context}: sourceRef[{idx}] vacío o sin campos identificables.")


def parse_topic_json(
    json_path: Path,
    sources: dict[str, Any],
    archetype: str = "cuantitativo",
) -> dict[str, Any]:
    context = json_path.name
    raw = _parse_json(json_path.read_text(encoding="utf-8"), context)
    if not isinstance(raw, dict):
        raise CompileError(f"{context}: el archivo de tema JSON debe ser un objeto.")
    topic = copy.deepcopy(raw)

    for field in ("id", "title", "shortTitle", "goal", "keyFact"):
        val = topic.get(field)
        if not isinstance(val, str) or not val.strip():
            raise CompileError(f"{context}: {field} es obligatorio y debe ser string no vacío.")
        if field in ("title", "shortTitle") and "$" in val:
            raise CompileError(f"{context}: {field} se muestra como texto plano. Usa Unicode sin '$'.")

    # Unidades/temas integradores pueden omitir week (e incluso unit si aplica).
    for field in ("unit", "week"):
        if field in topic:
            val = topic[field]
            if not isinstance(val, int) or isinstance(val, bool) or val <= 0:
                raise CompileError(f"{context}: {field} debe ser entero positivo si se indica.")

    if archetype == "cuantitativo":
        if "points" not in topic or not _is_finite_number(topic["points"]) or topic["points"] <= 0:
            raise CompileError(f"{context}: points debe ser número positivo finito.")
    elif "points" in topic:
        if not _is_finite_number(topic["points"]) or topic["points"] <= 0:
            raise CompileError(f"{context}: points debe ser número positivo finito si se indica.")

    if "prerequisites" in topic:
        prereqs = topic["prerequisites"]
        if not isinstance(prereqs, list) or not all(isinstance(p, str) and p.strip() for p in prereqs):
            raise CompileError(f"{context}: prerequisites debe ser lista de strings no vacíos.")

    prompt = topic.get("prompt")
    if not isinstance(prompt, list) or not prompt or not all(isinstance(p, str) and p.strip() for p in prompt):
        raise CompileError(f"{context}: prompt debe ser una lista no vacía de strings.")

    if "hint" in topic and (not isinstance(topic["hint"], str) or not topic["hint"].strip()):
        raise CompileError(f"{context}: hint debe ser string no vacío si se indica.")
    for list_field in ("guide", "solution"):
        if list_field in topic:
            vals = topic[list_field]
            if not isinstance(vals, list) or not vals or not all(isinstance(v, str) and v.strip() for v in vals):
                raise CompileError(f"{context}: {list_field} debe ser lista no vacía de strings si se indica.")

    if "sourceRef" in topic:
        _validate_json_source_refs(topic["sourceRef"], sources, context, enrich_label=False)

    theory = topic.get("theory")
    if not isinstance(theory, dict):
        raise CompileError(f"{context}: theory debe ser un objeto JSON.")
    steps = theory.get("steps")
    if not isinstance(steps, list) or not steps:
        raise CompileError(f"{context}: theory.steps debe ser una lista no vacía.")

    seen_step_ids: set[str] = set()
    for idx, step in enumerate(steps):
        if not isinstance(step, dict):
            raise CompileError(f"{context}: theory.steps[{idx}] debe ser un objeto.")
        s_title = step.get("title")
        if not isinstance(s_title, str) or not s_title.strip():
            raise CompileError(f"{context}: theory.steps[{idx}].title obligatorio.")
        if "id" in step:
            sid = step["id"]
            if not isinstance(sid, str) or not sid.strip():
                raise CompileError(f"{context}: theory.steps[{idx}].id debe ser string no vacío.")
            if sid in seen_step_ids:
                raise CompileError(f"{context}: step.id duplicado '{sid}'.")
            seen_step_ids.add(sid)
        if "marker" in step:
            marker = step["marker"]
            if not isinstance(marker, int) or isinstance(marker, bool) or marker <= 0:
                raise CompileError(f"{context}: theory.steps[{idx}].marker debe ser entero positivo.")
        body = step.get("body")
        if not isinstance(body, list) or not body or not all(isinstance(p, str) and p.strip() for p in body):
            raise CompileError(f"{context}: theory.steps[{idx}].body debe ser lista no vacía de strings.")
        if "marginNote" in step:
            note = step["marginNote"]
            if not isinstance(note, str) or not note.strip():
                raise CompileError(f"{context}: theory.steps[{idx}].marginNote no puede estar vacía.")
            if len(note) > 180:
                raise CompileError(
                    f"{context}: theory.steps[{idx}].marginNote excede 180 caracteres ({len(note)})."
                )
        if "caption" in step and (not isinstance(step["caption"], str) or not step["caption"].strip()):
            raise CompileError(f"{context}: theory.steps[{idx}].caption debe ser string no vacío si se indica.")
        if "list" in step:
            lst = step["list"]
            if (
                not isinstance(lst, dict)
                or not isinstance(lst.get("items"), list)
                or not lst["items"]
                or not all(isinstance(it, str) and it.strip() for it in lst["items"])
            ):
                raise CompileError(f"{context}: theory.steps[{idx}].list requiere items no vacíos.")
            if "numbered" in lst and not isinstance(lst["numbered"], bool):
                raise CompileError(f"{context}: theory.steps[{idx}].list.numbered debe ser booleano.")
        if "table" in step:
            tbl = step["table"]
            if (
                not isinstance(tbl, dict)
                or not isinstance(tbl.get("columns"), list)
                or not tbl["columns"]
                or not all(isinstance(c, str) for c in tbl["columns"])
                or not isinstance(tbl.get("rows"), list)
            ):
                raise CompileError(f"{context}: theory.steps[{idx}].table inválido.")
            ncols = len(tbl["columns"])
            for r_idx, row in enumerate(tbl["rows"]):
                if not isinstance(row, list) or len(row) != ncols or not all(isinstance(c, str) for c in row):
                    raise CompileError(
                        f"{context}: theory.steps[{idx}].table.rows[{r_idx}] no coincide con {ncols} columnas."
                    )

    if "sourceRef" in theory:
        _validate_json_source_refs(theory["sourceRef"], sources, f"{context} (theory)", enrich_label=True)

    if "variants" in topic:
        variants = topic["variants"]
        if not isinstance(variants, list) or not variants:
            raise CompileError(f"{context}: variants debe ser una lista no vacía si se declara.")
        seen_vids: set[str] = set()
        for v_idx, v in enumerate(variants):
            if not isinstance(v, dict) or not isinstance(v.get("id"), str) or not v["id"].strip():
                raise CompileError(f"{context}: variants[{v_idx}] requiere id string no vacío.")
            if v["id"] in seen_vids:
                raise CompileError(f"{context}: variant.id duplicado '{v['id']}'.")
            seen_vids.add(v["id"])
            vref = v.get("sourceRef")
            if isinstance(vref, dict) and "sourceId" in vref:
                if vref.get("sourceId") not in sources:
                    raise CompileError(
                        f"{context}: variante '{v['id']}' cita sourceId '{vref.get('sourceId')}' no declarado."
                    )
            parts = v.get("parts")
            if not isinstance(parts, list) or not parts:
                raise CompileError(f"{context}: variante '{v['id']}' requiere parts no vacío.")
            seen_letters: set[str] = set()
            for p in parts:
                if (
                    not isinstance(p, dict)
                    or not isinstance(p.get("letter"), str)
                    or not p["letter"].strip()
                    or not isinstance(p.get("aids"), dict)
                ):
                    raise CompileError(f"{context}: inciso inválido en variante '{v['id']}'.")
                if p["letter"] in seen_letters:
                    raise CompileError(f"{context}: inciso duplicado '{p['letter']}' en variante '{v['id']}'.")
                seen_letters.add(p["letter"])

    if "practice" in topic:
        practice = topic["practice"]
        if not isinstance(practice, dict):
            raise CompileError(f"{context}: practice debe ser un objeto JSON.")
        if "parsons" in practice:
            _validate_parsons(practice["parsons"], context)
        if "rubric" in practice:
            _validate_rubric(practice["rubric"], context)
        if "recall" in practice:
            _validate_source_recall_uncompiled(practice["recall"], context)

    _resolve_recall(topic, context)
    return topic


def _validate_parsons(parsons: Any, context: str) -> None:
    if not isinstance(parsons, dict):
        raise CompileError(f"{context}: parsons debe ser un objeto JSON.")
    for key in ("id", "title", "instruction"):
        if not isinstance(parsons.get(key), str) or not parsons[key].strip():
            raise CompileError(f"{context}: parsons.{key} obligatorio.")
    steps = parsons.get("steps")
    if not isinstance(steps, list) or len(steps) < 2:
        raise CompileError(f"{context}: parsons.steps debe tener al menos 2 elementos.")
    ids: list[str] = []
    for s in steps:
        if not isinstance(s, dict) or not isinstance(s.get("id"), str) or not s["id"].strip():
            raise CompileError(f"{context}: cada elemento de parsons.steps requiere id string.")
        if not isinstance(s.get("text"), str) or not s["text"].strip():
            raise CompileError(f"{context}: cada elemento de parsons.steps requiere text string.")
        if s["id"] in ids:
            raise CompileError(f"{context}: parsons.steps[].id duplicado '{s['id']}'.")
        ids.append(s["id"])
    id_set = set(ids)
    for order_key in ("initialOrder", "correctOrder"):
        order = parsons.get(order_key)
        if not isinstance(order, list) or len(order) != len(ids) or set(order) != id_set:
            raise CompileError(f"{context}: parsons.{order_key} debe ser permutación exacta de steps[].id.")


def _validate_graph_values(obj: Any, context: str, key_name: str | None = None) -> None:
    if isinstance(obj, bool):
        return
    if isinstance(obj, (int, float)):
        if not math.isfinite(obj):
            raise CompileError(f"{context}: número no finito en graph ({key_name}): {obj}")
        return
    if isinstance(obj, str):
        if EXEC_PATTERNS.search(obj):
            raise CompileError(f"{context}: cadena ejecutable prohibida en graph ({key_name}): {obj!r}")
        return
    if isinstance(obj, list):
        if key_name in NUMERIC_ARRAY_KEYS:
            for idx, item in enumerate(obj):
                if not _is_finite_number(item):
                    raise CompileError(
                        f"{context}: graph.{key_name}[{idx}] debe ser número finito (recibido {item!r})."
                    )
            return
        for idx, item in enumerate(obj):
            _validate_graph_values(item, f"{context}[{idx}]", key_name)
        return
    if isinstance(obj, dict):
        for k, v in obj.items():
            _validate_graph_values(v, f"{context}.{k}", k)


def _validate_vector_pair(vec: Any, ctx: str, name: str) -> None:
    if not isinstance(vec, list) or len(vec) != 2:
        raise CompileError(f"{ctx}: graph.{name} debe ser un par [x, y] de 2 números finitos en [-6, 6].")
    for idx, coord in enumerate(vec):
        if not _is_finite_number(coord) or coord < -6 or coord > 6:
            raise CompileError(
                f"{ctx}: graph.{name}[{idx}] debe ser un número finito en [-6, 6] (recibido {coord!r})."
            )


def _validate_vectores_2d(graph: dict[str, Any], ctx: str) -> None:
    mode = graph.get("mode")
    if not isinstance(mode, str) or mode not in VECTORES_2D_MODES:
        raise CompileError(
            f"{ctx}: graph.mode inválido '{mode}' para vectores-2d "
            f"(permitidos: {', '.join(sorted(VECTORES_2D_MODES))})."
        )
    if "u" not in graph:
        raise CompileError(f"{ctx}: vectores-2d requiere el par 'u' en [-6, 6].")
    _validate_vector_pair(graph["u"], ctx, "u")
    if mode in VECTORES_2D_TWO_VEC_MODES:
        if "v" not in graph:
            raise CompileError(f"{ctx}: vectores-2d en modo '{mode}' requiere el par 'v' en [-6, 6].")
        _validate_vector_pair(graph["v"], ctx, "v")
    elif "v" in graph:
        _validate_vector_pair(graph["v"], ctx, "v")
    if "range" in graph:
        rng = graph["range"]
        if not _is_finite_number(rng) or rng <= 0:
            raise CompileError(f"{ctx}: graph.range en vectores-2d debe ser un número positivo finito.")


def _validate_graphs(collection: dict[str, Any], allow_legacy: bool) -> None:
    allowed = V2_GRAPH_TYPES | (LEGACY_GRAPH_TYPES if allow_legacy else set())
    for topic in collection["topics"]:
        theory = topic.get("theory", {})
        candidates = []
        if "graph" in theory:
            candidates.append((f"{topic['id']}.theory.graph", theory["graph"]))
        for idx, step in enumerate(theory.get("steps", [])):
            if "graph" in step:
                candidates.append((f"{topic['id']}.theory.steps[{idx}].graph", step["graph"]))
        for ctx, graph in candidates:
            if not isinstance(graph, dict):
                raise CompileError(f"{ctx}: debe ser objeto JSON.")
            gtype = graph.get("type")
            if gtype not in allowed:
                hint = ""
                if gtype in LEGACY_GRAPH_TYPES and not allow_legacy:
                    hint = " (usa --allow-legacy-graph durante Hito 1)"
                raise CompileError(f"{ctx}: graph.type '{gtype}' no permitido{hint}.")
            _validate_graph_values(graph, ctx)
            if gtype == "transformaciones" and "keyPointsBase" in graph:
                puntos = graph["keyPointsBase"]
                if not isinstance(puntos, list) or not puntos:
                    raise CompileError(f"{ctx}: keyPointsBase debe ser una lista no vacía de números.")
            if gtype in FAMILIAS_MS:
                probe = graph.get("probe")
                if not isinstance(probe, dict) or not all(_is_finite_number(probe.get(k)) for k in ("min", "max", "value", "step")):
                    raise CompileError(f"{ctx}: falta la sonda numérica.")
                if not (probe["min"] < probe["max"] and probe["min"] <= probe["value"] <= probe["max"]
                        and probe["step"] > 0 and probe.get("label")):
                    raise CompileError(f"{ctx}: intervalo o etiqueta de sonda inválidos.")
                if not all(_is_finite_number(graph.get(k)) for k in FAMILIAS_MS[gtype]):
                    raise CompileError(f"{ctx}: parámetros insuficientes para {gtype}.")
                if gtype == "exp-log" and (graph["base"] <= 0 or graph["base"] == 1):
                    raise CompileError(f"{ctx}: base de logaritmo inválida.")
                if gtype == "limite-lateral" and probe["min"] <= 0:
                    raise CompileError(f"{ctx}: el incremento debe ser positivo.")
                if gtype == "circulo-unitario" and not 0 <= probe["min"] < probe["max"] <= 360:
                    raise CompileError(f"{ctx}: la sonda debe permanecer en una vuelta.")
            if gtype == "vectores-2d":
                _validate_vectores_2d(graph, ctx)


def _validate_opening_photo(photo: Any, context: str, repo_root: Path) -> None:
    if not isinstance(photo, dict):
        raise CompileError(f"{context}: openingPhoto debe ser un objeto.")
    src = photo.get("src", "")
    if not isinstance(src, str) or not OPENING_PHOTO_SRC_RE.match(src):
        raise CompileError(f"{context}: openingPhoto.src inválido '{src}'.")
    for field in ("alt", "caption", "credit"):
        val = photo.get(field)
        if not isinstance(val, str) or not val.strip():
            raise CompileError(f"{context}: openingPhoto.{field} obligatorio.")
    disk = repo_root / "contenido" / src.lstrip("/")
    if not disk.is_file():
        raise CompileError(f"{context}: archivo de openingPhoto inexistente en disco: {disk}")


def _validate_local_paths(collection: dict[str, Any], repo_root: Path) -> None:
    def check_file(src: str, base: Path) -> None:
        path = (base / unquote(urlsplit(src).path).lstrip("/")).resolve()
        if not path.is_relative_to(base.resolve()) or not path.is_file():
            raise CompileError(f"Ruta local inexistente o fuera de la biblioteca: {src}")

    for item in [*collection.get("resources", []), *collection.get("labs", [])]:
        base = repo_root if item["src"].startswith("/web/") else repo_root / "contenido"
        check_file(item["src"], base)
    for owner in [collection, *collection["topics"]]:
        boards = owner.get("boards", [])
        if not isinstance(boards, list):
            raise CompileError(f"{owner['id']}.boards debe ser una lista.")
        ids = set()
        for board in boards + ([owner["overviewBoard"]] if "overviewBoard" in owner else []):
            if not isinstance(board, dict) or any(not isinstance(board.get(k), str) or not board[k].strip()
                                                  for k in ("id", "title", "src")):
                raise CompileError(f"Pizarra incompleta en {owner['id']}.")
            if board["id"] in ids or not re.fullmatch(r"/pizarras/[^?#]+\.excalidraw", board["src"]):
                raise CompileError(f"Pizarra repetida o ruta inválida en {owner['id']}: {board['id']}")
            ids.add(board["id"])
            check_file(board["src"], repo_root / "contenido")
    for u in collection.get("units", []):
        if "openingPhoto" in u:
            _validate_opening_photo(u["openingPhoto"], f"unit {u.get('number')}", repo_root)
    for topic in collection["topics"]:
        theory = topic.get("theory", {})
        if "openingPhoto" in theory:
            _validate_opening_photo(theory["openingPhoto"], f"{topic['id']}.theory", repo_root)
        diagram = theory.get("diagram")
        if isinstance(diagram, str) and diagram.startswith(("/recursos/", "/pizarras/")):
            disk = repo_root / "contenido" / diagram.lstrip("/")
            if not disk.is_file():
                raise CompileError(f"{topic['id']}: recurso inexistente en disco: {disk}")

    def walk(obj: Any, ctx: str) -> None:
        if isinstance(obj, str):
            for m in re.finditer(r"/(?:recursos|pizarras)/[A-Za-z0-9_./-]+\.[A-Za-z0-9]+", obj):
                rel = m.group(0).lstrip("/")
                disk = repo_root / "contenido" / rel
                if not disk.is_file():
                    raise CompileError(f"{ctx}: ruta local inexistente: /{rel}")
        elif isinstance(obj, list):
            for i, item in enumerate(obj):
                walk(item, f"{ctx}[{i}]")
        elif isinstance(obj, dict):
            for k, v in obj.items():
                if k == "src" and isinstance(v, str) and v.startswith("/web/"):
                    continue
                if k in ("source", "sources", "starterCode", "testCases"):
                    continue
                walk(v, f"{ctx}.{k}")

    walk(collection, collection["id"])


def _extract_math_from_string(text: str, ctx: str) -> list[tuple[str, str]]:
    """Valida delimitadores y extrae expresiones LaTeX respetando precios ($15, $100)."""
    if r"\(" in text or r"\)" in text:
        raise CompileError(f"{ctx}: delimitadores crudos \\( o \\) prohibidos.")
    if "$" not in text:
        return []

    extracted: list[tuple[str, str]] = []
    residual_parts: list[str] = []
    pos = 0
    while True:
        m = DOLLAR_PAIR_RE.search(text, pos)
        if not m:
            residual_parts.append(text[pos:])
            break
        inner = m.group(1)
        if CURRENCY_INNER_RE.match(inner):
            # Es un precio seguido por otro $ más adelante: avanzar 1 carácter.
            residual_parts.append(text[pos : m.start() + 1])
            pos = m.start() + 1
            continue
        residual_parts.append(text[pos : m.start()])
        extracted.append((ctx, inner))
        pos = m.end()

    residual = "".join(residual_parts)
    if "$" in residual:
        cleaned = CURRENCY_TOKEN_RE.sub("", residual)
        if "$" in cleaned:
            raise CompileError(f"{ctx}: signo '$' desbalanceado en: {text!r}")
    return extracted


def _collect_visible_strings(obj: Any, ctx: str, out: list[tuple[str, str]]) -> None:
    skip_keys = {
        "id",
        "sourceId",
        "src",
        "source",
        "path",
        "diagram",
        "viewBox",
        "type",
        "mode",
        "layout",
        "archetype",
        "date",
        "course",
        "level",
        "letter",
        "rango",
        "prerequisites",
        "initialOrder",
        "correctOrder",
        "thumbnail",
        "format",
        "kind",
        "topicIds",
        "topicId",
        "ruleId",
        "variantId",
        "boardId",
        "placement",
        "diagramPlacement",
    }
    if isinstance(obj, str):
        out.append((ctx, obj))
    elif isinstance(obj, list):
        for idx, item in enumerate(obj):
            _collect_visible_strings(item, f"{ctx}[{idx}]", out)
    elif isinstance(obj, dict):
        for k, v in obj.items():
            if k in skip_keys or k in ("graph", "starterCode", "testCases"):
                continue
            _collect_visible_strings(v, f"{ctx}.{k}", out)


def _validate_katex(collection: dict[str, Any], katex_path: Path) -> int:
    if not katex_path.is_file():
        raise CompileError(f"No se encontró KaTeX local en {katex_path}")
    strings: list[tuple[str, str]] = []
    _collect_visible_strings(collection, collection["id"], strings)
    exprs: list[tuple[str, str]] = []
    for ctx, s in strings:
        exprs.extend(_extract_math_from_string(s, ctx))
    if not exprs:
        return 0

    node_script = (
        "const fs = require('fs');"
        "const katex = require(process.argv[1]);"
        "const items = JSON.parse(fs.readFileSync(0, 'utf8'));"
        "const errors = [];"
        "for (const [ctx, expr] of items) {"
        "  try { katex.renderToString(expr, { throwOnError: true, trust: false }); }"
        "  catch (err) { errors.push([ctx, expr, err.message]); }"
        "}"
        "if (errors.length) { console.log(JSON.stringify(errors)); process.exit(2); }"
    )
    proc = subprocess.run(
        ["node", "-e", node_script, str(katex_path)],
        input=json.dumps(exprs, ensure_ascii=False),
        text=True,
        capture_output=True,
    )
    if proc.returncode == 2:
        errs = json.loads(proc.stdout)
        detail = "\n".join(f"  - {c}: ${e}$ -> {msg}" for c, e, msg in errs)
        raise CompileError(f"Errores de compilación KaTeX ({len(errs)}):\n{detail}")
    if proc.returncode != 0:
        raise CompileError(f"Falló la validación KaTeX con node: {proc.stderr.strip()}")
    return len(exprs)


def _extract_pages_from_range(rango: str) -> list[int]:
    pages: list[int] = []
    for m in RANGE_TOKEN_RE.finditer(rango):
        chunk = m.group(1)
        for part in chunk.split(","):
            part = part.strip()
            if "-" in part or "–" in part:
                a_str, b_str = re.split(r"[-–]", part, maxsplit=1)
                a, b = int(a_str.strip()), int(b_str.strip())
                if a > b:
                    raise CompileError(f"Rango invertido en sourceRef: '{rango}'.")
                pages.extend(range(a, b + 1))
            elif part:
                pages.append(int(part))
    return pages


def _pdf_page_count(pdf_path: Path) -> int:
    proc = subprocess.run(
        ["pdfinfo", str(pdf_path)],
        text=True,
        capture_output=True,
        env={"LC_ALL": "C"},
    )
    if proc.returncode != 0:
        raise CompileError(f"No se pudo leer PDF con pdfinfo: {pdf_path}: {proc.stderr.strip()}")
    m = re.search(r"^Pages:\s+(\d+)\s*$", proc.stdout, re.MULTILINE)
    if not m:
        raise CompileError(f"pdfinfo no reportó 'Pages' para {pdf_path}")
    return int(m.group(1))


def _validate_sources_decl(sources: dict[str, Any]) -> None:
    allowed_kinds = {"local", "libro", "web"}
    for sid, info in sources.items():
        if not isinstance(info, dict):
            raise CompileError(f"curso.json.sources.{sid} debe ser un objeto.")
        kind = info.get("tipo", "local")
        if not isinstance(kind, str) or kind not in allowed_kinds:
            raise CompileError(f"curso.json.sources.{sid}.tipo inválido: '{kind}'.")
        if kind == "local":
            archivo = info.get("archivo")
            if not isinstance(archivo, str) or not archivo.strip():
                raise CompileError(f"curso.json.sources.{sid} requiere 'archivo'.")
            # El catálogo se sirve tal cual. No publicar rutas del equipo.
            if re.match(r"^(?:[/\\~]|[a-zA-Z]+:)", archivo) or ".." in re.split(r"[/\\]", archivo):
                raise CompileError(f"curso.json.sources.{sid}.archivo debe ser una ruta relativa.")
        elif kind == "libro":
            etiqueta = info.get("etiqueta")
            if not isinstance(etiqueta, str) or not etiqueta.strip():
                raise CompileError(f"curso.json.sources.{sid} (libro) requiere 'etiqueta'.")
        elif kind == "web":
            etiqueta = info.get("etiqueta")
            url = info.get("url")
            if not isinstance(etiqueta, str) or not etiqueta.strip():
                raise CompileError(f"curso.json.sources.{sid} (web) requiere 'etiqueta'.")
            try:
                parsed = urlsplit(url) if isinstance(url, str) else None
                valid = (parsed and url.startswith("https://") and parsed.hostname and
                         not parsed.username and not parsed.password and not re.search(r"\s", url))
            except ValueError:
                valid = False
            if not valid:
                raise CompileError(f"curso.json.sources.{sid} (web) requiere 'url' con https://.")


def _check_sources(sources: dict[str, Any], collection: dict[str, Any], sources_dir: Path) -> None:
    if not sources_dir.is_dir():
        raise CompileError(f"El directorio de fuentes no existe: {sources_dir}")
    _validate_sources_decl(sources)
    page_limits: dict[str, int] = {}
    for sid, info in sources.items():
        if info.get("tipo", "local") != "local":
            continue
        archivo = info.get("archivo")
        fpath = sources_dir / archivo
        if not fpath.is_file():
            raise CompileError(f"Fuente '{sid}' no encontrada en disco: {fpath}")
        if fpath.suffix.lower() == ".pdf":
            pages = _pdf_page_count(fpath)
            expected = info.get("paginas")
            if isinstance(expected, int) and expected != pages:
                raise CompileError(
                    f"Fuente '{sid}' ({archivo}): paginas={expected} en curso.json no coincide con pdfinfo ({pages})."
                )
            page_limits[sid] = pages

    refs: list[tuple[str, dict[str, Any]]] = []
    for topic in collection["topics"]:
        top_refs = topic.get("sourceRef", [])
        for ref in top_refs:
            refs.append((topic["id"], ref))
        if not top_refs:
            for ref in topic.get("theory", {}).get("sourceRef", []):
                refs.append((topic["id"], ref))
        for variant in topic.get("variants", []):
            if isinstance(variant.get("sourceRef"), dict):
                refs.append((f"{topic['id']}.{variant['id']}", variant["sourceRef"]))

    for ctx, ref in refs:
        sid = ref.get("sourceId")
        rango = ref.get("rango", "")
        if sid not in page_limits:
            continue
        max_p = page_limits[sid]
        for p_num in _extract_pages_from_range(rango):
            if p_num < 1 or p_num > max_p:
                raise CompileError(
                    f"{ctx}: referencia '{sid}' rango '{rango}' cita página/slide {p_num} fuera de [1, {max_p}]."
                )


def _build_manifest(curso: dict[str, Any], collection: dict[str, Any]) -> dict[str, Any]:
    return {
        "schemaVersion": curso.get("schemaVersion", 2),
        "collectionId": collection["id"],
        "course": collection["course"],
        "title": collection["title"],
        "currentUnit": collection.get("currentUnit"),
        "currentWeek": collection.get("currentWeek"),
        "units": [
            {"number": u["number"], "title": u["title"]}
            for u in collection.get("units", [])
        ],
        "topics": [
            {
                "id": t["id"],
                **({"unit": t["unit"]} if "unit" in t else {}),
                **({"week": t["week"]} if "week" in t else {}),
                "title": t["title"],
                "shortTitle": t["shortTitle"],
                **({"points": t["points"]} if "points" in t else {}),
                "prerequisites": t.get("prerequisites", []),
                "sourceRef": t.get("sourceRef", t.get("theory", {}).get("sourceRef", [])),
            }
            for t in collection["topics"]
        ],
    }


def _study_text(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _study_items(value: Any, field: str, *keys: str) -> list[dict]:
    if not isinstance(value, list) or not value:
        raise CompileError(f"{field} debe ser una lista no vacía.")
    seen = set()
    for i, item in enumerate(value):
        if not isinstance(item, dict) or not all(_study_text(item.get(k)) for k in keys):
            raise CompileError(f"{field}[{i}] requiere texto en {', '.join(keys)}.")
        if "id" in keys:
            if item["id"] in seen:
                raise CompileError(f"{field}: id repetido {item['id']}.")
            seen.add(item["id"])
    return value


def _validate_code_material(material: dict, ctx: str) -> None:
    # Texto literal, también en las pruebas de entrada y salida. Nunca se ejecuta.
    if "starterCode" in material and not _study_text(material["starterCode"]):
        raise CompileError(f"{ctx}.starterCode debe ser texto no vacío.")
    if "testCases" in material:
        cases = _study_items(material["testCases"], f"{ctx}.testCases")
        for i, case in enumerate(cases):
            if any(not isinstance(case.get(k), str) for k in ("input", "expected")):
                raise CompileError(f"{ctx}.testCases[{i}] requiere input y expected como texto literal.")


def _validate_study_material(collection: dict[str, Any]) -> None:
    archetype = collection.get("archetype", "cuantitativo")
    topics = {t["id"]: t for t in collection.get("topics", [])}
    if "courseGuide" in collection:
        guide = collection["courseGuide"]
        if not isinstance(guide, dict) or not all(_study_text(guide.get(k)) for k in ("focus", "examCriterion")):
            raise CompileError("courseGuide requiere focus y examCriterion.")
        paths = _study_items(guide.get("studyPaths"), "courseGuide.studyPaths", "id", "title")
        for path in paths:
            ctx = f"courseGuide.studyPaths.{path['id']}"
            if "minutes" in path and (type(path["minutes"]) is not int or path["minutes"] <= 0):
                raise CompileError(f"{ctx}.minutes debe ser un entero positivo.")
            for step in _study_items(path.get("steps"), ctx + ".steps", "topicId", "action", "instruction"):
                if step["topicId"] not in topics or step["action"] not in ("teoria", "practica"):
                    raise CompileError(f"{ctx}: tema o acción desconocidos en {step['topicId']}.")

    exhibits = set()
    if "caseExhibits" in collection:
        if archetype != "casos_analisis":
            raise CompileError("caseExhibits solo se admite en casos_analisis.")
        for table in _study_items(collection["caseExhibits"], "caseExhibits", "id", "title"):
            cols, rows = table.get("columns"), table.get("rows")
            if (not isinstance(cols, list) or len(cols) < 2 or not all(map(_study_text, cols))
                    or len(set(cols)) != len(cols) or not isinstance(rows, list) or not rows
                    or any(not isinstance(row, list) or len(row) != len(cols)
                           or not all(map(_study_text, row)) for row in rows)):
                raise CompileError(f"caseExhibits.{table['id']}: columnas o filas incompletas.")
            exhibits.add(table["id"])

    for topic_id, topic in topics.items():
        practice = topic.get("practice", {})
        ctx = f"{topic_id}.practice"
        if "writingStages" in practice:
            if archetype != "lectura_escritura" or not practice.get("rubric"):
                raise CompileError(f"{ctx}.writingStages requiere lectura_escritura con rúbrica.")
            stages = _study_items(practice["writingStages"], ctx + ".writingStages", "id", "instruction")
            if [s["id"] for s in stages] != ["calentamiento", "borrador", "taller", "revision"]:
                raise CompileError(f"{ctx}.writingStages: se esperan calentamiento, borrador, taller y revision.")
            letters = {p[0] for p in topic.get("prompt", []) if re.match(r"^[a-z]\)\s+", p)}
            for stage in stages:
                if "part" in stage and (not _study_text(stage["part"]) or stage["part"] not in letters):
                    raise CompileError(f"{ctx}.writingStages: inciso desconocido en {stage['id']}.")
        if "caseModule" in practice:
            case = practice["caseModule"]
            if archetype != "casos_analisis" or not isinstance(case, dict) or not all(
                    _study_text(case.get(k)) for k in ("title", "decision", "deliverable")):
                raise CompileError(f"{ctx}.caseModule requiere casos_analisis, title, decision y deliverable.")
            refs = case.get("exhibitIds")
            if (not isinstance(refs, list) or not refs or not all(_study_text(r) and r in exhibits for r in refs)
                    or len(refs) != len(set(refs))):
                raise CompileError(f"{ctx}.caseModule.exhibitIds: anexos ausentes, desconocidos o repetidos.")
        if {"fingerExercises", "starterCode", "testCases"}.intersection(practice):
            if archetype != "programacion_codigo":
                raise CompileError(f"{ctx}: los materiales de código requieren programacion_codigo.")
            _validate_code_material(practice, ctx)
            if "fingerExercises" in practice:
                for ex in _study_items(practice["fingerExercises"], ctx + ".fingerExercises", "id", "prompt"):
                    _validate_code_material(ex, f"{ctx}.fingerExercises.{ex['id']}")


def _validate_course_index(collection: dict[str, Any]) -> None:
    """Metadatos opcionales del índice, independientes del orden de los Markdown."""
    kinds = {"cheatsheet", "guia", "lectura", "caso", "examen_pasado", "rubrica", "infografia"}

    def identified(key: str) -> dict[str, dict]:
        items = collection.get(key, [])
        if not isinstance(items, list):
            raise CompileError(f"{key} debe ser una lista.")
        index = {}
        for item in items:
            if not isinstance(item, dict) or not isinstance(item.get("id"), str) or not item["id"].strip():
                raise CompileError(f"{key} necesita un id.")
            if item["id"] in index:
                raise CompileError(f"id repetido en {key}: {item['id']}")
            if not isinstance(item.get("title"), str) or not item["title"].strip():
                raise CompileError(f"Falta título en {key}: {item['id']}")
            index[item["id"]] = item
        return index

    resources = identified("resources")
    milestones = identified("milestones")
    topic_ids = {t["id"] for t in collection.get("topics", [])}
    for lab in identified("labs").values():
        src = lab.get("src")
        if not isinstance(src, str) or not re.fullmatch(
                r"/web/editorial/laboratorios/[a-zA-Z0-9_-]+\.html(?:\?curso=[a-zA-Z0-9_-]+)?", src):
            raise CompileError(f"Laboratorio local inválido: {lab['id']}")
        if "topics" not in lab:
            continue  # Se ofrece en todo el curso.
        if not isinstance(lab["topics"], list) or not lab["topics"]:
            raise CompileError(f"Se esperan temas en el laboratorio {lab['id']}.")
        linked = set()
        for ref in lab["topics"]:
            if not isinstance(ref, dict) or any(not isinstance(ref.get(key), str) or ref[key] not in topic_ids
                                                for key in ("topicId", "targetTopicId")
                                                if key == "topicId" or key in ref):
                raise CompileError(f"Tema o destino desconocido en el laboratorio {lab['id']}.")
            if ref["topicId"] in linked:
                raise CompileError(f"Tema repetido en el laboratorio {lab['id']}.")
            linked.add(ref["topicId"])
    for item in resources.values():
        if not isinstance(item.get("kind", "cheatsheet"), str) or item.get("kind", "cheatsheet") not in kinds:
            raise CompileError(f"Tipo de recurso inválido: {item['id']}")
        if not isinstance(item.get("src"), str) or not re.match(r"^/(recursos|web)/", item["src"]):
            raise CompileError(f"El recurso {item['id']} debe ser local.")
    weeks = collection.get("weekMeta", [])
    if not isinstance(weeks, list):
        raise CompileError("weekMeta debe ser una lista.")
    seen = set()
    for week in weeks:
        if not isinstance(week, dict) or any(type(week.get(k)) is not int or week[k] < 1 for k in ("unit", "number")):
            raise CompileError("weekMeta requiere unidad y número positivos.")
        key = (week["unit"], week["number"])
        if key in seen:
            raise CompileError(f"Semana repetida: {key}")
        seen.add(key)
        if "title" in week and not isinstance(week["title"], str):
            raise CompileError("Título de semana inválido.")
        if "milestoneId" in week and (not isinstance(week["milestoneId"], str) or week["milestoneId"] not in milestones):
            raise CompileError(f"Hito desconocido en semana {key}.")
        ids = week.get("resourceIds", [])
        if not isinstance(ids, list) or any(not isinstance(i, str) or i not in resources for i in ids):
            raise CompileError(f"Recurso desconocido en semana {key}.")


def _agent_index(catalog: dict[str, Any]) -> str:
    """Índice de búsqueda local. No copia prosa, archivos personales ni soluciones."""
    courses = []
    for course in catalog["collections"]:
        topics = []
        sources = {}
        for topic in course.get("topics", []):
            theory = topic.get("theory") or {}
            refs = {}
            for ref in [*topic.get("sourceRef", []), *theory.get("sourceRef", [])]:
                if isinstance(ref, dict) and (sid := ref.get("sourceId")):
                    refs[sid] = None
                    sources[sid] = ref.get("etiqueta") or sources.get(sid, sid)
            topics.append({
                "id": topic["id"], "title": topic["title"], "unit": topic.get("unit"),
                "week": topic.get("week"), "sources": list(refs),
                "recall": len((topic.get("practice") or {}).get("recall", [])),
            })
        item = {
            "id": course["id"], "title": course["title"], "archived": bool(course.get("archived")),
            "counts": {"topics": len(topics), "resources": len(course.get("resources", [])),
                       "sources": len(sources), "recall": sum(t["recall"] for t in topics)},
            "sources": sources, "topics": topics,
        }
        source = course.get("source")
        if isinstance(source, dict) and source.get("title"):
            item["sourceTitle"] = source["title"]
        courses.append(item)
    index = {"version": 1, "collections": courses}
    result = json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n"
    if len(result.encode("utf-8")) >= 15_000:
        raise CompileError("El índice de agente alcanza los 15 KB. Compacta su esquema sin omitir temas.")
    return result


def compile_course(
    curso_dir: Path,
    catalog_path: Path,
    repo_root: Path,
    *,
    check: bool = False,
    check_sources_dir: Path | None = None,
    emit_manifest: bool = False,
    allow_legacy_graph: bool = False,
) -> dict[str, Any]:
    curso_json_path = curso_dir / "curso.json"
    if not curso_json_path.is_file():
        raise CompileError(f"No se encontró {curso_json_path}")
    curso = _parse_json(curso_json_path.read_text(encoding="utf-8"), "curso.json")
    if not isinstance(curso, dict):
        raise CompileError("curso.json debe ser un objeto JSON.")

    for req in ("collectionId", "course", "title", "description", "units", "weeks"):
        if req not in curso:
            raise CompileError(f"curso.json requiere el campo '{req}'.")
    if not isinstance(curso["units"], list):
        raise CompileError("curso.json.units debe ser una lista.")
    if not isinstance(curso["weeks"], list) or not curso["weeks"]:
        raise CompileError("curso.json.weeks debe ser una lista no vacía.")
    if not all(isinstance(w, str) and w.strip() for w in curso["weeks"]):
        raise CompileError("curso.json.weeks debe contener rutas string no vacías.")

    has_json_topics = any(w.lower().endswith(".json") for w in curso["weeks"])
    has_md_topics = any(w.lower().endswith(".md") for w in curso["weeks"])
    if "schemaVersion" in curso and curso["schemaVersion"] != 2:
        raise CompileError(f"curso.json.schemaVersion debe ser 2 (recibido {curso['schemaVersion']!r}).")
    if has_json_topics and curso.get("schemaVersion") != 2:
        raise CompileError("curso.json con temas JSON requiere schemaVersion 2.")

    if "sources" in curso:
        if not isinstance(curso["sources"], dict):
            raise CompileError("curso.json.sources debe ser un objeto.")
        if has_md_topics and not curso["sources"]:
            raise CompileError("curso.json.sources debe ser un objeto no vacío.")
        sources = curso["sources"]
        _validate_sources_decl(sources)
    else:
        if has_md_topics:
            raise CompileError("curso.json requiere el campo 'sources'.")
        sources = {}

    if "overviewBoard" in curso:
        ob = curso["overviewBoard"]
        if not isinstance(ob, dict):
            raise CompileError("curso.json.overviewBoard debe ser un objeto JSON.")
        for field in ("id", "title", "src"):
            if not isinstance(ob.get(field), str) or not ob[field].strip():
                raise CompileError(f"curso.json.overviewBoard.{field} obligatorio.")

    archetype = curso.get("archetype", "cuantitativo")
    if archetype not in ("cuantitativo", "lectura_escritura", "casos_analisis", "programacion_codigo"):
        raise CompileError(f"Arquetipo desconocido: {archetype!r}.")

    if not catalog_path.is_file():
        raise CompileError(f"No se encontró el catálogo {catalog_path}")
    catalog = _parse_json(catalog_path.read_text(encoding="utf-8"), str(catalog_path))
    if not isinstance(catalog, dict) or not isinstance(catalog.get("collections"), list):
        raise CompileError("repasos.json debe contener una lista 'collections'.")

    collection_id = curso["collectionId"]
    if not isinstance(collection_id, str) or not collection_id.strip():
        raise CompileError("collectionId debe ser un identificador no vacío.")
    existing_idx = next(
        (i for i, c in enumerate(catalog["collections"]) if c.get("id") == collection_id),
        None,
    )
    if existing_idx is None and check:
        raise CompileError(f"Deriva detectada: falta la colección '{collection_id}' en {catalog_path}")
    existing_col = catalog["collections"][existing_idx] if existing_idx is not None else {}
    existing_resources = {r["id"]: r for r in existing_col.get("resources", []) if "id" in r}

    # Construir resources
    resources: list[dict[str, Any]] = []
    for entry in curso.get("resources", []):
        if isinstance(entry, dict) and entry.get("preserveFromCatalog"):
            rid = entry.get("id")
            if rid not in existing_resources:
                raise CompileError(
                    f"Recurso '{rid}' con preserveFromCatalog no existe en la colección '{collection_id}'."
                )
            resources.append(copy.deepcopy(existing_resources[rid]))
        elif isinstance(entry, dict):
            resources.append(copy.deepcopy(entry))
        else:
            raise CompileError("Cada entrada de curso.json.resources debe ser un objeto.")

    # Parsear temas
    topics: list[dict[str, Any]] = []
    seen_topic_ids: set[str] = set()
    other_topic_ids = {
        t["id"]
        for i, c in enumerate(catalog["collections"])
        if i != existing_idx
        for t in c.get("topics", [])
        if isinstance(t, dict) and "id" in t
    }
    for rel_topic in curso["weeks"]:
        topic_path = curso_dir / rel_topic
        if not topic_path.is_file():
            raise CompileError(f"Archivo de tema no encontrado: {topic_path}")
        suffix = topic_path.suffix.lower()
        if suffix == ".md":
            topic = parse_topic_md(topic_path, sources, archetype=archetype)
        elif suffix == ".json":
            topic = parse_topic_json(topic_path, sources, archetype=archetype)
        else:
            raise CompileError(
                f"Formato de tema no soportado en curso.json.weeks: '{rel_topic}' (usa .md o .json)."
            )
        tid = topic["id"]
        if tid in seen_topic_ids or tid in other_topic_ids:
            raise CompileError(f"topic.id duplicado globalmente: '{tid}'.")
        seen_topic_ids.add(tid)
        topics.append(topic)

    # Construir colección compilada en orden editorial estable
    new_col: dict[str, Any] = {
        "id": collection_id,
        "course": curso["course"],
    }
    if "archetype" in curso:
        new_col["archetype"] = curso["archetype"]
    if "overviewBoard" in curso:
        new_col["overviewBoard"] = copy.deepcopy(curso["overviewBoard"])
    new_col["title"] = curso["title"]
    for opt in (
        "archived",
        "date",
        "description",
        "duration",
        "points",
        "currentUnit",
        "currentWeek",
        "courseGuide",
        "caseExhibits",
        "weekMeta",
        "milestones",
        "source",
        "sources",
        "labs",
        "ticker",
        "boards",
    ):
        if opt in curso:
            new_col[opt] = copy.deepcopy(curso[opt])
    new_col["resources"] = resources
    new_col["units"] = copy.deepcopy(curso["units"])
    new_col["topics"] = topics

    # Validaciones bloqueantes
    _validate_course_index(new_col)
    _validate_study_material(new_col)
    _validate_graphs(new_col, allow_legacy_graph)
    _validate_local_paths(new_col, repo_root)
    katex_path = repo_root / "web" / "vendor" / "katex" / "katex.min.js"
    if not katex_path.is_file():
        katex_path = Path(__file__).resolve().parents[1] / "web" / "vendor" / "katex" / "katex.min.js"
    katex_count = _validate_katex(new_col, katex_path)
    if check_sources_dir is not None:
        _check_sources(sources, new_col, check_sources_dir)

    updated_catalog = copy.deepcopy(catalog)
    if existing_idx is None:
        updated_catalog["collections"].append(new_col)
    else:
        updated_catalog["collections"][existing_idx] = new_col
    serialized_catalog = json.dumps(updated_catalog, ensure_ascii=False, indent=2) + "\n"

    index_path = catalog_path.with_name("indice-agente.json")
    if index_path == catalog_path:
        raise CompileError("El catálogo y el índice de agente necesitan rutas distintas.")
    serialized_index = _agent_index(updated_catalog)

    manifest_path = curso_dir / "dist" / "manifest.json"
    serialized_manifest = ""
    if emit_manifest:
        manifest = _build_manifest(curso, new_col)
        serialized_manifest = json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"

    if check:
        if catalog["collections"][existing_idx] != new_col:
            raise CompileError(
                f"Deriva detectada: '{collection_id}' en {catalog_path} no coincide con la compilación de {curso_dir}."
            )
        if emit_manifest:
            if not manifest_path.is_file():
                raise CompileError(f"Deriva detectada: falta {manifest_path}.")
            if manifest_path.read_text(encoding="utf-8") != serialized_manifest:
                raise CompileError(f"Deriva detectada: {manifest_path} no coincide con la compilación.")
        if not index_path.is_file() or index_path.read_text(encoding="utf-8") != serialized_index:
            raise CompileError(f"Deriva detectada: falta actualizar {index_path}.")
    else:
        catalog_path.write_text(serialized_catalog, encoding="utf-8")
        index_path.write_text(serialized_index, encoding="utf-8")
        if emit_manifest:
            manifest_path.parent.mkdir(parents=True, exist_ok=True)
            manifest_path.write_text(serialized_manifest, encoding="utf-8")

    return {
        "collectionId": collection_id,
        "topics": len(topics),
        "katexExpressions": katex_count,
        "checked": check,
        "manifest": str(manifest_path) if emit_manifest else None,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("curso_dir", type=Path, help="Directorio del curso modular (contiene curso.json)")
    parser.add_argument("--catalog", type=Path, default=None, help="Ruta a repasos.json")
    parser.add_argument("--repo-root", type=Path, default=None, help="Raíz del repositorio")
    parser.add_argument("--check", action="store_true", help="No escribe disco; falla si hay deriva")
    parser.add_argument("--check-sources", type=Path, default=None, help="Valida archivos y rangos PDF con pdfinfo")
    parser.add_argument("--emit-manifest", action="store_true", help="Emite dist/manifest.json ligero")
    parser.add_argument("--allow-legacy-graph", action="store_true", help="Permite specs gráficos v1 (Hito 1)")
    args = parser.parse_args(argv)

    repo_root = (args.repo_root or Path(__file__).resolve().parents[1]).resolve()
    catalog_path = (args.catalog or repo_root / "contenido" / "repasos.json").resolve()
    curso_dir = args.curso_dir.resolve()

    try:
        summary = compile_course(
            curso_dir,
            catalog_path,
            repo_root,
            check=args.check,
            check_sources_dir=args.check_sources.resolve() if args.check_sources else None,
            emit_manifest=args.emit_manifest,
            allow_legacy_graph=args.allow_legacy_graph,
        )
    except CompileError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    action = "Verificado" if summary["checked"] else "Compilado"
    msg = f"{action} {summary['collectionId']}: {summary['topics']} temas, {summary['katexExpressions']} expresiones KaTeX OK."
    if summary["manifest"]:
        msg += f" Manifest: {Path(summary['manifest']).name}"
    print(msg)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
