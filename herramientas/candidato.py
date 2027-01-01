"""Audita distribuciones propias sin extraerlas y contrasta versiones y licencias."""
import argparse
from email.parser import BytesParser
from io import BytesIO
import json
from pathlib import Path
import stat
import subprocess
import tarfile
import tomllib
import zipfile

from herramientas.privacidad import archivos, comprobar, revisar


def exigir(condicion, razon):
    if not condicion:
        raise ValueError(razon)


def miembros(datos):
    flujo = BytesIO(datos)
    es_zip = zipfile.is_zipfile(flujo)
    # En Python 3.11 la detección de ZIP puede dejar el cursor al final del TAR.
    flujo.seek(0)
    if es_zip:
        with zipfile.ZipFile(flujo) as z:
            exigir(not revisar("comentario", z.comment), "comentario privado")
            for item in z.infolist():
                exigir(not stat.S_ISLNK(item.external_attr >> 16), "enlace en ZIP")
                exigir(not revisar("metadatos", item.comment + item.extra), "metadatos privados")
                if item.is_dir():
                    exigir(not revisar(item.filename, b""), "directorio excluido")
                    continue
                exigir(item.file_size <= 64 * 1024**2, "entrada demasiado grande")
                yield item.filename, z.read(item)
    else:
        with tarfile.open(fileobj=flujo, mode="r:*") as tar:
            for item in tar:
                exigir(item.uid == item.gid == 0 and item.uname in ("", "root")
                       and item.gname in ("", "root"), "propietario no neutro en TAR")
                meta = [item.uname, item.gname, item.pax_headers, tar.pax_headers]
                exigir(not revisar("metadatos", json.dumps(meta, ensure_ascii=False).encode()), "metadatos privados")
                if item.isdir():
                    exigir(not revisar(item.name, b""), "directorio excluido")
                    continue
                exigir(item.isfile() and item.size <= 64 * 1024**2, "tipo o tamaño de entrada inválido")
                yield item.name, tar.extractfile(item).read()


def inspeccionar(entradas, nivel=0):
    exigir(nivel <= 3, "anidamiento excesivo")
    encontrados = {}
    for nombre, datos in entradas:
        exigir(nombre not in encontrados, "ruta duplicada")
        exigir(not revisar(nombre, datos), f"entrada {len(encontrados)+1} excluida")
        if (nombre.lower().endswith((".whl", ".zip", ".tar.gz", ".tar", ".tgz"))
                or datos.startswith((b"PK\x03\x04", b"\x1f\x8b")) or datos[257:262] == b"ustar"):
            inspeccionar(miembros(datos), nivel+1)
        encontrados[nombre] = datos
    exigir(encontrados, "contenedor vacío")
    return encontrados


def verificar(raiz, ficheros):
    proyecto = tomllib.loads((raiz/"pyproject.toml").read_text())["project"]
    version = proyecto["version"]
    lock = json.loads((raiz/"package-lock.json").read_bytes())
    for manifiesto in [json.loads((raiz/"package.json").read_bytes()), lock, lock["packages"][""]]:
        exigir(manifiesto["version"] == version and manifiesto["name"] == proyecto["name"],
               "versiones o nombres distintos")
    exigir(f"## [{version}]" in (raiz/"CHANGELOG.md").read_text(), "versión ausente del historial")
    prefijo = "biblioteca_repasos-" + version
    exigir(set(ficheros) == {prefijo + "-py3-none-any.whl", prefijo + ".tar.gz"}, "distribución inesperada")
    inventario = (raiz/"herramientas/distribucion.txt").read_text().splitlines()
    for nombre, datos in ficheros.items():
        paquete = inspeccionar(miembros(datos))
        wheel = nombre.endswith(".whl")
        base = prefijo + ".dist-info/" if wheel else prefijo + "/"
        cabecera = BytesParser().parsebytes(paquete[base + ("METADATA" if wheel else "PKG-INFO")])
        exigir(cabecera["Version"] == version and cabecera["Name"] == proyecto["name"] and
               cabecera["License-Expression"] == "MIT" and not cabecera["Requires-Dist"],
               "metadatos del paquete inesperados")
        for ruta in ("LICENSE", "THIRD_PARTY_NOTICES.md"):
            destino = base + ("licenses/" if wheel else "") + ruta
            exigir(paquete[destino] == (raiz/ruta).read_bytes(), "aviso de licencia distinto")
        recursos = "biblioteca_repasos/" if wheel else base
        if wheel:
            extras = {n for n in paquete if not n.startswith(base)}
            exigir(extras == {recursos+r for r in [*inventario, "servidor.py"]}, "recursos fuera del inventario")
        for ruta in [*inventario, "servidor.py"]:
            exigir(paquete[recursos+ruta] == (raiz/ruta).read_bytes(), "paquete desactualizado")
    print("Paquetes y licencias verificados", version)


def auditar(raiz):
    revision = subprocess.check_output(["git", "archive", "--format=tar", "HEAD"])
    historial = subprocess.check_output(["git", "log", "--format=%an %ae %cn %ce %B"])
    comprobar([("historial", historial)])
    git = inspeccionar(miembros(revision))
    pages = inspeccionar(archivos(raiz/"_site"))
    for ruta in ["LICENSE", "THIRD_PARTY_NOTICES.md"]:
        exigir(pages[ruta] == git[ruta] == (raiz/ruta).read_bytes(), "licencia ausente o distinta")
    print("Git y Pages verificados", len(git), len(pages))
    verificar(raiz, inspeccionar(archivos(raiz/"dist")))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--registro", type=Path, action="append")
    args = parser.parse_args()
    try:
        if args.registro:
            for registro in args.registro:
                comprobar([("salida-ci.txt", registro.read_bytes())])
            print("Registros comprobados", len(args.registro))
        else:
            auditar(Path.cwd())
    except (ValueError, KeyError, tarfile.TarError, zipfile.BadZipFile, OSError) as error:
        parser.error("revisión fallida: " + (str(error) if isinstance(error, ValueError) else type(error).__name__))
