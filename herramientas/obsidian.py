"""Convertir una nota y una ficha editorial JSON. La salida siempre es nueva."""
import argparse
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory

LINK = re.compile(r"(!?)\[\[([^\]\n]+)\]\]")
PROPIEDADES_OMITIDAS = "Propiedades omitidas"
MAX_NOTE_BYTES = 5 * 1024 * 1024
MAX_RESOURCE_BYTES = 10 * 1024 * 1024
ACTIVE_CONTENT_RE = re.compile(r"<\s*script\b|javascript\s*:|on[a-z]+\s*=", re.I)


def _parse_frontmatter_seguro(lineas: list[str]) -> tuple[dict, int, list[str]]:
    """Lee un subconjunto seguro de frontmatter YAML (title, id, tags) sin eval ni PyYAML."""
    if not lineas or lineas[0] != "---":
        return {}, 0, []
    fin = None
    for idx in range(1, len(lineas)):
        if lineas[idx] in ("---", "..."):
            fin = idx
            break
    if fin is None:
        return {}, 0, ["cerrar bloque"]
    extraidos: dict = {}
    lista_actual: str | None = None
    for raw in lineas[1:fin]:
        linea = raw.strip()
        if not linea or linea.startswith("#"):
            continue
        if lista_actual and linea.startswith("- "):
            extraidos.setdefault(lista_actual, []).append(linea[2:].strip().strip('"\''))
            continue
        lista_actual = None
        if ":" not in raw:
            continue
        clave, _, valor = raw.partition(":")
        clave = clave.strip().lower()
        valor = valor.strip()
        if clave == "tags":
            if not valor:
                extraidos["tags"] = []
                lista_actual = "tags"
            elif valor.startswith("[") and valor.endswith("]"):
                extraidos["tags"] = [v.strip().strip('"\'') for v in valor[1:-1].split(",") if v.strip()]
            else:
                extraidos["tags"] = [v.strip().strip('"\'') for v in valor.split(",") if v.strip()]
        elif clave in ("title", "id") and valor:
            extraidos[clave] = valor.strip('"\'')
    return extraidos, fin + 1, []


def validar_recurso_local(raiz: Path, rel: str) -> Path:
    """Impide escapes de directorio, enlaces simbólicos, tamaños excesivos y contenido activo."""
    if not isinstance(rel, str) or not rel.strip():
        raise ValueError("Ruta de recurso vacía.")
    if "\\" in rel or rel.startswith("/") or ".." in Path(rel).parts:
        raise ValueError("Ruta de recurso insegura.")
    base = raiz.resolve()
    destino = (base / rel).resolve()
    if not destino.is_relative_to(base):
        raise ValueError("El recurso sale de la carpeta permitida.")
    candidato = base / rel
    if candidato.is_symlink() or any(p.is_symlink() for p in candidato.parents if p != base.parent):
        raise ValueError("No se admiten enlaces simbólicos en recursos.")
    if not destino.is_file():
        raise ValueError("Recurso local no encontrado.")
    if destino.stat().st_size > MAX_RESOURCE_BYTES:
        raise ValueError("El recurso supera el límite de 10 MiB.")
    if destino.suffix.lower() in (".svg", ".html", ".htm", ".xml"):
        contenido = destino.read_text(encoding="utf-8", errors="ignore")
        if ACTIVE_CONTENT_RE.search(contenido):
            raise ValueError("El recurso contiene contenido activo no permitido.")
    return destino


def convertir(nota, ficha):
    avisos = []
    pendientes = []
    meta = dict(ficha.get("meta", {}))
    secciones = {"teoria": [], "practica": []}
    destino = secciones["teoria"]
    cerca = ""
    propiedades = False
    enunciado = False

    def enlace(m):
        crudo, _, alias = m[2].partition("|")
        if crudo.startswith(("t:", "r#")):
            return m[0]
        if m[1]:
            avisos.append("Incrustación pendiente de revisión")
            return m[0]
        enlaces = ficha.get("enlaces", {})
        if crudo in enlaces:
            return alias or enlaces[crudo]
        base, sep, fragmento = crudo.partition("#")
        if sep and base in enlaces:
            if fragmento.startswith("^"):
                return alias or f"{enlaces[base]} (bloque {fragmento[1:]})"
            return alias or f"{enlaces[base]} ({fragmento})"
        if sep and not base and fragmento:
            if fragmento.startswith("^"):
                return alias or f"bloque {fragmento[1:]}"
            return alias or fragmento
        avisos.append("Enlace sin resolver: " + crudo)
        return m[0]

    lineas_nota = nota.lstrip("\ufeff").splitlines()
    frontmatter, inicio_cuerpo, err_fm = _parse_frontmatter_seguro(lineas_nota)
    if inicio_cuerpo:
        avisos.append(PROPIEDADES_OMITIDAS)
        if frontmatter.get("tags"):
            meta.setdefault("tags", frontmatter["tags"])
        if frontmatter.get("title") and not meta.get("title"):
            meta["title"] = frontmatter["title"]
        if frontmatter.get("id") and not meta.get("id"):
            meta["id"] = frontmatter["id"]
    elif err_fm:
        pendientes.extend(err_fm)
        inicio_cuerpo = len(lineas_nota)

    for linea in lineas_nota[inicio_cuerpo:]:
        marca = re.match(r"^\s*(`{3,}|~{3,})", linea)
        if cerca or marca:
            if not cerca:
                cerca = marca[1]
            elif linea.strip() == cerca:
                cerca = ""
            destino.append(linea)
            continue
        if linea.startswith("# ") and not meta.get("title"):
            meta["title"] = linea[2:].strip()
            continue
        if linea in ("## Enunciado", "## Consigna"):
            destino = secciones["practica"]
            linea = "## Enunciado"
        elif destino is secciones["practica"] and linea.startswith("## "):
            enunciado = False
        elif destino is secciones["practica"] and linea.strip() and enunciado:
            secciones["consigna"] = True
        if linea == "## Enunciado":
            enunciado = True
        destino.append(LINK.sub(enlace, linea))
    if cerca or propiedades:
        pendientes.append("cerrar bloque")
    meta.setdefault("shortTitle", meta.get("title", ""))
    for campo in ("title", "id", "unit", "week", "points", "goal", "keyFact", "sourceRef"):
        if not meta.get(campo):
            pendientes.append(campo)
    for ref in meta.get("sourceRef", []):
        if not ref.get("rango") or not ref.get("cita") or ref.get("sourceId") not in ficha.get("sources", {}):
            pendientes.append("completar referencia y fuente")
    if not secciones.get("consigna"):
        pendientes.append("consigna")
    teoria = "\n".join(secciones["teoria"]).strip()
    if not teoria:
        pendientes.append("teoría")
    elif not teoria.startswith("## "):
        teoria = "## " + meta.get("title", "") + "\n\n" + teoria
    texto = "```json meta\n" + json.dumps(meta, ensure_ascii=False, indent=2) + "\n```\n\n"
    texto += "# Teoría\n\n" + teoria + "\n\n# Práctica\n\n" + "\n".join(secciones["practica"]) + "\n"
    return texto, avisos, pendientes


def leer(nota, ficha):
    for ruta in (nota, ficha):
        if ruta.is_symlink() or any(p.is_symlink() for p in ruta.parents):
            raise ValueError("No se admiten enlaces simbólicos en la importación.")
        if ruta.stat().st_size > MAX_NOTE_BYTES:
            raise ValueError("El archivo supera el límite de seguridad de 5 MiB.")
    datos = json.loads(ficha.read_text(encoding="utf-8-sig"))
    if not isinstance(datos, dict) or not all(isinstance(datos.get(k, {}), dict)
                                              for k in ("meta", "sources", "enlaces")):
        raise ValueError("La ficha debe ser un objeto JSON con meta, sources y enlaces como objetos.")
    recursos_decl = datos.get("recursos", [])
    if recursos_decl:
        if not isinstance(recursos_decl, list):
            raise ValueError("recursos debe ser una lista de rutas relativas.")
        for rel in recursos_decl:
            validar_recurso_local(nota.parent, rel)
    referencias = datos.get("meta", {}).get("sourceRef", [])
    if not isinstance(referencias, list) or not all(isinstance(r, dict) for r in referencias):
        raise ValueError("meta.sourceRef debe ser una lista de referencias.")
    texto, avisos, pendientes = convertir(nota.read_text(encoding="utf-8-sig"), datos)
    return datos, texto, avisos, pendientes


def previsualizar_nota(nota: Path, ficha: Path) -> dict:
    """Vista previa sin escritura para notas Markdown de Obsidian."""
    datos, texto, avisos, pendientes = leer(nota, ficha)
    return {
        "archivo_previsto": "borrador.md" if pendientes else "tema.md",
        "avisos": avisos,
        "pendientes": pendientes,
        "fuentes": sorted(datos.get("sources", {}).keys()),
        "recursos_validados": list(datos.get("recursos", [])),
        "longitud_salida": len(texto),
        "muestra": texto.splitlines()[:20],
    }


def importar(nota, ficha, salida):
    datos, texto, avisos, pendientes = leer(nota, ficha)
    salida.mkdir(parents=True, exist_ok=False)
    nombre = "borrador.md" if pendientes else "tema.md"
    (salida/nombre).write_text(texto, encoding="utf-8")
    (salida/"fuentes.json").write_text(json.dumps(datos.get("sources", {}), ensure_ascii=False, indent=2),
                                        encoding="utf-8")
    return {"archivo":nombre, "avisos":avisos, "pendientes":pendientes}


def previsualizar(nota):
    """Compilar una sola nota, sin instalarla ni asignarle una licencia."""
    from herramientas import paquetes

    if nota.suffix.lower() != ".md" or not nota.is_file():
        raise ValueError("Selecciona un archivo Markdown .md existente.")
    ficha = nota.with_suffix(".json")
    if not ficha.is_file():
        raise ValueError("Falta la ficha .json junto a la nota, con el mismo nombre.")
    datos, texto, avisos, pendientes = leer(nota, ficha)
    if pendientes:
        raise ValueError("Borrador incompleto. Revisa " + ", ".join(pendientes) + ".")
    if any(aviso != PROPIEDADES_OMITIDAS for aviso in avisos):
        raise ValueError("Revisa los enlaces de la ficha y sustituye las incrustaciones por texto.")
    curso = dict(schemaVersion=2, collectionId="vista-previa", course="NOTA",
                 title="Vista previa", description="Nota temporal",
                 units=[dict(number=datos["meta"]["unit"], title="Nota")],
                 weeks=["tema.md"], sources=datos["sources"])
    paquete = dict(version=1, origen="temporal", licencia="Sin declarar", recursos=[], dependencias={})
    with TemporaryDirectory() as tmp:
        raiz = Path(tmp).resolve()
        origen = raiz / "nota"
        origen.mkdir()
        (origen / "tema.md").write_text(texto, encoding="utf-8")
        for nombre, objeto in (("curso.json", curso), ("paquete.json", paquete)):
            (origen / nombre).write_text(json.dumps(objeto), encoding="utf-8")
        resultado, _ = paquetes.preparar(origen, raiz, {"collections": []})
    return resultado, avisos


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("nota", type=Path)
    cli.add_argument("ficha", type=Path)
    cli.add_argument("salida", type=Path, nargs="?")
    cli.add_argument("--previsualizar", action="store_true",
                     help="Devolver vista previa JSON sin escribir archivos.")
    args = cli.parse_args()
    try:
        if args.previsualizar:
            print(json.dumps(previsualizar_nota(args.nota, args.ficha), ensure_ascii=False, indent=2))
        else:
            if args.salida is None:
                cli.error("Indica la carpeta de salida o usa --previsualizar.")
            print(json.dumps(importar(args.nota, args.ficha, args.salida), ensure_ascii=False, indent=2))
    except (ValueError, OSError) as error:
        cli.error(str(error))
