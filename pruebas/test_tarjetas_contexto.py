#!/usr/bin/env python3
"""Pruebas unitarias e integración API para tarjetas contextuales (/api/tarjetas)."""
from __future__ import annotations

import json
import sys
import tempfile
import threading
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import servidor
from herramientas import tarjetas as tarjetas_cli


def _req(url: str, method: str = "GET", payload: dict | None = None):
    data = None
    headers = {}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = Request(url, data=data, headers=headers, method=method)
    with urlopen(req, timeout=5) as resp:
        raw = resp.read().decode("utf-8")
        ctype = resp.headers.get("Content-Type", "")
        return resp.status, (json.loads(raw) if "json" in ctype else raw), dict(resp.headers)


class TarjetasContextoTests(unittest.TestCase):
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
        self.base = f"http://127.0.0.1:{self.server.server_port}"
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.state["db"].close()
        self.thread.join(timeout=3)

    def test_crud_idempotencia_y_sin_rutas_privadas(self):
        card_id = str(uuid4())
        payload = {
            "action": "create",
            "id": card_id,
            "topicId": "demo-vec-componentes",
            "sourceKind": "theory",
            "sourceAnchor": "paso-1",
            "createdWithHelp": True,
            "front": "¿Cómo se calcula la norma de $(x, y)$?",
            "back": "Con $\\sqrt{x^2 + y^2}$.",
        }
        status, created, _ = _req(f"{self.base}/api/tarjetas", "POST", payload)
        self.assertEqual(status, 201)
        self.assertEqual(created["card"]["id"], card_id)
        self.assertEqual(created["card"]["courseId"], "demo-vectores")
        self.assertTrue(created["card"]["createdWithHelp"])
        self.assertTrue(created["card"]["due"])

        # Reintento idempotente
        status2, replay, _ = _req(f"{self.base}/api/tarjetas", "POST", payload)
        self.assertEqual(status2, 200)
        self.assertEqual(replay["card"]["id"], card_id)

        # Colisión con distinto contenido -> 409
        with self.assertRaises(HTTPError) as ctx:
            _req(f"{self.base}/api/tarjetas", "POST", {**payload, "back": "Otra respuesta"})
        self.assertEqual(ctx.exception.code, 409)
        ctx.exception.close()

        # Rechaza rutas privadas
        with self.assertRaises(HTTPError) as ctx:
            _req(f"{self.base}/api/tarjetas", "POST", {
                "action": "create",
                "topicId": "demo-vec-componentes",
                "front": "P",
                "back": "R",
                "path": "/tmp/privado.md",
            })
        self.assertEqual(ctx.exception.code, 400)
        ctx.exception.close()

        # Rechaza tema inexistente
        with self.assertRaises(HTTPError) as ctx:
            _req(f"{self.base}/api/tarjetas", "POST", {
                "action": "create",
                "topicId": "tema-inexistente",
                "front": "P",
                "back": "R",
            })
        self.assertEqual(ctx.exception.code, 400)
        ctx.exception.close()

        # Crear tarjeta con ayuda NO debe registrar intento ni dominio en /api/progreso
        _, prog, _ = _req(f"{self.base}/api/progreso")
        self.assertEqual(prog["topics"], {})

        # Update + Delete
        status_u, updated, _ = _req(f"{self.base}/api/tarjetas", "POST", {
            "action": "update",
            "id": card_id,
            "front": "¿Cuál es la fórmula de la norma en $\\mathbb{R}^2$?",
            "back": "Es $\\|v\\| = \\sqrt{v_x^2 + v_y^2}$.",
        })
        self.assertEqual(status_u, 200)
        self.assertIn("fórmula de la norma", updated["card"]["front"])

        _, listado, _ = _req(f"{self.base}/api/tarjetas?curso=demo-vectores")
        self.assertEqual(len(listado["cards"]), 1)

        _, revision_md, _ = _req(f"{self.base}/api/revision")
        self.assertIn("Tarjetas de repaso contextuales", revision_md)
        self.assertIn("creada con ayuda", revision_md)

        status_d, deleted, _ = _req(f"{self.base}/api/tarjetas", "POST", {"action": "delete", "id": card_id})
        self.assertEqual(status_d, 200)
        self.assertTrue(deleted["ok"])
        _, vacio, _ = _req(f"{self.base}/api/tarjetas")
        self.assertEqual(vacio["cards"], [])

    def test_valoraciones_y_evidencias_no_inflan_dominio(self):
        # Todas las evidencias no autónomas deben mantener countsAsMastery = False
        for ev in ("with_hint", "theory_consulted", "solution_revealed", "conceptual_error", "procedural_error", "omitted"):
            for rating in ("again", "hard", "good", "easy"):
                days, _, streak, _, mastery = servidor.next_card_schedule(
                    "2026-06-01", streak=2, lapses=0, rating=rating, evidence=ev
                )
                self.assertFalse(mastery, f"{ev}+{rating} no debe contar como dominio")
                self.assertEqual(streak, 0)
                self.assertIn(days, (1, 2))

        # Autónoma: again y hard no cuentan como dominio; good y easy sí
        _, _, s_again, l_again, m_again = servidor.next_card_schedule(
            "2026-06-01", streak=2, lapses=0, rating="again", evidence="autonomous"
        )
        self.assertFalse(m_again)
        self.assertEqual((s_again, l_again), (0, 1))

        d_hard, _, s_hard, _, m_hard = servidor.next_card_schedule(
            "2026-06-01", streak=1, lapses=0, rating="hard", evidence="autonomous"
        )
        self.assertFalse(m_hard)
        self.assertEqual((d_hard, s_hard), (2, 1))

        d_good, _, s_good, _, m_good = servidor.next_card_schedule(
            "2026-06-01", streak=0, lapses=0, rating="good", evidence="autonomous"
        )
        self.assertTrue(m_good)
        self.assertEqual((d_good, s_good), (4, 1))

        d_easy, _, s_easy, _, m_easy = servidor.next_card_schedule(
            "2026-06-01", streak=1, lapses=0, rating="easy", evidence="autonomous"
        )
        self.assertTrue(m_easy)
        self.assertEqual((d_easy, s_easy), (16, 2))

        # Integración HTTP con idempotencia en reviewId
        _, created, _ = _req(f"{self.base}/api/tarjetas", "POST", {
            "action": "create",
            "topicId": "demo-calc-unicidad",
            "variantId": "v1-guiado",
            "variantLabel": "Variante 1 · Guiado",
            "sourceKind": "error",
            "errorCause": "concepto",
            "createdWithHelp": True,
            "front": "¿Puede una entrada tener dos salidas?",
            "back": "No; cada entrada admite exactamente una salida.",
        })
        cid = created["card"]["id"]
        rid = str(uuid4())
        _, rev1, _ = _req(f"{self.base}/api/tarjetas", "POST", {
            "action": "review",
            "id": cid,
            "reviewId": rid,
            "rating": "good",
            "evidence": "with_hint",
        })
        self.assertFalse(rev1["review"]["countsAsMastery"])
        self.assertEqual(rev1["card"]["reviewCount"], 1)
        self.assertEqual(rev1["card"]["masteryReviews"], 0)

        # Replay idempotente
        _, rev_dup, _ = _req(f"{self.base}/api/tarjetas", "POST", {
            "action": "review",
            "id": cid,
            "reviewId": rid,
            "rating": "good",
            "evidence": "with_hint",
        })
        self.assertTrue(rev_dup.get("idempotent"))
        self.assertEqual(rev_dup["card"]["reviewCount"], 1)

    def test_exportacion_paridad_con_herramientas_tarjetas(self):
        pares = [
            ("¿Qué es una función?", "Cada entrada $x$ tiene una sola salida $y$."),
            ("Norma de $(4, 3)$", "Es $5$, pues $\\sqrt{4^2+3^2}=5$."),
        ]
        for front, back in pares:
            _req(f"{self.base}/api/tarjetas", "POST", {
                "action": "create",
                "topicId": "demo-vec-componentes",
                "front": front,
                "back": back,
            })

        with tempfile.TemporaryDirectory() as tmp:
            for fmt in ("anki", "quizlet", "csv", "tsv"):
                status, body, headers = _req(f"{self.base}/api/tarjetas/exportar?formato={fmt}")
                self.assertEqual(status, 200)
                self.assertEqual(headers.get("X-Content-Type-Options"), "nosniff")
                api_path = Path(tmp) / f"api.{fmt}"
                cli_path = Path(tmp) / f"cli.{fmt}"
                api_path.write_text(body, encoding="utf-8", newline="")
                tarjetas_cli.escribir(cli_path, pares, fmt)
                self.assertEqual(api_path.read_text(encoding="utf-8"), cli_path.read_text(encoding="utf-8"))
                self.assertEqual(tarjetas_cli.leer(api_path, fmt), pares)

        # Fórmula peligrosa -> HTTP 422
        _req(f"{self.base}/api/tarjetas", "POST", {
            "action": "create",
            "topicId": "demo-vec-componentes",
            "front": "=1+1",
            "back": "dos",
        })
        with self.assertRaises(HTTPError) as ctx:
            _req(f"{self.base}/api/tarjetas/exportar?formato=csv")
        try:
            self.assertEqual(ctx.exception.code, 422)
            err = json.loads(ctx.exception.read().decode("utf-8"))
            self.assertIn("Fila 3:", err["error"])
        finally:
            ctx.exception.close()


if __name__ == "__main__":
    unittest.main()
