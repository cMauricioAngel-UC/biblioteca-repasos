#!/usr/bin/env python3
"""Benchmark reproducible de referencia en Python para herramientas/tarjetas.py."""
from __future__ import annotations

import argparse
import json
import sys
import tempfile
import time
import tracemalloc
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from herramientas import tarjetas


def generar_pares(cantidad: int) -> list[tarjetas.Tarjeta]:
    return [
        tarjetas.Tarjeta(
            f"Pregunta {i}: norma de $({i % 13 + 1}, {i % 7 + 1})$ en $\\mathbb{{R}}^2$?",
            f"Respuesta {i}: $\\sqrt{{{(i % 13 + 1)**2 + (i % 7 + 1)**2}}}$ (áéíóú ñ).",
        )
        for i in range(1, cantidad + 1)
    ]


def medir(etiqueta: str, fn):
    tracemalloc.start()
    t0 = time.perf_counter()
    resultado = fn()
    ms = (time.perf_counter() - t0) * 1000.0
    _, peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    return {
        "operacion": etiqueta,
        "tiempo_ms": round(ms, 2),
        "memoria_pico_kib": round(peak / 1024.0, 1),
        "resultado": resultado,
    }


def ejecutar(tamanos: list[int]) -> dict:
    informes = []
    with tempfile.TemporaryDirectory() as tmp:
        carpeta = Path(tmp)
        for n in tamanos:
            pares = generar_pares(n)
            csv_in = carpeta / f"base-{n}.csv"
            anki_out = carpeta / f"out-{n}.txt"
            tsv_out = carpeta / f"out-{n}.tsv"
            quizlet_out = carpeta / f"out-{n}.qz.tsv"
            tarjetas.escribir(csv_in, pares, "csv")
            csv_bytes = csv_in.stat().st_size
            mediciones = [
                medir("validar_csv", lambda: tarjetas.convertir(csv_in, "csv", "csv")),
                medir("csv_a_anki", lambda: tarjetas.convertir(csv_in, "csv", "anki", anki_out)),
                medir("anki_a_tsv", lambda: tarjetas.convertir(anki_out, "anki", "tsv", tsv_out)),
                medir("csv_a_quizlet", lambda: tarjetas.convertir(csv_in, "csv", "quizlet", quizlet_out)),
            ]
            informes.append({
                "tarjetas": n,
                "csv_bytes": csv_bytes,
                "anki_bytes": anki_out.stat().st_size,
                "quizlet_bytes": quizlet_out.stat().st_size,
                "mediciones": mediciones,
            })
    return {
        "motor": f"python-{sys.version.split()[0]}",
        "referencia": "herramientas/tarjetas.py",
        "tamanos": informes,
    }


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--tamanos", nargs="+", type=int, default=[1000, 10000])
    args = cli.parse_args()
    print(json.dumps(ejecutar(args.tamanos), ensure_ascii=False, indent=2))
