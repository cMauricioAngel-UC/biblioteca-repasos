import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
import unittest
from herramientas import paquetes as p


class Paquetes(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.raiz = Path(tmp.name)
        self.curso = self.raiz / "fuente"
        shutil.copytree(p.RAIZ / "contenido/cursos/demo-vectores", self.curso)
        self.archivo = self.curso / "curso.json"
        self.meta = self.curso / "paquete.json"

    def test_demos(self):
        for demo in ("demo-vectores", "demo-calculo"):
            self.assertEqual(p.validar(p.RAIZ/"contenido/cursos"/demo), demo)

    def test_limites(self):
        for archivo, campo, valor in (
            (self.meta, "version", 2), (self.meta, "recursos", []),
            (self.meta, "dependencias", {"demo-vec-componentes": ["ausente"]}),
            (self.archivo, "weeks", ["../fuente/curso.json"]),
            (self.archivo, "weeks", [str(self.meta)]),
            (self.archivo, "weeks", p.leer(self.archivo)["weeks"][:1]*2),
        ):
            contenido = archivo.read_bytes()
            archivo.write_text(json.dumps({**p.leer(archivo), campo:valor}))
            with self.subTest(campo=campo, valor=valor), self.assertRaises(ValueError):
                p.validar(self.curso)
            archivo.write_bytes(contenido)
        tema = self.curso / p.leer(self.archivo)["weeks"][0]
        otro = self.curso / p.leer(self.archivo)["weeks"][1]
        original = otro.read_bytes()
        otro.write_bytes(tema.read_bytes())
        with self.assertRaisesRegex(ValueError, "duplicado"):
            p.validar(self.curso)
        otro.write_bytes(original)
        tema.rename(self.raiz/"externo.json")
        tema.symlink_to(self.raiz/"externo.json")
        with self.assertRaises(ValueError):
            p.validar(self.curso)
