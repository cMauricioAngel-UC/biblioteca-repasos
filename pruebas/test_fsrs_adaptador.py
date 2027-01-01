#!/usr/bin/env python3
"""Pruebas sintéticas reproducibles del adaptador experimental opcional de FSRS (H5)."""
from __future__ import annotations

import sqlite3
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import servidor
from herramientas import fsrs_adaptador as fa


class FSRSAdaptadorTests(unittest.TestCase):
    def test_rechaza_inferir_intentos_heredados(self):
        legacy = [
            {"id": 1, "status": "solved", "helpTracked": True},
            {"id": 2, "status": "reinforce", "errorCause": "concepto"},
        ]
        with self.assertRaisesRegex(ValueError, "rating"):
            fa.rechazar_migracion_intentos_heredados(legacy)

    def test_migracion_voluntaria_y_reversible_en_sqlite(self):
        db = servidor.connect(Path(":memory:"))
        self.addCleanup(db.close)
        with db:
            db.execute("""
                INSERT INTO review_cards(
                    id, course_id, topic_id, source_kind, front, back,
                    created_with_help, created_at, updated_at, due_day
                ) VALUES(
                    '00000000-0000-0000-0000-000000000001',
                    'demo-vectores', 'demo-vec-componentes', 'theory',
                    '¿Norma de (4,3)?', '5',
                    0, '2026-06-01T12:00:00Z', '2026-06-01T12:00:00Z', '2026-06-01'
                )
            """)
        cid = "00000000-0000-0000-0000-000000000001"
        fa.activar_fsrs_experimental(db, cid, ahora_utc="2026-06-01T12:00:00Z")
        modo = db.execute("SELECT scheduler_mode FROM review_cards WHERE id=?", (cid,)).fetchone()[0]
        self.assertEqual(modo, fa.MODO_FSRS)
        estado_fsrs = db.execute("SELECT state, reps FROM card_fsrs_state WHERE card_id=?", (cid,)).fetchone()
        self.assertEqual(tuple(estado_fsrs), ("new", 0))

        # Reversión inmediata al modo clásico sin perder la tarjeta ni el historial
        fa.desactivar_fsrs_experimental(db, cid)
        modo_despues, due_despues = db.execute(
            "SELECT scheduler_mode, due_day FROM review_cards WHERE id=?", (cid,)
        ).fetchone()
        self.assertEqual(modo_despues, fa.MODO_CLASICO)
        self.assertEqual(due_despues, "2026-06-01")

    def test_zonas_horarias_y_cambio_horario(self):
        # 2026-03-08T06:30:00Z -> Lima (UTC-5) es 2026-03-08 01:30; Nueva York (EST->EDT) 01:30
        self.assertEqual(fa.dia_en_zona("2026-03-08T04:59:00Z", "America/Lima"), "2026-03-07")
        self.assertEqual(fa.dia_en_zona("2026-03-08T05:00:00Z", "America/Lima"), "2026-03-08")
        # Tras el cambio horario en America/New_York (EDT = UTC-4)
        self.assertEqual(fa.dia_en_zona("2026-03-09T03:59:00Z", "America/New_York"), "2026-03-08")
        self.assertEqual(fa.dia_en_zona("2026-03-09T04:00:00Z", "America/New_York"), "2026-03-09")

    @unittest.skipUnless(fa.py_fsrs_disponible(), "py-fsrs opcional no instalado en este entorno")
    def test_simulacion_real_con_py_fsrs(self):
        estado = fa.EstadoTarjetaFSRS(card_id="demo-1")
        # Todas las ayudas no autónomas fuerzan rating efectivo 'again' y countsAsMastery=False
        for ev in ("with_hint", "theory_consulted", "solution_revealed", "conceptual_error", "procedural_error", "omitted"):
            nuevo, meta = fa.revisar_tarjeta_experimental(
                estado, rating="easy", evidence=ev, at="2026-06-01T12:00:00Z", tz_name="America/Lima"
            )
            self.assertFalse(meta["countsAsMastery"])
            self.assertEqual(meta["effectiveRating"], "again")
            minimo = 1 if ev in ("with_hint", "theory_consulted", "solution_revealed") else 0
            self.assertGreaterEqual(meta["intervalDays"], minimo)

        # Respuesta autónoma progresa y luego un lapse reinicia con estabilidad ajustada
        e1, m1 = fa.revisar_tarjeta_experimental(
            estado, rating="good", evidence="autonomous", at="2026-06-01T12:00:00Z", tz_name="America/Lima"
        )
        self.assertTrue(m1["countsAsMastery"])
        self.assertIsNotNone(e1.stability)
        # Repaso atrasado 10 días después
        e2, m2 = fa.revisar_tarjeta_experimental(
            e1, rating="easy", evidence="autonomous", at="2026-06-11T12:00:00Z", tz_name="America/Lima"
        )
        self.assertTrue(m2["countsAsMastery"])
        self.assertGreater(e2.reps, e1.reps)
        # Lapse explícito ('again')
        e3, m3 = fa.revisar_tarjeta_experimental(
            e2, rating="again", evidence="autonomous", at="2026-06-30T12:00:00Z", tz_name="America/Lima"
        )
        self.assertFalse(m3["countsAsMastery"])
        self.assertGreaterEqual(e3.lapses, e2.lapses)


if __name__ == "__main__":
    unittest.main()
