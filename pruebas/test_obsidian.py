import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from herramientas import obsidian, paquetes


class Notas(unittest.TestCase):
    def test_previsualizar_copia_editada(self):
        ejemplo = Path(__file__).parent / "ejemplos" / "doble.md"
        with TemporaryDirectory() as tmp:
            raiz = Path(tmp)
            nota, ficha = raiz / "Mi nota.md", raiz / "Mi nota.json"
            original = ejemplo.read_text(encoding="utf-8")
            nota.write_text("---\ntags: prueba\n---\n" + original.replace("tres", "cuatro")
                            .replace("seis", "ocho").replace("3+3=6", "4+4=8"), encoding="utf-8")
            datos = paquetes.leer(ejemplo.with_suffix(".json"))
            datos["meta"].update(id="otra-nota", unit=2, week=5)
            datos["sources"]["ejemplo"]["archivo"] = nota.name
            ficha.write_text(json.dumps(datos), encoding="utf-8")
            antes = {p.name:p.read_bytes() for p in raiz.iterdir()}
            curso, avisos = obsidian.previsualizar(nota)
            self.assertEqual(avisos, ["Propiedades omitidas"])
            tema, = curso["topics"]
            self.assertEqual((tema["id"], tema["unit"], tema["week"]), ("otra-nota", 2, 5))
            self.assertIn("cuatro lápices", tema["prompt"][0])
            self.assertIn("4+4=8", tema["solution"][0])
            self.assertIn("un valor", tema["theory"]["steps"][0]["body"][0])
            self.assertEqual(antes, {p.name:p.read_bytes() for p in raiz.iterdir()})

    def test_previsualizar_requiere_nota_revisada(self):
        ejemplo = Path(__file__).parent / "ejemplos" / "doble.md"
        with TemporaryDirectory() as tmp:
            nota = Path(tmp) / "ejemplo.md"
            ficha = nota.with_suffix(".json")
            nota.write_text("# Prueba", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Falta la ficha"):
                obsidian.previsualizar(nota)
            ficha.write_text('{"meta":{"sourceRef":"texto"}}', encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "lista de referencias"):
                obsidian.previsualizar(nota)
            ficha.write_bytes(ejemplo.with_suffix(".json").read_bytes())
            with self.assertRaisesRegex(ValueError, "consigna"):
                obsidian.previsualizar(nota)
            for marca, error in (("[[Otra]]", "enlaces"), ("![[Otra]]", "incrustaciones"),
                                 (r"$\comandodesconocido$", "KaTeX")):
                with self.subTest(marca=marca), self.assertRaisesRegex(ValueError, error):
                    nota.write_text(ejemplo.read_text(encoding="utf-8").replace("[[Número|valor]]", marca),
                                    encoding="utf-8")
                    obsidian.previsualizar(nota)

    def test_compilar_y_borrador(self):
        with TemporaryDirectory() as tmp:
            raiz = Path(tmp)
            nota = raiz/"nota.md"
            ficha = raiz/"datos.json"
            original = """---
tags: prueba
---
# El doble
## Definición
Un [[Número|valor]] y su [[t:doble]] $2x$. [[r#doble:Sumar dos veces el mismo valor.]]

## Consigna
Calcula el doble de $3$.
## Solución
$3+3=6$.
"""
            nota.write_text(original)
            datos = {"meta":{"id":"doble", "unit":1, "week":1, "points":1, "goal":"Duplicar",
                     "keyFact":"Sumar", "sourceRef":[{"sourceId":"libro","rango":"§1","cita":"El doble"}]},
                     "sources":{"libro":{"tipo":"libro","etiqueta":"Ejemplo sintético"}},
                     "enlaces":{"Número":"Número"}}
            ficha.write_text(json.dumps(datos))
            salida = raiz/"salida"
            r = obsidian.importar(nota, ficha, salida)
            self.assertEqual((r["pendientes"], len(r["avisos"])), ([],1))
            self.assertIn("Un valor y su [[t:doble]]", (salida/"tema.md").read_text())
            curso = dict(schemaVersion=2, collectionId="ejemplo", course="E", title="Ejemplo",
                         description="Ejemplo", units=[dict(number=1,title="Inicio")],
                         weeks=["tema.md"], sources=paquetes.leer(salida/"fuentes.json"))
            (salida/"curso.json").write_text(json.dumps(curso))
            (salida/"paquete.json").write_text(json.dumps(dict(version=1, origen="propio", licencia="MIT",
                                                            recursos=[], dependencias={})))
            self.assertEqual(paquetes.validar(salida), "ejemplo")
            self.assertEqual(nota.read_text(), original)
            nota.write_text("# Título\n```txt\n[[Número|valor]]\n```\n![[imagen]] [[ausente]]")
            ficha.write_text("{}")
            resultado = obsidian.importar(nota, ficha, raiz/"incompleto")
            self.assertIn("consigna", resultado["pendientes"])
            self.assertIn("sourceRef", resultado["pendientes"])
            self.assertEqual(len(resultado["avisos"]), 2)
            self.assertIn("[[Número|valor]]", (raiz/"incompleto/borrador.md").read_text())
            self.assertFalse((raiz/"repasos.json").exists())
