"""Regenera la tabla de avances de las fuentes distribuidas con el visor.
Solo se necesita fonttools[woff] al cambiar de fuentes, nunca para compilar.
"""
from pathlib import Path
import json
from fontTools.ttLib import TTFont

here = Path(__file__).resolve().parent
fonts = here.parents[1] / "web/taller/vendor/excalidraw/fonts"
chars = "".join(map(chr, range(32, 127))) + "¡¿ÁÉÍÓÚÜÑáéíóúüñ·²³°−×÷πθ"
data = {"chars": chars}
for family, name in [(5, "Excalifont"), (7, "Lilita"), (8, "ComicShanns")]:
    widths = {}
    for file in sorted((fonts / name).glob("*.woff2")):
        font = TTFont(file)
        for code, glyph in font.getBestCmap().items():
            widths[chr(code)] = round(1000 * font["hmtx"][glyph][0] / font["head"].unitsPerEm)
    data[family] = [widths.get(c) for c in chars]
(here / "metricas.json").write_text(json.dumps(data, ensure_ascii=False) + "\n", encoding="utf8")
