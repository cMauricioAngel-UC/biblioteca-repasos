#!/usr/bin/env python3
"""Pruebas diferenciales de contrato para tarjetas (Python CLI, servidor y futuro binario Rust)."""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import servidor
from herramientas import tarjetas

FIXTURES = Path(__file__).resolve().parent / "fixtures" / "tarjetas" / "casos.json"
RUST_BIN: str | None = None


class ContratoTarjetasTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.casos = json.loads(FIXTURES.read_text(encoding="utf-8"))

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.dir = Path(self._tmp.name)

    def _run_rust_if_configured(self, entrada: Path, origen: str, destino: str, salida: Path | None = None):
        if not RUST_BIN:
            return None
        cmd = [RUST_BIN, str(entrada), "--origen", origen, "--destino", destino]
        if salida is not None:
            cmd.extend(["--salida", str(salida)])
        return subprocess.run(cmd, capture_output=True, text=True, check=False)

    def test_roundtrip_y_paridad_servidor(self):
        for caso in self.casos["roundtrip"]:
            pares = [tuple(p) for p in caso["pares"]]
            for fmt in caso["formatos"]:
                with self.subTest(caso=caso["id"], formato=fmt):
                    entrada = self.dir / f"{caso['id']}.{fmt}"
                    cli_out = self.dir / f"{caso['id']}.out.{fmt}"
                    tarjetas.escribir(entrada, [tarjetas.Tarjeta(*p) for p in pares], fmt)
                    raw = entrada.read_text(encoding="utf-8", newline="")
                    srv_raw = servidor.format_cards_export(pares, fmt)
                    self.assertEqual(raw, srv_raw)
                    if caso.get("bom"):
                        entrada.write_bytes(b"\xef\xbb\xbf" + entrada.read_bytes())
                    leidas = [tuple(t) for t in tarjetas.leer(entrada, fmt)]
                    self.assertEqual(leidas, pares)
                    # Modo validación sin escritura
                    self.assertEqual(tarjetas.convertir(entrada, fmt, fmt), len(pares))
                    self.assertFalse(cli_out.exists())
                    # Protección contra sobrescritura accidental
                    with self.assertRaises(FileExistsError):
                        tarjetas.escribir(entrada, [tarjetas.Tarjeta(*p) for p in pares], fmt)
                    # Paridad opcional contra binario Rust (H2.2)
                    proc = self._run_rust_if_configured(entrada, fmt, fmt, cli_out)
                    if proc is not None:
                        self.assertEqual(proc.returncode, 0, proc.stderr)
                        self.assertEqual(cli_out.read_text(encoding="utf-8", newline=""), srv_raw)

    def test_anki_cabeceras(self):
        for caso in self.casos["anki_cabeceras_validas"]:
            with self.subTest(valido=caso["id"]):
                ruta = self.dir / f"ok-{caso['id']}.txt"
                ruta.write_text(caso["contenido"], encoding="utf-8", newline="")
                self.assertEqual(tarjetas.leer(ruta, "anki"), [("a", "b")])
        for caso in self.casos["anki_cabeceras_invalidas"]:
            with self.subTest(invalido=caso["id"]):
                ruta = self.dir / f"bad-{caso['id']}.txt"
                ruta.write_text(caso["contenido"], encoding="utf-8", newline="")
                salida = self.dir / f"never-{caso['id']}.csv"
                with self.assertRaisesRegex(ValueError, "Cabecera"):
                    tarjetas.convertir(ruta, "anki", "csv", salida)
                self.assertFalse(salida.exists())
                proc = self._run_rust_if_configured(ruta, "anki", "csv", salida)
                if proc is not None:
                    self.assertNotEqual(proc.returncode, 0)
                    self.assertFalse(salida.exists())

    def test_errores_localizables_por_fila(self):
        for caso in self.casos["errores_por_fila"]:
            with self.subTest(error=caso["id"]):
                ruta = self.dir / f"err-{caso['id']}.{caso['formato']}"
                salida = self.dir / f"out-{caso['id']}.tsv"
                ruta.write_text(caso["contenido"], encoding="utf-8", newline="")
                with self.assertRaisesRegex(ValueError, f"{caso['fila_esperada']}:"):
                    tarjetas.convertir(ruta, caso["formato"], "tsv", salida)
                self.assertFalse(salida.exists())
                proc = self._run_rust_if_configured(ruta, caso["formato"], "tsv", salida)
                if proc is not None:
                    self.assertNotEqual(proc.returncode, 0)
                    self.assertIn(f"{caso['fila_esperada']}:", proc.stderr)
                    self.assertFalse(salida.exists())

    def test_anki_duplicadas_y_quizlet_multilinea(self):
        for caso in self.casos["anki_preguntas_repetidas"]:
            with self.subTest(anki_dup=caso["id"]):
                pares = [tuple(p) for p in caso["pares"]]
                with self.assertRaisesRegex(ValueError, "Fila 2.*fila 1"):
                    servidor.format_cards_export(pares, "anki")
                src = self.dir / f"dup-{caso['id']}.csv"
                out = self.dir / f"dup-{caso['id']}.txt"
                tarjetas.escribir(src, [tarjetas.Tarjeta(*p) for p in pares], "csv")
                with self.assertRaisesRegex(ValueError, "Fila 2.*fila 1"):
                    tarjetas.convertir(src, "csv", "anki", out)
                self.assertFalse(out.exists())
        for caso in self.casos["quizlet_rechaza_multilinea_y_tab"]:
            with self.subTest(quizlet=caso["id"]):
                pares = [tuple(p) for p in caso["pares"]]
                with self.assertRaisesRegex(ValueError, "Fila 1"):
                    servidor.format_cards_export(pares, "quizlet")
                out = self.dir / f"qz-{caso['id']}.tsv"
                with self.assertRaisesRegex(ValueError, "Fila 1"):
                    tarjetas.escribir(out, [tarjetas.Tarjeta(*p) for p in pares], "quizlet")
                self.assertFalse(out.exists())


if __name__ == "__main__":
    cli = argparse.ArgumentParser(add_help=False)
    cli.add_argument("--binario", default=None)
    known, rest = cli.parse_known_args()
    RUST_BIN = known.binario
    unittest.main(argv=[sys.argv[0], *rest])
