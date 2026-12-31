"""Servidor sin API para comprobar el artefacto bajo la ruta de proyecto."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

BASE = "/biblioteca-repasos/"
SITE = Path(__file__).resolve().parents[1] / "_site"


class Sitio(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def send_head(self):
        if not urlsplit(self.path).path.startswith(BASE):
            self.send_error(404)
            return None
        self.path = self.path[len(BASE)-1:]
        return super().send_head()


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", 18866), Sitio).serve_forever()
