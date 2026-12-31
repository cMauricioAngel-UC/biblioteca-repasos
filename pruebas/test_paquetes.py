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

    def test_instalacion(self):
        from unittest.mock import patch
        import servidor

        destino = self.raiz/"privado"
        plan = p.instalar(self.curso, destino)
        self.assertFalse(destino.exists())
        self.assertEqual(len(plan["altas"]), 2)
        inicial = p.instalar(self.curso, destino, True)["revision"]
        self.assertEqual(inicial, p.instalar(self.curso, destino, True)["revision"])
        estado = destino/"actual"
        anterior = {f.name:f.read_bytes() for f in (destino/inicial).iterdir()}
        tema = self.curso / p.leer(self.archivo)["weeks"][0]
        tid = p.leer(tema)["id"]
        db = servidor.connect(self.raiz/"test.sqlite3")
        self.addCleanup(db.close)
        db.execute("INSERT INTO topic_progress(topic_id,draft) VALUES(?,?)", (tid,"avance"))
        db.commit()
        tema.write_text(json.dumps({**p.leer(tema), "title":"Tema revisado"}))
        escribir = Path.write_bytes
        def falla(path, datos):
            if path.name == "indice-agente.json" and path.parent.name == "revision":
                raise OSError("fallo simulado")
            return escribir(path, datos)
        with patch.object(Path, "write_bytes", falla), self.assertRaises(OSError):
            p.instalar(self.curso, destino, True)
        self.assertEqual(estado.read_text(), inicial)
        self.assertEqual(anterior, {f.name:f.read_bytes() for f in (destino/inicial).iterdir()})
        self.assertEqual(p.instalar(self.curso, destino, True)["cambios"], [tid])
        _, ids = servidor.load_catalog(destino/estado.read_text()/"repasos.json")
        self.assertIn(tid, ids)
        self.assertEqual(db.execute("SELECT draft FROM topic_progress WHERE topic_id=?", (tid,)).fetchone()[0], "avance")
        self.meta.write_text(json.dumps({**p.leer(self.meta), "origen":"otro"}))
        with self.assertRaisesRegex(ValueError, "Conflicto"):
            p.instalar(self.curso, destino, True)

    def test_edicion_por_id(self):
        destino = self.raiz/"prueba"
        revision = p.instalar(self.curso, destino, True)["revision"]
        temas = p.leer(destino/revision/"indice-agente.json")["collections"][0]["topics"]
        elegido = temas[0]["id"]
        archivos = [self.curso / nombre for nombre in p.leer(self.archivo)["weeks"]]
        fuente, = (f for f in archivos if p.leer(f)["id"] == elegido)
        otros = {f:f.read_bytes() for f in self.curso.rglob("*") if f.is_file() and f != fuente}
        fuente.write_text(json.dumps({**p.leer(fuente), "title":"Título corregido"}))
        cambio = p.instalar(self.curso, destino, True)
        self.assertEqual(cambio["cambios"], [elegido])
        self.assertNotEqual(revision, cambio["revision"])
        for nombre in ("repasos.json", "indice-agente.json"):
            original = p.leer(destino/revision/nombre)
            nuevo = p.leer(destino/cambio["revision"]/nombre)
            original["collections"][0]["topics"][0]["title"] = "Título corregido"
            self.assertEqual(original, nuevo)
        self.assertEqual(otros, {f:f.read_bytes() for f in otros})
        self.assertEqual(cambio["revision"], p.instalar(self.curso, destino, True)["revision"])
