"""Convertir una nota y una ficha editorial JSON. La salida siempre es nueva."""
import argparse
import json
from pathlib import Path
import re

LINK = re.compile(r"(!?)\[\[([^\]\n]+)\]\]")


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
        destino, _, alias = m[2].partition("|")
        if destino.startswith(("t:", "r#")):
            return m[0]
        if m[1]:
            avisos.append("Incrustación pendiente de revisión")
            return m[0]
        if destino not in ficha.get("enlaces", {}):
            avisos.append("Enlace sin resolver: " + destino)
            return m[0]
        return alias or ficha["enlaces"][destino]

    for i, linea in enumerate(nota.lstrip("\ufeff").splitlines()):
        if i == 0 and linea == "---":
            avisos.append("Propiedades omitidas")
            propiedades = True
            continue
        if propiedades:
            if linea in ("---", "..."):
                propiedades = False
            continue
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


def importar(nota, ficha, salida):
    datos = json.loads(ficha.read_text(encoding="utf-8-sig"))
    texto, avisos, pendientes = convertir(nota.read_text(encoding="utf-8-sig"), datos)
    salida.mkdir(parents=True, exist_ok=False)
    nombre = "borrador.md" if pendientes else "tema.md"
    (salida/nombre).write_text(texto, encoding="utf-8")
    (salida/"fuentes.json").write_text(json.dumps(datos.get("sources", {}), ensure_ascii=False, indent=2),
                                        encoding="utf-8")
    return {"archivo":nombre, "avisos":avisos, "pendientes":pendientes}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    for nombre in ("nota", "ficha", "salida"):
        cli.add_argument(nombre, type=Path)
    print(json.dumps(importar(**vars(cli.parse_args())), ensure_ascii=False, indent=2))
