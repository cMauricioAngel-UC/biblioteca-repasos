"use strict";
const el = (id) => document.getElementById(id);
const pad = (n) => String(n).padStart(2, "0");
const short = (t) => t.shortTitle || t.title;
const clean = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
const CURRENCY_INNER_RE = /^\d+(?:[.,]\d+)?(?:\s+\p{L}|[.,;:]\s)/u;
const DOLLAR_PAIR_RE = /\$([^$\n]+?)\$/g;
const CONCEPT_MARK_RE = /\[\[(?:t|r(?:#[a-z][a-z0-9-]*)?):([^\[\]*\n]+)\]\]|\*\*([^*\n]{4,120})\*\*/g;
const ERROR_CAUSE_LABELS = {
  concepto: "Concepto",
  calculo: "Cálculo / signo",
  planteamiento: "Planteamiento",
  formula: "Fórmula",
};
const LATEX_SYMBOLS = {
  lVert: "‖", rVert: "‖", lvert: "|", rvert: "|",
  le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠", approx: "≈",
  pm: "±", times: "×", cdot: "·", infty: "∞", circ: "°", deg: "°",
  theta: "θ", alpha: "α", beta: "β", gamma: "γ", lambda: "λ", mu: "μ", pi: "π",
  perp: "⊥", parallel: "∥", in: "∈", cap: "∩", cup: "∪", setminus: "\\",
  to: "→", mapsto: "↦", Rightarrow: "⇒", leftrightarrow: "↔",
  langle: "⟨", rangle: "⟩", triangle: "△", cdots: "…", sum: "Σ",
  cos: "cos", sin: "sin", tan: "tan", arctan: "arctan", log: "log", ln: "ln",
  displaystyle: "", left: "", right: "", qquad: " ", quad: " ",
};
const SUPER_MAP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", n: "ⁿ", "-": "⁻" };
const SUB_MAP = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", n: "ₙ", i: "ᵢ", j: "ⱼ", k: "ₖ", x: "ₓ" };
const BB_MAP = { R: "ℝ", Z: "ℤ", N: "ℕ", Q: "ℚ", C: "ℂ" };

function readBraceGroup(str, pos) {
  while (pos < str.length && /\s/.test(str[pos])) pos++;
  if (str[pos] !== "{") {
    if (pos >= str.length) return null;
    return { content: str[pos], next: pos + 1 };
  }
  let depth = 0;
  for (let i = pos; i < str.length; i++) {
    if (str[i] === "{") depth++;
    else if (str[i] === "}") {
      depth--;
      if (depth === 0) return { content: str.slice(pos + 1, i), next: i + 1 };
    }
  }
  return { content: str.slice(pos + 1), next: str.length };
}

function replaceLatexCommand(str, names, arity, formatter) {
  const pattern = new RegExp("\\\\(?:" + names.join("|") + ")\\b", "g");
  let out = "";
  let last = 0;
  let match;
  while ((match = pattern.exec(str)) !== null) {
    out += str.slice(last, match.index);
    let pos = pattern.lastIndex;
    let opt = "";
    if (str[pos] === "[") {
      const endOpt = str.indexOf("]", pos + 1);
      if (endOpt > pos) {
        opt = str.slice(pos + 1, endOpt);
        pos = endOpt + 1;
      }
    }
    const args = [];
    for (let k = 0; k < arity; k++) {
      const group = readBraceGroup(str, pos);
      if (!group) break;
      args.push(group.content);
      pos = group.next;
    }
    out += formatter(args, opt);
    last = pos;
    pattern.lastIndex = pos;
  }
  return out + str.slice(last);
}

function cleanLatexExpr(expr) {
  let s = String(expr || "");
  s = s.replace(/\\begin\{cases\}([\s\S]*?)\\end\{cases\}/g, (_, body) => {
    const rows = body.split("\\\\").map((r) => r.replace(/&/g, ", ").trim()).filter(Boolean);
    return "{ " + rows.join("; ") + " }";
  });
  s = s.replace(/\\begin\{vmatrix\}([\s\S]*?)\\end\{vmatrix\}/g, (_, body) => {
    const rows = body.split("\\\\").map((r) => r.replace(/&/g, " ").trim()).filter(Boolean);
    return "| " + rows.join("; ") + " |";
  });
  s = s.replace(/\\begin\{[pb]?matrix\}([\s\S]*?)\\end\{[pb]?matrix\}/g, (_, body) => {
    const rows = body.split("\\\\").map((r) => r.replace(/&/g, ", ").trim()).filter(Boolean);
    return "(" + rows.join("; ") + ")";
  });
  for (let pass = 0; pass < 3; pass++) {
    const prev = s;
    s = replaceLatexCommand(s, ["dfrac", "frac", "tfrac"], 2, ([a = "", b = ""]) => {
      const num = a.trim(), den = b.trim();
      const wrap = (v) => (/^[a-zA-Z0-9]+$/.test(v) ? v : "(" + v + ")");
      return wrap(num) + "/" + wrap(den);
    });
    s = replaceLatexCommand(s, ["sqrt"], 1, ([a = ""], opt) => {
      const inner = a.trim();
      const root = opt ? (SUPER_MAP[opt] || opt) + "√" : "√";
      return root + (/^[a-zA-Z0-9]+$/.test(inner) ? inner : "(" + inner + ")");
    });
    s = replaceLatexCommand(s, ["mathbb"], 1, ([a = ""]) => BB_MAP[a.trim()] || a.trim());
    s = replaceLatexCommand(
      s,
      ["mathbf", "mathrm", "mathit", "text", "operatorname", "overrightarrow", "vec", "hat", "tilde", "overline"],
      1,
      ([a = ""]) => a,
    );
    if (s === prev) break;
  }
  s = s.replace(/\^\\circ\b/g, "°");
  s = s.replace(/\\([a-zA-Z]+)/g, (_, cmd) => (Object.hasOwn(LATEX_SYMBOLS, cmd) ? LATEX_SYMBOLS[cmd] : cmd));
  s = s.replace(/\\[,;:! ]/g, " ");
  s = s.replace(/\^\{([^}]+)\}/g, (_, exp) =>
    [...exp].every((ch) => Object.hasOwn(SUPER_MAP, ch)) ? [...exp].map((ch) => SUPER_MAP[ch]).join("") : "^(" + exp + ")",
  );
  s = s.replace(/\^([0-9n])/g, (_, ch) => SUPER_MAP[ch] || "^" + ch);
  s = s.replace(/_\{([^}]+)\}/g, (_, sub) =>
    [...sub].every((ch) => Object.hasOwn(SUB_MAP, ch)) ? [...sub].map((ch) => SUB_MAP[ch]).join("") : sub,
  );
  s = s.replace(/_([0-9nijkx])/g, (_, ch) => SUB_MAP[ch] || ch);
  s = s.replace(/_([a-zA-Z])/g, "$1");
  s = s.replace(/[{}]/g, "");
  return s.replace(/\s+/g, " ").trim();
}

function plainReadable(value, textoPlano) {
  const base = textoPlano(String(value ?? ""));
  let out = base;
  if (out.includes("$")) {
    DOLLAR_PAIR_RE.lastIndex = 0;
    let built = "";
    let last = 0;
    let match;
    while ((match = DOLLAR_PAIR_RE.exec(out)) !== null) {
      if (CURRENCY_INNER_RE.test(match[1])) {
        DOLLAR_PAIR_RE.lastIndex = match.index + 1;
        continue;
      }
      if (match.index > last) built += out.slice(last, match.index);
      built += cleanLatexExpr(match[1]);
      last = match.index + match[0].length;
    }
    if (last < out.length) built += out.slice(last);
    out = built;
  }
  return out.replace(/`([^`\n]+)`/g, "$1").replace(/\s+/g, " ").trim();
}

function findMatchRange(text, normalizedQuery) {
  if (!text || !normalizedQuery) return null;
  let norm = "";
  const map = [];
  let prevSpace = false;
  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i);
    const len = cp > 0xffff ? 2 : 1;
    const raw = text.slice(i, i + len);
    const folded = raw.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
    if (/^\s+$/.test(folded)) {
      if (norm.length && !prevSpace) {
        norm += " ";
        map.push(i);
        prevSpace = true;
      }
    } else if (folded) {
      for (let k = 0; k < folded.length; k++) map.push(i);
      norm += folded;
      prevSpace = false;
    }
    i += len;
  }
  const idx = norm.indexOf(normalizedQuery);
  if (idx < 0) return null;
  const start = map[idx];
  const endIdx = idx + normalizedQuery.length;
  const end = endIdx < map.length ? map[endIdx] : text.length;
  return { start, end };
}

function makeSnippet(text, normalizedQuery, maxLen = 148) {
  if (!text) return null;
  const hit = findMatchRange(text, normalizedQuery);
  let winStart = 0;
  let winEnd = text.length;
  if (text.length > maxLen) {
    if (hit) {
      const matchLen = hit.end - hit.start;
      const before = Math.max(28, Math.floor((maxLen - matchLen) * 0.35));
      winStart = Math.max(0, hit.start - before);
      winEnd = Math.min(text.length, winStart + maxLen);
      if (winEnd - winStart < maxLen) winStart = Math.max(0, winEnd - maxLen);
      if (winStart > 0) {
        const nextSpace = text.indexOf(" ", winStart);
        if (nextSpace > winStart && nextSpace < hit.start && nextSpace - winStart <= 18) winStart = nextSpace + 1;
      }
      if (winEnd < text.length) {
        const prevSpace = text.lastIndexOf(" ", winEnd);
        if (prevSpace > hit.end && winEnd - prevSpace <= 20) winEnd = prevSpace;
      }
    } else {
      winEnd = maxLen;
      const prevSpace = text.lastIndexOf(" ", winEnd);
      if (prevSpace > 40) winEnd = prevSpace;
    }
  }
  const prefix = winStart > 0 ? "…" : "";
  const suffix = winEnd < text.length ? "…" : "";
  const slice = text.slice(winStart, winEnd).trim();
  const inner = findMatchRange(slice, normalizedQuery);
  return { prefix, slice, suffix, inner };
}

function renderSnippet(snippet) {
  const node = sessionNode("span", "", "match-snippet");
  if (snippet.prefix) node.append(snippet.prefix);
  if (snippet.inner) {
    const { start, end } = snippet.inner;
    if (start > 0) node.append(snippet.slice.slice(0, start));
    node.append(sessionNode("mark", snippet.slice.slice(start, end), "match-hit"));
    if (end < snippet.slice.length) node.append(snippet.slice.slice(end));
  } else {
    node.append(snippet.slice);
  }
  if (snippet.suffix) node.append(snippet.suffix);
  return node;
}
const preview = el("preview"),
  viewer = el("viewer");
const stage = document.querySelector(".stage");

function statusOf(state) {
  const last = state?.attempts?.at(-1);
  if (last) return last.status === "solved" ? "Resuelto" : "Por reforzar";
  return state?.draft?.trim() ? "En curso" : "Pendiente";
}
function locationFor(course, topic, catalog = false) {
  const params = new URLSearchParams();
  if (catalog) params.set("vista", "indice");
  if (course) params.set("curso", course.id);
  if (topic) params.set("tema", topic.id);
  return "/" + (params.size ? "?" + params : "");
}

function appendIcon(parent, id = "arrow") {
  const ns = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(ns, "svg");
  const use = document.createElementNS(ns, "use");
  use.setAttribute("href", "#" + id);
  icon.setAttribute("aria-hidden", "true");
  icon.append(use);
  parent.append(icon);
}

function showStatus(node, state) {
  const label = statusOf(state);
  const icons = { Pendiente: "pending", "En curso": "draft", "Por reforzar": "retry", Resuelto: "solved" };
  node.replaceChildren();
  appendIcon(node, icons[label]);
  node.append(sessionNode("span", label));
}

// Cada campo conserva su origen y fragmentos limpios. No indexar soluciones,
// borradores, respuestas de intentos ni rutas locales del equipo.
function uniqueReadable(parts, textoPlano) {
  const seen = new Set();
  const items = [];
  for (const part of parts) {
    if (part == null || part === "") continue;
    const text = plainReadable(part, textoPlano);
    if (!text) continue;
    const key = clean(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    items.push({ search: key, display: text });
  }
  return items;
}

function extractConceptEntries(t, textoPlano) {
  const items = [];
  const seen = new Set();
  const add = (termRaw, displayRaw) => {
    const term = plainReadable(termRaw, textoPlano).replace(/:$/, "").trim();
    const key = clean(term);
    if (key.length < 3) return;
    const display = plainReadable(displayRaw, textoPlano) || term;
    const sig = key + "|" + clean(display).slice(0, 60);
    if (seen.has(sig)) return;
    seen.add(sig);
    items.push({ search: key, display });
  };
  for (const concept of [...(t.concepts || []), ...(t.theory?.concepts || [])]) {
    if (typeof concept === "string") add(concept, concept);
  }
  for (const step of t.theory?.steps || []) {
    const prose = [
      ...(Array.isArray(step.body) ? step.body : [step.body]),
      step.text,
      step.marginNote,
      ...(step.list?.items || []),
    ].filter((v) => typeof v === "string" && v);
    for (const raw of prose) {
      CONCEPT_MARK_RE.lastIndex = 0;
      let match;
      while ((match = CONCEPT_MARK_RE.exec(raw)) !== null) {
        add(match[1] || match[2], raw);
      }
    }
  }
  return items;
}

function sourceRefEntries(t, sourceLabels, textoPlano) {
  const rawRefs = [
    ...(Array.isArray(t.theory?.sourceRef) ? t.theory.sourceRef : []),
    ...(Array.isArray(t.sourceRef) ? t.sourceRef : []),
    ...(t.variants || []).flatMap((v) => (v?.sourceRef ? [v.sourceRef] : [])),
  ];
  const seen = new Set();
  const items = [];
  for (const ref of rawRefs) {
    if (!ref || typeof ref !== "object") continue;
    const label = plainReadable(ref.etiqueta || sourceLabels.get(ref.sourceId) || ref.sourceId || "", textoPlano);
    const range = plainReadable(ref.rango || "", textoPlano);
    const cite = plainReadable(ref.cita || "", textoPlano);
    const head = [label, range].filter(Boolean).join(" · ");
    const text = head && cite ? head + ": " + cite : head || cite;
    const key = clean(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    items.push({ search: key, display: text });
  }
  return items;
}

function diaryEntries(state, textoPlano) {
  const attempts = state?.attempts || [];
  if (!attempts.length) return { rules: [], errors: [] };
  const ordered = attempts
    .slice()
    .reverse()
    .sort((a, b) => {
      const aActive = a?.errorDetail?.status === "active" ? 0 : 1;
      const bActive = b?.errorDetail?.status === "active" ? 0 : 1;
      return aActive - bActive;
    });
  const rules = [];
  const errors = [];
  const seenRules = new Set();
  const seenErrors = new Set();
  for (const attempt of ordered) {
    const detail = attempt?.errorDetail;
    const causeKey = detail?.cause || attempt?.errorCause || "";
    const causeLabel = ERROR_CAUSE_LABELS[causeKey] || "";
    const failedStep = detail?.failedStep ? plainReadable(detail.failedStep, textoPlano) : "";
    const preventionRule = detail?.preventionRule ? plainReadable(detail.preventionRule, textoPlano) : "";
    if (preventionRule) {
      const key = clean(preventionRule);
      if (key && !seenRules.has(key)) {
        seenRules.add(key);
        const display = "Regla preventiva: " + preventionRule + (causeLabel ? " · " + causeLabel : "");
        rules.push({ search: key, display });
      }
    }
    if (failedStep) {
      const key = "step:" + clean(failedStep);
      if (!seenErrors.has(key)) {
        seenErrors.add(key);
        const display = "Paso: " + failedStep + (causeLabel ? " · " + causeLabel : "");
        errors.push({ search: clean(failedStep), display });
      }
    }
    if (causeLabel) {
      const key = "cause:" + clean(causeLabel);
      if (!seenErrors.has(key)) {
        seenErrors.add(key);
        const context = failedStep
          ? "Paso: " + failedStep
          : preventionRule
            ? "Regla: " + preventionRule
            : "Error registrado";
        errors.push({ search: clean(causeLabel), display: causeLabel + " · " + context });
      }
    }
  }
  return { rules, errors };
}

function indexCourse(c, textoPlano, progress) {
  const sheets = new Map();
  for (const r of c.resources) {
    for (const id of r.topicIds || []) {
      if (!sheets.has(id)) sheets.set(id, []);
      const section = r.sheet?.sections?.find((s) => s.topicId === id);
      const parts = [
        r.title,
        r.previewTitle,
        r.kindLabel,
        r.scopeLabel,
        r.previewKind,
        r.previewScope,
        r.label,
        ...(r.tags || []),
        r.sheet?.title,
        section?.title,
        section?.lead,
      ];
      const seen = new Set();
      const cleaned = [];
      for (const part of parts) {
        if (!part) continue;
        const text = plainReadable(part, textoPlano);
        const key = clean(text);
        if (key && !seen.has(key)) {
          seen.add(key);
          cleaned.push(text);
        }
      }
      if (cleaned.length) sheets.get(id).push(cleaned.join(" · "));
    }
  }
  const sourceLabels = new Map();
  for (const t of c.topics) {
    for (const ref of t.theory?.sourceRef || []) {
      if (ref?.sourceId && ref?.etiqueta) sourceLabels.set(ref.sourceId, ref.etiqueta);
    }
  }
  return c.topics.map((t) => {
    const theorySteps = t.theory?.steps || [];
    const stepParts = theorySteps.flatMap((s) => [
      s.title,
      ...(Array.isArray(s.body) ? s.body : [s.body]),
      s.text,
      s.marginNote,
      ...(s.list?.items || []),
      s.table?.caption,
      ...(s.table?.columns?.length ? [s.table.columns.join(" · ")] : []),
      ...(s.table?.rows ? s.table.rows.map((row) => row.join(" · ")) : []),
      ...(typeof s.example === "string" ? [s.example] : [s.example?.title, s.example?.prompt]),
      s.check,
      s.caption,
    ]);
    const sessionParts = (t.session?.blocks || []).flatMap((b) => {
      if (!b || typeof b !== "object") return [];
      return [
        b.title,
        ...(b.paragraphs || []),
        ...(b.list || []),
        b.body,
        b.caption,
        ...(b.columns?.length ? [b.columns.join(" · ")] : []),
        ...(b.rows ? b.rows.map((row) => row.join(" · ")) : []),
        b.question,
      ];
    });
    const fallbackGuide = !theorySteps.length && Array.isArray(t.guide) ? t.guide : [];
    const theoryErrors = Array.isArray(t.theory?.errors) ? t.theory.errors : [t.theory?.errors];
    const diary = diaryEntries(progress?.topics?.[t.id], textoPlano);
    const courseLabel = [c.code, c.name].filter(Boolean).join(" · ");
    const fields = [
      { name: "título", hideSnippet: true, items: uniqueReadable([t.title, short(t)], textoPlano) },
      { name: "objetivo", items: uniqueReadable([t.goal], textoPlano) },
      { name: "enunciado", items: uniqueReadable(t.prompt || [], textoPlano) },
      { name: "clave", items: uniqueReadable([t.keyFact], textoPlano) },
      { name: "concepto", items: extractConceptEntries(t, textoPlano) },
      { name: "teoría", items: uniqueReadable([...stepParts, ...sessionParts, ...fallbackGuide], textoPlano) },
      { name: "error frecuente", items: uniqueReadable(theoryErrors, textoPlano) },
      { name: "regla preventiva", items: diary.rules },
      { name: "diario de errores", items: diary.errors },
      { name: "referencia", items: sourceRefEntries(t, sourceLabels, textoPlano) },
      { name: "lámina", items: uniqueReadable(sheets.get(t.id) || [], textoPlano) },
      { name: "título del curso", items: uniqueReadable([courseLabel], textoPlano) },
    ].map((field) => ({
      ...field,
      joined: field.items.map((item) => item.search).join(" "),
    }));
    return { c, t, fields };
  });
}

function matchEntry(fields, q) {
  if (!q) return null;
  for (const field of fields) {
    const item = field.items.find((entry) => entry.search.includes(q));
    if (item) {
      return {
        origin: field.name,
        snippet: field.hideSnippet ? null : makeSnippet(item.display, q),
      };
    }
    if (field.joined.includes(q)) {
      return {
        origin: field.name,
        snippet: field.hideSnippet || !field.items.length ? null : makeSnippet(field.items[0].display, q),
      };
    }
  }
  return null;
}

function groupTopics(course, matches) {
  const definitions = new Map((course.units || []).map((u) => [u.number, u]));
  const units = new Map();
  for (const topic of course.topics) {
    if (matches && !matches.has(topic)) continue;
    const key = topic.unit ?? null;
    if (!units.has(key))
      units.set(key, {
        number: key,
        ...definitions.get(key),
        weeks: new Map(),
        topics: [],
      });
    const unit = units.get(key);
    unit.topics.push(topic);
    const week = topic.week ?? null;
    if (!unit.weeks.has(week)) unit.weeks.set(week, []);
    unit.weeks.get(week).push(topic);
  }
  return [...units.values()];
}

function showResource(visual, title, caption) {
  const box = el("resources");
  box.replaceChildren();
  if (!visual) return;
  const button = sessionNode("button");
  button.type = "button";
  button.setAttribute("aria-label", "Ampliar " + title);
  const plate = sessionNode("div", "", "plate");
  plate.append(visual, button);
  appendIcon(button, "expand");
  button.onclick = () => {
    el("caption").textContent = title;
    const original = visual.cloneNode(true);
    original.id = "original";
    el("original")?.remove();
    viewer.append(original);
    viewer.showModal();
    viewer.scrollTo(0, 0);
  };
  box.append(plate);
  if (caption) box.append(sessionNode("p", caption));
}
el("dismiss").onclick = () => viewer.close();

const vocabulario = {
  cuantitativo: { tipo: "Curso cuantitativo", avance: "resuelto", recursos: "Hojas de consulta" },
  casos_analisis: { tipo: "Análisis de casos", avance: "analizado", recursos: "Casos y lecturas" },
  lectura_escritura: { tipo: "Lectura y escritura", avance: "completado", recursos: "Lecturas y rúbricas" },
};
const palabras = c => vocabulario[c.archetype] || vocabulario.cuantitativo;
const tipos = {
  cheatsheet: "Hojas de consulta", guia: "Guías", caso: "Casos", lectura: "Lecturas",
  examen_pasado: "Exámenes pasados", rubrica: "Rúbricas", infografia: "Infografías",
};

function prepareTopic(c, t, state, catalog, figura, all) {
  const seq = pad(c.topics.indexOf(t) + 1);
  el("origin").textContent = catalog ? "Volver a Temas" : "Volver al curso";
  el("code").textContent = c.code;
  el("number").textContent = "Tema " + seq + " / " + pad(c.topics.length);
  el("name").textContent = t.title;
  showStatus(el("state"), state);
  el("points").textContent =
    palabras(c) === vocabulario.cuantitativo && t.points != null && t.points !== "" ? t.points + (Number(t.points) === 1 ? " punto" : " puntos") : "";
  el("goal").textContent = t.goal || t.title;
  const requirements = el("requirements").querySelector("p");
  requirements.replaceChildren();
  for (const id of [t.prerequisites || []].flat()) {
    const item = all.find(entry => entry.t.id === id);
    if (item) {
      const link = sessionNode("a", short(item.t));
      link.href = locationFor(item.c, item.t, catalog);
      requirements.append(link);
    } else if (!/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(id)) {
      requirements.append(sessionNode("span", id));
    }
  }
  el("requirements").hidden = !requirements.childElementCount;
  el("study").href = locationFor(c, t, catalog) + "&estudio=1";
  el("open-practice").href = blockUrl(c, t);
  const sheet = c.resources
    .filter((r) => (r.kind === "cheatsheet" || r.sheet) && r.topicIds?.includes(t.id))
    .sort((a, b) => a.topicIds.length - b.topicIds.length)[0];
  el("sheet").hidden = !sheet;
  if (sheet) el("sheet").href = sheetUrl(c, sheet);
  const last = state?.attempts?.at(-1);
  el("attempt").hidden = !last;
  if (last) {
    el("attempt").href = el("study").href + "&seccion=intentos";
    el("attempt").textContent =
      "Último intento · " +
      new Date(last.at).toLocaleDateString(idiomaUI.region(), { dateStyle: "medium", timeZone: zonaEstudio });
    appendIcon(el("attempt"));
  }

  // Compartir la figura de la hoja, sin crear otro juego de controles en la ficha.
  const photo = c.units?.find((unit) => unit.number === t.unit)?.openingPhoto;
  const spec = t.theory?.graph;
  const pie = t.theory?.steps?.find(s => s.graph)?.caption;
  const alt = t.theory?.diagramAlt || pie || spec?.caption;
  const graph = spec && figura(t.theory, alt, spec, true).querySelector(".grafica-viva svg");
  if (graph) {
    const container = sessionNode("span", "", "grafica");
    container.append(graph);
    showResource(container, short(t), alt);
    return;
  }
  const resource = [photo, { src: t.diagram || t.theory?.diagram, alt: t.theory?.diagramAlt }, sheet].find(
    (r) => r?.src && sessionResource(r.src, "image"),
  );
  if (resource) {
    const image = new Image();
    image.src = resource.src;
    image.alt = resource.alt || t.title;
    showResource(image, resource.title || short(t), resource.credit || resource.alt);
  } else {
    el("resources").replaceChildren(sessionNode("p", t.keyFact || t.prompt?.[0] || short(t), "key-fact"));
  }
}

openLibrary(async (courses, progress, portada) => {
  const initial = courses.find(
    (c) => c.id === routeParams.get("curso") || c.code === routeParams.get("curso"),
  );
  if (routeParams.get("vista") === "mapa" && initial?.overviewBoard) return openCourseMap(initial);
  if (routeParams.get("estudio") === "1") {
    const topic = initial?.topics.find((t) => t.id === routeParams.get("tema"));
    if (topic) return openStudy(initial, topic, progress, routeParams.get("vista") === "indice");
  }

  const [{ apertura, figura, textoPlano }, { courseViews }] = portada ? [{}, {}] : await Promise.all([
    import("/web/editorial/comun.js"), import("/web/opcion-c/vistas-curso.js"),
  ]);
  let showCourseView;
  // La búsqueda de texto completo solo se construye al entrar en Temas.
  const all = courses.flatMap(c => c.topics.map(t => ({ c, t })));
  let searchIndex;
  const resume = all.find(({ t }) => t.id === progress.lastTopic);
  const rows = el("rows");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const sculpture = document.querySelector(".sculpture");
  const count = (n, item) => n + " " + item + (n === 1 ? "" : "s");
  let view,
    solid,
    priorFocus,
    hovered,
    transition,
    goingBack = false;
  history.scrollRestoration = "manual";

  function markRow(row) {
    hovered?.classList.remove("lit");
    hovered = row;
    hovered?.classList.add("lit");
  }

  const smallScreen = matchMedia("(max-width: 760px)");
  const panel = el("course-panel");
  const listButton = el("show-list");
  const solidButton = el("show-solid");
  const quick = el("quick-search");
  const query = el("quick-query");
  let expanded = false;
  let explore = false;

  function syncHome() {
    if (view !== "home") return;
    const mobile = smallScreen.matches;
    const fallback = stage.classList.contains("list-only");
    const showList = mobile || fallback || expanded;
    listButton.hidden = mobile || fallback;
    listButton.textContent = expanded ? "Ocultar lista" : "Ver lista";
    listButton.setAttribute("aria-expanded", String(showList));
    panel.hidden = !showList;
    solidButton.hidden = !mobile || fallback;
    solidButton.textContent = explore ? "Ocultar vista 3D" : "Explorar en 3D";
    solidButton.setAttribute("aria-expanded", String(explore && !fallback));
    sculpture.hidden = fallback || (mobile && !explore);
    if (!sculpture.hidden) {
      solid ??= createSolid(el("object"), courses,
        i => rows.children[i]?.click(), i => markRow(rows.children[i]), reduce);
    } else solid?.stop();
  }
  new MutationObserver(syncHome).observe(stage, { attributes: true, attributeFilter: ["class"] });
  smallScreen.addEventListener("change", syncHome);
  listButton.onclick = () => {
    expanded = !expanded;
    syncHome();
    if (expanded) rows.firstElementChild?.focus();
  };
  solidButton.onclick = () => {
    explore = !explore;
    syncHome();
    if (explore) sculpture.scrollIntoView({ block: "nearest" });
  };

  function quickResults() {
    const key = clean(query.value);
    const results = el("quick-results");
    results.replaceChildren();
    const append = (label, href, context) => {
      const link = sessionNode("a", label);
      link.href = href;
      if (context) link.append(sessionNode("small", context));
      results.append(link);
    };
    for (const c of courses) {
      if (clean(c.name + " " + c.code).includes(key)) append(c.name, locationFor(c));
      if (!key) continue;
      for (const t of c.topics) {
        if (clean(t.title + " " + short(t)).includes(key))
          append(t.title, locationFor(c, t) + "&estudio=1", c.name);
      }
    }
    el("quick-status").textContent = results.childElementCount ? "" : "Sin coincidencias. Prueba otro nombre.";
  }
  el("quick-open").onclick = () => {
    query.value = "";
    quickResults();
    quick.showModal();
    query.focus();
  };
  query.oninput = quickResults;
  query.onkeydown = event => {
    if (event.key === "Enter") el("quick-results").firstElementChild?.click();
  };
  el("quick-close").onclick = () => quick.close();
  quick.onkeydown = event => {
    // Esc cierra también cuando el campo search tiene texto.
    if (event.key !== "Escape") return;
    event.preventDefault();
    quick.close();
  };
  quick.onclose = () => { if (view === "home") el("quick-open").focus(); };
  document.addEventListener("keydown", event => {
    if (view !== "home" || quick.open || event.defaultPrevented) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      el("quick-open").focus();
      el("quick-open").click();
    } else if (event.key === "Escape" && expanded && !listButton.hidden) {
      listButton.click();
      listButton.focus();
    }
  });

  function homeRows() {
    for (const [i, c] of courses.entries()) {
      const row = sessionNode("button", "", "row");
      const meta = sessionNode("span", c.code, "meta");
      const total = c.topics.length ? count(c.topics.length, "tema") : "Contenido pendiente";
      row.append(meta, sessionNode("strong", c.name), sessionNode("small", total));
      appendIcon(row);
      row.dataset.course = c.id;
      row.onfocus = () => solid?.highlight(i);
      row.onpointermove = (event) => {
        if (event.pointerType !== "touch" && !solid?.isDragging()) solid?.highlight(i);
      };
      row.onblur = row.onpointerleave = () => {
        if (!sculpture.hidden) solid?.highlight(Array.from(rows.children).indexOf(document.activeElement));
      };
      row.onclick = () => portada ? location.assign(locationFor(c)) : navigate(locationFor(c));
      rows.append(row);
    }
    syncHome();
    if (resume) {
      const detail = resumeAnchorSummary(resume.c, resume.t, progress);
      el("last").textContent = [resume.c.code, short(resume.t), detail].filter(Boolean).join(" · ");
      el("resume").href = locationFor(resume.c, resume.t) + "&estudio=1&retomar=1";
    }
  }

  function topicRow(c, t, catalog = false, match = null) {
    const row = sessionNode("button", "", "row");
    row.dataset.topic = t.id;
    const code = (catalog ? c.code + " " : "") + pad(c.topics.indexOf(t) + 1);
    row.append(sessionNode("span", code, "meta"), sessionNode("strong", t.title));
    if (match?.origin) row.append(sessionNode("small", "en " + match.origin, "match-origin"));
    const status = sessionNode("span", "", "status");
    showStatus(status, progress.topics[t.id]);
    row.append(status);
    appendIcon(row);
    if (match?.snippet) {
      row.append(renderSnippet(match.snippet));
    } else if (!catalog) {
      const rawPreview = plainReadable(t.goal || t.keyFact || "", textoPlano);
      const previewText = rawPreview && clean(rawPreview) !== clean(t.title)
        ? (rawPreview.length > 135 ? rawPreview.slice(0, rawPreview.lastIndexOf(" ", 132) > 60 ? rawPreview.lastIndexOf(" ", 132) : 132).trim() + "…" : rawPreview)
        : "";
      const tags = [];
      if (t.theory?.graph) tags.push("Gráfica viva");
      const hasSheet = c.resources.some(r => (r.kind === "cheatsheet" || r.sheet) && r.topicIds?.includes(t.id));
      if (hasSheet) tags.push("Hoja A4");
      if (previewText || tags.length) {
        const prev = sessionNode("span", "", "topic-preview");
        if (previewText) prev.append(sessionNode("span", previewText, "topic-preview-text"));
        for (const tag of tags) prev.append(sessionNode("span", tag, "topic-badge"));
        row.append(prev);
      }
    }
    row.onclick = () => navigate(locationFor(c, t, catalog));
    return row;
  }

  function filterRows() {
    const q = clean(el("search").value);
    const state = el("state-filter").value;
    const course = el("course-filter").value;
    const matches = new Map();
    searchIndex ??= courses.flatMap(c => indexCourse(c, textoPlano, progress));
    for (const { c, t, fields } of searchIndex) {
      if (course && course !== c.id) continue;
      if (state && state !== statusOf(progress.topics[t.id])) continue;
      const found = q ? matchEntry(fields, q) : null;
      if (q && !found) continue;
      matches.set(t, found);
    }
    rows.replaceChildren();
    // Mantener el acceso directo por Tab en búsquedas cortas. En listas largas,
    // compartir la jerarquía del curso sin volver a cargar fotos ni accesos.
    if (matches.size > 20) {
      for (const c of courses) appendUnits(c, matches);
    } else {
      for (const { c, t } of all) if (matches.has(t)) rows.append(topicRow(c, t, true, matches.get(t)));
    }
    el("count").textContent = count(matches.size, "resultado") + " de " + all.length;
    el("empty").hidden = matches.size > 0;
  }
  for (const c of courses) el("course-filter").add(new Option(c.code, c.id));
  const filters = ["course-filter", "search", "state-filter"].map(el);
  for (const field of filters)
    field.oninput = () => {
      const values = Object.fromEntries(filters.map((e) => [e.id, e.value]));
      history.replaceState({ ...history.state, values }, "");
      filterRows();
    };

  const solvedCount = topics => topics.filter(t => statusOf(progress.topics[t.id]) === "Resuelto").length;
  const lastInCourse = c => c.topics.find(t => t.id === progress.lastByCollection?.[c.id])
    || c.topics.find(t => t.id === progress.lastTopic);

  function showResources(c) {
    const list = el("sheet-list");
    const kinds = new Set(c.resources.map(r => r.kind || "cheatsheet"));
    el("sheets").hidden = !kinds.size;
    el("sheets").textContent = kinds.size === 1 && kinds.has("cheatsheet") ? palabras(c).recursos : "Recursos";
    for (const kind of kinds) {
      list.append(sessionNode("h2", tipos[kind] || "Recursos"));
      for (const r of c.resources.filter(item => (item.kind || "cheatsheet") === kind)) {
        const topic = c.topics.find(t => r.topicIds?.includes(t.id));
        const href = r.sheet || kind === "cheatsheet" ? sheetUrl(c,r)
          : /^\/(recursos|web)\//.test(r.src) ? r.src : topic && locationFor(c,topic);
        const link = sessionNode(href ? "a" : "p", r.previewTitle || r.title);
        if (href) {
          link.href = href;
          appendIcon(link);
        }
        list.append(link);
      }
    }
  }

  function showLabs(c) {
    const items = c.labs || [];
    const button = el("labs");
    const list = el("labs-list");
    button.hidden = !items.length;
    if (!items.length) return;
    list.append(sessionNode("h2", "Laboratorios interactivos"));
    for (const { title: label, src: href } of items) {
      const link = sessionNode("a", label);
      link.href = href;
      appendIcon(link);
      list.append(link);
    }
  }

  let courseListeners;
  function courseRows(c) {
    courseListeners = new AbortController();
    el("course-links").hidden = !c.topics.length;
    if (!c.topics.length) {
      const books = sessionNode("a", "Explorar libros");
      books.href = "/web/libros/";
      const note = c.description || "Sílabo del ciclo pendiente.";
      el("empty").replaceChildren(sessionNode("h2", palabras(c).tipo),
        sessionNode("p", /sílabo/i.test(note) ? note : note + " Sílabo pendiente."), books);
      return;
    }
    el("overview").hidden = !c.overviewBoard;
    if (c.overviewBoard) el("overview").href = locationFor(c) + "&vista=mapa";
    el("outline").hidden = false;
    el("tools").href = appUrl(c, "herramientas");
    for (const key of ["study-paths", "outline", "sheets", "labs"]) {
      const button = el(key);
      const panel = el(button.getAttribute("aria-controls"));
      panel.hidden = true;
      panel.replaceChildren();
      button.setAttribute("aria-expanded", "false");
      button.onclick = () => {
        panel.hidden = !panel.hidden;
        button.setAttribute("aria-expanded", String(!panel.hidden));
      };
    }
    const groups = groupTopics(c);
    const active = activeWeekTarget(c, groups);
    const target = lastInCourse(c) || c.topics.find(t => t.unit === active.unit && t.week === active.week) || c.topics[0];
    const detail = resumeAnchorSummary(c, target, progress);
    el("course-context").hidden = false;
    el("course-resume").title = [short(target), detail].filter(Boolean).join(" · ");
    el("course-progress").textContent = solvedCount(c.topics) + " / " + c.topics.length + " " + palabras(c).avance + "s";
    const today = new Date().toLocaleDateString("sv-SE", {timeZone:zonaEstudio});
    const milestone = (c.milestones || []).filter(m => m.date ? m.date >= today : (m.week ?? Infinity) >= active.week)
      .sort((a,b) => (a.date || "9999").localeCompare(b.date || "9999") || a.week - b.week)[0];
    el("milestone").hidden = !milestone;
    if (milestone) el("milestone").textContent = [milestone.title, milestone.date].filter(Boolean).join(" · ");
    el("current-week").hidden = active.week == null;
    el("current-week").textContent = "Ir a Semana " + active.week;
    showResources(c);
    showLabs(c);
    appendUnits(c);
    const toggleAllBtn = el("toggle-all-course");
    const syncToggleAll = () => {
      const detailsList = [...rows.querySelectorAll("details.unit:not([hidden]), details.week:not([hidden])")];
      const hasDetails = detailsList.length > 0;
      toggleAllBtn.hidden = !hasDetails;
      if (!hasDetails) return;
      const allOpen = detailsList.every((d) => d.open);
      toggleAllBtn.setAttribute("aria-pressed", String(allOpen));
      toggleAllBtn.textContent = allOpen ? "Contraer todo" : "Desplegar todo";
    };
    toggleAllBtn.onclick = () => {
      const detailsList = [...rows.querySelectorAll("details.unit:not([hidden]), details.week:not([hidden])")];
      const openAll = !detailsList.every((d) => d.open);
      for (const d of detailsList) {
        d.open = openAll;
      }
      syncToggleAll();
    };
    rows.addEventListener("toggle", syncToggleAll, { capture: true, signal: courseListeners.signal });
    syncToggleAll();
    const filters = el("quick-filter");
    filters.hidden = c.topics.length < 12;
    const buttons = [...filters.children];
    const apply = state => {
      buttons.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.state === state)));
      for (const row of rows.querySelectorAll(".row"))
        row.hidden = !!state && statusOf(progress.topics[row.dataset.topic]) !== state;
      for (const group of rows.querySelectorAll(".week,.unit")) {
        group.hidden = !group.querySelector(".row:not([hidden])");
        if (group.tagName === "DETAILS") group.open = state ? !group.hidden : group.dataset.active === "true";
      }
      syncToggleAll();
      el("empty").hidden = !!rows.querySelector(".row:not([hidden])");
      el("empty").textContent = "No hay temas en este estado. Elige Todos para volver al programa.";
    };
    for (const b of buttons) {
      b.setAttribute("aria-pressed", String(!b.dataset.state));
      b.onclick = () => apply(b.dataset.state);
    }
    showCourseView = courseViews(c, groups, active, progress, navigate, target);
  }

  function activeWeekTarget(c, groups) {
    if (c.currentWeek != null) {
      let fallback = null;
      for (const unit of groups) {
        for (const week of unit.weeks.keys()) {
          if (week !== c.currentWeek) continue;
          if (c.currentUnit == null || unit.number === c.currentUnit)
            return { unit: unit.number, week };
          fallback ??= { unit: unit.number, week };
        }
      }
      if (fallback) return fallback;
    }
    const last = lastInCourse(c);
    if (last) {
      const lu = last.unit ?? null;
      const lw = last.week ?? null;
      for (const unit of groups) {
        if (unit.number === lu && unit.weeks.has(lw)) return { unit: lu, week: lw };
      }
    }
    for (const unit of groups) {
      for (const week of unit.weeks.keys()) {
        if (week != null || unit.number != null) return { unit: unit.number, week };
      }
    }
    return { unit: null, week: null };
  }

  function appendUnits(c, matches) {
    const catalog = !!matches;
    const groups = groupTopics(c, matches);
    const active = catalog ? null : activeWeekTarget(c, groups);
    for (const [unitIdx, unit] of groups.entries()) {
      const section = sessionNode("details", "", "unit");
      section.dataset.unitTone = String((unitIdx % 4) + 1);
      section.open = catalog || unit.number === active.unit;
      section.dataset.active = section.open;
      const head = sessionNode("summary");
      const solved = solvedCount(unit.topics);
      const total = unit.topics.length;
      const label = unit.number == null ? "Temas del curso" : "Unidad " + unit.number;
      const title = sessionNode("h2", unit.title || label);
      const prefix = [catalog && c.code, unit.title && label].filter(Boolean).join(" · ");
      if (prefix) title.prepend(sessionNode("span", prefix, "unit-code"));
      if (!catalog) {
        const previewRaw = unit.summary || unit.topics.slice(0, 3).map(short).join(" · ");
        const weekCount = [...unit.weeks.keys()].filter(w => w != null).length;
        const unitMeta = weekCount ? `${weekCount} sem. · ` : "";
        if (previewRaw) {
          title.append(sessionNode("span", unitMeta + previewRaw, "unit-preview"));
        }
      }
      const detail = catalog
        ? count(total, "resultado")
        : solved + " de " + total + " " + palabras(c).avance + (total === 1 ? "" : "s");
      head.append(title, sessionNode("span", detail, "progress"));
      section.append(head);
      const index = sessionNode("div");
      if (!catalog) {
        index.append(sessionNode("h2", label));
        el("outline-list").append(index);
        const load = () => {
          if (!section.open) return;
          head.after(apertura(unit.openingPhoto));
          section.removeEventListener("toggle", load);
        };
        section.addEventListener("toggle", load);
        load();
      }
      for (const [week, topics] of unit.weeks) {
        const hasWeek = week != null || unit.number != null;
        const name = week != null ? "Semana " + week : "Repaso de la unidad";
        const group = sessionNode(hasWeek ? "details" : "div", "", "week");
        const meta = c.weekMeta?.find(m => m.unit === unit.number && m.number === week);
        const subtitle = meta?.title || topics.map(short).join(" · ");
        if (hasWeek) {
          const summary = sessionNode("summary");
          const heading = sessionNode("h3", name);
          if (!catalog) {
            appendIcon(heading, "semana");
            heading.append(sessionNode("span", subtitle, "week-title"));
            const milestone = c.milestones?.find(m => m.id === meta?.milestoneId);
            const resources = c.resources.filter(r => meta?.resourceIds?.includes(r.id)
              || (week != null && r.week === week && r.unit === unit.number));
            const signal = milestone?.title || (resources.length && (resources[0].kind === "cheatsheet"
              ? "Hoja A4" : tipos[resources[0].kind]));
            if (signal) heading.append(sessionNode("small", signal));
          }
          const progressText = catalog ? count(topics.length, "tema") : solvedCount(topics) + "/" + topics.length;
          summary.append(heading, sessionNode("span", progressText, "week-count"));
          group.open = catalog || (section.open && week === active.week);
          group.dataset.active = group.open;
          group.append(summary);
        }
        if (!catalog) {
          const destination = sessionNode("button", (week == null ? "" : "S" + week + " · ") + (meta?.title || short(topics[0])));
          destination.onclick = () => {
            if (group.hidden) el("quick-filter").firstElementChild.click();
            section.open = true;
            if (hasWeek) group.open = true;
            const target = hasWeek ? group.firstChild : head;
            target.focus();
            target.scrollIntoView({ block: "start" });
          };
          index.append(destination);
          if (group.open) el("current-week").onclick = destination.onclick;
        }
        for (const topic of topics) group.append(topicRow(c, topic, catalog, matches?.get(topic)));
        section.append(group);
      }
      rows.append(section);
    }
  }

  function render() {
    const params = new URLSearchParams(location.search);
    const catalog = params.get("vista") === "indice";
    const c = courses.find((item) => item.id === params.get("curso") || item.code === params.get("curso"));
    const t = c?.topics.find((item) => item.id === params.get("tema"));
    const next = catalog ? "catalog" : c?.id || "home";
    const home = next === "home";
    if (viewer.open) viewer.close();
    if (preview.open) preview.close();
    if (view !== next) {
      courseListeners?.abort();
      showCourseView = null;
      el("course-views").hidden = true;
      el("course-guide").hidden = true;
      el("course-content").hidden = true;
      el("course-content").replaceChildren();
      el("labs-list").hidden = true;
      rows.hidden = false;
      const previous = view;
      view = next;
      markRow(null);
      sculpture.hidden = true;
      panel.hidden = false;
      solidButton.hidden = true;
      el("home-actions").hidden = !home;
      if (quick.open) quick.close();
      solid?.stop();
      el("course-context").hidden = true;
      el("quick-filter").hidden = true;
      rows.replaceChildren();
      stage.classList.toggle("home", home);
      stage.classList.toggle("course", !!c && !catalog);
      stage.classList.toggle("catalog", catalog);
      el("back").hidden = home;
      el("resume").hidden = !home || !resume;
      el("course-links").hidden = catalog || home;
      el("outline-list").hidden = true;
      el("sheet-list").hidden = true;
      el("catalog-filters").hidden = !catalog;
      el("all").hidden = catalog;
      el("titulo").textContent = catalog ? "Temas" : c?.name || "Mis cursos";
      el("count").textContent =
        c && !catalog
          ? count(c.topics.length, "tema")
          : "";
      el("empty").textContent =
        c && !catalog
          ? c.description || "Todavía no hay temas."
          : "No hay coincidencias. Cambia la búsqueda o quita los filtros.";
      if (catalog) {
        for (const field of filters) field.value = history.state?.values?.[field.id] || "";
        filterRows();
      } else if (c) courseRows(c);
      else homeRows();
      el("empty").hidden = !!rows.childElementCount;
      el("practice").href = c && !catalog ? appUrl(c, "ejercicio") : "/web/index.html#ejercicio";
      el("progress").href = c && !catalog ? appUrl(c, "progreso") : "/web/index.html#progreso";
      el(catalog ? "home" : "topics").removeAttribute("aria-current");
      el(catalog ? "topics" : "home").setAttribute("aria-current", "page");
      if (previous) {
        window.scrollTo(0, 0);
        const row = home && Array.from(rows.children).find((r) => r.dataset.course === previous);
        ((row && !panel.hidden && row) || el("titulo")).focus({ preventScroll: !row });
      }
    }
    showCourseView?.(params);
    if (t) {
      priorFocus = [...rows.querySelectorAll(".row")].find((row) => row.dataset.topic === t.id);
      if (priorFocus?.hidden && !catalog) el("quick-filter").firstElementChild.click();
      for (const group of [priorFocus?.closest(".unit"), priorFocus?.closest("details.week")])
        if (group) group.open = true;
      prepareTopic(c, t, progress.topics[t.id], catalog, figura, all);
      preview.showModal();
      el("name").focus({ preventScroll: true });
      preview.scrollTop = 0;
    } else if (priorFocus?.isConnected) {
      priorFocus.focus({ preventScroll: true });
      priorFocus.scrollIntoView({ block: "nearest" });
      priorFocus = null;
    }
    document.title = (t ? short(t) : el("titulo").textContent) + " · Biblioteca de repasos";
  }

  let lastViewChange = -Infinity;
  const REPEAT_VIEW_MS = 700;
  function changeView() {
    const now = performance.now();
    const repeating = now - lastViewChange < REPEAT_VIEW_MS;
    lastViewChange = now;
    transition?.skipTransition();
    transition = null;
    const ms = reduce.matches || repeating || !document.startViewTransition ? 0 : 140;
    document.documentElement.style.setProperty("--ritmo-vista", ms + "ms");
    document.documentElement.dataset.viewTransitionMs = String(ms);
    if (!ms) {
      render();
      return;
    }
    const current = document.startViewTransition(render);
    transition = current;
    current.ready.catch(() => {});
    current.finished.finally(() => {
      if (transition === current) transition = null;
    });
  }
  reduce.addEventListener("change", () => {
    transition?.skipTransition();
    transition = null;
    if (reduce.matches) {
      document.documentElement.style.setProperty("--ritmo-vista", "0ms");
      document.documentElement.dataset.viewTransitionMs = "0";
    }
  });
  function navigate(href) {
    history.pushState({ fromLibrary: true, values: history.state?.values }, "", href);
    changeView();
  }
  function back() {
    if (goingBack) return;
    if (history.state?.fromLibrary) {
      goingBack = true;
      history.back();
    } else {
      const params = new URLSearchParams(location.search);
      const course = courses.find((c) => c.id === view);
      history.replaceState(
        history.state,
        "",
        locationFor(params.has("tema") ? course : null, null, params.has("tema") && view === "catalog"),
      );
      changeView();
    }
  }
  el("return").onclick = preview.oncancel = (event) => {
    event.preventDefault();
    back();
  };
  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.repeat || event.key !== "Escape" || viewer.open || preview.open)
      return;
    if (view !== "home" && view !== "catalog") back();
  });
  window.addEventListener("popstate", () => {
    goingBack = false;
    changeView();
  });
  render();
}, routeParams);
