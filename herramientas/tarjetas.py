"""Intercambio local de dos columnas de texto, sin historial de estudio."""
import argparse
import csv
from itertools import chain
from pathlib import Path
import sys
from typing import NamedTuple
import unicodedata

FORMATOS = {"csv": ",", "tsv": "\t", "anki": "\t", "quizlet": "\t"}
DIRECTIVAS_ANKI = ("#separator:tab", "#html:false")


class Tarjeta(NamedTuple):
    pregunta: str
    respuesta: str


def comprobar(tarjetas, formato):
    vistos = set()
    preguntas = {}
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
        if tuple(par) in vistos:
            raise ValueError(f"Fila {n}: tarjeta duplicada")
        if formato == "anki":
            if par[0].lstrip().startswith("#"):
                raise ValueError(f"Fila {n}: posible directiva de Anki")
            # Anki identifica notas por el primer campo. Al exportar sin HTML
            # sustituye cada salto de línea por un espacio.
            pregunta = par[0].replace("\r\n", " ").replace("\n", " ").replace("\r", " ")
            clave = unicodedata.normalize("NFC", pregunta)
            if clave in preguntas:
                raise ValueError(f"Fila {n}: pregunta de Anki repetida en la fila {preguntas[clave]}")
            preguntas[clave] = n
        vistos.add(tuple(par))
    if not vistos:
        raise ValueError("Sin tarjetas")


def filas_anki(archivo):
    """Admitir el perfil de texto y los TSV sin directivas de versiones anteriores."""
    vistas = set()
    for linea in archivo:
        if not linea.startswith("#"):
            return chain((linea,), archivo)
        directiva = linea.rstrip("\r\n")
        if directiva not in DIRECTIVAS_ANKI or directiva in vistas:
            raise ValueError("Cabecera de Anki incompatible. Exporta dos campos sin HTML ni metadatos.")
        vistas.add(directiva)
    return ()


def tarjeta_de_nota(ruta):
    from herramientas.obsidian import previsualizar

    curso, _ = previsualizar(ruta)
    tema, = curso["topics"]
    if tema.get("variants") or tema.get("practice", {}).get("parsons") or not tema.get("solution"):
        raise ValueError("Usa una consigna directa con solución, sin variantes ni bloques Parsons.")
    return Tarjeta("\n".join(tema["prompt"]), "\n".join(tema["solution"]))


def leer(ruta, formato):
    if formato == "nota":
        return [tarjeta_de_nota(ruta)]
    with ruta.open("r", encoding="utf-8-sig", newline="") as f:
        lineas = filas_anki(f) if formato == "anki" else f
        filas = csv.reader(lineas, delimiter=FORMATOS[formato], strict=True,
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
        if formato == "anki":
            f.write("\n".join(DIRECTIVAS_ANKI) + "\n")
        csv.writer(f, delimiter=FORMATOS[formato], quotechar=None if formato == "quizlet" else '"',
                   quoting=csv.QUOTE_NONE if formato == "quizlet" else csv.QUOTE_ALL).writerows(tarjetas)


def convertir(entrada, origen, destino, salida=None):
    datos = leer(entrada, origen)
    comprobar(datos, destino)
    if salida:
        escribir(salida, datos, destino)
    return len(datos)


if __name__ == "__main__":
    if not __package__:
        sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("entrada", type=Path)
    cli.add_argument("--origen", choices=(*FORMATOS, "nota"), required=True)
    cli.add_argument("--destino", choices=FORMATOS, required=True)
    cli.add_argument("--salida", type=Path, help="Archivo nuevo. Si se omite, solo validar.")
    try:
        total = convertir(**vars(cli.parse_args()))
        print(total, "tarjeta válida" if total == 1 else "tarjetas válidas")
    except (ValueError, OSError, TypeError, KeyError) as error:
        cli.error(str(error))
