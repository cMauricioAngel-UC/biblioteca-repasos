"""Revisar el candidato, el índice Git o la salida de una distribución sin revelar valores."""
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import subprocess

DEMOS = {"demo-calculo", "demo-vectores"}
# Únicos PNG de la base pública. La procedencia aún requiere revisión humana.
CAPTURAS = {
    "docs/screenshots/home-desktop.png": "4dcc04135df6d7fe92f57520862a709d57cedf82d8565425059b555439d81667",
    "docs/screenshots/mobile-course.png": "86a331bd7a9f6f796ec51a3addb6d91b79f720e4a507032620fc64095a52ba5a",
    "docs/screenshots/practice-split.png": "c15956feb629e6b7ff922dbaca3ab28f5b30f3085333776a619acef307786bc0",
    "docs/screenshots/printable-sheet.png": "de8d1a677a31d3d7fa56b21be25289ba07015c748b84a599050a64ea88dea45c",
    "docs/screenshots/theory-graph.png": "7ec398921216fbc390fc86b521f4539a16624dc1e013d4fb370ed383b05af0ea",
}
PRIVADO = re.compile(
    rb"/(?:home|Users)/[\w.-]+/|\b[\w.+-]{1,128}@local\b|[A-Z]:\\Users\\[^\\]+\\"
    rb"|-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----|gh[pousr]_[a-z0-9]{30,}"
    rb"|github_pat_[\w]{40,}|sk-[a-z0-9_-]{32,}|(?-i:\bAKIA[A-Z0-9]{16}\b)", re.I)
EXCLUIDO = re.compile(
    r"(^|/)(?:data|test-results|playwright-report|node_modules|\.git|\.env[^/]*|__pycache__)(/|$)"
    r"|\.(?:pdf|db|sqlite3?|log|trace|pyc|pem|key)$|-(?:wal|shm|journal)$|contenido/libros\.json$", re.I)


def revisar(nombre, contenido):
    ruta = PurePosixPath(nombre)
    if ruta.is_absolute() or ".." in ruta.parts or "\\" in nombre or EXCLUIDO.search(nombre):
        return "ruta excluida"
    if PRIVADO.search(nombre.encode()) or PRIVADO.search(contenido):
        return "dato sensible"
    if b"%PDF-" in contenido[:1024] or contenido.startswith(b"SQLite format 3"):
        return "documento o base"
    if (ruta.suffix.lower() in {".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".bmp"}
            or contenido.startswith((b"\x89PNG", b"\xff\xd8\xff", b"GIF8")) or contenido[8:12] == b"WEBP"):
        if CAPTURAS.get(nombre) != hashlib.sha256(contenido).hexdigest():
            return "imagen sin revisión"
    if "cursos" in ruta.parts[:-1] and ruta.parts[ruta.parts.index("cursos") + 1] not in DEMOS:
        return "curso inesperado"
    if ruta.name in {"repasos.json", "indice-agente.json"}:
        try:
            ids = [item["id"] for item in json.loads(contenido)["collections"]]
            if set(ids) != DEMOS or len(ids) != len(DEMOS):
                return "colecciones inesperadas"
        except (KeyError, ValueError, TypeError):
            return "catálogo ilegible"


def archivos(directorio=None, indice=False):
    if directorio:
        if not directorio.is_dir() or directorio.is_symlink():
            raise ValueError("directorio inválido")
        for p in directorio.rglob("*"):
            if p.is_symlink() or not (p.is_dir() or p.is_file()):
                raise ValueError("enlace o archivo especial")
            if p.is_file():
                yield p.relative_to(directorio).as_posix(), p.read_bytes()
        return
    cmd = ["git", "ls-files", "-z", "--cached"]
    cmd += ["--stage"] if indice else ["--others", "--exclude-standard"]
    for registro in subprocess.check_output(cmd).split(b"\0"):
        if not registro:
            continue
        if indice:
            datos, nombre = registro.split(b"\t", 1)
            modo, objeto, etapa = datos.split()
            if not modo.startswith(b"100") or etapa != b"0":
                raise ValueError("índice con enlaces o conflictos")
            yield nombre.decode(), subprocess.check_output(["git", "cat-file", "blob", objeto])
        else:
            p = Path(registro.decode())
            if p.is_symlink() or any(a.is_symlink() for a in p.parents):
                raise ValueError("enlace")
            if p.exists():
                yield str(p), p.read_bytes()


def comprobar(entradas):
    cantidad = 0
    for nombre, contenido in entradas:
        cantidad += 1
        fallo = revisar(nombre, contenido)
        if fallo:
            raise ValueError(f"entrada {cantidad}: {fallo}")
    if not cantidad:
        raise ValueError("sin archivos")
    return cantidad


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    modo = cli.add_mutually_exclusive_group()
    modo.add_argument("--dir", type=Path)
    modo.add_argument("--index", action="store_true")
    args = cli.parse_args()
    try:
        print(comprobar(archivos(args.dir, args.index)), "archivos revisados")
    except ValueError as error:
        cli.error(str(error))
