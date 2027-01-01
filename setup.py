"""Use the same read-only assets from the checkout and the installed wheel."""
from pathlib import Path
from setuptools import setup
from setuptools.command.build_py import build_py


class Servidor(build_py):
    def find_package_modules(self, package, package_dir):
        return [(package, "servidor", "servidor.py")]


recursos = Path("herramientas/distribucion.txt").read_text(encoding="utf-8").splitlines()
for nombre in recursos:
    ruta = Path(nombre)
    if not ruta.is_file() or ruta.resolve() != Path.cwd()/ruta or ".." in ruta.parts or ruta.is_absolute():
        raise ValueError("Recurso de distribución ausente o fuera del clon")

setup(packages=["biblioteca_repasos"], package_dir={"biblioteca_repasos": "."},
      package_data={"biblioteca_repasos": recursos}, include_package_data=False,
      # Evitar incluir la cuenta de quien genera la distribución en el TAR.
      options={"sdist": {"owner": "root", "group": "root"}},
      cmdclass={"build_py": Servidor})
