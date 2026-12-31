"""Filtrar la salida de un comando del proyecto antes de enviarla a CI."""
from pathlib import Path
import subprocess
import sys

from herramientas.privacidad import revisar


def filtrar(datos):
    datos = datos.replace(str(Path.cwd()).encode() + b"/", b"./")
    if revisar("salida-ci.txt", datos):
        raise ValueError("Salida de CI retenida por privacidad")
    return datos


if __name__ == "__main__":
    proceso = subprocess.run(sys.argv[1:], stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    try:
        sys.stdout.buffer.write(filtrar(proceso.stdout))
    except ValueError as error:
        sys.exit(str(error))
    sys.exit(proceso.returncode)
