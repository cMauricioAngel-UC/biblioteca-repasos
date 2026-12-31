"""Prueba de integración POSIX con el wheel local y perfiles temporales."""
import argparse
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from test_perfil import arranque


def probar(wheel):
    for herramienta in (["uvx", "--from"], ["pipx", "run", "--spec"]):
        comando = [*herramienta, str(wheel.resolve(strict=True)), "biblioteca-repasos"]
        with TemporaryDirectory() as tmp:
            raiz = Path(tmp)
            ayuda = subprocess.check_output([*comando, "--help"], text=True, cwd=raiz, timeout=120)
            if "--database" not in ayuda:
                raise ValueError("No se encontró la interfaz de consola")
            for guardar in (True, False):
                if arranque(comando, raiz, "estudio", guardar) != "borrador":
                    raise ValueError("No se recuperó el borrador")
            if arranque(comando, raiz, "segundo"):
                raise ValueError("El progreso cruzó perfiles")
            print(herramienta[0], "OK")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("wheel", type=Path)
    probar(cli.parse_args().wheel)
