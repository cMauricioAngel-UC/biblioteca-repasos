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

    def test_rechaza_identidad_del_equipo_en_tar(self):
        for campo, valor in (("uname", "persona"), ("gname", "grupo"), ("uid", 1001), ("gid", 1001)):
            with self.subTest(campo=campo):
                flujo = BytesIO()
                with tarfile.open(mode="w:gz", fileobj=flujo) as tar:
                    entrada = tarfile.TarInfo("datos")
                    setattr(entrada, campo, valor)
                    tar.addfile(entrada)
                with self.assertRaisesRegex(ValueError, "propietario"):
                    inspeccionar(miembros(flujo.getvalue()))

    def test_registro(self):
        self.assertEqual(filtrar(b"demo"), b"demo")
        with self.assertRaises(ValueError):
            filtrar(b"ejemplo@" + b"local")
