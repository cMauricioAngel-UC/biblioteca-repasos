#!/usr/bin/env python3
"""Servidor local de la Biblioteca de repasos (stdlib + SQLite)."""
from __future__ import annotations

import argparse
import csv
import gzip
try:
    import brotli
except ImportError:
    brotli = None
import hashlib
import io
import json
import mimetypes
import os
import re
import sqlite3
import sys
import threading
import unicodedata
import webbrowser
from uuid import UUID, uuid4
from datetime import date, datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, unquote, parse_qs
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

ROOT = Path(__file__).resolve().parent
CONTENT = ROOT / "contenido" / "repasos.json"
# Un clon conserva sus rutas históricas. Un paquete instalado es de solo lectura.
def perfil():
    if os.getenv("BIBLIOTECA_DATOS"):
        return Path(os.environ["BIBLIOTECA_DATOS"]).expanduser().resolve()
    if not __package__:
        return ROOT / "data"
    base = os.getenv("XDG_DATA_HOME") or Path.home() / ".local" / "share"
    return Path(base).expanduser().resolve() / "biblioteca-repasos"


DATOS = perfil()
BOOKS_CONFIG = (DATOS if __package__ or os.getenv("BIBLIOTECA_DATOS") else ROOT / "contenido") / "libros.json"
RESOURCES = ROOT / "contenido" / "recursos"
BOARDS = ROOT / "contenido" / "pizarras"
WEB = ROOT / "web"
BOOK_FILES = DATOS / "libros"


def load_books_config(path: Path = BOOKS_CONFIG) -> tuple[dict, ...]:
    """Load optional local PDF library entries from contenido/libros.json."""
    if not path.is_file():
        return ()
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        print(f"WARN: ignoring invalid book configuration ({type(exc).__name__})", file=sys.stderr)
        return ()
    items = raw.get("books", raw) if isinstance(raw, dict) else raw
    if not isinstance(items, list):
        return ()
    books = []
    for item in items:
        if (
            isinstance(item, dict)
            and isinstance(item.get("id"), str)
            and isinstance(item.get("titulo"), str)
            and isinstance(item.get("archivo"), str)
        ):
            books.append(item)
    return tuple(books)


BOOKS = load_books_config()
BOOK_BY_ID = {book["id"]: book for book in BOOKS}
ERROR_CAUSES = {
    "concepto": "Concepto",
    "calculo": "Cálculo / signo",
    "planteamiento": "Planteamiento",
    "formula": "Fórmula",
}
CARD_SOURCE_KINDS = ("theory", "practice", "error")
CARD_RATINGS = ("again", "hard", "good", "easy")
CARD_EVIDENCE_KINDS = (
    "autonomous",
    "with_hint",
    "theory_consulted",
    "solution_revealed",
    "conceptual_error",
    "procedural_error",
    "omitted",
)
CARD_EXPORT_FORMATS = {"csv": ",", "tsv": "\t", "anki": "\t", "quizlet": "\t"}
CARD_ANKI_DIRECTIVES = ("#separator:tab", "#html:false")
CARD_EXPORT_META = {
    "csv": ("text/csv; charset=utf-8", "csv"),
    "tsv": ("text/tab-separated-values; charset=utf-8", "tsv"),
    "anki": ("text/plain; charset=utf-8", "txt"),
    "quizlet": ("text/tab-separated-values; charset=utf-8", "tsv"),
}
MAX_BODY = 1_000_000
MAX_SCENE_BYTES = 16_000_000
MAX_ATTACHMENT_IMAGE_BYTES = 4 * 1024 * 1024
MAX_ATTACHMENT_PDF_BYTES = 16 * 1024 * 1024
MAX_BOOK_ATTACHMENT_BYTES = 64 * 1024 * 1024
MAX_BOOK_ATTACHMENT_COUNT = 100
ATTACHMENT_ORPHAN_GRACE_DAYS = 30
def _resolve_local_tz():
    tz_name = os.environ.get("BIBLIOTECA_TZ", "UTC").strip() or "UTC"
    try:
        return ZoneInfo(tz_name)
    except (ZoneInfoNotFoundError, ValueError):
        return timezone.utc


STUDY_TZ = _resolve_local_tz()
RUBRIC_MIN_ITEMS = 3
RUBRIC_MAX_ITEMS = 5
RUBRIC_MAX_ITEM_LEN = 160

ATTACHMENT_MIME_EXTENSIONS = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "application/pdf": ".pdf",
}
ATTACHMENT_EXTENSION_MIMES = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".jfif": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".pdf": "application/pdf",
}


class UnsupportedAttachment(ValueError):
    pass


def sniff_attachment_type(data: bytes) -> str | None:
    """Recognize only image formats safe to render inline and PDF."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data.startswith(b"%PDF-"):
        return "application/pdf"
    return None


def safe_attachment_name(name: str, media_type: str) -> str:
    """Keep a short UTF-8 display name; never use it as a filesystem path."""
    name = unicodedata.normalize("NFC", name).replace("\\", "/").rsplit("/", 1)[-1]
    name = "".join(char for char in name if unicodedata.category(char) not in ("Cc", "Cf", "Cs"))
    name = name.strip(" .")
    if not name or name in (".", ".."):
        name = "adjunto"

    suffix = Path(name).suffix.lower()
    if suffix:
        if ATTACHMENT_EXTENSION_MIMES.get(suffix) != media_type:
            raise UnsupportedAttachment("La extensión no coincide con el contenido admitido.")
        stem = name[:-len(Path(name).suffix)]
    else:
        stem = name
        suffix = ATTACHMENT_MIME_EXTENSIONS[media_type]

    stem = stem.strip(" .") or "adjunto"
    # Bound metadata size in both characters and UTF-8 bytes.
    stem = stem[:180]
    while stem and len((stem + suffix).encode("utf-8")) > 240:
        stem = stem[:-1]
    if not stem:
        stem = "adjunto"
    return stem + suffix


def board_attachment_ids(board: dict, book_id: str) -> set[str]:
    """Collect attachment URLs still used by active pizarra elements."""
    references = []
    elements = board.get("elements", [])
    files = board.get("files", {})
    active_file_ids = {
        element.get("fileId") for element in elements
        if isinstance(element, dict) and not element.get("isDeleted")
        and isinstance(element.get("fileId"), str)
    }
    if isinstance(files, dict):
        references.extend(
            value.get("adjunto") for file_id, value in files.items()
            if file_id in active_file_ids and isinstance(value, dict)
        )
    if isinstance(elements, list):
        references.extend(
            element.get("link") for element in elements
            if isinstance(element, dict) and not element.get("isDeleted")
        )

    result = set()
    for reference in references:
        if not isinstance(reference, str):
            continue
        parsed = urlsplit(reference)
        if parsed.path != "/api/lectura/adjuntos":
            continue
        query = parse_qs(parsed.query)
        if query.get("libro") != [book_id] or len(query.get("id", [])) != 1:
            continue
        try:
            result.add(str(UUID(query["id"][0])))
        except ValueError:
            continue
    return result


def purge_expired_attachments(db: sqlite3.Connection, book_id: str) -> None:
    cutoff = (datetime.now(timezone.utc) - timedelta(days=ATTACHMENT_ORPHAN_GRACE_DAYS))
    cutoff_text = cutoff.isoformat(timespec="seconds").replace("+00:00", "Z")
    db.execute(
        "DELETE FROM book_attachments WHERE book_id=? AND unused_at IS NOT NULL AND unused_at<?",
        (book_id, cutoff_text),
    )


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def study_day(iso_utc: str) -> str:
    dt = datetime.fromisoformat(iso_utc.replace("Z", "+00:00"))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(STUDY_TZ).date().isoformat()


def validate_rubric(rubric) -> list[str]:
    if not isinstance(rubric, list) or not (RUBRIC_MIN_ITEMS <= len(rubric) <= RUBRIC_MAX_ITEMS):
        raise ValueError(f"La rúbrica debe ser una lista de {RUBRIC_MIN_ITEMS} a {RUBRIC_MAX_ITEMS} criterios.")
    cleaned = []
    for item in rubric:
        if not isinstance(item, str) or "\n" in item or "\r" in item or len(item) > RUBRIC_MAX_ITEM_LEN:
            raise ValueError(f"Cada criterio de la rúbrica debe ser una cadena corta de hasta {RUBRIC_MAX_ITEM_LEN} caracteres.")
        text = " ".join(item.split())
        if not text:
            raise ValueError(f"Cada criterio de la rúbrica debe tener entre 1 y {RUBRIC_MAX_ITEM_LEN} caracteres.")
        cleaned.append(text)
    return cleaned


def validate_rubric_scores(scores, maximum=2) -> list[int]:
    if not isinstance(scores, list):
        raise ValueError(f"rubricScores debe ser una lista de enteros entre 0 y {maximum}.")
    for score in scores:
        if type(score) is not int or not (0 <= score <= maximum):
            raise ValueError(f"Cada valor de rubricScores debe ser un entero de 0 a {maximum}.")
    return list(scores)


def validate_catalog(doc: dict) -> tuple[dict, set[str]]:
    if not isinstance(doc, dict) or not isinstance(doc.get("collections"), list):
        raise ValueError("El catálogo debe contener una lista 'collections'.")
    collection_ids: set[str] = set()
    ids: set[str] = set()
    for collection in doc["collections"]:
        if not isinstance(collection, dict) or not isinstance(collection.get("topics"), list):
            raise ValueError("Colección inválida en el catálogo.")
        cid = collection.get("id")
        if not isinstance(cid, str) or not cid.strip() or cid in collection_ids:
            raise ValueError("Cada colección debe tener un id string único.")
        collection_ids.add(cid)
        ticker = collection.get("ticker")
        if ticker is not None:
            if not isinstance(ticker, list) or not all(isinstance(item, str) and item.strip() for item in ticker):
                raise ValueError("El campo 'ticker' debe ser una lista de textos no vacíos.")
        resources = collection.get("resources")
        if resources is not None:
            if not isinstance(resources, list):
                raise ValueError("El campo 'resources' debe ser una lista.")
            for resource in resources:
                if not isinstance(resource, dict):
                    raise ValueError("Cada recurso visual debe ser un objeto.")
                for field in ("id", "title", "src"):
                    val = resource.get(field)
                    if not isinstance(val, str) or not val.strip():
                        raise ValueError(f"Cada recurso visual debe tener '{field}' string no vacío.")
        for topic in collection["topics"]:
            tid = topic.get("id") if isinstance(topic, dict) else None
            if not isinstance(tid, str) or not tid or tid in ids:
                raise ValueError("Cada tema debe tener un id string único.")
            key_fact = topic.get("keyFact")
            if key_fact is not None and not isinstance(key_fact, str):
                raise ValueError("El campo 'keyFact' debe ser texto.")
            practice = topic.get("practice")
            if practice is not None:
                if not isinstance(practice, dict):
                    raise ValueError("El campo 'practice' debe ser un objeto.")
                if "rubric" in practice:
                    validate_rubric(practice["rubric"])
                    if type(practice.get("rubricMax", 2)) is not int or practice.get("rubricMax", 2) not in (2, 3):
                        raise ValueError("Escala de rúbrica desconocida.")
            ids.add(tid)
    return doc, ids


def read_catalog(path: Path = CONTENT) -> tuple[dict, set[str], tuple[int, int]]:
    with path.open("r", encoding="utf-8") as f:
        st = os.fstat(f.fileno())
        doc = json.load(f)
    doc, ids = validate_catalog(doc)
    return doc, ids, (st.st_mtime_ns, st.st_size)


def load_catalog(path: Path = CONTENT) -> tuple[dict, set[str]]:
    doc, ids, _ = read_catalog(path)
    return doc, ids


def catalog_topic_courses(catalog: dict) -> dict[str, str]:
    return {topic["id"]: item["id"] for item in catalog["collections"] for topic in item["topics"]}


def find_topic(catalog: dict, topic_id: str) -> dict | None:
    if not isinstance(catalog, dict):
        return None
    for collection in catalog.get("collections", ()):
        for topic in collection.get("topics", ()):
            if topic.get("id") == topic_id:
                return topic
    return None


def topic_variants(catalog: dict, topic_id: str) -> set[str]:
    topic = find_topic(catalog, topic_id)
    if not topic:
        return set()
    variants = topic.get("variants")
    if not isinstance(variants, list):
        return set()
    return {
        v["id"].strip()
        for v in variants
        if isinstance(v, dict) and isinstance(v.get("id"), str) and v["id"].strip()
    }


def topic_rubric(catalog: dict, topic_id: str) -> list[str] | None:
    topic = find_topic(catalog, topic_id)
    if not topic:
        return None
    practice = topic.get("practice")
    if not isinstance(practice, dict) or "rubric" not in practice:
        return None
    return validate_rubric(practice["rubric"])


def reload_catalog(app: AppState, db: sqlite3.Connection | None = None) -> bool:
    """Recarga atómicamente catálogo e índice bajo db_lock solo si app optó por content_path."""
    content_path = app.get("content_path")
    if content_path is None:
        return False
    path = Path(content_path)
    try:
        st = path.stat()
    except OSError as exc:
        marker = ("oserror", exc.errno)
        if app.get("content_stat") != marker:
            sys.stderr.write(f"Recarga de catálogo omitida (se conserva el último válido): {exc}\n")
            app["content_stat"] = marker
        return False
    current_stat = (st.st_mtime_ns, st.st_size)
    if current_stat == app.get("content_stat"):
        return False
    failed_stat = current_stat
    try:
        new_catalog, _, loaded_stat = read_catalog(path)
        failed_stat = loaded_stat
        old_catalog = app["catalog"]
        old_topic_courses = app["topic_courses"]
        old_collections = {c["id"] for c in old_catalog["collections"]}
        new_collections = {c["id"] for c in new_catalog["collections"]}
        missing_collections = old_collections - new_collections
        if missing_collections:
            raise ValueError(f"Pérdida de colecciones previas: {sorted(missing_collections)}")
        new_topic_courses = catalog_topic_courses(new_catalog)
        for tid, old_course in old_topic_courses.items():
            if tid not in new_topic_courses:
                raise ValueError(f"Pérdida de tema previo: {tid}")
            if new_topic_courses[tid] != old_course:
                raise ValueError(f"Deriva de pertenencia para el tema '{tid}'.")
        if db is not None:
            custom_ids = {r[0] for r in db.execute("SELECT id FROM custom_topics")}
            collisions = custom_ids & set(new_topic_courses)
            if collisions:
                raise ValueError(f"Colisión con ejercicios propios: {sorted(collisions)}")
        app["catalog"] = new_catalog
        app["topic_courses"] = new_topic_courses
        app["content_stat"] = loaded_stat
        return True
    except (OSError, UnicodeDecodeError, json.JSONDecodeError, ValueError, RecursionError) as exc:
        sys.stderr.write(f"Recarga de catálogo rechazada (se conserva el último válido): {exc}\n")
        app["content_stat"] = failed_stat
        return False


def board_path(relative: str) -> Path:
    rel = Path(relative)
    if rel.is_absolute() or ".." in rel.parts or rel.suffix != ".excalidraw":
        raise FileNotFoundError("Pizarra base no encontrada.")
    root = BOARDS.resolve()
    target = (root / rel).resolve()
    if not target.is_relative_to(root) or target.suffix != ".excalidraw" or not target.is_file():
        raise FileNotFoundError("Pizarra base no encontrada.")
    return target


def board_definition(catalog: dict, topic_id: str, board_id: str) -> dict | None:
    # Las copias se versionan en personal_boards. book_boards sigue siendo del cuaderno.
    if topic_id.startswith("libro:"):
        book = BOOK_BY_ID.get(topic_id.removeprefix("libro:"), {})
        return next((m for m in book.get("mapas", []) if m["id"] == board_id), None)
    for collection in catalog["collections"]:
        if topic_id == "curso:" + collection["id"]:
            board = collection.get("overviewBoard")
            return board if isinstance(board, dict) and board.get("id") == board_id else None
        topic = next((item for item in collection["topics"] if item["id"] == topic_id), None)
        if topic is not None:
            for owner in (topic, collection):
                for board in owner.get("boards") or []:
                    if isinstance(board, dict) and board.get("id") == board_id:
                        return board
            break
    return None


def scene_payload(scene: dict) -> str:
    if (not isinstance(scene, dict) or not isinstance(scene.get("elements"), list)
            or not all(isinstance(element, dict) for element in scene["elements"])
            or not isinstance(scene.get("appState", {}), dict)
            or not isinstance(scene.get("files", {}), dict)):
        raise ValueError("La escena Excalidraw tiene un formato inválido.")
    if scene.get("type") != "excalidraw" or scene.get("version") != 2:
        raise ValueError("Se espera una escena Excalidraw de versión 2.")
    elements, files = scene["elements"], scene.get("files", {})
    if len(elements) > 5000 or len(files) > 100:
        raise ValueError("La escena supera el límite de elementos o archivos.")
    ids = set()
    for element in elements:
        eid, kind = element.get("id"), element.get("type")
        if not isinstance(eid, str) or not eid.strip() or eid in ids:
            raise ValueError("Cada elemento necesita un identificador único.")
        ids.add(eid)
        if not isinstance(kind, str) or not kind.strip():
            raise ValueError("Falta el tipo de elemento.")
        for key in ("x", "y", "width", "height"):
            value = element.get(key)
            if type(value) not in (int, float) or not -1e12 < value < 1e12:
                raise ValueError(f"Geometría inválida en {eid}.")
        if kind == "text" and not isinstance(element.get("text"), str):
            raise ValueError("Texto de escena inválido.")
        if kind == "frame" and not isinstance(element.get("name") or "", str):
            raise ValueError("Nombre de marco inválido.")
    if not all(isinstance(value, dict) for value in files.values()):
        raise ValueError("Archivos de escena inválidos.")
    return json.dumps(scene, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def board_notes(db, catalog, owner):
    lines = []
    for board_id, payload in db.execute(
            "SELECT board_id,payload FROM personal_boards WHERE topic_id=? ORDER BY board_id", (owner,)):
        board = board_definition(catalog, owner, board_id) or {}
        lines.extend([f"#### Pizarra personal · {board.get('title', board_id)}", ""])
        try:
            src = urlsplit(board.get("src", ""))
            path = board_path(unquote(src.path.removeprefix("/pizarras/")))
            if path.stat().st_size > MAX_SCENE_BYTES:
                raise ValueError()
            base = json.loads(path.read_bytes())
            scene_payload(base)
            original = {e["id"]: e for e in base["elements"] if not e.get("isDeleted")}
        except (ValueError, RuntimeError, OSError):
            lines.extend(["Original no disponible. Se muestra la copia completa.", ""])
            original = {}
        annotations = 0
        for element in json.loads(payload)["elements"]:
            if element.get("isDeleted"):
                continue
            prev = original.get(element.get("id"), {})
            if element.get("type") == "text":
                text = element.get("originalText") or element.get("text", "")
                if text and text != (prev.get("originalText") or prev.get("text")):
                    lines.extend(["    " + line for line in text.splitlines()] + [""])
            elif any(element.get(k) != prev.get(k) for k in ("type", "points", "link", "name")):
                annotations += 1
        lines.extend([f"Anotaciones gráficas nuevas o modificadas: {annotations}", ""])
    return lines


def connect(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    # The HTTP server serializes access to this shared connection with db_lock.
    db = sqlite3.connect(str(db_path), timeout=10, check_same_thread=False)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA journal_mode=WAL")
    db.execute("PRAGMA foreign_keys=ON")
    db.executescript("""
        CREATE TABLE IF NOT EXISTS topic_progress (
            topic_id TEXT PRIMARY KEY,
            draft TEXT NOT NULL DEFAULT '',
            solution_seen INTEGER NOT NULL DEFAULT 0 CHECK(solution_seen IN (0,1))
        );
        CREATE TABLE IF NOT EXISTS attempts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            attempt_id TEXT UNIQUE,
            topic_id TEXT NOT NULL,
            at TEXT NOT NULL,
            answer TEXT NOT NULL,
            status TEXT NOT NULL CHECK(status IN ('reinforce','solved')),
            solution_seen INTEGER NOT NULL CHECK(solution_seen IN (0,1))
        );
        CREATE INDEX IF NOT EXISTS attempts_topic_time ON attempts(topic_id, at, id);
        CREATE TABLE IF NOT EXISTS custom_topics (
            id TEXT PRIMARY KEY, collection_id TEXT NOT NULL, content TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS collection_resume (
            collection_id TEXT PRIMARY KEY, topic_id TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS workspaces (
            topic_id TEXT PRIMARY KEY, revision INTEGER NOT NULL, payload TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS attempt_workspace (
            attempt INTEGER PRIMARY KEY REFERENCES attempts(id), payload TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS attempt_medium (attempt INTEGER PRIMARY KEY REFERENCES attempts(id), medium TEXT NOT NULL, page TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS attempt_review (attempt INTEGER PRIMARY KEY REFERENCES attempts(id), at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS attempt_error (
            attempt INTEGER PRIMARY KEY REFERENCES attempts(id), cause TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS attempt_rubric (
            attempt INTEGER PRIMARY KEY REFERENCES attempts(id),
            criteria TEXT NOT NULL,
            scores TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS session_checkpoints (
            topic_id TEXT NOT NULL REFERENCES topic_progress(topic_id), checkpoint_id TEXT NOT NULL,
            value TEXT NOT NULL CHECK(value IN ('remembered', 'review')),
            PRIMARY KEY(topic_id, checkpoint_id)
        );
        CREATE TABLE IF NOT EXISTS draft_help (topic_id TEXT PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS app_state (key TEXT PRIMARY KEY, value TEXT);
        CREATE TABLE IF NOT EXISTS book_reading (
            book_id TEXT PRIMARY KEY, page INTEGER NOT NULL CHECK(page >= 1)
        );
        CREATE TABLE IF NOT EXISTS book_annotations (
            book_id TEXT NOT NULL, annotation_id TEXT NOT NULL, page INTEGER NOT NULL CHECK(page >= 1),
            payload TEXT NOT NULL, PRIMARY KEY(book_id, annotation_id)
        );
        CREATE INDEX IF NOT EXISTS book_annotations_page ON book_annotations(book_id, page);
        CREATE TABLE IF NOT EXISTS book_boards (
            book_id TEXT PRIMARY KEY, payload TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS personal_boards (
            topic_id TEXT NOT NULL, board_id TEXT NOT NULL,
            revision INTEGER NOT NULL CHECK(revision >= 1), payload TEXT NOT NULL,
            PRIMARY KEY(topic_id, board_id)
        );
        CREATE TABLE IF NOT EXISTS book_attachments (
            id TEXT PRIMARY KEY,
            book_id TEXT NOT NULL,
            name TEXT NOT NULL,
            media_type TEXT NOT NULL,
            size INTEGER NOT NULL CHECK(size > 0),
            sha256 TEXT NOT NULL,
            data BLOB NOT NULL,
            created_at TEXT NOT NULL,
            unused_at TEXT,
            UNIQUE(book_id, sha256)
        );
        CREATE INDEX IF NOT EXISTS book_attachments_book_time
            ON book_attachments(book_id, created_at, id);
        CREATE TABLE IF NOT EXISTS study_batches (
            id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL,
            position INTEGER NOT NULL DEFAULT 0 CHECK(position >= 0)
        );
        CREATE TABLE IF NOT EXISTS batch_topics (
            batch INTEGER NOT NULL REFERENCES study_batches(id), topic_id TEXT NOT NULL,
            position INTEGER NOT NULL CHECK(position >= 0),
            PRIMARY KEY(batch, topic_id), UNIQUE(batch, position)
        );
        CREATE TABLE IF NOT EXISTS batch_completions (
            batch INTEGER NOT NULL, topic_id TEXT NOT NULL,
            attempt INTEGER NOT NULL REFERENCES attempts(id),
            PRIMARY KEY(batch, topic_id),
            FOREIGN KEY(batch, topic_id) REFERENCES batch_topics(batch, topic_id)
        );
        CREATE TABLE IF NOT EXISTS help_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT, topic_id TEXT NOT NULL,
            kind TEXT NOT NULL CHECK(kind IN ('hint','guide','sheet','solution')),
            at TEXT NOT NULL, label TEXT
        );
        CREATE TABLE IF NOT EXISTS pending_help (
            event INTEGER PRIMARY KEY REFERENCES help_events(id)
        );
        CREATE TABLE IF NOT EXISTS attempt_help (
            event INTEGER PRIMARY KEY REFERENCES help_events(id),
            attempt INTEGER NOT NULL REFERENCES attempts(id),
            phase TEXT NOT NULL CHECK(phase IN ('before','after'))
        );
        CREATE INDEX IF NOT EXISTS attempt_help_attempt ON attempt_help(attempt, event);
        CREATE TABLE IF NOT EXISTS attempt_help_context (
            attempt INTEGER PRIMARY KEY REFERENCES attempts(id),
            external INTEGER NOT NULL CHECK(external IN (0,1)),
            tracked INTEGER NOT NULL CHECK(tracked IN (0,1))
        );
        CREATE TABLE IF NOT EXISTS review_cards (
            id TEXT PRIMARY KEY,
            course_id TEXT NOT NULL,
            topic_id TEXT NOT NULL,
            variant_id TEXT NOT NULL DEFAULT '',
            variant_label TEXT NOT NULL DEFAULT '',
            part_key TEXT NOT NULL DEFAULT '',
            source_kind TEXT NOT NULL CHECK(source_kind IN ('theory','practice','error')),
            source_anchor TEXT NOT NULL DEFAULT '',
            error_cause TEXT NOT NULL DEFAULT '',
            error_attempt_id INTEGER,
            front TEXT NOT NULL,
            back TEXT NOT NULL,
            created_with_help INTEGER NOT NULL DEFAULT 0 CHECK(created_with_help IN (0,1)),
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
            due_day TEXT NOT NULL,
            interval_days INTEGER NOT NULL DEFAULT 0,
            streak INTEGER NOT NULL DEFAULT 0,
            lapses INTEGER NOT NULL DEFAULT 0,
            last_rating TEXT NOT NULL DEFAULT '',
            last_reviewed_at TEXT NOT NULL DEFAULT '',
            scheduler_mode TEXT NOT NULL DEFAULT 'classic'
        );
        CREATE INDEX IF NOT EXISTS idx_review_cards_topic
            ON review_cards(topic_id, archived);
        CREATE INDEX IF NOT EXISTS idx_review_cards_due
            ON review_cards(archived, due_day);
        CREATE TABLE IF NOT EXISTS card_reviews (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            review_id TEXT UNIQUE,
            card_id TEXT NOT NULL REFERENCES review_cards(id) ON DELETE CASCADE,
            at TEXT NOT NULL,
            study_day TEXT NOT NULL,
            rating TEXT NOT NULL CHECK(rating IN ('again','hard','good','easy')),
            evidence TEXT NOT NULL DEFAULT 'autonomous' CHECK(evidence IN (
                'autonomous','with_hint','theory_consulted','solution_revealed',
                'conceptual_error','procedural_error','omitted'
            )),
            counts_as_mastery INTEGER NOT NULL DEFAULT 0 CHECK(counts_as_mastery IN (0,1)),
            interval_days INTEGER NOT NULL DEFAULT 1,
            due_day TEXT NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_card_reviews_card
            ON card_reviews(card_id, id);
    """)
    db.execute("PRAGMA foreign_keys = ON")
    attachment_columns = {row[1] for row in db.execute("PRAGMA table_info(book_attachments)")}
    if "unused_at" not in attachment_columns:
        db.execute("ALTER TABLE book_attachments ADD COLUMN unused_at TEXT")
    migrate_practice(db)
    migrate_book_boards(db)
    return db


def migrate_practice(db):
    """Conservar los intentos anteriores y permitir reaperturas tras una migración parcial."""
    additions = {
        "attempts": {"variant_id": "TEXT NOT NULL DEFAULT ''", "variant_label": "TEXT NOT NULL DEFAULT ''"},
        "attempt_error": {
            "failed_step": "TEXT NOT NULL DEFAULT ''", "prevention_rule": "TEXT NOT NULL DEFAULT ''",
            "status": "TEXT NOT NULL DEFAULT 'active'", "resolved_streak": "INTEGER NOT NULL DEFAULT 0",
            "updated_at": "TEXT NOT NULL DEFAULT ''",
            "streak_day": "TEXT NOT NULL DEFAULT ''", "streak_variants": "TEXT NOT NULL DEFAULT ''",
        },
    }
    with db:
        for table, columns in additions.items():
            existing = {r[1] for r in db.execute(f"PRAGMA table_info({table})")}
            for name, definition in columns.items():
                if name not in existing:
                    db.execute(f"ALTER TABLE {table} ADD COLUMN {name} {definition}")


def practice_fields(event):
    result = {}
    for key, limit in (("variantId", 80), ("variantLabel", 120), ("failedStep", 160), ("preventionRule", 200)):
        value = event.get(key, "")
        if not isinstance(value, str) or len(value) > limit:
            raise ValueError(f"{key} debe ser texto de hasta {limit} caracteres.")
        result[key] = " ".join(value.split())
    if event["status"] != "reinforce" and (result["failedStep"] or result["preventionRule"]):
        raise ValueError("El paso y la regla solo corresponden a un intento por reforzar.")
    return result


def parse_streak_variants(raw: str) -> set[str]:
    if not raw:
        return set()
    try:
        items = json.loads(raw)
    except json.JSONDecodeError:
        return set()
    if not isinstance(items, list):
        return set()
    return {item for item in items if isinstance(item, str) and item}


def advance_error_streak(
    streak: int, streak_day: str, streak_variants_raw: str, *, day: str, valid_variants: set[str], variant_id: str
) -> tuple[str, int, str, str]:
    needs_variant = len(valid_variants) > 1
    if not needs_variant:
        if streak >= 1 and streak_day and day != streak_day:
            return "archived", 2, streak_day, ""
        return "active", 1, streak_day or day, ""
    valid_seen = parse_streak_variants(streak_variants_raw) & valid_variants
    valid_var = variant_id if variant_id in valid_variants else ""
    if not valid_var:
        encoded = json.dumps(sorted(valid_seen), separators=(",", ":")) if valid_seen else ""
        return "active", min(streak, 1), streak_day, encoded
    if streak >= 1 and streak_day and valid_seen:
        if day != streak_day and any(v != valid_var for v in valid_seen):
            return "archived", 2, streak_day, json.dumps(sorted(valid_seen | {valid_var}), separators=(",", ":"))
        if day == streak_day:
            return "active", 1, streak_day, json.dumps(sorted(valid_seen | {valid_var}), separators=(",", ":"))
        return "active", 1, streak_day, json.dumps(sorted(valid_seen), separators=(",", ":"))
    return "active", 1, day, json.dumps([valid_var], separators=(",", ":"))


def set_error_status(db, topic, cause, status, *, now=None):
    # Todas las ocurrencias de la misma causa comparten estado, sin perder sus anotaciones.
    stamp = now or utc_now()
    db.execute("""
        UPDATE attempt_error SET status=?, updated_at=?,
            resolved_streak=CASE WHEN ?='active' THEN 0 ELSE resolved_streak END,
            streak_day=CASE WHEN ?='active' THEN '' ELSE streak_day END,
            streak_variants=CASE WHEN ?='active' THEN '' ELSE streak_variants END
        WHERE cause=? AND attempt IN (SELECT id FROM attempts WHERE topic_id=?)
    """, (status, stamp, status, status, status, cause, topic))


def update_errors(db, topic, attempt, event, fields, solution_seen, *, now=None, catalog=None):
    """Se ejecuta una sola vez dentro de la transacción del intento, antes de vaciar pending_help."""
    stamp = now or utc_now()
    cause = event.get("errorCause") or ""
    step, rule = fields["failedStep"], fields["preventionRule"]
    if event["status"] == "reinforce" and (cause or step or rule):
        set_error_status(db, topic, cause, "active", now=stamp)
        db.execute("""
            INSERT INTO attempt_error(attempt,cause,failed_step,prevention_rule,updated_at)
            VALUES(?,?,?,?,?)
        """, (attempt, cause, step, rule, stamp))
    pending = db.execute("""
        SELECT 1 FROM pending_help p JOIN help_events h ON h.id=p.event WHERE h.topic_id=? LIMIT 1
    """, (topic,)).fetchone()
    autonomous = event["status"] == "solved" and not (solution_seen or event.get("helpExternal") or pending)
    if not autonomous:
        db.execute("""
            UPDATE attempt_error SET updated_at=?, status='active', resolved_streak=0,
                streak_day='', streak_variants=''
            WHERE status='active' AND attempt IN (SELECT id FROM attempts WHERE topic_id=?)
        """, (stamp, topic))
        return
    active_rows = db.execute("""
        SELECT e.attempt, e.resolved_streak, e.streak_day, e.streak_variants
        FROM attempt_error e JOIN attempts a ON a.id=e.attempt
        WHERE e.status='active' AND a.topic_id=?
    """, (topic,)).fetchall()
    if not active_rows:
        return
    day = study_day(stamp)
    valid_variants = topic_variants(catalog, topic) if catalog else set()
    variant_id = fields["variantId"]
    for row in active_rows:
        new_status, new_streak, new_day, new_variants = advance_error_streak(
            row["resolved_streak"], row["streak_day"], row["streak_variants"],
            day=day, valid_variants=valid_variants, variant_id=variant_id,
        )
        db.execute("""
            UPDATE attempt_error
            SET updated_at=?, status=?, resolved_streak=?, streak_day=?, streak_variants=?
            WHERE attempt=?
        """, (stamp, new_status, new_streak, new_day, new_variants, row["attempt"]))


def migrate_book_boards(db):
    """Seed a shared board from older drawings, keeping each scene together."""
    books = db.execute("""
        SELECT DISTINCT a.book_id FROM book_annotations a
        WHERE NOT EXISTS (SELECT 1 FROM book_boards b WHERE b.book_id = a.book_id)
    """).fetchall()
    with db:
        for (book_id,) in books:
            elements = []
            files = {}
            known = set()
            annotations = db.execute(
                "SELECT payload FROM book_annotations WHERE book_id=? ORDER BY page,annotation_id", (book_id,)
            )
            for (payload,) in annotations:
                try:
                    legacy = json.loads(payload).get("pizarra", {})
                except (json.JSONDecodeError, AttributeError):
                    continue
                if not isinstance(legacy, dict) or not isinstance(legacy.get("elements"), list):
                    continue
                active = [
                    el for el in legacy["elements"]
                    if isinstance(el, dict) and isinstance(el.get("id"), str)
                    and el["id"] not in known and not el.get("isDeleted")
                ]
                if not active:
                    continue
                # Move each old scene as a unit and retain its IDs and bindings.
                min_x = min((el["x"] for el in active if isinstance(el.get("x"), (int, float))), default=0)
                right = max((
                    el["x"] + el["width"] for el in elements
                    if isinstance(el.get("x"), (int, float)) and isinstance(el.get("width"), (int, float))
                ), default=0)
                shift = right + 100 - min_x if elements else 0
                for el in active:
                    copied = dict(el)
                    if isinstance(copied.get("x"), (int, float)):
                        copied["x"] += shift
                    elements.append(copied)
                    known.add(copied["id"])
                old_files = legacy.get("files")
                if isinstance(old_files, dict):
                    files.update(old_files)
            if elements:
                board = json.dumps({"elements": elements, "files": files}, ensure_ascii=False, separators=(",", ":"))
                # Once a board exists, a deliberate edit or deletion takes precedence.
                db.execute("INSERT OR IGNORE INTO book_boards(book_id,payload) VALUES(?,?)", (book_id, board))


def catalog_for(db, base):
    collections = {item["id"]: {**item, "topics": list(item["topics"])} for item in base["collections"]}
    for row in db.execute("SELECT collection_id,content FROM custom_topics ORDER BY rowid"):
        if row["collection_id"] in collections:
            collections[row["collection_id"]]["topics"].append(json.loads(row["content"]))
    return {**base, "collections": list(collections.values())}


def catalog_view(catalog, query):
    """La práctica requiere las ayudas de todos los temas. La ficha puede pedir solo el índice del resto."""
    view = query.get("vista", [""])[0]
    if view == "sondas":
        # El laboratorio reutiliza la receta del tema sin descargar las soluciones ni la prosa.
        def sonda(t):
            graph = t["theory"]["graph"]
            caption = next((s.get("caption") for s in t["theory"]["steps"] if s.get("graph") == graph), "")
            return {"id": t["id"], "shortTitle": t.get("shortTitle", t["title"]),
                    "theory": {"graph": graph, "steps": [{"graph": graph, "caption": caption}]}}
        return {"collections": [{"id": c["id"], "topics": [
            sonda(t) for t in c["topics"] if t.get("theory", {}).get("graph")
        ]} for c in catalog["collections"] if not c.get("archived")]}
    if view == "inicio":
        def title_only(topic):
            item = {key: topic[key] for key in ("id", "title", "shortTitle") if key in topic}
            if topic.get("theory"):
                item["theory"] = {"steps": [{"id": step.get("id")} for step in topic["theory"].get("steps", [])]}
            if topic.get("guide"):
                item["guide"] = [None] * len(topic["guide"])
            if topic.get("session"):
                item["session"] = {"blocks": [{"type": b.get("type"), "boardId": b.get("boardId")}
                                               for b in topic["session"].get("blocks", [])]}
            if topic.get("boards"):
                item["boards"] = topic["boards"]
            return item

        return {"collections": [
            {**{key: c[key] for key in ("id", "course", "title", "name", "archived") if key in c},
             "resources": [{"topicIds": r.get("topicIds", [])} for r in c.get("resources", [])],
             "boards": c.get("boards", []),
             "topics": [title_only(t) for t in c["topics"]]}
            for c in catalog["collections"]
        ]}
    if view not in ("estudio", "practica"):
        return catalog
    topic_id = query.get("tema", [""])[0] if view == "estudio" else None
    if view == "estudio":
        course_id = query.get("curso", [""])[0]
        # Un enlace obsoleto vuelve al catálogo, con búsqueda de texto completo.
        curso = next((c for c in catalog["collections"] if not c.get("archived")
                      and course_id in (c["id"], c.get("course"))
                      and any(t["id"] == topic_id for t in c["topics"])), None)
        if curso is None:
            return catalog

    brief = view == "estudio" and query.get("indice", [""])[0] == "breve"

    def compact(topic):
        if brief and topic["id"] != topic_id:
            return {k: topic[k] for k in ("id", "title", "shortTitle") if k in topic}
        if topic["id"] == topic_id or "theory" not in topic:
            return topic
        resumen = {k: v for k, v in topic.items() if k != "theory"}
        if view == "practica" and not resumen.get("diagram"):
            for campo in ("diagram", "diagramAlt"):
                if campo in topic["theory"]:
                    resumen[campo] = topic["theory"][campo]
        return resumen

    if brief:
        # Para el acceso directo bastan la posición, los recursos del curso y la ficha.
        # Las rutas obsoletas ya recibieron el catálogo completo para poder buscar.
        ficha = {k: curso[k] for k in ("id", "title", "course", "name", "boards", "resources", "overviewBoard", "labs")
                 if k in curso}
        ficha.setdefault("labs", [])
        ficha["topics"] = [compact(t) for t in curso["topics"]]
        return {"collections": [ficha]}

    return {**catalog, "collections": [
        {**c, "topics": [compact(t) for t in c["topics"]]} for c in catalog["collections"]
    ]}


def custom_topic(event):
    try:
        topic_id = "propio-" + str(UUID(str(event.get("id", ""))))
    except ValueError as exc:
        raise ValueError("El ejercicio necesita un identificador válido.") from exc
    fields = {}
    for key, limit in (("title", 140), ("prompt", 10000), ("hint", 5000), ("solution", 10000)):
        value = event.get(key, "")
        if not isinstance(value, str) or len(value) > limit:
            raise ValueError("Revisa la longitud de los campos del ejercicio.")
        fields[key] = value.strip()
    if not fields["title"] or not fields["prompt"]:
        raise ValueError("Escribe un título y un enunciado.")
    return {"id": topic_id, "title": fields["title"], "prompt": fields["prompt"].splitlines(),
            "hint": fields["hint"], "solution": fields["solution"].splitlines(), "guide": [],
            "goal": "", "points": 0, "personal": True}


def batch_snapshot(db: sqlite3.Connection) -> dict | None:
    row = db.execute("SELECT b.id,b.position FROM study_batches b JOIN app_state s ON s.key='activeBatch' AND s.value=CAST(b.id AS TEXT)").fetchone()
    if not row:
        return None
    return {"id": row["id"], "position": row["position"],
            "topics": [r[0] for r in db.execute("SELECT topic_id FROM batch_topics WHERE batch=? ORDER BY position", (row["id"],))],
            "completed": dict(db.execute("SELECT topic_id,attempt FROM batch_completions WHERE batch=? ORDER BY topic_id", (row["id"],)))}


def add_help(db, topic_id, kind, *, attempt=None, label=None):
    event_id = db.execute("INSERT INTO help_events(topic_id,kind,at,label) VALUES(?,?,?,?)", (topic_id, kind, utc_now(), label)).lastrowid
    if attempt is None:
        db.execute("INSERT INTO pending_help(event) VALUES(?)", (event_id,))
    else:
        db.execute("INSERT INTO attempt_help(event,attempt,phase) VALUES(?,?,'after')", (event_id, attempt))
    return event_id


def help_snapshot(rows):
    return [{"kind": r["kind"], "at": r["at"], "phase": r["phase"],
             **({"label": r["label"]} if r["label"] else {})} for r in rows]


def checkpoint_exists(catalog, course_id, topic_id, checkpoint_id):
    topics = next((course["topics"] for course in catalog["collections"] if course["id"] == course_id), [])
    topic = next((item for item in topics if item["id"] == topic_id), {})
    # Un prefijo reservado separa estos pasos de los ids de sesión y de @<posición>.
    if checkpoint_id.startswith("theory:"):
        steps = (topic.get("theory") or {}).get("steps", [])
        return any(checkpoint_id == f"theory:{index}" and step.get("check")
                   for index, step in enumerate(steps))
    session = topic.get("session")
    blocks = session.get("blocks") if isinstance(session, dict) else None
    if not isinstance(blocks, list):
        return False
    for index, block in enumerate(blocks):
        if isinstance(block, dict) and block.get("type") == "checkpoint":
            declared_id = block.get("id")
            valid_id = isinstance(declared_id, str) and re.fullmatch(r"[a-z0-9][a-z0-9-]*", declared_id)
            key = declared_id if valid_id else f"@{index}"
            if key == checkpoint_id:
                return True
    return False


def saved_boards(db, catalog):
    """Índice sin escenas ni adjuntos. Las descargas usan los lectores de cada cuaderno."""
    courses = catalog_topic_courses(catalog)
    rows = db.execute("""
        SELECT topic_id, board_id FROM personal_boards AS b WHERE EXISTS (
            SELECT 1 FROM json_each(b.payload, '$.elements')
            WHERE NOT coalesce(json_extract(value, '$.isDeleted'), 0)
        ) ORDER BY topic_id, board_id
    """)
    for owner, board_id in rows:
        board = board_definition(catalog, owner, board_id)
        if board:
            book = BOOK_BY_ID.get(owner.removeprefix("libro:"), {})
            label = board.get("title") or board.get("titulo") or "Copia personal"
            yield {"owner": owner, "id": board_id,
                   "title": (book["titulo"] + " · " if book else "") + label,
                   "course": owner[6:] if owner.startswith("curso:") else courses.get(owner)}
    for (book_id,) in db.execute("""
        SELECT book_id FROM book_boards AS b WHERE EXISTS (
            SELECT 1 FROM json_each(b.payload, '$.elements')
            WHERE NOT coalesce(json_extract(value, '$.isDeleted'), 0)
        ) ORDER BY book_id
    """):
        if book_id in BOOK_BY_ID:
            yield {"book": book_id, "title": BOOK_BY_ID[book_id]["titulo"] + " · Mi pizarra"}


def snapshot(db: sqlite3.Connection) -> dict:
    state = db.execute("SELECT value FROM app_state WHERE key='lastTopic'").fetchone()
    topics = {}
    for row in db.execute("SELECT topic_id,draft,solution_seen FROM topic_progress ORDER BY topic_id"):
        attempts = []
        for r in db.execute("""
            SELECT a.*, EXISTS(SELECT 1 FROM attempt_workspace WHERE attempt=a.id) AS has_work,
                (SELECT at FROM attempt_review WHERE attempt=a.id) AS reviewed_at,
                m.medium, m.page, c.external, c.tracked, e.cause, e.failed_step, e.prevention_rule,
                e.status AS error_status, e.resolved_streak, e.updated_at,
                rb.criteria AS rubric_criteria, rb.scores AS rubric_scores
            FROM attempts a
            LEFT JOIN attempt_medium m ON m.attempt=a.id
            LEFT JOIN attempt_help_context c ON c.attempt=a.id
            LEFT JOIN attempt_error e ON e.attempt=a.id
            LEFT JOIN attempt_rubric rb ON rb.attempt=a.id
            WHERE a.topic_id=? ORDER BY a.at,a.id
        """, (row["topic_id"],)):
            events = help_snapshot(db.execute("SELECT e.kind,e.at,e.label,h.phase FROM attempt_help h JOIN help_events e ON e.id=h.event WHERE h.attempt=? ORDER BY e.id", (r["id"],)))
            attempts.append(dict(id=r["id"], at=r["at"], answer=r["answer"], status=r["status"], solutionSeen=bool(r["solution_seen"]), hasWorkspace=bool(r["has_work"]), reviewedAt=r["reviewed_at"], medium=r["medium"], page=r["page"], helpEvents=events, helpExternal=bool(r["external"]), helpTracked=bool(r["tracked"])))
            if r["variant_id"]:
                attempts[-1].update(variantId=r["variant_id"], variantLabel=r["variant_label"])
            if r["error_status"]:
                attempts[-1]["errorDetail"] = {
                    "cause": r["cause"], "failedStep": r["failed_step"], "preventionRule": r["prevention_rule"],
                    "status": r["error_status"], "resolvedStreak": r["resolved_streak"], "updatedAt": r["updated_at"],
                }
            if r["cause"]:
                attempts[-1]["errorCause"] = r["cause"]
            if r["rubric_scores"] is not None:
                # Las instantáneas anteriores guardaban únicamente la lista de criterios.
                criteria = json.loads(r["rubric_criteria"])
                if isinstance(criteria, dict):
                    attempts[-1]["rubricMax"] = criteria["maximum"]
                    criteria = criteria["items"]
                attempts[-1]["rubric"] = criteria
                attempts[-1]["rubricScores"] = json.loads(r["rubric_scores"])
        pending = help_snapshot(db.execute("SELECT e.kind,e.at,e.label,'before' AS phase FROM pending_help p JOIN help_events e ON e.id=p.event WHERE e.topic_id=? ORDER BY e.id", (row["topic_id"],)))
        topics[row["topic_id"]] = {"draft": row["draft"], "solutionSeen": bool(row["solution_seen"]), "attempts": attempts, "draftHelpEvents": pending}
    for row in db.execute("SELECT topic_id FROM draft_help"):
        if row[0] in topics:
            topics[row[0]]["draftHelp"] = True
    for topic_id, checkpoint_id, value in db.execute("SELECT topic_id,checkpoint_id,value FROM session_checkpoints"):
        topics[topic_id].setdefault("checkpoints", {})[checkpoint_id] = value
    return {"timeZone": str(STUDY_TZ), "lastTopic": state["value"] if state else None, "topics": topics,
            "lastByCollection": dict(db.execute("SELECT collection_id,topic_id FROM collection_resume")),
            "batch": batch_snapshot(db)}


def response_lines(value: str) -> list[str]:
    if not value.strip():
        return ["(sin texto)", ""]
    fence = "~" * max(3, 1 + max((len(run) for run in re.findall(r"~+", value)), default=0))
    return [f"{fence}text", value, fence, ""]


def _validate_card_text(value, label, *, required=True, max_len=4000):
    if not isinstance(value, str):
        raise ValueError(f"{label} debe ser texto.")
    cleaned = value.strip()
    if required and not cleaned:
        raise ValueError(f"{label} no puede estar vacío.")
    if len(cleaned) > max_len:
        raise ValueError(f"{label} supera el máximo de {max_len} caracteres.")
    return cleaned


def validate_card_fields(event: dict) -> dict:
    if "path" in event or "filePath" in event or "ruta" in event:
        raise ValueError("No se admiten rutas del sistema de archivos en las tarjetas.")
    front = _validate_card_text(event.get("front", ""), "La pregunta", required=True, max_len=4000)
    back = _validate_card_text(event.get("back", ""), "La respuesta", required=True, max_len=4000)
    source_kind = event.get("sourceKind", "practice")
    if source_kind not in CARD_SOURCE_KINDS:
        raise ValueError("Origen de tarjeta inválido.")
    variant_id = _validate_card_text(event.get("variantId", ""), "variantId", required=False, max_len=80)
    variant_label = _validate_card_text(event.get("variantLabel", ""), "variantLabel", required=False, max_len=120)
    part_key = _validate_card_text(event.get("partKey", ""), "partKey", required=False, max_len=20)
    source_anchor = _validate_card_text(event.get("sourceAnchor", ""), "sourceAnchor", required=False, max_len=120)
    if source_anchor and not re.fullmatch(r"[a-zA-Z0-9_-]{1,120}", source_anchor):
        raise ValueError("Ancla de origen inválida.")
    error_cause = event.get("errorCause", "")
    if error_cause is None:
        error_cause = ""
    if not isinstance(error_cause, str) or (error_cause and error_cause not in ERROR_CAUSES):
        raise ValueError("Causa de error inválida.")
    error_attempt_id = event.get("errorAttemptId")
    if error_attempt_id is not None and (type(error_attempt_id) is not int or error_attempt_id <= 0):
        raise ValueError("errorAttemptId inválido.")
    created_with_help = event.get("createdWithHelp", False)
    if not isinstance(created_with_help, bool):
        raise ValueError("createdWithHelp debe ser booleano.")
    return {
        "front": front,
        "back": back,
        "sourceKind": source_kind,
        "variantId": variant_id,
        "variantLabel": variant_label,
        "partKey": part_key,
        "sourceAnchor": source_anchor,
        "errorCause": error_cause,
        "errorAttemptId": error_attempt_id,
        "createdWithHelp": created_with_help,
    }


def next_card_schedule(today_iso: str, *, streak: int, lapses: int, rating: str, evidence: str):
    if rating not in CARD_RATINGS:
        raise ValueError("Valoración inválida.")
    if evidence not in CARD_EVIDENCE_KINDS:
        raise ValueError("Tipo de evidencia inválido.")
    base_day = date.fromisoformat(today_iso)
    if evidence != "autonomous" or rating == "again":
        counts_as_mastery = False
        next_streak = 0
        if rating == "again" or evidence in ("conceptual_error", "procedural_error", "omitted"):
            interval_days = 1
        else:
            interval_days = 2
        next_lapses = lapses + (1 if rating == "again" else 0)
    elif rating == "hard":
        counts_as_mastery = False
        next_streak = streak
        interval_days = 2
        next_lapses = lapses
    elif rating == "good":
        counts_as_mastery = True
        next_streak = min(3, streak + 1)
        interval_days = (2, 4, 10, 21)[next_streak]
        next_lapses = lapses
    else:  # easy
        counts_as_mastery = True
        next_streak = min(3, streak + 1)
        interval_days = (4, 7, 16, 35)[next_streak]
        next_lapses = lapses
    due_day_iso = (base_day + timedelta(days=interval_days)).isoformat()
    return interval_days, due_day_iso, next_streak, next_lapses, counts_as_mastery


def validate_cards_export(pairs, formato: str):
    if formato not in CARD_EXPORT_FORMATS:
        raise ValueError("Formato de exportación inválido.")
    vistos = set()
    preguntas = {}
    for n, par in enumerate(pairs, 1):
        if len(par) != 2:
            raise ValueError(f"Fila {n}: se requieren dos campos")
        for campo in par:
            if not isinstance(campo, str) or not campo.strip():
                raise ValueError(f"Fila {n}: campo vacío")
            if campo.lstrip().startswith(("=", "+", "-", "@")) or campo.startswith(("\t", "\r", "\n")):
                raise ValueError(f"Fila {n}: posible fórmula de hoja de cálculo. Usa delimitadores de matemáticas.")
            if formato == "quizlet" and any(c in campo for c in "\t\r\n"):
                raise ValueError(f"Fila {n}: tabulación o salto incompatible con Quizlet")
        clave_par = (par[0], par[1])
        if clave_par in vistos:
            raise ValueError(f"Fila {n}: tarjeta duplicada")
        if formato == "anki":
            if par[0].lstrip().startswith("#"):
                raise ValueError(f"Fila {n}: posible directiva de Anki")
            pregunta = par[0].replace("\r\n", " ").replace("\n", " ").replace("\r", " ")
            clave = unicodedata.normalize("NFC", pregunta)
            if clave in preguntas:
                raise ValueError(f"Fila {n}: pregunta de Anki repetida en la fila {preguntas[clave]}")
            preguntas[clave] = n
        vistos.add(clave_par)
    if not vistos:
        raise ValueError("Sin tarjetas")


def format_cards_export(pairs, formato: str) -> str:
    validate_cards_export(pairs, formato)
    buf = io.StringIO(newline="")
    if formato == "anki":
        buf.write("\n".join(CARD_ANKI_DIRECTIVES) + "\n")
    writer = csv.writer(
        buf,
        delimiter=CARD_EXPORT_FORMATS[formato],
        quotechar=None if formato == "quizlet" else '"',
        quoting=csv.QUOTE_NONE if formato == "quizlet" else csv.QUOTE_ALL,
    )
    writer.writerows(pairs)
    return buf.getvalue()


def cards_snapshot(
    db: sqlite3.Connection,
    *,
    course_id: str | None = None,
    topic_id: str | None = None,
    include_archived: bool = False,
) -> dict:
    today_iso = study_day(utc_now())
    today_date = date.fromisoformat(today_iso)
    clauses = []
    params = []
    if not include_archived:
        clauses.append("c.archived = 0")
    if course_id:
        clauses.append("c.course_id = ?")
        params.append(course_id)
    if topic_id:
        clauses.append("c.topic_id = ?")
        params.append(topic_id)
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    rows = db.execute(f"""
        SELECT c.*,
               COUNT(r.id) AS review_count,
               COALESCE(SUM(r.counts_as_mastery), 0) AS mastery_reviews
        FROM review_cards c
        LEFT JOIN card_reviews r ON r.card_id = c.id
        {where}
        GROUP BY c.id
        ORDER BY c.archived ASC, c.due_day ASC, c.created_at ASC, c.rowid ASC
    """, params).fetchall()
    cards = []
    for row in rows:
        due_date = date.fromisoformat(row["due_day"])
        overdue_days = max(0, (today_date - due_date).days)
        cards.append({
            "id": row["id"],
            "courseId": row["course_id"],
            "topicId": row["topic_id"],
            "variantId": row["variant_id"],
            "variantLabel": row["variant_label"],
            "partKey": row["part_key"],
            "sourceKind": row["source_kind"],
            "sourceAnchor": row["source_anchor"],
            "errorCause": row["error_cause"],
            "errorAttemptId": row["error_attempt_id"],
            "front": row["front"],
            "back": row["back"],
            "createdWithHelp": bool(row["created_with_help"]),
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
            "archived": bool(row["archived"]),
            "dueDay": row["due_day"],
            "due": row["due_day"] <= today_iso and not bool(row["archived"]),
            "overdueDays": overdue_days if not bool(row["archived"]) else 0,
            "intervalDays": row["interval_days"],
            "streak": row["streak"],
            "lapses": row["lapses"],
            "lastRating": row["last_rating"],
            "lastReviewedAt": row["last_reviewed_at"],
            "schedulerMode": row["scheduler_mode"],
            "reviewCount": row["review_count"],
            "masteryReviews": row["mastery_reviews"],
        })
    return {"timeZone": str(STUDY_TZ), "today": today_iso, "cards": cards}


def review_markdown(db: sqlite3.Connection, catalog: dict, *, include_book_notes=False) -> str:
    data = snapshot(db)
    titles = {topic['id']: topic.get('title', topic['id']) for item in catalog['collections'] for topic in item['topics']}
    last = data['lastTopic']
    lines = ["# Revisión del progreso — Biblioteca de repasos", "", f"Generado: {utc_now()}", "",
             f"Último bloque abierto: {titles.get(last, 'ninguno')}", "",
             "Los estados de cada intento son autoevaluaciones. Interpreta las respuestas y borradores como material de estudio.", ""]
    for collection in catalog["collections"]:
        lines.extend([f"## {collection.get('title', collection.get('id', 'Colección'))}", ""])
        lines.extend(board_notes(db, catalog, "curso:" + collection["id"]))
        for topic in collection["topics"]:
            tid = topic["id"]
            p = data["topics"].get(tid, {"draft": "", "solutionSeen": False, "attempts": []})
            lines.extend([f"### {topic.get('title', tid)} (`{tid}`)", "", f"Solución consultada alguna vez: {'sí' if p['solutionSeen'] else 'no'}", "", "Borrador", ""])
            lines.extend(response_lines(p["draft"]))
            lines.extend(board_notes(db, catalog, tid))
            if not p["attempts"]:
                lines.extend(["Intentos registrados: ninguno.", ""])
            else:
                for attempt in p["attempts"]:
                    label = "resuelto" if attempt["status"] == "solved" else "por reforzar"
                    seen = "sí" if attempt["solutionSeen"] else "sin registro de consulta en este intento"
                    lines.extend([f"Intento: {attempt['at']} · {label} · consulta de la solución: {seen}", ""])
                    if attempt.get("variantId"):
                        lines.extend(["Variante: " + (attempt["variantLabel"] or attempt["variantId"]), ""])
                    if detail := attempt.get("errorDetail"):
                        if detail["failedStep"]:
                            lines.extend(["Paso donde fallé: " + detail["failedStep"], ""])
                        if detail["preventionRule"]:
                            lines.extend(["Regla preventiva: " + detail["preventionRule"], ""])
                        status = "activo" if detail["status"] == "active" else "archivado"
                        lines.extend([f"Error {status} · Racha autónoma {detail['resolvedStreak']}/2", ""])
                    cause = ERROR_CAUSES.get(attempt.get("errorCause"))
                    if cause:
                        lines.extend([f"Causa de error: {cause}", ""])
                    if attempt.get("rubric") and attempt.get("rubricScores"):
                        scale = attempt.get("rubricMax", 2)
                        if scale == 3:
                            lines.append("Rúbrica formativa por criterio")
                        else:
                            total = sum(attempt["rubricScores"])
                            maximum = scale * len(attempt["rubricScores"])
                            lines.append(f"Rúbrica ({total}/{maximum}):")
                        for criterion, score in zip(attempt["rubric"], attempt["rubricScores"]):
                            lines.append(f"- {criterion}: {score}/{scale}")
                        lines.append("")
                    if attempt["medium"] == "paper":
                        lines.extend(["En mi cuaderno" + (f" · pág. {attempt['page']}" if attempt["page"] else ""), ""])
                    if attempt["reviewedAt"]:
                        lines.extend([f"Revisión posterior de la solución: {attempt['reviewedAt']}", ""])
                    lines.extend([f"Ayuda externa declarada antes de entregar: {'sí' if attempt['helpExternal'] else 'no'}",
                                  f"Registro de ayudas completo: {'sí' if attempt['helpTracked'] else 'no; puede faltar evidencia histórica'}", ""])
                    for number, help_event in enumerate(attempt["helpEvents"], 1):
                        phase = "antes de entregar" if help_event["phase"] == "before" else "después de entregar"
                        names = {"hint": "pista", "guide": "guía", "sheet": "lámina", "solution": "solución"}
                        lines.extend([f"Ayuda {number}: {help_event['at']} · {phase} · {names[help_event['kind']]}" + (f" · {help_event['label']}" if help_event.get("label") else ""), ""])
                    lines.extend(response_lines(attempt["answer"]))
                    if attempt["hasWorkspace"]:
                        row = db.execute("SELECT payload FROM attempt_workspace WHERE attempt=?", (attempt["id"],)).fetchone()
                        work = json.loads(row[0])
                        lines.extend(["Desarrollo por pasos", ""])
                        lines.extend(response_lines(str(work.get("summary", ""))))
                        strokes = sum(len(work.get(key, {}).get("elements", [])) for key in ("board", "floydBoard"))
                        lines.extend([f"Elementos de pizarra guardados: {strokes}", ""])
    if include_book_notes:
        lines.extend(["## Sumillas de libros", ""])
        has_notes = False
        for book in BOOKS:
            notes = []
            for row in db.execute("SELECT page,payload FROM book_annotations WHERE book_id=? ORDER BY page,annotation_id", (book["id"],)):
                text = json.loads(row["payload"]).get("texto", "")
                if text.strip():
                    notes.append((row["page"], text))
            if notes:
                has_notes = True
                lines.extend([f"### {book['titulo']}", ""])
                for page, text in notes:
                    lines.extend([f"Página {page}", "", *response_lines(text)])
        if not has_notes:
            lines.append("No hay sumillas guardadas.")
    card_data = cards_snapshot(db, include_archived=False)["cards"]
    if card_data:
        lines.extend(["", "## Tarjetas de repaso contextuales", ""])
        for card in card_data:
            ayuda = " · creada con ayuda (sin dominio autónomo automático)" if card["createdWithHelp"] else ""
            lines.extend([
                f"### {titles.get(card['topicId'], card['topicId'])} (`{card['id'][:8]}`)",
                "",
                f"Origen: {card['sourceKind']} · Vence: {card['dueDay']}{ayuda}",
                "",
                "Pregunta:",
                "",
                *response_lines(card["front"]),
                "Respuesta:",
                "",
                *response_lines(card["back"]),
            ])
    return "\n".join(lines).rstrip() + "\n"


class AppState(dict):
    """Abre SQLite al primer uso bajo db_lock. El arranque y /api/estado no tocan el WAL."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.get("content_path") is not None and "content_stat" not in self:
            try:
                st = Path(self["content_path"]).stat()
                self["content_stat"] = (st.st_mtime_ns, st.st_size)
            except OSError:
                self["content_stat"] = None

    def __missing__(self, key):
        if key != "db":
            raise KeyError(key)
        db = connect(Path(self["database"]))
        try:
            with db:
                previous = db.execute("SELECT value FROM app_state WHERE key='lastTopic'").fetchone()
                if previous and previous[0] in self["topic_courses"]:
                    db.execute("INSERT OR IGNORE INTO collection_resume(collection_id,topic_id) VALUES(?,?)",
                               (self["topic_courses"][previous[0]], previous[0]))
        except Exception:
            db.close()
            raise
        self["db"] = db
        return db


# Agrupar únicamente las hojas y scripts clásicos locales de las dos entradas.
# Los HTML siguen siendo utilizables por la versión anterior del servidor.
ENTRADAS = {"opcion-c/index.html": "cursos", "index.html": "mesa"}
ETIQUETAS = {
    "js": re.compile(rb'<script defer (?:fetchpriority="high" )?src="/web/((?!vendor/)[\w/-]+\.js)(?:\?v=\d+)?"></script>'),
    "css": re.compile(rb'<link rel="stylesheet" href="/web/((?!vendor/)[\w/-]+\.css)(?:\?v=\d+)?"\s*/?>'),
}


def agrupar_estaticos(html, nombre):
    for ext, patron in ETIQUETAS.items():
        # Conservar la primera posición de cada grupo y el orden de sus integrantes.
        primero = patron.search(html)
        if primero:
            etiqueta = primero.group().replace(primero[1], f"grupo/{nombre}.{ext}".encode())
            html = html[:primero.start()] + etiqueta + patron.sub(b"", html[primero.end():])
    return html


def grupo_web(nombre, ext):
    ruta = next(k for k, v in ENTRADAS.items() if v == nombre)
    archivos = ETIQUETAS[ext].findall((WEB / ruta).read_bytes())
    separador = b"\n;\n" if ext == "js" else b"\n"
    rutas = [(WEB / parte.decode()).resolve() for parte in archivos]
    if any(not p.is_relative_to(WEB.resolve()) for p in rutas):
        raise ValueError("Recurso fuera de la biblioteca.")
    def contenido(p):
        datos = p.read_bytes()
        # lectura.css aporta las mismas cuatro familias con rangos disjuntos. Si también
        # se deja la cara completa, el navegador la pide al encontrar un signo ajeno.
        if ext == "css" and p.name in ("papel.css", "cabecera.css") and b"tipografias/lectura.css" in archivos:
            return re.sub(rb"@font-face\s*\{[^}]+\}", b"", datos)
        return datos
    return separador.join(contenido(p) for p in rutas)


class Server(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


class Handler(BaseHTTPRequestHandler):
    server_version = "RepasosLocal/1.0"

    @property
    def app(self):
        return self.server.app_state

    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.log_date_time_string(), fmt % args))

    def _compress(self, data: bytes) -> bytes:
        self.send_header("Vary", "Accept-Encoding")
        aceptados = {s.strip() for s in self.headers.get("Accept-Encoding", "").lower().split(",")}
        if brotli and "br" in aceptados:
            self.send_header("Content-Encoding", "br")
            return brotli.compress(data, quality=5)
        if "gzip" not in aceptados:
            return data
        self.send_header("Content-Encoding", "gzip")
        return gzip.compress(data, compresslevel=4, mtime=0)

    def _json(self, code: int, obj: dict, *, compress=False):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        if compress:
            body = self._compress(body)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _error(self, code: int, message: str):
        self._json(code, {"error": message})

    def _local_request(self) -> bool:
        host = self.headers.get("Host", "")
        allowed = {f"127.0.0.1:{self.app['port']}", f"localhost:{self.app['port']}", f"[::1]:{self.app['port']}"}
        if host not in allowed:
            self._error(403, "Host no local o no permitido.")
            return False
        origin = self.headers.get("Origin")
        if origin:
            parsed = urlsplit(origin)
            if parsed.scheme != "http" or parsed.netloc not in allowed or parsed.path not in ("", "/"):
                self._error(403, "Origin no local o no permitido.")
                return False
        return True

    def _body(self, limit=MAX_BODY):
        raw_len = self.headers.get("Content-Length")
        if raw_len is None:
            raise ValueError("Falta Content-Length.")
        try:
            length = int(raw_len)
        except ValueError as exc:
            raise ValueError("Content-Length inválido.") from exc
        if length < 0 or length > limit:
            raise OverflowError("El cuerpo supera el límite permitido.")
        raw = self.rfile.read(length)
        if len(raw) != length:
            raise ValueError("Cuerpo incompleto.")
        try:
            value = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValueError("JSON UTF-8 inválido.") from exc
        if not isinstance(value, dict):
            raise ValueError("Se esperaba un objeto JSON.")
        return value

    def _binary_body(self, limit):
        raw_len = self.headers.get("Content-Length")
        if raw_len is None:
            raise ValueError("Falta Content-Length.")
        try:
            length = int(raw_len)
        except ValueError as exc:
            raise ValueError("Content-Length inválido.") from exc
        if length <= 0:
            raise ValueError("El archivo está vacío.")
        if length > MAX_ATTACHMENT_PDF_BYTES:
            self.close_connection = True
            raise OverflowError(f"El archivo supera el límite de {MAX_ATTACHMENT_PDF_BYTES // (1024 * 1024)} MiB.")
        data = self.rfile.read(length)
        if len(data) != length:
            raise ValueError("Cuerpo incompleto.")
        if length > limit:
            raise OverflowError(f"El archivo supera el límite de {limit // (1024 * 1024)} MiB.")
        return data

    @staticmethod
    def _attachment_url(book_id, attachment_id):
        # Both values are validated opaque identifiers, so neither can add query syntax.
        return f"/api/lectura/adjuntos?libro={book_id}&id={attachment_id}"

    def _attachment_metadata(self, row):
        return {
            "id": row["id"],
            "url": self._attachment_url(row["book_id"], row["id"]),
            "nombre": row["name"],
            "tipo": row["media_type"],
            "bytes": row["size"],
        }

    def _upload_attachment(self):
        query = parse_qs(urlsplit(self.path).query, keep_blank_values=True)
        books = query.get("libro", [])
        names = query.get("nombre", [])
        if len(books) != 1 or books[0] not in BOOK_BY_ID:
            self._error(400, "Libro inválido."); return
        if len(names) != 1 or not names[0]:
            self._error(400, "Falta el nombre del archivo."); return
        book_id, original_name = books[0], names[0]

        declared_type = self.headers.get_content_type().lower()
        if declared_type == "image/jpg":
            declared_type = "image/jpeg"
        declared_supported = declared_type in (*ATTACHMENT_MIME_EXTENSIONS.keys(), "application/octet-stream")
        declared_limit = (MAX_ATTACHMENT_IMAGE_BYTES if declared_type.startswith("image/")
                          else MAX_ATTACHMENT_PDF_BYTES)
        try:
            data = self._binary_body(declared_limit)
            if not declared_supported:
                self._error(415, "Solo se admiten PNG, JPEG, WebP, GIF y PDF."); return
            media_type = sniff_attachment_type(data)
            if media_type is None:
                self._error(415, "El contenido no es una imagen admitida ni un PDF."); return
            if declared_type != "application/octet-stream" and declared_type != media_type:
                self._error(415, "Content-Type no coincide con el contenido del archivo."); return
            if media_type.startswith("image/") and len(data) > MAX_ATTACHMENT_IMAGE_BYTES:
                self._error(413, "La imagen supera el límite de 4 MiB."); return

            name = safe_attachment_name(original_name, media_type)
            digest = hashlib.sha256(data).hexdigest()
            with self.app["db_lock"], self.app["db"] as db:
                purge_expired_attachments(db, book_id)
                row = db.execute(
                    "SELECT id,book_id,name,media_type,size FROM book_attachments WHERE book_id=? AND sha256=?",
                    (book_id, digest),
                ).fetchone()
                if row:
                    db.execute("UPDATE book_attachments SET unused_at=NULL WHERE id=?", (row["id"],))
                    result = self._attachment_metadata(row)
                    status = 200
                else:
                    count, used = db.execute(
                        "SELECT COUNT(*),COALESCE(SUM(size),0) FROM book_attachments WHERE book_id=?",
                        (book_id,),
                    ).fetchone()
                    if count >= MAX_BOOK_ATTACHMENT_COUNT:
                        self._error(413, f"El libro ya tiene el máximo de {MAX_BOOK_ATTACHMENT_COUNT} adjuntos."); return
                    if used + len(data) > MAX_BOOK_ATTACHMENT_BYTES:
                        self._error(413, "Los adjuntos de este libro superarían el presupuesto de 64 MiB."); return
                    attachment_id = str(uuid4())
                    db.execute(
                        "INSERT INTO book_attachments(id,book_id,name,media_type,size,sha256,data,created_at,unused_at) VALUES(?,?,?,?,?,?,?,?,?)",
                        (attachment_id, book_id, name, media_type, len(data), digest, sqlite3.Binary(data), utc_now(), utc_now()),
                    )
                    row = db.execute(
                        "SELECT id,book_id,name,media_type,size FROM book_attachments WHERE id=?",
                        (attachment_id,),
                    ).fetchone()
                    result = self._attachment_metadata(row)
                    status = 201
            # The create/duplicate response follows the upload contract.
            self._json(status, {key: result[key] for key in ("url", "nombre", "tipo")})
        except OverflowError as exc:
            self._error(413, str(exc))
        except UnsupportedAttachment as exc:
            self._error(415, str(exc))
        except ValueError as exc:
            self._error(400, str(exc))
        except (OSError, sqlite3.Error) as exc:
            self._error(500, f"No se pudo guardar el adjunto: {exc}")

    def _attachments(self, *, head=False):
        query = parse_qs(urlsplit(self.path).query, keep_blank_values=True)
        books = query.get("libro", [])
        if len(books) != 1 or books[0] not in BOOK_BY_ID:
            self._error(400, "Libro inválido."); return
        book_id = books[0]
        ids = query.get("id", [])
        if not ids:
            if head:
                self._error(400, "Falta el ID del adjunto."); return
            with self.app["db_lock"], self.app["db"] as db:
                purge_expired_attachments(db, book_id)
                rows = db.execute(
                    "SELECT id,book_id,name,media_type,size FROM book_attachments WHERE book_id=? ORDER BY created_at,id",
                    (book_id,),
                ).fetchall()
            self._json(200, {"adjuntos": [self._attachment_metadata(row) for row in rows]})
            return
        if len(ids) != 1:
            self._error(400, "ID de adjunto inválido."); return
        try:
            attachment_id = str(UUID(ids[0]))
        except ValueError:
            self._error(400, "ID de adjunto inválido."); return

        columns = "id,book_id,name,media_type,size" + ("" if head else ",data")
        with self.app["db_lock"]:
            row = self.app["db"].execute(
                f"SELECT {columns} FROM book_attachments WHERE book_id=? AND id=?",
                (book_id, attachment_id),
            ).fetchone()
        if not row:
            self._error(404, "Adjunto no encontrado."); return
        media_type = row["media_type"]
        if media_type not in ATTACHMENT_MIME_EXTENSIONS:
            self._error(415, "El tipo de adjunto no está permitido."); return

        size = row["size"]
        start, end, status = 0, size - 1, 200
        range_header = self.headers.get("Range")
        if range_header:
            match = re.fullmatch(r"bytes=(\d*)-(\d*)", range_header.strip()) if len(range_header) <= 100 else None
            if not match or (not match.group(1) and not match.group(2)):
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            left, right = match.groups()
            if left:
                start = int(left)
                end = min(int(right), size - 1) if right else size - 1
            else:
                suffix = int(right)
                start = max(0, size - suffix) if suffix > 0 else size
            if start >= size or end < start:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            status = 206

        self.send_response(status)
        self.send_header("Content-Type", media_type)
        self.send_header("Content-Disposition", "inline")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(end - start + 1))
        if status == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if not head:
            data = bytes(row["data"])
            self.wfile.write(data[start:end + 1])

    def do_GET(self):
        if not self._local_request(): return
        path = urlsplit(self.path).path
        try:
            if path == "/api/estado":
                self._json(200, {"app": "biblioteca-repasos", "project": str(ROOT), "database": self.app["database"]})
            elif path == "/api/libros":
                with self.app["db_lock"]:
                    db = self.app["db"]
                    pages = dict(db.execute("SELECT book_id, page FROM book_reading"))
                    counts = dict(db.execute("SELECT book_id, COUNT(*) FROM book_annotations GROUP BY book_id"))
                self._json(200, {"libros": [
                    {
                        **book,
                        "pagina": pages.get(book["id"], 1),
                        "anotaciones": counts.get(book["id"], 0),
                        "portada": (
                            f"/recursos/libros/portadas/{book['id']}.webp"
                            if (RESOURCES / "libros" / "portadas" / f"{book['id']}.webp").is_file()
                            else None
                        ),
                    }
                    for book in BOOKS
                ]})
            elif path == "/api/lectura/adjuntos":
                self._attachments()
            elif path == "/api/lectura":
                query = parse_qs(urlsplit(self.path).query)
                book_id = query.get("id", [""])[0]
                book = BOOK_BY_ID.get(book_id)
                if not book:
                    self._error(400, "Libro inválido."); return
                with self.app["db_lock"]:
                    row = self.app["db"].execute("SELECT page FROM book_reading WHERE book_id=?", (book_id,)).fetchone()
                    annotations = [json.loads(r[0]) for r in self.app["db"].execute(
                        "SELECT payload FROM book_annotations WHERE book_id=? ORDER BY page,annotation_id", (book_id,))]
                    board_row = self.app["db"].execute("SELECT payload FROM book_boards WHERE book_id=?", (book_id,)).fetchone()
                    board = json.loads(board_row[0]) if board_row else {"elements": [], "files": {}}
                self._json(200, {"pagina": row[0] if row else 1, "anotaciones": annotations, "pizarra": board})
            elif path == "/api/contenido":
                with self.app["db_lock"]:
                    db = self.app["db"]
                    reload_catalog(self.app, db)
                    catalog = catalog_for(db, self.app["catalog"])
                self._json(200, catalog_view(catalog, parse_qs(urlsplit(self.path).query)), compress=True)
            elif path == "/api/archivo":
                with self.app["db_lock"]:
                    db = self.app["db"]
                    boards = list(saved_boards(db, catalog_for(db, self.app["catalog"])))
                self._json(200, {"boards": boards})
            elif path == "/api/progreso":
                with self.app["db_lock"]:
                    data = snapshot(self.app["db"])
                self._json(200, data)
            elif path == "/api/taller":
                query = parse_qs(urlsplit(self.path).query)
                topic = query.get("tema", [""])[0]
                attempt = query.get("intento", [""])[0]
                with self.app["db_lock"]:
                    if attempt:
                        row = self.app["db"].execute(
                            "SELECT 0, w.payload FROM attempt_workspace w JOIN attempts a ON a.id=w.attempt WHERE a.topic_id=? AND a.id=?",
                            (topic, attempt)).fetchone()
                    else:
                        row = self.app["db"].execute("SELECT revision,payload FROM workspaces WHERE topic_id=?", (topic,)).fetchone()
                self._json(200, {"revision": row[0] if row else 0, "payload": json.loads(row[1]) if row else {}})
            elif path == "/api/pizarra":
                query = parse_qs(urlsplit(self.path).query)
                self._personal_board(query.get("tema", [""])[0], query.get("pizarra", [""])[0])
            elif path == "/api/respaldo":
                with self.app["db_lock"], sqlite3.connect(":memory:") as copy:
                    self.app["db"].backup(copy)
                    body = copy.serialize()
                self.send_response(200)
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header("Content-Disposition", 'attachment; filename="biblioteca-' + utc_now().replace(":", "-") + '.sqlite3"')
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(body)
            elif path == "/api/revision":
                query = parse_qs(urlsplit(self.path).query)
                with self.app["db_lock"]:
                    db = self.app["db"]
                    body = review_markdown(db, catalog_for(db, self.app["catalog"]),
                                           include_book_notes=query.get("sumillas") == ["1"]).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/markdown; charset=utf-8")
                self.send_header("Content-Disposition", 'attachment; filename="revision.md"')
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(body)
            elif path == "/api/tarjetas":
                query = parse_qs(urlsplit(self.path).query)
                course_id = query.get("curso", [""])[0] or None
                topic_id = query.get("tema", [""])[0] or None
                include_archived = query.get("incluir_archivadas", [""])[0] == "1"
                with self.app["db_lock"]:
                    data = cards_snapshot(
                        self.app["db"],
                        course_id=course_id,
                        topic_id=topic_id,
                        include_archived=include_archived,
                    )
                self._json(200, data)
            elif path == "/api/tarjetas/exportar":
                query = parse_qs(urlsplit(self.path).query)
                formato = query.get("formato", ["anki"])[0].lower()
                if formato not in CARD_EXPORT_FORMATS:
                    self._error(400, "Formato inválido. Usa anki, quizlet, csv o tsv.")
                    return
                course_id = query.get("curso", [""])[0] or None
                card_id = query.get("id", [""])[0] or None
                with self.app["db_lock"]:
                    rows = cards_snapshot(self.app["db"], course_id=course_id, include_archived=False)["cards"]
                if card_id:
                    rows = [r for r in rows if r["id"] == card_id]
                pairs = [(r["front"], r["back"]) for r in rows]
                try:
                    text = format_cards_export(pairs, formato)
                except ValueError as exc:
                    self._error(422, str(exc))
                    return
                body = text.encode("utf-8")
                ctype, ext = CARD_EXPORT_META[formato]
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Disposition", f'attachment; filename="tarjetas-{formato}.{ext}"')
                self.send_header("X-Content-Type-Options", "nosniff")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(body)
            elif path == "/" or path.startswith("/web/"):
                rel = "opcion-c/index.html" if path == "/" else unquote(path[len("/web/"):])
                self._serve_file(WEB, rel)
            elif path in {
                "/recursos/ms/01-cheatsheet-s1-funciones.svg",
                "/recursos/alga/01-cheatsheet-s1-vectores-r2.svg",
                "/recursos/alga/alga-a4-anverso.svg",
                "/recursos/alga/alga-a4-reverso.svg",
            }:
                # Marcadores anteriores a la migración de hojas de consulta a HTML editorial.
                redirects = {
                    "/recursos/ms/01-cheatsheet-s1-funciones.svg": "ms-s1-funciones",
                    "/recursos/alga/01-cheatsheet-s1-vectores-r2.svg": "alga-s1-vectores-r2",
                    "/recursos/alga/alga-a4-anverso.svg": "alga-a4-anverso",
                    "/recursos/alga/alga-a4-reverso.svg": "alga-a4-reverso",
                }
                self.send_response(302)
                self.send_header("Location", "/web/editorial/lamina.html?id=" + redirects[path])
                self.send_header("Content-Length", "0")
                self.end_headers()
            elif path.startswith("/recursos/"):
                self._serve_file(RESOURCES, unquote(path[len("/recursos/"):]))
            elif path.startswith("/pizarras/"):
                self._serve_board(path)
            elif path.startswith("/libros/"):
                self._serve_book(path[len("/libros/"):])
            else:
                self._error(404, "Ruta no encontrada.")
        except (BrokenPipeError, ConnectionResetError):
            # El lector puede cancelar una descarga o un rango al cambiar de página.
            self.close_connection = True
        except (OSError, sqlite3.Error, ValueError) as exc:
            self._error(500, f"No se pudo completar la solicitud: {exc}")

    def do_HEAD(self):
        if not self._local_request(): return
        path = urlsplit(self.path).path
        if path == "/api/lectura/adjuntos":
            self._attachments(head=True)
        elif path.startswith("/pizarras/"):
            self._serve_board(path, head=True)
        elif path.startswith("/libros/"):
            self._serve_book(path[len("/libros/"):])
        else:
            self._error(404, "Ruta no encontrada.")

    def _serve_book(self, filename):
        book = next((b for b in BOOKS if b["archivo"] == "/libros/" + filename), None)
        if not book:
            self._error(404, "Libro no encontrado."); return
        target = BOOK_FILES / filename
        try:
            size = target.stat().st_size
        except OSError:
            self._error(404, "Libro no encontrado."); return
        start, end, status = 0, size - 1, 200
        range_header = self.headers.get("Range")
        if range_header:
            match = re.fullmatch(r"bytes=(\d*)-(\d*)", range_header.strip())
            if not match or (not match.group(1) and not match.group(2)):
                self.send_response(416); self.send_header("Content-Range", f"bytes */{size}"); self.send_header("Content-Length", "0"); self.end_headers(); return
            left, right = match.groups()
            if left:
                start = int(left); end = min(int(right), size - 1) if right else size - 1
            else:
                suffix = int(right)
                if suffix <= 0:
                    start = size
                else:
                    start = max(0, size - suffix)
            if start >= size or end < start:
                self.send_response(416); self.send_header("Content-Range", f"bytes */{size}"); self.send_header("Content-Length", "0"); self.end_headers(); return
            status = 206
        length = end - start + 1
        self.send_response(status)
        self.send_header("Content-Type", "application/pdf")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(length))
        if status == 206: self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command == "HEAD": return
        with target.open("rb") as pdf:
            pdf.seek(start)
            remaining = length
            while remaining:
                chunk = pdf.read(min(64 * 1024, remaining))
                if not chunk: break
                self.wfile.write(chunk); remaining -= len(chunk)

    @staticmethod
    def _validate_annotation(annotation, book):
        if not isinstance(annotation, dict): raise ValueError("Anotación inválida.")
        aid, page, kind = annotation.get("id"), annotation.get("pagina"), annotation.get("tipo")
        if not isinstance(aid, str) or not aid or len(aid) > 120: raise ValueError("ID de anotación inválido.")
        if type(page) is not int or not 1 <= page <= book["paginas"]: raise ValueError("Página de anotación inválida.")
        if kind not in ("pasaje", "punto", "area"): raise ValueError("Tipo de anotación inválido.")
        rects = annotation.get("rectangulos")
        if not isinstance(rects, list) or not 1 <= len(rects) <= 400: raise ValueError("Rectángulos inválidos.")
        for rect in rects:
            if not isinstance(rect, dict) or any(type(rect.get(k)) not in (int, float) for k in ("x", "y", "w", "h")):
                raise ValueError("Coordenadas inválidas.")
            x, y, w, h = (float(rect[k]) for k in ("x", "y", "w", "h"))
            if not all(0 <= n <= 1 for n in (x, y, w, h)) or x + w > 1.000001 or y + h > 1.000001:
                raise ValueError("Coordenadas fuera de la página.")
        for field, limit in (("fragmento", 10000), ("texto", 20000), ("color", 80)):
            value = annotation.get(field, "")
            if not isinstance(value, str) or len(value) > limit: raise ValueError(f"Campo {field} inválido.")
        board = annotation.get("pizarra", {})
        if not isinstance(board, dict) or not isinstance(board.get("elements", []), list) or not isinstance(board.get("files", {}), dict):
            raise ValueError("Pizarra inválida.")
        if len(board.get("elements", [])) > 5000 or len(board.get("files", {})) > 100:
            raise ValueError("La pizarra supera el límite permitido.")
        return {"id": aid, "pagina": page, "tipo": kind, "rectangulos": rects,
                "fragmento": annotation.get("fragmento", ""), "texto": annotation.get("texto", ""),
                "color": annotation.get("color", ""), "pizarra": board}

    def _reading_post(self, event):
        book_id, action = event.get("libro"), event.get("accion")
        book = BOOK_BY_ID.get(book_id) if isinstance(book_id, str) else None
        if not book: raise ValueError("Libro inválido.")
        with self.app["db_lock"], self.app["db"] as db:
            if action == "pagina":
                page = event.get("pagina")
                if type(page) is not int or not 1 <= page <= book["paginas"]: raise ValueError("Página inválida.")
                db.execute("INSERT INTO book_reading(book_id,page) VALUES(?,?) ON CONFLICT(book_id) DO UPDATE SET page=excluded.page", (book_id, page))
            elif action == "guardar":
                ann = self._validate_annotation(event.get("anotacion"), book)
                payload = json.dumps(ann, ensure_ascii=False, separators=(",", ":"))
                db.execute("INSERT INTO book_annotations(book_id,annotation_id,page,payload) VALUES(?,?,?,?) ON CONFLICT(book_id,annotation_id) DO UPDATE SET page=excluded.page,payload=excluded.payload",
                           (book_id, ann["id"], ann["pagina"], payload))
            elif action == "eliminar":
                aid = event.get("id")
                if not isinstance(aid, str) or not aid: raise ValueError("ID de anotación inválido.")
                db.execute("DELETE FROM book_annotations WHERE book_id=? AND annotation_id=?", (book_id, aid))
            elif action == "pizarra":
                board = event.get("pizarra")
                if not isinstance(board, dict) or not isinstance(board.get("elements"), list) or not isinstance(board.get("files"), dict):
                    raise ValueError("Pizarra inválida: se esperan elements (lista) y files (objeto).")
                if len(board["elements"]) > 5000 or len(board["files"]) > 100:
                    raise ValueError("La pizarra supera el límite permitido.")
                if any(not isinstance(element, dict) for element in board["elements"]):
                    raise ValueError("Cada elemento de la pizarra debe ser un objeto.")
                if any(not isinstance(key, str) or not isinstance(value, dict) for key, value in board["files"].items()):
                    raise ValueError("Los archivos de la pizarra deben ser objetos identificados por texto.")
                payload = json.dumps(board, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
                referenced = board_attachment_ids(board, book_id)
                unused_at = utc_now()
                for attachment in db.execute(
                    "SELECT id,unused_at FROM book_attachments WHERE book_id=?", (book_id,)
                ).fetchall():
                    if attachment["id"] in referenced:
                        if attachment["unused_at"] is not None:
                            db.execute("UPDATE book_attachments SET unused_at=NULL WHERE id=?", (attachment["id"],))
                    elif attachment["unused_at"] is None:
                        db.execute(
                            "UPDATE book_attachments SET unused_at=? WHERE id=?",
                            (unused_at, attachment["id"]),
                        )
                db.execute("INSERT INTO book_boards(book_id,payload) VALUES(?,?) ON CONFLICT(book_id) DO UPDATE SET payload=excluded.payload",
                           (book_id, payload))
            else: raise ValueError("Acción de lectura inválida.")
        self._json(200, {"ok": True})

    def _serve_file(self, base_dir: Path, rel: str):
        target = (base_dir / rel).resolve()
        grupo = base_dir == WEB and re.fullmatch(r"grupo/(cursos|mesa)\.(css|js)", rel)
        if grupo:
            data = grupo_web(*grupo.groups())
        else:
            if not target.is_relative_to(base_dir.resolve()) or not target.is_file():
                self._error(404, "Archivo no encontrado.")
                return
            data = target.read_bytes()
            if base_dir == WEB and rel in ENTRADAS:
                data = agrupar_estaticos(data, ENTRADAS[rel])
        ctype = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype in ("application/javascript", "application/json"):
            ctype += "; charset=utf-8"
        self.send_response(200)
        # Acotar el coste por petición, en particular para los paquetes grandes de la pizarra.
        if target.suffix in (".css", ".js", ".html", ".svg") and 900 <= len(data) <= 512 * 1024:
            data = self._compress(data)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(data)

    def _serve_board(self, path, *, head=False):
        try:
            target = board_path(unquote(path.removeprefix("/pizarras/")))
        except (FileNotFoundError, ValueError, RuntimeError):
            self._error(404, "Pizarra base no encontrada.")
            return
        with target.open("rb") as source:
            data = source.read(MAX_SCENE_BYTES + 1)
        if len(data) > MAX_SCENE_BYTES:
            self._error(413, "La pizarra supera el límite permitido.")
            return
        try:
            scene_payload(json.loads(data.decode("utf-8")))
        except (ValueError, RecursionError) as exc:
            self._error(422, f"Escena inválida. {exc}")
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if not head:
            self.wfile.write(data)

    def _personal_board(self, topic, board_id, event=None):
        with self.app["db_lock"], self.app["db"] as db:
            catalog = self.app["catalog"]
            if not topic.startswith("libro:") and topic not in self.app["topic_courses"]:
                catalog = catalog_for(db, catalog)
            board = board_definition(catalog, topic, board_id)
            if not board:
                self._error(404, "La pizarra no está asociada a este tema.")
                return
            if event is not None:
                db.execute("BEGIN IMMEDIATE")
            values = (topic, board_id)
            row = db.execute(
                "SELECT revision,payload FROM personal_boards WHERE topic_id=? AND board_id=?", values
            ).fetchone()
            if event is None:
                data = {"revision": row[0], "scene": json.loads(row[1])} if row else {"revision": 0, "scene": None}
            elif event.get("action") == "duplicate":
                if not row:
                    src = urlsplit(board.get("src", ""))
                    if src.netloc or src.scheme or not src.path.startswith("/pizarras/"):
                        raise ValueError("La pizarra necesita una escena local válida.")
                    try:
                        target = board_path(unquote(src.path.removeprefix("/pizarras/")))
                    except (FileNotFoundError, ValueError, RuntimeError):
                        self._error(404, "Pizarra base no encontrada.")
                        return
                    with target.open(encoding="utf-8") as source:
                        payload = source.read(MAX_SCENE_BYTES + 1)
                    if len(payload.encode("utf-8")) > MAX_SCENE_BYTES:
                        raise OverflowError("La pizarra supera el límite permitido.")
                    scene = json.loads(payload)
                    db.execute("INSERT INTO personal_boards(topic_id,board_id,revision,payload) VALUES(?,?,1,?)", (*values, scene_payload(scene)))
                    data = {"revision": 1, "scene": scene}
                else:
                    data = {"revision": row[0], "scene": json.loads(row[1])}
            elif event.get("action") == "save" and type(event.get("revision")) is int:
                if not row:
                    self._error(409, "Duplica la pizarra antes de guardarla.")
                    return
                payload = scene_payload(event.get("scene"))
                if row[1] == payload:
                    data = {"revision": row[0]}
                elif row[0] == event["revision"]:
                    db.execute(
                        "UPDATE personal_boards SET revision=?,payload=? WHERE topic_id=? AND board_id=?",
                        (row[0] + 1, payload, *values),
                    )
                    data = {"revision": row[0] + 1}
                else:
                    self._error(409, "La pizarra tiene cambios guardados en otra pestaña.")
                    return
            else:
                raise ValueError("La acción de pizarra es inválida.")
        self._json(200, data)

    def _create_topic(self, event):
        course = event.get("collectionId")
        with self.app["db_lock"]:
            if not any(item["id"] == course for item in self.app["catalog"]["collections"]):
                raise ValueError("Selecciona un curso de la biblioteca.")
            topic = custom_topic(event)
            content = json.dumps(topic, ensure_ascii=False)
            db = self.app["db"]
            with db:
                inserted = db.execute(
                    "INSERT OR IGNORE INTO custom_topics(id,collection_id,content) VALUES(?,?,?)",
                    (topic["id"], course, content),
                ).rowcount
                stored = db.execute("SELECT collection_id,content FROM custom_topics WHERE id=?", (topic["id"],)).fetchone()
        if tuple(stored) != (course, content):
            self._error(409, "Ya existe otra versión de este ejercicio.")
            return
        self._json(201 if inserted else 200, {"topic": topic, "collectionId": course})

    def _batch(self, event):
        action = event.get("action")
        if action not in ("start", "position"):
            raise ValueError("Acción de tanda inválida.")
        with self.app["db_lock"], self.app["db"] as db:
            if action == "start":
                topics = event.get("topics")
                if not isinstance(topics, list) or not 1 <= len(topics) <= 100 or any(not isinstance(t, str) for t in topics) or len(set(topics)) != len(topics):
                    raise ValueError("La tanda necesita entre 1 y 100 bloques distintos.")
                for topic in topics:
                    if topic not in self.app["topic_courses"] and not db.execute("SELECT 1 FROM custom_topics WHERE id=?", (topic,)).fetchone():
                        raise ValueError("Un bloque de la tanda no existe.")
                batch_id = db.execute("INSERT INTO study_batches(at) VALUES(?)", (utc_now(),)).lastrowid
                db.executemany("INSERT INTO batch_topics(batch,topic_id,position) VALUES(?,?,?)", [(batch_id, topic, i) for i, topic in enumerate(topics)])
                db.execute("INSERT INTO app_state(key,value) VALUES('activeBatch',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (str(batch_id),))
            else:
                batch_id, topic = event.get("id"), event.get("topicId")
                active = batch_snapshot(db)
                if type(batch_id) is not int or not isinstance(topic, str) or not active or batch_id != active["id"] or topic not in active["topics"]:
                    raise ValueError("La tanda o el bloque no está activo.")
                db.execute("UPDATE study_batches SET position=? WHERE id=?", (active["topics"].index(topic), batch_id))
            result = batch_snapshot(db)
        self._json(200, {"batch": result})

    def _cards_post(self, event):
        action = event.get("action")
        if action not in ("create", "update", "delete", "review"):
            raise ValueError("Acción de tarjeta inválida.")
        now = utc_now()
        today_iso = study_day(now)
        with self.app["db_lock"], self.app["db"] as db:
            if action == "create":
                raw_id = event.get("id")
                if raw_id is None:
                    card_id = str(uuid4())
                else:
                    if not isinstance(raw_id, str):
                        raise ValueError("id de tarjeta inválido.")
                    card_id = str(UUID(raw_id))
                topic_id = event.get("topicId")
                if not isinstance(topic_id, str) or not topic_id:
                    raise ValueError("topicId requerido.")
                course_id = self.app["topic_courses"].get(topic_id)
                if course_id is None:
                    row = db.execute("SELECT collection_id FROM custom_topics WHERE id=?", (topic_id,)).fetchone()
                    if not row:
                        raise ValueError("El tema no figura en el catálogo.")
                    course_id = row[0]
                fields = validate_card_fields(event)
                existing = db.execute("SELECT * FROM review_cards WHERE id=?", (card_id,)).fetchone()
                if existing:
                    same = (
                        existing["topic_id"] == topic_id
                        and existing["front"] == fields["front"]
                        and existing["back"] == fields["back"]
                        and existing["source_kind"] == fields["sourceKind"]
                    )
                    if not same:
                        self._error(409, "Ya existe otra tarjeta con ese identificador.")
                        return
                    status_code = 200
                else:
                    db.execute("""
                        INSERT INTO review_cards(
                            id, course_id, topic_id, variant_id, variant_label, part_key,
                            source_kind, source_anchor, error_cause, error_attempt_id,
                            front, back, created_with_help, created_at, updated_at,
                            archived, due_day, interval_days, streak, lapses,
                            last_rating, last_reviewed_at, scheduler_mode
                        ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,0,0,0,'','','classic')
                    """, (
                        card_id, course_id, topic_id, fields["variantId"], fields["variantLabel"],
                        fields["partKey"], fields["sourceKind"], fields["sourceAnchor"],
                        fields["errorCause"], fields["errorAttemptId"], fields["front"], fields["back"],
                        int(fields["createdWithHelp"]), now, now, today_iso,
                    ))
                    status_code = 201
                data = cards_snapshot(db, include_archived=True)
                card = next((c for c in data["cards"] if c["id"] == card_id), None)
                self._json(status_code, {"card": card, "timeZone": data["timeZone"], "today": data["today"]})
                return
            raw_id = event.get("id")
            if not isinstance(raw_id, str) or not raw_id:
                raise ValueError("id de tarjeta requerido.")
            card_id = str(UUID(raw_id))
            row = db.execute("SELECT * FROM review_cards WHERE id=?", (card_id,)).fetchone()
            if not row:
                self._error(404, "Tarjeta no encontrada.")
                return
            if action == "update":
                front = _validate_card_text(event.get("front", row["front"]), "La pregunta", required=True, max_len=4000)
                back = _validate_card_text(event.get("back", row["back"]), "La respuesta", required=True, max_len=4000)
                archived = row["archived"]
                if "archived" in event:
                    if not isinstance(event["archived"], bool):
                        raise ValueError("archived debe ser booleano.")
                    archived = int(event["archived"])
                db.execute(
                    "UPDATE review_cards SET front=?, back=?, archived=?, updated_at=? WHERE id=?",
                    (front, back, archived, now, card_id),
                )
                data = cards_snapshot(db, include_archived=True)
                card = next((c for c in data["cards"] if c["id"] == card_id), None)
                self._json(200, {"card": card, "timeZone": data["timeZone"], "today": data["today"]})
                return
            if action == "delete":
                db.execute("DELETE FROM review_cards WHERE id=?", (card_id,))
                data = cards_snapshot(db, include_archived=False)
                self._json(200, {"ok": True, "deletedId": card_id, "timeZone": data["timeZone"], "today": data["today"]})
                return
            # action == "review"
            raw_review_id = event.get("reviewId")
            if raw_review_id is None:
                review_id = str(uuid4())
            else:
                if not isinstance(raw_review_id, str):
                    raise ValueError("reviewId inválido.")
                review_id = str(UUID(raw_review_id))
            existing_rev = db.execute("SELECT id, card_id FROM card_reviews WHERE review_id=?", (review_id,)).fetchone()
            if existing_rev:
                if existing_rev["card_id"] != card_id:
                    self._error(409, "reviewId pertenece a otra tarjeta.")
                    return
                data = cards_snapshot(db, include_archived=True)
                card = next((c for c in data["cards"] if c["id"] == card_id), None)
                self._json(200, {"card": card, "idempotent": True, "timeZone": data["timeZone"], "today": data["today"]})
                return
            rating = event.get("rating")
            evidence = event.get("evidence", "autonomous")
            interval_days, due_day, next_streak, next_lapses, counts_as_mastery = next_card_schedule(
                today_iso,
                streak=row["streak"],
                lapses=row["lapses"],
                rating=rating,
                evidence=evidence,
            )
            db.execute("""
                INSERT INTO card_reviews(review_id, card_id, at, study_day, rating, evidence, counts_as_mastery, interval_days, due_day)
                VALUES(?,?,?,?,?,?,?,?,?)
            """, (review_id, card_id, now, today_iso, rating, evidence, int(counts_as_mastery), interval_days, due_day))
            db.execute("""
                UPDATE review_cards
                SET due_day=?, interval_days=?, streak=?, lapses=?, last_rating=?, last_reviewed_at=?, updated_at=?
                WHERE id=?
            """, (due_day, interval_days, next_streak, next_lapses, rating, now, now, card_id))
            data = cards_snapshot(db, include_archived=True)
            card = next((c for c in data["cards"] if c["id"] == card_id), None)
            self._json(200, {
                "card": card,
                "review": {
                    "reviewId": review_id,
                    "rating": rating,
                    "evidence": evidence,
                    "countsAsMastery": counts_as_mastery,
                    "intervalDays": interval_days,
                    "dueDay": due_day,
                },
                "timeZone": data["timeZone"],
                "today": data["today"],
            })

    def do_POST(self):
        if not self._local_request(): return
        path = urlsplit(self.path).path
        if path == "/api/lectura/adjuntos":
            self._upload_attachment()
            return
        if path not in ("/api/progreso", "/api/ejercicios", "/api/taller", "/api/tanda", "/api/lectura", "/api/pizarra", "/api/tarjetas"):
            self._error(404, "Ruta no encontrada.")
            return
        if self.headers.get_content_type() != "application/json":
            self._error(415, "El contenido debe ser JSON.")
            return
        try:
            event = self._body(MAX_SCENE_BYTES if path in ("/api/taller", "/api/lectura", "/api/pizarra") else MAX_BODY)
            if path == "/api/tarjetas":
                self._cards_post(event)
                return
            if path == "/api/pizarra":
                topic, board_id = event.get("topicId"), event.get("boardId")
                if not isinstance(topic, str) or not isinstance(board_id, str):
                    raise ValueError("Identificadores de pizarra inválidos.")
                self._personal_board(topic, board_id, event)
                return
            if path == "/api/lectura":
                self._reading_post(event)
                return
            if path == "/api/tanda":
                self._batch(event)
                return
            if path == "/api/ejercicios":
                self._create_topic(event)
                return
            if path == "/api/taller":
                topic, payload, rev = event.get("topicId"), event.get("payload"), event.get("revision")
                if not isinstance(topic, str) or not isinstance(payload, dict) or type(rev) is not int:
                    raise ValueError("Datos de taller inválidos.")
                data = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
                with self.app["db_lock"], self.app["db"] as db:
                    if topic not in self.app["topic_courses"] and not db.execute("SELECT 1 FROM custom_topics WHERE id=?", (topic,)).fetchone():
                        raise ValueError("El bloque no existe.")
                    row = db.execute("SELECT revision,payload FROM workspaces WHERE topic_id=?", (topic,)).fetchone()
                    current = row[0] if row else 0
                    if row and row[1] == data:
                        self._json(200, {"revision": current})
                        return
                    if current != rev:
                        self._error(409, "Hay otra versión del taller.")
                        return
                    db.execute("INSERT OR REPLACE INTO workspaces(topic_id,revision,payload) VALUES(?,?,?)", (topic, current+1, data))
                    db.commit()
                self._json(200, {"revision": current+1})
                return
            kind, topic_id = event.get("event"), event.get("topicId")
            if kind not in ("open", "draft", "solution", "review", "help", "fresh", "attempt", "checkpoint", "error_status"):
                self._error(400, "Evento inválido."); return
            if not isinstance(topic_id, str):
                self._error(400, "topicId no existe en el catálogo."); return
            draft = event.get("draft", "")
            if not isinstance(draft, str):
                self._error(400, "draft debe ser texto."); return
            if len(draft) > 10_000:
                self._error(413, "draft supera el máximo de 10000 caracteres."); return
            if kind == "attempt" and event.get("status") not in ("reinforce", "solved"):
                self._error(400, "status debe ser 'reinforce' o 'solved'."); return
            medium, page = event.get("medium"), event.get("page", "")
            if kind == "attempt" and (medium not in (None,"digital","paper") or not isinstance(page,str) or len(page)>80):
                raise ValueError("El medio o la referencia del cuaderno es inválido.")
            attempt_id = event.get("attemptId") if kind == "attempt" else None
            if attempt_id is not None:
                if not isinstance(attempt_id, str):
                    self._error(400, "attemptId debe ser UUID string."); return
                try:
                    attempt_id = str(UUID(attempt_id))
                except ValueError:
                    self._error(400, "attemptId debe ser UUID válido."); return
            attempt_solution_seen = event.get("solutionSeen", False)
            if kind == "attempt" and not isinstance(attempt_solution_seen, bool):
                self._error(400, "solutionSeen debe ser booleano."); return
            if kind in ("help", "review"):
                review_id = event.get("reviewId")
                if (kind == "review" or "reviewId" in event) and (type(review_id) is not int or review_id <= 0):
                    raise ValueError("reviewId debe identificar un intento válido.")
            if kind == "help":
                if event.get("kind") not in ("hint", "guide", "sheet", "solution"):
                    raise ValueError("Tipo de ayuda inválido.")
                if "label" in event and (not isinstance(event["label"], str) or len(event["label"]) > 200):
                    raise ValueError("La etiqueta de ayuda debe ser texto de hasta 200 caracteres.")
            has_rubric_scores = kind == "attempt" and "rubricScores" in event
            rubric_scores = None
            if has_rubric_scores:
                topic = find_topic(self.app["catalog"], topic_id) or {}
                scale = topic.get("practice", {}).get("rubricMax", 2)
                rubric_scores = validate_rubric_scores(event["rubricScores"], scale)
            if kind == "attempt":
                fields = practice_fields(event)
                error_cause = event.get("errorCause")
                if error_cause is not None and (not isinstance(error_cause, str) or error_cause not in ERROR_CAUSES or event["status"] != "reinforce"):
                    raise ValueError("Elige una causa de error válida para un intento por reforzar.")
                for flag in ("helpExternal", "helpTracking"):
                    if flag in event and not isinstance(event[flag], bool):
                        raise ValueError(f"{flag} debe ser booleano.")
                if "batchId" in event and (type(event["batchId"]) is not int or event["batchId"] <= 0):
                    raise ValueError("batchId debe identificar una tanda válida.")
            with self.app["db_lock"]:
                db = self.app["db"]
                try:
                    db.execute("BEGIN IMMEDIATE")
                    course = self.app["topic_courses"].get(topic_id)
                    if course is None:
                        row = db.execute("SELECT collection_id FROM custom_topics WHERE id=?", (topic_id,)).fetchone()
                        if not row:
                            raise ValueError("El bloque ya no figura en el catálogo.")
                        course = row[0]
                    db.execute("INSERT OR IGNORE INTO topic_progress(topic_id) VALUES(?)", (topic_id,))
                    recorded = attempt_id and db.execute("SELECT id,topic_id FROM attempts WHERE attempt_id=?", (attempt_id,)).fetchone()
                    if recorded and recorded["topic_id"] != topic_id:
                        raise ValueError("attemptId ya pertenece a otro bloque.")
                    rubric_criteria = None
                    if has_rubric_scores:
                        if recorded:
                            existing_rubric = db.execute(
                                "SELECT scores FROM attempt_rubric WHERE attempt=?", (recorded["id"],)
                            ).fetchone()
                            if existing_rubric:
                                if len(rubric_scores) != len(json.loads(existing_rubric["scores"])):
                                    raise ValueError("rubricScores debe tener la longitud exacta de la rúbrica del tema.")
                            else:
                                topic_rub = topic_rubric(self.app["catalog"], topic_id)
                                if not topic_rub or len(rubric_scores) != len(topic_rub):
                                    raise ValueError("rubricScores debe coincidir con la rúbrica del tema.")
                        else:
                            rubric_criteria = topic_rubric(self.app["catalog"], topic_id)
                            if not rubric_criteria:
                                raise ValueError("Este tema no tiene una rúbrica definida.")
                            if len(rubric_scores) != len(rubric_criteria):
                                raise ValueError("rubricScores debe tener la longitud exacta de la rúbrica del tema.")
                    batch_id = event.get("batchId") if kind == "attempt" else None
                    if kind == "attempt" and not recorded and batch_id is not None:
                        active = batch_snapshot(db)
                        if not active or active["id"] != batch_id or topic_id not in active["topics"]:
                            raise ValueError("La tanda o el bloque no está activo.")
                    if kind in ("open", "solution", "attempt") and not recorded:
                        db.execute("INSERT OR REPLACE INTO collection_resume(collection_id,topic_id) VALUES(?,?)", (course, topic_id))
                        db.execute("INSERT INTO app_state(key,value) VALUES('lastTopic',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", (topic_id,))
                    if kind == "draft":
                        db.execute("UPDATE topic_progress SET draft=? WHERE topic_id=?", (draft, topic_id))
                    elif kind == "error_status":
                        ref, status = event.get("attemptId"), event.get("status")
                        if type(ref) is not int or not 0 < ref < 2**63 or status not in ("active", "archived"):
                            raise ValueError("Intento o estado de error inválido.")
                        error = db.execute("""
                            SELECT e.cause FROM attempt_error e JOIN attempts a ON a.id=e.attempt
                            WHERE a.id=? AND a.topic_id=?
                        """, (ref, topic_id)).fetchone()
                        if not error:
                            raise ValueError("El error no pertenece a este tema.")
                        set_error_status(db, topic_id, error["cause"], status)
                    elif kind == "checkpoint":
                        checkpoint_id, value = event.get("checkpointId"), event.get("value")
                        if not isinstance(checkpoint_id, str) or value not in ("remembered", "review"):
                            raise ValueError("Comprobación o estado inválido.")
                        if not checkpoint_exists(self.app["catalog"], course, topic_id, checkpoint_id):
                            raise ValueError("La comprobación no existe en este tema.")
                        db.execute("""
                            INSERT INTO session_checkpoints(topic_id,checkpoint_id,value) VALUES(?,?,?)
                            ON CONFLICT(topic_id,checkpoint_id) DO UPDATE SET value=excluded.value
                        """, (topic_id, checkpoint_id, value))
                    elif kind == "fresh":
                        rev = db.execute("SELECT revision FROM workspaces WHERE topic_id=?", (topic_id,)).fetchone()
                        if event.get("revision") != (rev[0] if rev else 0):
                            raise ValueError("El taller cambió en otra pestaña. Recarga antes de repetir.")
                        db.execute("UPDATE topic_progress SET draft='' WHERE topic_id=?", (topic_id,))
                        db.execute("DELETE FROM draft_help WHERE topic_id=?", (topic_id,))
                        db.execute("DELETE FROM pending_help WHERE event IN (SELECT id FROM help_events WHERE topic_id=?)", (topic_id,))
                        db.execute("INSERT OR REPLACE INTO workspaces(topic_id,revision,payload) VALUES(?,?,?)", (topic_id, (rev[0] if rev else 0)+1, "{}"))
                    elif kind in ("solution", "review", "help"):
                        help_kind = event["kind"] if kind == "help" else "solution"
                        review_id = event.get("reviewId") if kind in ("review", "help") else None
                        if review_id is not None:
                            if not db.execute("SELECT 1 FROM attempts WHERE id=? AND topic_id=?", (review_id, topic_id)).fetchone():
                                raise ValueError("La revisión debe pertenecer a un intento de este bloque.")
                            add_help(db, topic_id, help_kind, attempt=review_id, label=event.get("label"))
                            if help_kind == "solution":
                                db.execute("INSERT OR IGNORE INTO attempt_review(attempt,at) VALUES(?,?)", (review_id, utc_now()))
                        else:
                            add_help(db, topic_id, help_kind, label=event.get("label"))
                            if help_kind == "solution":
                                db.execute("INSERT OR IGNORE INTO draft_help(topic_id) VALUES(?)", (topic_id,))
                        if help_kind == "solution":
                            db.execute("UPDATE topic_progress SET solution_seen=1 WHERE topic_id=?", (topic_id,))
                    elif kind == "attempt" and not recorded:
                        wk = db.execute("SELECT revision,payload FROM workspaces WHERE topic_id=?", (topic_id,)).fetchone()
                        if "revision" in event and event["revision"] != (wk[0] if wk else 0):
                            raise ValueError("El taller cambió. Revisa la versión antes de registrar.")
                        attempt_solution_seen |= bool(db.execute("SELECT 1 FROM draft_help WHERE topic_id=?", (topic_id,)).fetchone())
                        if "draft" in event:
                            db.execute("UPDATE topic_progress SET draft=? WHERE topic_id=?", (draft, topic_id))
                        else:
                            draft = db.execute("SELECT draft FROM topic_progress WHERE topic_id=?", (topic_id,)).fetchone()[0]
                        # Legacy clients only supplied a flag; retain that evidence as an
                        # event for new attempts, without inventing an earlier opening time.
                        if attempt_solution_seen and not db.execute("SELECT 1 FROM pending_help p JOIN help_events e ON e.id=p.event WHERE e.topic_id=? AND e.kind='solution'", (topic_id,)).fetchone():
                            add_help(db, topic_id, "solution", label="Consulta declarada al entregar; hora de apertura no registrada")
                        # Record attempt-specific evidence separately from the topic history.
                        now = utc_now()
                        new_id = db.execute("""
                            INSERT INTO attempts(attempt_id,topic_id,at,answer,status,solution_seen,variant_id,variant_label)
                            VALUES(?,?,?,?,?,?,?,?)
                        """, (attempt_id, topic_id, now, draft, event["status"], int(attempt_solution_seen),
                              fields["variantId"], fields["variantLabel"])).lastrowid
                        update_errors(db, topic_id, new_id, event, fields, attempt_solution_seen,
                                      now=now, catalog=self.app["catalog"])
                        if rubric_criteria is not None:
                            if scale == 3:
                                rubric_criteria = {"items": rubric_criteria, "maximum": scale}
                            db.execute(
                                "INSERT INTO attempt_rubric(attempt,criteria,scores) VALUES(?,?,?)",
                                (new_id, json.dumps(rubric_criteria, ensure_ascii=False, separators=(",", ":")),
                                 json.dumps(rubric_scores, separators=(",", ":"))),
                            )
                        db.execute("INSERT INTO attempt_help_context(attempt,external,tracked) VALUES(?,?,?)", (new_id, int(event.get("helpExternal", False)), int(event.get("helpTracking", False))))
                        db.execute("INSERT INTO attempt_help(event,attempt,phase) SELECT p.event,?,'before' FROM pending_help p JOIN help_events e ON e.id=p.event WHERE e.topic_id=?", (new_id, topic_id))
                        db.execute("DELETE FROM pending_help WHERE event IN (SELECT id FROM help_events WHERE topic_id=?)", (topic_id,))
                        if batch_id is not None:
                            db.execute("INSERT OR IGNORE INTO batch_completions(batch,topic_id,attempt) VALUES(?,?,?)", (batch_id, topic_id, new_id))
                        if medium is not None:
                            db.execute("INSERT INTO attempt_medium(attempt,medium,page) VALUES(?,?,?)",(new_id, medium, page.strip() if medium == "paper" else ""))
                        if wk and wk[1] != "{}":
                            db.execute("INSERT INTO attempt_workspace(attempt,payload) VALUES(?,?)", (new_id,wk[1]))
                        db.execute("DELETE FROM draft_help WHERE topic_id=?", (topic_id,))
                        if attempt_solution_seen:
                            db.execute("UPDATE topic_progress SET solution_seen=1 WHERE topic_id=?", (topic_id,))
                    db.commit()
                except Exception:
                    db.rollback()
                    raise
                result = snapshot(db)
            self._json(200, result)
        except OverflowError as exc:
            self._error(413, str(exc))
        except ValueError as exc:
            self._error(400, str(exc))
        except (OSError, sqlite3.Error) as exc:
            self._error(500, f"No se pudo guardar el progreso: {exc}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--database", type=Path, help="Ruta opcional a la base SQLite")
    parser.add_argument("--catalogo", type=Path, default=CONTENT, help="Catálogo local compilado")
    parser.add_argument("--open", action="store_true", help="Abrir el navegador al iniciar")
    parser.add_argument("--review", action="store_true", help="Imprimir revisión Markdown y salir")
    args = parser.parse_args()
    db_path = args.database or (DATOS / "progreso.sqlite3")
    if args.database and str(db_path) != ":memory:":
        db_path = db_path.expanduser().resolve()
    try:
        catalog, _, content_stat = read_catalog(args.catalogo)
    except FileNotFoundError:
        print(f"Falta el catálogo: {args.catalogo}", file=sys.stderr)
        return 2
    except (OSError, json.JSONDecodeError, ValueError) as exc:
        print(f"Catálogo inválido: {exc}", file=sys.stderr)
        return 2
    topic_courses = catalog_topic_courses(catalog)
    app_state = AppState(catalog=catalog, topic_courses=topic_courses, database=str(db_path),
                         db_lock=threading.Lock(), port=args.port,
                         content_path=args.catalogo, content_stat=content_stat)
    if args.review:
        db = app_state["db"]
        try:
            db.execute("BEGIN")
            sys.stdout.write(review_markdown(db, catalog_for(db, catalog)))
        finally:
            db.close()
        return 0
    if not (1 <= args.port <= 65535):
        print("El puerto debe estar entre 1 y 65535.", file=sys.stderr)
        return 2
    try:
        server = Server(("127.0.0.1", args.port), Handler)
        server.app_state = app_state
    except OSError as exc:
        print(f"No se pudo iniciar en 127.0.0.1:{args.port}: {exc}", file=sys.stderr)
        return 1
    url = f"http://127.0.0.1:{args.port}/"
    print(f"Biblioteca de repasos disponible en {url}", flush=True)
    if args.open:
        threading.Timer(0.3, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        if "db" in app_state:
            app_state["db"].close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
