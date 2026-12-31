#!/usr/bin/env python3
"""Sirve la aplicación real en un puerto libre con progreso de prueba en memoria."""
import argparse
import sys
import threading
import webbrowser
from contextlib import closing
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import servidor


def estado_temporal(catalog):
    courses = {t["id"]: c["id"] for c in catalog["collections"] for t in c["topics"]}
    return servidor.AppState(catalog=catalog, topic_courses=courses, database=":memory:",
                             db_lock=threading.Lock(), port=0)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sin-abrir", action="store_true")
    parser.add_argument("--incluir-archivados", action="store_true")
    parser.add_argument("--port", type=int, default=0)
    args = parser.parse_args()
    catalog, _ = servidor.load_catalog()
    if args.incluir_archivados:
        for course in catalog["collections"]:
            course.pop("archived", None)
    state = estado_temporal(catalog)
    with closing(state["db"]) as db, servidor.Server(("127.0.0.1", args.port), servidor.Handler) as server:
        state["port"] = server.server_port
        server.app_state = state
        courses = state["topic_courses"]
        # Punto de reanudación ilustrativo, sin inventar respuestas ni intentos.
        last = "demo-calc-unicidad"
        if last in courses:
            with db:
                db.execute("INSERT INTO app_state(key,value) VALUES ('lastTopic', ?)", (last,))
                db.execute("INSERT INTO collection_resume(collection_id,topic_id) VALUES (?, ?)", (courses[last], last))
        url = f"http://127.0.0.1:{server.server_port}/"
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
