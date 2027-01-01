from io import BytesIO
import tarfile
import unittest
import zipfile

from herramientas.candidato import inspeccionar, miembros
from herramientas.registro_ci import filtrar


def comprimir(formato, nombre, datos):
    flujo = BytesIO()
    if formato in ("git", "sdist"):
        with tarfile.open(mode="w:gz" if formato == "sdist" else "w", fileobj=flujo) as tar:
            archivo = tarfile.TarInfo(nombre)
            archivo.size = len(datos)
            tar.addfile(archivo, BytesIO(datos))
    else:
        with zipfile.ZipFile(flujo, "w", zipfile.ZIP_DEFLATED) as zip_:
            zip_.writestr(nombre, datos)
    return flujo.getvalue()


class Candidato(unittest.TestCase):
    def test_artefactos(self):
        privado = b"ejemplo@" + b"local"
        for tipo in ("git", "sdist", "wheel", "pages"):
            with self.subTest(tipo=tipo):
                self.assertEqual(inspeccionar(miembros(comprimir(tipo, "datos", b"demo"))),
                                 {"datos": b"demo"})
                for nombre, contenido in [("datos", privado), ("../fuera", b"demo"),
                                          ("objeto", comprimir("wheel","datos",privado))]:
                    with self.assertRaises(ValueError):
                        inspeccionar(miembros(comprimir(tipo,nombre,contenido)))

    def test_registro(self):
        self.assertEqual(filtrar(b"demo"), b"demo")
        with self.assertRaises(ValueError):
            filtrar(b"ejemplo@" + b"local")
