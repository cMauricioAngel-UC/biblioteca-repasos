#!/usr/bin/env python3
"""Unit and API integration tests for Biblioteca de repasos (stdlib unittest)."""
from __future__ import annotations

import json
import sys
import tempfile
import threading
import unittest
from contextlib import closing
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import servidor


def _request(url: str, method: str = "GET", payload: dict | None = None):
    data = None
    headers = {}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = Request(url, data=data, headers=headers, method=method)
    with urlopen(req, timeout=5) as resp:
        ctype = resp.headers.get("Content-Type", "")
        raw = resp.read().decode("utf-8")
        return resp.status, json.loads(raw) if "json" in ctype else raw


class ServidorUnitTests(unittest.TestCase):
    def setUp(self):
        self.catalog, _ = servidor.load_catalog()
        courses = {t["id"]: c["id"] for c in self.catalog["collections"] for t in c["topics"]}
        self.state = servidor.AppState(
            catalog=self.catalog,
            topic_courses=courses,
            database=":memory:",
            db_lock=threading.Lock(),
            port=0,
        )
        self.server = servidor.Server(("127.0.0.1", 0), servidor.Handler)
        self.state["port"] = self.server.server_port
        self.server.app_state = self.state
        self.base_url = f"http://127.0.0.1:{self.server.server_port}"
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.state["db"].close()
        self.thread.join(timeout=3)

    def test_load_books_config_optional_and_safe(self):
        with tempfile.TemporaryDirectory() as tmp:
            missing = Path(tmp) / "libros.json"
            self.assertEqual(servidor.load_books_config(missing), ())
            valid = Path(tmp) / "valid.json"
            valid.write_text(
                json.dumps({"books": [{"id": "b1", "titulo": "Demo", "archivo": "/libros/demo.pdf"}]}),
                encoding="utf-8",
            )
            loaded = servidor.load_books_config(valid)
            self.assertEqual(len(loaded), 1)
            self.assertEqual(loaded[0]["id"], "b1")
            bad = Path(tmp) / "bad.json"
            bad.write_text("{not-json", encoding="utf-8")
            self.assertEqual(servidor.load_books_config(bad), ())

    def test_sniff_attachment_type_magic_bytes(self):
        self.assertEqual(servidor.sniff_attachment_type(b"\x89PNG\r\n\x1a\nrest"), "image/png")
        self.assertEqual(servidor.sniff_attachment_type(b"\xff\xd8\xff\xe0rest"), "image/jpeg")
        self.assertEqual(servidor.sniff_attachment_type(b"GIF89arest"), "image/gif")
        self.assertEqual(servidor.sniff_attachment_type(b"RIFF\x00\x00\x00\x00WEBPrest"), "image/webp")
        self.assertEqual(servidor.sniff_attachment_type(b"%PDF-1.7\n"), "application/pdf")
        self.assertIsNone(servidor.sniff_attachment_type(b"<script>alert(1)</script>"))

    def test_health_and_catalog_endpoints(self):
        status, state = _request(f"{self.base_url}/api/estado")
        self.assertEqual(status, 200)
        self.assertEqual(state["app"], "biblioteca-repasos")

        status, content = _request(f"{self.base_url}/api/contenido")
        self.assertEqual(status, 200)
        ids = {c["id"] for c in content["collections"]}
        self.assertIn("demo-calculo", ids)
        self.assertIn("demo-vectores", ids)

    def test_draft_attempt_idempotency_and_review_export(self):
        topic_id = "demo-calc-unicidad"
        # Save draft
        status, _ = _request(
            f"{self.base_url}/api/progreso",
            method="POST",
            payload={"event": "draft", "topicId": topic_id, "draft": "Comprobar entradas repetidas"},
        )
        self.assertEqual(status, 200)

        # Record reinforce attempt with error cause
        aid_1 = str(uuid4())
        status, _ = _request(
            f"{self.base_url}/api/progreso",
            method="POST",
            payload={
                "event": "attempt",
                "topicId": topic_id,
                "attemptId": aid_1,
                "status": "reinforce",
                "draft": "Mi primer intento",
                "errorCause": "concepto",
                "variantId": "v1-guiado",
            },
        )
        self.assertEqual(status, 200)

        # Duplicate attemptId is idempotent (no duplicate row)
        status, _ = _request(
            f"{self.base_url}/api/progreso",
            method="POST",
            payload={
                "event": "attempt",
                "topicId": topic_id,
                "attemptId": aid_1,
                "status": "reinforce",
                "draft": "Mi primer intento",
                "errorCause": "concepto",
                "variantId": "v1-guiado",
            },
        )
        self.assertEqual(status, 200)

        status, prog = _request(f"{self.base_url}/api/progreso")
        self.assertEqual(status, 200)
        attempts = prog["topics"][topic_id]["attempts"]
        self.assertEqual(len(attempts), 1)
        self.assertEqual(prog["topics"][topic_id]["draft"], "Mi primer intento")

        # Markdown review export contains the recorded attempt
        status, md = _request(f"{self.base_url}/api/revision")
        self.assertEqual(status, 200)
        self.assertIn("Unicidad", md)

    def test_create_custom_exercise_persists(self):
        ex_id = str(uuid4())
        status, created = _request(
            f"{self.base_url}/api/ejercicios",
            method="POST",
            payload={
                "id": ex_id,
                "collectionId": "demo-vectores",
                "title": "Norma de un vector unitario",
                "prompt": "Calcula la norma de (3/5, 4/5).",
                "hint": "Eleva ambas componentes al cuadrado y suma.",
                "solution": "sqrt(9/25 + 16/25) = sqrt(1) = 1.",
            },
        )
        self.assertEqual(status, 201)
        self.assertEqual(created["topic"]["id"], f"propio-{ex_id}")

        _, content = _request(f"{self.base_url}/api/contenido")
        vec_col = next(c for c in content["collections"] if c["id"] == "demo-vectores")
        custom = [t for t in vec_col["topics"] if t["id"] == created["topic"]["id"]]
        self.assertEqual(len(custom), 1)
        self.assertEqual(custom[0]["title"], "Norma de un vector unitario")

    def test_personal_board_duplicate_and_optimistic_locking(self):
        topic_id = "demo-vec-escalar"
        board_id = "mapa-vectores-demo"

        status, initial = _request(f"{self.base_url}/api/pizarra?tema={topic_id}&pizarra={board_id}")
        self.assertEqual(status, 200)
        self.assertEqual(initial["revision"], 0)
        self.assertIsNone(initial["scene"])

        status, dup = _request(
            f"{self.base_url}/api/pizarra",
            method="POST",
            payload={"topicId": topic_id, "boardId": board_id, "action": "duplicate"},
        )
        self.assertEqual(status, 200)
        self.assertEqual(dup["revision"], 1)
        self.assertIsInstance(dup["scene"], dict)

        scene = dup["scene"]
        scene["appState"] = dict(scene.get("appState", {}), viewBackgroundColor="#ffffff")
        status, saved = _request(
            f"{self.base_url}/api/pizarra",
            method="POST",
            payload={"topicId": topic_id, "boardId": board_id, "action": "save", "revision": 1, "scene": scene},
        )
        self.assertEqual(status, 200)
        self.assertEqual(saved["revision"], 2)

        # Stale revision must fail with 409 Conflict
        scene["appState"] = dict(scene["appState"], viewBackgroundColor="#f5f5f5")
        with self.assertRaises(HTTPError) as ctx:
            _request(
                f"{self.base_url}/api/pizarra",
                method="POST",
                payload={"topicId": topic_id, "boardId": board_id, "action": "save", "revision": 1, "scene": scene},
            )
        self.assertEqual(ctx.exception.code, 409)
        ctx.exception.close()

    def test_local_board_and_sheet_routes(self):
        status, raw = _request(f"{self.base_url}/pizarras/demo/mapa-vectores.excalidraw")
        self.assertEqual(status, 200)
        self.assertEqual(raw["type"], "excalidraw")
        self.assertGreater(len(raw["elements"]), 0)

        status, html = _request(f"{self.base_url}/web/editorial/lamina.html?id=demo-hoja-funciones")
        self.assertEqual(status, 200)
        self.assertIn("<!doctype html>", html.lower())

    def test_books_endpoint_empty_without_config(self):
        # /api/libros should respond cleanly with an empty list when no libros.json is configured
        try:
            status, payload = _request(f"{self.base_url}/api/libros")
            self.assertEqual(status, 200)
            self.assertEqual(payload.get("libros", []), [])
        except HTTPError as err:
            err.close()
            self.fail(f"/api/libros returned unexpected HTTP {err.code}")


if __name__ == "__main__":
    unittest.main()
