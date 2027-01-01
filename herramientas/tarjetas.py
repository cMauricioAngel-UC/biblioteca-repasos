"""Intercambio local de dos columnas de texto, sin historial de estudio."""
import argparse
import csv
from itertools import chain
import json
from pathlib import Path
import sys
from typing import NamedTuple
import unicodedata

FORMATOS = {"csv": ",", "tsv": "\t", "anki": "\t", "quizlet": "\t"}
DIRECTIVAS_ANKI = ("#separator:tab", "#html:false")
MAX_CARD_FILE_BYTES = 10 * 1024 * 1024


def _validar_ruta_entrada(ruta: Path) -> None:
    if ruta.is_symlink() or any(p.is_symlink() for p in ruta.parents):
        raise ValueError("No se admiten enlaces simbólicos como entrada.")
    if not ruta.is_file():
        raise ValueError("El archivo de entrada no existe o no es un archivo regular.")
    if ruta.stat().st_size > MAX_CARD_FILE_BYTES:
        raise ValueError("El archivo supera el límite de seguridad de 10 MiB.")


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
    _validar_ruta_entrada(ruta)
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


def previsualizar_intercambio(entrada: Path, origen: str, destino: str, existentes=None) -> dict:
    """Inspecciona una importación sin escribir archivos ni mezclar historiales."""
    if destino not in FORMATOS:
        raise ValueError("Formato de destino inválido.")
    _validar_ruta_entrada(entrada)
    if origen == "nota":
        filas = [[t.pregunta, t.respuesta] for t in leer(entrada, "nota")]
        advertencias = []
    else:
        if origen not in FORMATOS:
            raise ValueError("Formato de origen inválido.")
        with entrada.open("r", encoding="utf-8-sig", newline="") as f:
            lineas = filas_anki(f) if origen == "anki" else f
            lector = csv.reader(lineas, delimiter=FORMATOS[origen], strict=True,
                                quoting=csv.QUOTE_NONE if origen == "quizlet" else csv.QUOTE_MINIMAL)
            try:
                filas = list(lector)
            except csv.Error as error:
                raise ValueError(f"Línea {lector.line_num}: comillas inválidas") from error
        advertencias = []
    existentes_norm = set()
    if existentes:
        for par in existentes:
            if len(par) >= 1 and isinstance(par[0], str):
                clave = unicodedata.normalize("NFC", par[0].replace("\r\n", " ").replace("\n", " ").replace("\r", " "))
                existentes_norm.add(clave)
    vistas = set()
    preguntas_anki = {}
    validas = []
    duplicadas = []
    ya_existentes = []
    incompatibilidades = []
    for n, par in enumerate(filas, 1):
        if len(par) != 2:
            incompatibilidades.append({"fila": n, "motivo": "se requieren dos campos", "muestra": par[:3]})
            continue
        p, r = par
        fallo = None
        for idx, campo in enumerate((p, r)):
            nombre = "pregunta" if idx == 0 else "respuesta"
            if not campo.strip():
                fallo = f"campo {nombre} vacío"
                break
            if campo.lstrip().startswith(("=", "+", "-", "@")) or campo.startswith(("\t", "\r", "\n")):
                fallo = f"posible fórmula en {nombre}"
                break
            if destino == "quizlet" and any(c in campo for c in "\t\r\n"):
                fallo = f"tabulación o salto incompatible con Quizlet en {nombre}"
                break
        if fallo:
            incompatibilidades.append({"fila": n, "motivo": fallo, "pregunta": p[:80]})
            continue
        clave_par = (p, r)
        if clave_par in vistas:
            duplicadas.append({"fila": n, "pregunta": p[:80]})
            continue
        if destino == "anki":
            if p.lstrip().startswith("#"):
                incompatibilidades.append({"fila": n, "motivo": "posible directiva de Anki en pregunta", "pregunta": p[:80]})
                continue
            if any(c in p or c in r for c in ("\r", "\n")):
                advertencias.append(f"Fila {n}: Anki sin HTML puede sustituir saltos de línea internos por espacios.")
            clave_p = unicodedata.normalize("NFC", p.replace("\r\n", " ").replace("\n", " ").replace("\r", " "))
            if clave_p in preguntas_anki:
                duplicadas.append({"fila": n, "motivo": f"pregunta repetida (fila {preguntas_anki[clave_p]})", "pregunta": p[:80]})
                continue
            preguntas_anki[clave_p] = n
        vistas.add(clave_par)
        clave_exist = unicodedata.normalize("NFC", p.replace("\r\n", " ").replace("\n", " ").replace("\r", " "))
        if clave_exist in existentes_norm:
            ya_existentes.append({"fila": n, "pregunta": p[:80]})
        else:
            validas.append({"pregunta": p, "respuesta": r})
    return {
        "origen": origen,
        "destino": destino,
        "total_filas": len(filas),
        "nuevas": len(validas),
        "ya_existentes": len(ya_existentes),
        "duplicadas": duplicadas,
        "incompatibilidades": incompatibilidades,
        "advertencias": advertencias,
        "muestra": validas[:5],
        "incluye_historial": False,
    }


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
    cli.add_argument("--previsualizar", action="store_true",
                     help="Devolver vista previa JSON sin escribir ni abortar ante duplicados.")
    try:
        args = cli.parse_args()
        if args.previsualizar:
            if args.salida is not None:
                raise ValueError("--previsualizar no escribe archivos; omite --salida.")
            print(json.dumps(previsualizar_intercambio(args.entrada, args.origen, args.destino),
                             ensure_ascii=False, indent=2))
        else:
            total = convertir(args.entrada, args.origen, args.destino, args.salida)
            print(total, "tarjeta válida" if total == 1 else "tarjetas válidas")
    except (ValueError, OSError, TypeError, KeyError) as error:
        cli.error(str(error))
