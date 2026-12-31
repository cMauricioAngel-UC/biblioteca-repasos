"""Intercambio local de dos columnas de texto, sin historial de estudio."""
import argparse
import csv
from pathlib import Path
from typing import NamedTuple

FORMATOS = {"csv": ",", "tsv": "\t", "anki": "\t", "quizlet": "\t"}


class Tarjeta(NamedTuple):
    pregunta: str
    respuesta: str


def comprobar(tarjetas, formato):
    vistos = set()
    for n, par in enumerate(tarjetas, 1):
        if len(par) != 2:
            raise ValueError(f"Fila {n}: se requieren dos campos")
        for campo in par:
            if not campo.strip():
                raise ValueError(f"Fila {n}: campo vacío")
            if campo.lstrip().startswith(("=", "+", "-", "@")) or campo.startswith(("\t","\r","\n")):
                raise ValueError(f"Fila {n}: posible fórmula de hoja de cálculo. Usa delimitadores de matemáticas.")
            if formato == "quizlet" and any(c in campo for c in "\t\r\n"):
                raise ValueError(f"Fila {n}: tabulación o salto incompatible con Quizlet")
        if formato == "anki" and par[0].startswith("#"):
            raise ValueError(f"Fila {n}: posible directiva de Anki")
        if tuple(par) in vistos:
            raise ValueError(f"Fila {n}: tarjeta duplicada")
        vistos.add(tuple(par))
    if not vistos:
        raise ValueError("Sin tarjetas")


def leer(ruta, formato):
    with ruta.open("r", encoding="utf-8-sig", newline="") as f:
        filas = csv.reader(f, delimiter=FORMATOS[formato], strict=True,
                           quoting=csv.QUOTE_NONE if formato == "quizlet" else csv.QUOTE_MINIMAL)
        try:
            datos = list(filas)
        except csv.Error as error:
            raise ValueError(f"Línea {filas.line_num}: comillas inválidas") from error
    comprobar(datos, formato)
    return [Tarjeta(*fila) for fila in datos]


def escribir(ruta, tarjetas, formato):
    comprobar(tarjetas, formato)
    with ruta.open("x", encoding="utf-8", newline="") as f:
        csv.writer(f, delimiter=FORMATOS[formato], quotechar=None if formato == "quizlet" else '"',
                   quoting=csv.QUOTE_NONE if formato == "quizlet" else csv.QUOTE_ALL).writerows(tarjetas)


def convertir(entrada, origen, destino, salida=None):
    datos = leer(entrada, origen)
    comprobar(datos, destino)
    if salida:
        escribir(salida, datos, destino)
    return len(datos)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("entrada", type=Path)
    cli.add_argument("--origen", choices=FORMATOS, required=True)
    cli.add_argument("--destino", choices=FORMATOS, required=True)
    cli.add_argument("--salida", type=Path, help="Archivo nuevo. Si se omite, solo validar.")
    try:
        print(convertir(**vars(cli.parse_args())), "tarjetas válidas")
    except (ValueError, OSError) as error:
        cli.error(str(error))
