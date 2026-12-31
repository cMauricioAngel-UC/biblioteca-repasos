import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from herramientas import obsidian, paquetes


class Notas(unittest.TestCase):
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
