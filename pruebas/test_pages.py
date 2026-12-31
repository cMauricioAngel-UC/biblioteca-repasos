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


class Sitio(unittest.TestCase):
    def test_distribucion(self):
        from herramientas.pages import construir, INVENTARIO, RAIZ
        from tempfile import TemporaryDirectory
        from hashlib import sha256
        import shutil
        import json
        with TemporaryDirectory() as d:
            copia = Path(d).resolve() / "origen"
            for archivo in INVENTARIO.read_text().splitlines():
                (copia / archivo).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(RAIZ / archivo, copia / archivo)
            (copia / "web/privado.js").write_text("privado")
            def inventario(nombre):
                sitio = copia.parent / nombre
                construir(sitio, raiz=copia)
                return {p.relative_to(sitio).as_posix(): sha256(p.read_bytes()).digest()
                        for p in sitio.rglob("*") if p.is_file()}
            archivos = inventario("uno")
            self.assertEqual(archivos, inventario("dos"))
            self.assertIn("index.html", archivos)
            self.assertNotIn("web/privado.js", archivos)
            self.assertEqual([a for a in archivos if a.startswith("contenido/")], ["contenido/repasos.json"])
            datos = json.loads((copia.parent / "uno/contenido/repasos.json").read_text())
            def verificar(obj):
                if isinstance(obj, dict):
                    for k, v in obj.items():
                        if k in {"src", "diagram"}:
                            self.assertTrue(v.split("?")[0].removeprefix("/biblioteca-repasos/") in archivos, v)
                        verificar(v)
                elif isinstance(obj, list):
                    for elemento in obj:
                        verificar(elemento)
            verificar(datos)
