#!/usr/bin/env python3
"""Pruebas H3 de vista previa segura y endurecimiento en tarjetas y Obsidian."""
from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from herramientas import obsidian, tarjetas


class InteroperabilidadTests(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.dir = Path(self._tmp.name).resolve()

    def test_previsualizar_tarjetas_sin_escritura(self):
        src = self.dir / "mazo.csv"
        src.write_text(
            '"¿Norma de $(4,3)$?","$5$"\n'
            '"Pregunta con\nsalto","Respuesta"\n'
            '"¿Norma de $(4,3)$?","$5$"\n'
            '"=1+1","peligro"\n'
            '"Ya existe","valor"\n',
            encoding="utf-8",
        )
        res = tarjetas.previsualizar_intercambio(
            src, "csv", "anki", existentes=[("Ya existe", "previo")]
        )
        self.assertEqual(res["total_filas"], 5)
        self.assertEqual(res["nuevas"], 2)
        self.assertEqual(res["ya_existentes"], 1)
        self.assertEqual(len(res["duplicadas"]), 1)
        self.assertEqual(len(res["incompatibilidades"]), 1)
        self.assertEqual(res["incompatibilidades"][0]["fila"], 4)
        self.assertFalse(res["incluye_historial"])
        self.assertTrue(any("saltos de línea" in w for w in res["advertencias"]))

        # Quizlet rechaza la fila multilínea sin perder el resto en la vista previa
        res_qz = tarjetas.previsualizar_intercambio(src, "csv", "quizlet")
        self.assertTrue(any(i["fila"] == 2 and "Quizlet" in i["motivo"] for i in res_qz["incompatibilidades"]))

    def test_tarjetas_rechaza_symlink_y_tamano(self):
        real = self.dir / "real.csv"
        real.write_text("a,b\n", encoding="utf-8")
        link = self.dir / "link.csv"
        link.symlink_to(real)
        with self.assertRaisesRegex(ValueError, "enlaces simbólicos"):
            tarjetas.leer(link, "csv")
        with self.assertRaisesRegex(ValueError, "enlaces simbólicos"):
            tarjetas.previsualizar_intercambio(link, "csv", "tsv")

    def test_obsidian_encabezados_bloques_y_frontmatter_seguro(self):
        nota = self.dir / "apunte.md"
        ficha = self.dir / "apunte.json"
        nota.write_text(
            "---\n"
            "title: Funciones continuas\n"
            "tags:\n"
            "  - calculo\n"
            "  - limites\n"
            "---\n"
            "Consulta [[Precalc#Sección 1.1]] y [[Precalc#^def-fn]] y [[Precalc#Nota|mi alias]].\n\n"
            "## Consigna\n"
            "Define continuidad en $x_0$.\n\n"
            "## Solución\n"
            "$\\lim_{x\\to x_0} f(x) = f(x_0)$.\n",
            encoding="utf-8",
        )
        ficha.write_text(json.dumps({
            "meta": {
                "id": "cont-demo",
                "unit": 1,
                "week": 1,
                "points": 2,
                "goal": "Definir continuidad",
                "keyFact": "El límite coincide con el valor",
                "sourceRef": [{"sourceId": "s1", "rango": "§2.1", "cita": "Continuidad"}],
            },
            "sources": {"s1": {"tipo": "libro", "etiqueta": "Precalc"}},
            "enlaces": {"Precalc": "Precalculus 2e"},
        }), encoding="utf-8")
        prev = obsidian.previsualizar_nota(nota, ficha)
        self.assertEqual(prev["archivo_previsto"], "tema.md")
        self.assertEqual(prev["pendientes"], [])
        self.assertEqual(prev["avisos"], ["Propiedades omitidas"])
        _, texto, _, _ = obsidian.leer(nota, ficha)
        self.assertIn("Precalculus 2e (Sección 1.1)", texto)
        self.assertIn("Precalculus 2e (bloque def-fn)", texto)
        self.assertIn("mi alias", texto)
        self.assertIn('"tags": [', texto)

    def test_obsidian_rechaza_traversal_symlink_y_svg_activo(self):
        nota = self.dir / "seg.md"
        ficha = self.dir / "seg.json"
        nota.write_text("# Seg\n\nTexto.\n\n## Consigna\nPrueba.\n", encoding="utf-8")
        # Path traversal
        ficha.write_text(json.dumps({"meta": {}, "sources": {}, "enlaces": {}, "recursos": ["../fuera.svg"]}))
        with self.assertRaisesRegex(ValueError, "insegura"):
            obsidian.previsualizar_nota(nota, ficha)
        # SVG con <script>
        mal_svg = self.dir / "activo.svg"
        mal_svg.write_text("<svg><script>alert(1)</script></svg>", encoding="utf-8")
        ficha.write_text(json.dumps({"meta": {}, "sources": {}, "enlaces": {}, "recursos": ["activo.svg"]}))
        with self.assertRaisesRegex(ValueError, "contenido activo"):
            obsidian.previsualizar_nota(nota, ficha)
        # Symlink en recurso
        ok_svg = self.dir / "ok.svg"
        ok_svg.write_text("<svg><circle cx='5' cy='5' r='3'/></svg>", encoding="utf-8")
        sym_svg = self.dir / "sym.svg"
        sym_svg.symlink_to(ok_svg)
        ficha.write_text(json.dumps({"meta": {}, "sources": {}, "enlaces": {}, "recursos": ["sym.svg"]}))
        with self.assertRaisesRegex(ValueError, "enlaces simbólicos"):
            obsidian.previsualizar_nota(nota, ficha)
        # Recurso válido
        ficha.write_text(json.dumps({"meta": {}, "sources": {}, "enlaces": {}, "recursos": ["ok.svg"]}))
        res = obsidian.previsualizar_nota(nota, ficha)
        self.assertEqual(res["recursos_validados"], ["ok.svg"])


if __name__ == "__main__":
    unittest.main()
