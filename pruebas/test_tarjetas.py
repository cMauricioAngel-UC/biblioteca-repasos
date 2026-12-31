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
