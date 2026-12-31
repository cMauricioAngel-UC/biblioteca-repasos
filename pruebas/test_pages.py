import unittest
from pathlib import Path
from herramientas.pages import prefijar


class Rutas(unittest.TestCase):
    def test_base(self):
        for base in ["/", "/biblioteca-repasos/"]:
            for ruta in ["", "?curso=demo-vectores&vista=mapa", "web/index.html?q=x#bloque/x",
                         "web/compartido/datos.js", "recursos/demo/componentes.svg",
                         "pizarras/demo/mapa-vectores.excalidraw"]:
                html = f'href="/{ruta}"'
                esperado = f'href="{base}{ruta}"'
                self.assertEqual(prefijar(html, base), esperado)
                self.assertEqual(prefijar(esperado, base), esperado)
            enlaces = prefijar(Path("web/compartido/rutas.js").read_text(), base)
            self.assertIn(f'return "{base}?', enlaces)
            self.assertIn(f'return "{base}web/index.html?', enlaces)
            self.assertIn('join("/")', enlaces)
            self.assertIn('url(' + base + 'web/', prefijar('url(/web/f.woff2)', base))
            self.assertIn('import("' + base + 'web/', prefijar('import("/web/tema.js")', base))
        for base in ["//otro/", "/../", "https://otro/", "/ruta"]:
            with self.assertRaises(ValueError):
                prefijar("", base)
