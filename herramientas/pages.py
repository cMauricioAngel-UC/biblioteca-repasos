"""Preparar únicamente los recursos públicos para una base de GitHub Pages."""
import re

# Rutas literales en entradas, módulos, CSS y campos de datos de la demo.
# No reescribir divisiones, separadores de arrays, rutas API ni URLs externas.
RUTAS = re.compile(r"""(?P<abre>["'`(])/(?=web/|recursos/|pizarras/|\?|#)""")
INICIO = re.compile(r"""(?P<abre>href=["']|return "|assign\("|replace\(")/(?=["'])""")


def validar_base(base):
    if not re.fullmatch(r"/(?:[a-zA-Z0-9_-]+/)*", base):
        raise ValueError("La base debe ser una ruta de directorio del mismo sitio.")
    return base


def prefijar(texto, base):
    validar_base(base)
    if base == "/":
        return texto
    def reemplazar(m):
        return m["abre"] + base
    return INICIO.sub(reemplazar, RUTAS.sub(reemplazar, texto))
