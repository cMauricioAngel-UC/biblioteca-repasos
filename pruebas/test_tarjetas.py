from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from herramientas import tarjetas as t


class Tarjetas(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.entrada = Path(tmp.name)/"entrada"
        self.salida = Path(tmp.name)/"salida"

    def test_texto(self):
        datos = [t.Tarjeta('¿"á", $x$?', 'uno\tdos\ntres'), t.Tarjeta("π","<i>texto</i>")]
        for fmt in ("csv", "tsv"):
            t.escribir(self.entrada, datos, fmt)
            self.entrada.write_bytes(b"\xef\xbb\xbf" + self.entrada.read_bytes())
            self.assertEqual(t.convertir(self.entrada, fmt, fmt), 2)
            self.assertFalse(self.salida.exists())
            self.assertEqual(t.leer(self.entrada, fmt), datos)
            self.entrada.unlink()

    def test_errores(self):
        for fila in ["a,b", "c,", "a,b,c", " =1+1,b", "x,@SUM()", '"a,b']:
            self.entrada.write_text("a,b\r\n"+fila)
            with self.subTest(fila=fila), self.assertRaisesRegex(ValueError, "2:"):
                t.convertir(self.entrada, "csv", "tsv", self.salida)
            self.assertFalse(self.salida.exists())

    def test_anki_texto_y_cabeceras(self):
        pares = [('¿Más, texto?', 'a < b & "c" > d'), ("π", "uno\n#dos")]
        t.escribir(self.entrada, pares, "anki")
        texto = self.entrada.read_text(encoding="utf-8")
        self.assertTrue(texto.startswith("#separator:tab\n#html:false\n"))
        self.assertEqual(t.leer(self.entrada, "anki"), pares)
        for cabecera in ("", "\ufeff#separator:tab\r\n#html:false\r\n"):
            self.entrada.write_text(cabecera + 'a\tb\n', encoding="utf-8")
            self.assertEqual(t.leer(self.entrada, "anki"), [("a", "b")])
        for cabecera in ("#separator:comma", "#html:true", "#tags column:3", "#deck:Otras",
                         "#html:false\n#html:false", "#desconocida"):
            self.entrada.write_text(cabecera + "\na\tb\n", encoding="utf-8")
            with self.subTest(cabecera=cabecera), self.assertRaisesRegex(ValueError, "Cabecera"):
                t.convertir(self.entrada, "anki", "csv", self.salida)
            self.assertFalse(self.salida.exists())

    def test_anki_pregunta_repetida_no_sobrescribe(self):
        for a, b in [("uno", "uno"), ("niño", "nin\u0303o"), ("a\nb", "a b")]:
            self.entrada.unlink(missing_ok=True)
            t.escribir(self.entrada, [(a, "1"), (b, "2")], "csv")
            with self.subTest(a=a), self.assertRaisesRegex(ValueError, "Fila 2.*fila 1"):
                t.convertir(self.entrada, "csv", "anki", self.salida)
            self.assertFalse(self.salida.exists())

    def test_nota_a_quizlet_y_anki(self):
        ejemplo = Path(__file__).parent / "ejemplos" / "doble.md"
        nota = self.entrada.with_suffix(".md")
        ficha = nota.with_suffix(".json")
        ficha.write_bytes(ejemplo.with_suffix(".json").read_bytes())
        texto = ejemplo.read_text(encoding="utf-8").replace("Cada caja", "Cada [[Número|caja]]")
        nota.write_text(texto, encoding="utf-8")
        for formato in ("anki", "quizlet"):
            self.assertEqual(t.convertir(nota, "nota", formato, self.salida), 1)
            self.assertEqual(t.leer(self.salida, formato), [
                ("Cada caja contiene tres lápices. ¿Cuántos hay en dos cajas iguales?",
                 "Hay seis lápices porque $3+3=6$.")])
            self.salida.unlink()
        self.assertEqual(nota.read_text(encoding="utf-8"), texto)
        for cambio in (texto.split("## Solución")[0], texto + "\n## Solución\nOtra",
                       texto.replace("Número", "Pendiente"), texto.replace("Hay seis", "=1+1")):
            nota.write_text(cambio, encoding="utf-8")
            with self.assertRaises(ValueError):
                t.convertir(nota, "nota", "quizlet", self.salida)
            self.assertFalse(self.salida.exists())

    def test_perfiles(self):
        for fmt in ("anki", "quizlet"):
            pares = [("Área","base por altura"), ("¿Sí?",'"Sí"')]
            t.escribir(self.entrada, pares, fmt)
            if fmt == "quizlet":
                self.assertEqual(self.entrada.read_text(), 'Área\tbase por altura\n¿Sí?\t"Sí"\n')
            self.assertEqual(t.leer(self.entrada, fmt), pares)
            self.entrada.unlink()
            self.entrada.write_text("a\tb\thistorial\n")
            with self.assertRaises(ValueError):
                t.leer(self.entrada, fmt)
            self.entrada.unlink()
        for texto in ("a\tb", "a\nb"):
            with self.assertRaisesRegex(ValueError, "Fila 1"):
                t.escribir(self.salida, [(texto,"c")], "quizlet")
            self.assertFalse(self.salida.exists())
            t.escribir(self.entrada, [(texto,"c")], "anki")
            self.assertEqual(t.leer(self.entrada, "anki"), [(texto,"c")])
            self.entrada.unlink()
