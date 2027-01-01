"""Convertir una nota y una ficha editorial JSON. La salida siempre es nueva."""
import argparse
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory

LINK = re.compile(r"(!?)\[\[([^\]\n]+)\]\]")
PROPIEDADES_OMITIDAS = "Propiedades omitidas"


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
            avisos.append(PROPIEDADES_OMITIDAS)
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


def leer(nota, ficha):
    datos = json.loads(ficha.read_text(encoding="utf-8-sig"))
    if not isinstance(datos, dict) or not all(isinstance(datos.get(k, {}), dict)
                                              for k in ("meta", "sources", "enlaces")):
        raise ValueError("La ficha debe ser un objeto JSON con meta, sources y enlaces como objetos.")
    referencias = datos.get("meta", {}).get("sourceRef", [])
    if not isinstance(referencias, list) or not all(isinstance(r, dict) for r in referencias):
        raise ValueError("meta.sourceRef debe ser una lista de referencias.")
    texto, avisos, pendientes = convertir(nota.read_text(encoding="utf-8-sig"), datos)
    return datos, texto, avisos, pendientes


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
    for nombre in ("nota", "ficha", "salida"):
        cli.add_argument(nombre, type=Path)
    print(json.dumps(importar(**vars(cli.parse_args())), ensure_ascii=False, indent=2))
