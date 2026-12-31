"""Smoke de arranque y persistencia desde una carpeta sin fuentes."""
import json
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]


def arranque(comando, raiz, perfil, guardar=False):
    env = dict(os.environ, BIBLIOTECA_DATOS=str(raiz/perfil), PYTHONDONTWRITEBYTECODE="1")
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        puerto = sock.getsockname()[1]
    url = f"http://127.0.0.1:{puerto}/"
    with subprocess.Popen([*comando, "--port", str(puerto)], env=env, cwd=raiz,
                          stdout=subprocess.PIPE, text=True, start_new_session=True) as servidor:
        try:
            if url not in servidor.stdout.readline():
                raise RuntimeError("El servidor no anunció la dirección prevista")
            for recurso in ("", "web/vendor/katex/katex.min.js", "web/editorial/lamina.html?id=demo-hoja-funciones",
                            "pizarras/demo/mapa-vectores.excalidraw"):
                with urlopen(url+recurso, timeout=5) as respuesta:
                    assert respuesta.status == 200 and respuesta.read()
            tema = "demo-calc-unicidad"
            datos = json.dumps(dict(event="draft", topicId=tema, draft="borrador")).encode() if guardar else None
            req = Request(url+"api/progreso", datos, headers={"Content-Type":"application/json"})
            with urlopen(req, timeout=5) as resp:
                return json.load(resp)["topics"].get(tema, {}).get("draft")
        finally:
            if servidor.poll() is None:
                os.killpg(servidor.pid, signal.SIGINT)
            try:
                codigo = servidor.wait(timeout=8)
            except subprocess.TimeoutExpired:
                os.killpg(servidor.pid, signal.SIGKILL)
                raise
            if codigo not in (0, -signal.SIGINT, 130):
                raise RuntimeError(f"Cierre inesperado ({codigo})")


class Perfil(unittest.TestCase):
    @unittest.skipUnless(os.name == "posix", "Señales de grupo en POSIX")
    def test_dos_perfiles(self):
        with TemporaryDirectory() as tmp:
            raiz = Path(tmp)
            cmd = [sys.executable, str(ROOT/"servidor.py")]
            self.assertEqual(arranque(cmd, raiz, "a", True), "borrador")
            self.assertIsNone(arranque(cmd, raiz, "b"))
            self.assertEqual(arranque(cmd, raiz, "a"), "borrador")
            self.assertTrue((raiz/"a/progreso.sqlite3").is_file())
