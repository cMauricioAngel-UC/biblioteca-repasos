import os
import unittest
from unittest.mock import patch
import servidor


class Dias(unittest.TestCase):
    def test_medianoche(self):
        for nombre, dias in [("UTC", [1,2,2,2]), ("America/Lima", [1,1,1,2]), ("invalida", [1,2,2,2])]:
            with patch.dict(os.environ, BIBLIOTECA_TZ=nombre), patch.object(servidor, "STUDY_TZ", servidor._resolve_local_tz()):
                marcas = ("01T23:59", "02T00:00", "02T04:59", "02T05:00")
                self.assertEqual([int(servidor.study_day("2026-01-"+m+":00Z")[-2:]) for m in marcas], dias)
