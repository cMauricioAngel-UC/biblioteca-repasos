from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from herramientas.privacidad import archivos, comprobar


class Privacidad(unittest.TestCase):
    def test_rechaza_cada_senuelo(self):
        casos = [
            ("x", b"%P" + b"DF-1.7"), ("x", b"SQLite format " + b"3\0"),
            ("x-wal", b""), ("x-shm", b""), ("x", b"/ho" + b"me/prueba/f"),
            ("x", b"ejemplo@" + b"local"), ("x", b"ghp_" + b"x"*36),
            ("x.png", b""), ("repasos.json", b'{"collections":[{"id":"extra"}]}'),
            ("contenido/cursos/extra/curso.json", b"{}"),
        ]
        for nombre, datos in casos:
            with self.subTest(nombre=nombre), TemporaryDirectory() as d:
                raiz = Path(d)
                p = raiz / nombre
                p.parent.mkdir(exist_ok=True, parents=True)
                p.write_bytes(datos)
                with self.assertRaises(ValueError):
                    comprobar(archivos(raiz))
        with TemporaryDirectory() as d:
            raiz = Path(d)
            (raiz / "link").symlink_to(raiz.parent)
            with self.assertRaises(ValueError):
                comprobar(archivos(raiz))
