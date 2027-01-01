"""Prueba opcional del motor oficial en una colección nueva, sin AnkiWeb."""
from importlib.metadata import version
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from anki.collection import Collection, ImportCsvRequest

from herramientas import tarjetas


class IntercambioAnki(unittest.TestCase):
    def test_dos_notas_de_ida_y_vuelta(self):
        ejemplo = Path(__file__).resolve().parent / "ejemplos" / "doble.md"
        pares = tarjetas.leer(ejemplo, "nota") + [
            tarjetas.Tarjeta('¿Orden, "π" y x?', 'a < b & "c" > d')]
        with TemporaryDirectory() as tmp:
            carpeta = Path(tmp).resolve()
            entrada = carpeta / "entrada.txt"
            salida = carpeta / "salida.txt"
            tarjetas.escribir(entrada, pares, "anki")
            coleccion = Collection(str(carpeta / "prueba.anki2"))
            try:
                meta = coleccion.get_csv_metadata(str(entrada), None)
                self.assertFalse(meta.is_html)
                informe = coleccion.import_csv(ImportCsvRequest(path=str(entrada), metadata=meta))
                self.assertEqual(len(informe.log.new), 2)
                total = coleccion.export_note_csv(
                    out_path=str(salida), limit=None, with_html=False, with_tags=False,
                    with_deck=False, with_notetype=False, with_guid=False)
                self.assertEqual(total, 2)
                self.assertCountEqual(tarjetas.leer(salida, "anki"), pares)
            finally:
                coleccion.close()


if __name__ == "__main__":
    print("Motor Anki", version("anki"))
    unittest.main()
