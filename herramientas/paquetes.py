"""Validar paquetes de texto locales. Solo el compilador del clon procesa los datos."""
import argparse
import json
from pathlib import Path
import re
from tempfile import TemporaryDirectory
import importlib.util

RAIZ = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("compilador", RAIZ / "herramientas/compilar-curso.py")
compilador = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(compilador)
ID = re.compile(r"[a-z0-9][a-z0-9_-]{0,99}")
RECURSOS = {
    "/pizarras/demo/mapa-vectores.excalidraw", "/recursos/demo/componentes.svg",
    "/recursos/demo/ortogonal.svg", "/recursos/demo/recta-vertical.svg",
    "/web/editorial/laboratorios/05-simulacro-cronometrado.html?curso=CALC",
    "/web/editorial/lamina.html?id=demo-hoja-funciones",
}


def leer(ruta):
    return json.loads(ruta.read_text(encoding="utf-8"))


def copiar(raiz, nombre, destino):
    ruta = raiz / nombre
    if (Path(nombre).is_absolute() or "\\" in nombre or ".." in Path(nombre).parts
            or ruta.resolve() != ruta or not ruta.is_file() or ruta.suffix not in (".md", ".json")):
        raise ValueError("Ruta de fuente inválida")
    salida = destino / nombre
    salida.parent.mkdir(exist_ok=True, parents=True)
    if salida.exists():
        raise ValueError("Fuente repetida")
    with salida.open("xb") as f:
        f.write(ruta.read_bytes())


def recursos(objeto):
    if isinstance(objeto, dict):
        for clave, valor in objeto.items():
            if clave in {"src", "diagram", "openingPhoto"} and isinstance(valor, str):
                yield valor
            yield from recursos(valor)
    elif isinstance(objeto, list):
        for valor in objeto:
            yield from recursos(valor)


def preparar(origen, temporal, catalogo):
    raiz = origen.absolute()
    if raiz.resolve() != raiz:
        raise ValueError("Origen no canónico")
    fuentes = temporal / "fuentes"
    for nombre in ["curso.json", "paquete.json"]:
        copiar(raiz, nombre, fuentes)
    meta = leer(fuentes / "paquete.json")
    curso = leer(fuentes / "curso.json")
    if meta.get("version") != 1 or curso.get("schemaVersion") != 2:
        raise ValueError("Versión de paquete o de curso incompatible")
    if not all(isinstance(meta.get(k), str) and meta[k].strip() for k in ("origen", "licencia")):
        raise ValueError("Faltan procedencia o licencia")
    cid = curso["collectionId"]
    if not ID.fullmatch(cid):
        raise ValueError("ID inválido")
    for nombre in curso["weeks"]:
        copiar(raiz, nombre, fuentes)
    ruta = temporal / "repasos.json"
    ruta.write_text(json.dumps(catalogo), encoding="utf-8")
    try:
        for verificar in (False, True):
            compilador.compile_course(fuentes, ruta, RAIZ, check=verificar, emit_manifest=True)
    except compilador.CompileError as error:
        raise ValueError(str(error)) from error
    resultado = next(c for c in leer(ruta)["collections"] if c["id"] == cid)
    ids = {t["id"] for t in resultado["topics"]}
    if not all(ID.fullmatch(i) for i in ids):
        raise ValueError("ID de tema inválido")
    for tema, previos in meta["dependencias"].items():
        if tema not in ids or not isinstance(previos, list) or tema in previos or not set(previos) <= ids:
            raise ValueError("Referencia rota")
    declarados = set(meta["recursos"])
    if not declarados <= RECURSOS or set(recursos(resultado)) != declarados:
        raise ValueError("Inventario de recursos incompatible")
    return resultado, meta


def validar(origen):
    with TemporaryDirectory() as tmp:
        return preparar(origen, Path(tmp), {"collections": []})[0]["id"]


def instalar(origen, destino, aplicar=False):
    """Una sola escritura visible cambia la generación activa. Instalar en serie."""
    import hashlib

    actual = destino / "actual"
    anterior = actual.read_text().strip() if actual.is_file() else None
    if anterior and not re.fullmatch("[0-9a-f]{64}", anterior):
        raise ValueError("Puntero inválido")
    base = destino / anterior if anterior else None
    catalogo = leer(base/"repasos.json") if base else {"collections":[]}
    propietarios = leer(base/"paquetes.json") if base else {}
    with TemporaryDirectory() as tmp:
        temporal = Path(tmp)
        curso, meta = preparar(origen, temporal, catalogo)
        cid = curso["id"]
        if cid in propietarios and propietarios[cid]["origen"] != meta["origen"]:
            raise ValueError("Conflicto de procedencia")
        antes = next((c for c in catalogo["collections"] if c["id"] == cid), {"topics":[]})
        viejos = {t["id"]:t for t in antes["topics"]}
        nuevos = {t["id"]:t for t in curso["topics"]}
        if viejos.keys() - nuevos.keys():
            raise ValueError("La actualización elimina ID existentes")
        plan = {"altas":sorted(nuevos.keys()-viejos.keys()),
                "cambios":sorted(k for k in viejos if viejos[k] != nuevos[k])}
        propietarios[cid] = meta
        archivos = {nombre:(temporal/nombre).read_bytes() for nombre in ("repasos.json","indice-agente.json")}
        archivos["paquetes.json"] = json.dumps(propietarios, sort_keys=True).encode()
        for nombre in propietarios:
            ruta = temporal/"fuentes/dist/manifest.json" if nombre == cid else base/("manifest-"+nombre+".json")
            archivos["manifest-"+nombre+".json"] = ruta.read_bytes()
        huellas = {k:hashlib.sha256(v).hexdigest() for k,v in archivos.items()}
        revision = hashlib.sha256(json.dumps(huellas, sort_keys=True).encode()).hexdigest()
        plan.update(anterior=anterior, revision=revision)
        if not aplicar or revision == anterior:
            return plan
        destino.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=destino) as staging:
            salida = Path(staging)/"revision"
            salida.mkdir()
            for nombre, datos in archivos.items():
                (salida/nombre).write_bytes(datos)
            generacion = destino/revision
            if not generacion.exists():
                salida.rename(generacion)
            if any((generacion/k).read_bytes() != v for k,v in archivos.items()):
                raise ValueError("Revisión incompleta")
            puntero = Path(staging)/"actual"
            puntero.write_text(revision)
            puntero.replace(actual)
        return plan


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("origen", type=Path)
    cli.add_argument("--aplicar", action="store_true")
    args = cli.parse_args()
    try:
        print(json.dumps(instalar(args.origen, RAIZ/"data/paquetes", args.aplicar), indent=2))
    except (KeyError, ValueError, TypeError, OSError) as error:
        cli.error(str(error))
