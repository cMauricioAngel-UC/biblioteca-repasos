"""Puente de solo lectura con el servidor. No inicia HTTP ni abre SQLite."""
import base64
from io import BytesIO
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import servidor


def validar(data):
    if len(data) > servidor.MAX_SCENE_BYTES:
        raise ValueError("Escena demasiado grande para el servidor.")
    scene = json.loads(data)
    servidor.scene_payload(scene)
    for element in scene["elements"]:
        if element["type"] == "embeddable":
            url = urlsplit(element["link"])
            path = url.path
            if path == "/web/libros/index.html":
                args = parse_qs(url.query)
                book = servidor.BOOK_BY_ID.get(args["id"][0])
                if not book or not 1 <= int(args["pagina"][0]) <= book["paginas"]:
                    raise ValueError("Libro desconocido o página fuera de rango.")
            if path.startswith("/libros/") and not any(b["archivo"] == path for b in servidor.BOOKS):
                raise ValueError(f"PDF sin registrar en servidor.py: {path}")
    for file in scene["files"].values():
        raw = base64.b64decode(file["dataURL"].split(",", 1)[1], validate=True)
        if file["mimeType"] in ("image/png", "image/webp"):
            from PIL import Image
            with Image.open(BytesIO(raw)) as image:
                if (image.size != (file["width"], file["height"]) or image.n_frames != 1
                        or Image.MIME[image.format] != file["mimeType"]):
                    raise ValueError("Formato o dimensiones de imagen incorrectos.")
                image.load()
            continue
        root = ET.fromstring(raw)
        if root.tag != "{http://www.w3.org/2000/svg}svg":
            raise ValueError("Se requiere un SVG con espacio de nombres.")
        for node in root.iter():
            for key, value in node.items():
                if key.split("}")[-1] == "href" and not value.startswith("#"):
                    raise ValueError("La figura necesita recursos externos.")


if __name__ == "__main__":
    try:
        validar(sys.stdin.buffer.read())
    except (ValueError, ET.ParseError, OSError) as error:
        sys.exit(str(error))
