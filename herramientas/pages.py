"""Preparar únicamente los recursos públicos para una base de GitHub Pages."""
import re
import argparse
import json
from pathlib import Path
import shutil

# Rutas literales en entradas, módulos, CSS y campos de datos de la demo.
# No reescribir divisiones, separadores de arrays, rutas API ni URLs externas.
RUTAS = re.compile(r"""(?P<abre>["'`(])/(?=web/|recursos/|pizarras/|\?|#)""")
INICIO = re.compile(r"""(?P<abre>href=["']|return "|= "|assign\("|replace\(")/(?=["'])""")


def validar_base(base):
    if not re.fullmatch(r"/(?:[a-zA-Z0-9_-]+/)*", base):
        raise ValueError("La base debe ser una ruta de directorio del mismo sitio.")
    return base


def prefijar(texto, base):
    validar_base(base)
    if base == "/":
        return texto
    def reemplazar(m):
        return m["abre"] + base
    return INICIO.sub(reemplazar, RUTAS.sub(reemplazar, texto))


RAIZ = Path(__file__).resolve().parents[1]
INVENTARIO = RAIZ / "herramientas/publicos.txt"


def construir(destino, base="/biblioteca-repasos/", raiz=RAIZ):
    validar_base(base)
    destino.mkdir(parents=True, exist_ok=False)
    for nombre in INVENTARIO.read_text().splitlines():
        origen = raiz / nombre
        if origen.resolve() != origen or not origen.is_relative_to(raiz) or ".." in origen.parts:
            raise ValueError("Origen fuera del inventario")
        ruta = nombre.removeprefix("contenido/") if nombre.startswith(
            ("contenido/recursos/", "contenido/pizarras/")) else nombre
        salida = destino / ruta
        salida.parent.mkdir(exist_ok=True, parents=True)
        if nombre == "contenido/repasos.json":
            catalogo = json.loads(origen.read_text())
            for curso in catalogo["collections"]:
                curso["labs"] = []  # Los simulacros requieren la edición local.
            salida.write_text(prefijar(json.dumps(catalogo, ensure_ascii=False), base))
            continue
        if origen.suffix in {".js", ".css", ".html", ".json", ".excalidraw"} and "/vendor/" not in nombre:
            texto = prefijar(origen.read_text(), base)
            if origen.suffix == ".html":
                texto = texto.replace("<html ", f'<html data-demo="{base}" ', 1)
            salida.write_text(texto)
        else:
            shutil.copyfile(origen, salida)
    shutil.copyfile(destino / "web/opcion-c/index.html", destino / "index.html")


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--base", default="/biblioteca-repasos/", type=validar_base)
    args = cli.parse_args()
    sitio = RAIZ / "_site"
    if sitio.exists():
        shutil.rmtree(sitio)
    construir(sitio, args.base)
