#!/usr/bin/env python3
"""Sirve la aplicación real en un puerto libre con progreso de prueba en memoria."""
import argparse
import os
import sys
import threading
import webbrowser
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlencode

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sin-abrir", action="store_true")
    modo = parser.add_mutually_exclusive_group()
    modo.add_argument("--incluir-archivados", action="store_true")
    modo.add_argument("--nota", type=Path, help="Previsualiza una nota .md y su ficha .json homónima.")
    parser.add_argument("--port", type=int, default=0)
    args = parser.parse_args()
    if args.nota:
        from herramientas import obsidian
        try:
            curso, avisos = obsidian.previsualizar(args.nota)
        except FileNotFoundError as error:
            if error.filename == "node":
                parser.error("Se necesita Node.js para validar las fórmulas.")
            parser.error("No se pudo leer la nota o su ficha.")
        except (OSError, ValueError, TypeError, KeyError) as error:
            parser.error(str(error))
        for aviso in avisos:
            print(aviso, file=sys.stderr)
        # El servidor carga la biblioteca de libros al importarse.
        with TemporaryDirectory() as perfil:
            os.environ["BIBLIOTECA_DATOS"] = perfil
            servir(args, curso)
    else:
        servir(args)


def servir(args, curso=None):
    import servidor

    ruta = ""
    if curso is None:
        catalog, _ = servidor.load_catalog()
    else:
        catalog, _ = servidor.validate_catalog({"collections": [curso]})
        ruta = "?" + urlencode(dict(curso=curso["id"], tema=curso["topics"][0]["id"], estudio=1))
    if args.incluir_archivados:
        for course in catalog["collections"]:
            course.pop("archived", None)
    courses = servidor.catalog_topic_courses(catalog)
    state = servidor.AppState(catalog=catalog, topic_courses=courses, database=":memory:",
                              db_lock=threading.Lock(), port=0)
    with closing(state["db"]) as db, servidor.Server(("127.0.0.1", args.port), servidor.Handler) as server:
        state["port"] = server.server_port
        server.app_state = state
        # Punto de reanudación ilustrativo, sin inventar respuestas ni intentos.
        last = "demo-calc-unicidad"
        if curso is None and last in courses:
            with db:
                db.execute("INSERT INTO app_state(key,value) VALUES ('lastTopic', ?)", (last,))
                db.execute("INSERT INTO collection_resume(collection_id,topic_id) VALUES (?, ?)", (courses[last], last))
        url = f"http://127.0.0.1:{server.server_port}/{ruta}"
        print("Prueba temporal. El progreso se descarta al cerrar con Ctrl+C.", flush=True)
        print(url, flush=True)
        if not args.sin_abrir:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
