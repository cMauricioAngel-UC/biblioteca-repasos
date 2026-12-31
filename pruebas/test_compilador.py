#!/usr/bin/env python3
"""Compiler drift, agent index, and Excalidraw map integrity tests."""
from __future__ import annotations

import json
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


class CompilerIntegrityTests(unittest.TestCase):
    def _run_check(self, course_rel: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            [
                sys.executable,
                str(ROOT / "herramientas" / "compilar-curso.py"),
                str(ROOT / course_rel),
                "--check",
                "--emit-manifest",
            ],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=False,
        )

    def test_demo_calculo_zero_drift(self):
        res = self._run_check("contenido/cursos/demo-calculo")
        self.assertEqual(res.returncode, 0, msg=res.stderr + res.stdout)
        self.assertIn("KaTeX OK", res.stdout)

    def test_demo_vectores_zero_drift(self):
        res = self._run_check("contenido/cursos/demo-vectores")
        self.assertEqual(res.returncode, 0, msg=res.stderr + res.stdout)
        self.assertIn("KaTeX OK", res.stdout)

    def test_agent_index_matches_catalog(self):
        catalog = json.loads((ROOT / "contenido" / "repasos.json").read_text(encoding="utf-8"))
        index = json.loads((ROOT / "contenido" / "indice-agente.json").read_text(encoding="utf-8"))
        catalog_ids = {t["id"] for c in catalog["collections"] for t in c["topics"]}
        index_ids = {t["id"] for c in index.get("collections", []) for t in c.get("topics", [])}
        self.assertEqual(catalog_ids, index_ids)

    def test_compiled_excalidraw_map_valid(self):
        board_path = ROOT / "contenido" / "pizarras" / "demo" / "mapa-vectores.excalidraw"
        self.assertTrue(board_path.is_file())
        data = json.loads(board_path.read_text(encoding="utf-8"))
        self.assertEqual(data.get("type"), "excalidraw")
        self.assertEqual(data.get("version"), 2)
        self.assertGreater(len(data.get("elements", [])), 5)


if __name__ == "__main__":
    unittest.main()
