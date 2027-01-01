"""Adaptador experimental y opcional de FSRS (desactivado por defecto).

No añade dependencias obligatorias: importa `py-fsrs` (`fsrs`, MIT) de forma dinámica
solo si está instalado en el entorno del usuario. Nunca convierte automáticamente
intentos históricos heredados ni transforma ayudas en dominio autónomo.
"""
from __future__ import annotations

from dataclasses import asdict, dataclass
from datetime import datetime, timedelta, timezone
import importlib
import sqlite3
from zoneinfo import ZoneInfo

VALORACIONES = ("again", "hard", "good", "easy")
EVIDENCIAS = (
    "autonomous",
    "with_hint",
    "theory_consulted",
    "solution_revealed",
    "conceptual_error",
    "procedural_error",
    "omitted",
)
MODO_CLASICO = "classic"
MODO_FSRS = "fsrs-exp"


@dataclass
class EstadoTarjetaFSRS:
    card_id: str
    state: str = "new"  # new | learning | review | relearning
    stability: float | None = None
    difficulty: float | None = None
    due_at: str = ""
    last_review_at: str = ""
    reps: int = 0
    lapses: int = 0
    params_version: str = "none"
    scheduler_mode: str = MODO_FSRS

    def to_dict(self) -> dict:
        return asdict(self)


def py_fsrs_disponible() -> bool:
    try:
        importlib.import_module("fsrs")
        return True
    except ImportError:
        return False


def _cargar_fsrs():
    try:
        return importlib.import_module("fsrs")
    except ImportError as exc:
        raise RuntimeError(
            "El paquete opcional 'fsrs' (py-fsrs, licencia MIT) no está instalado. "
            "Conserva el planificador clásico o instálalo en un entorno virtual aislado."
        ) from exc


def _normalizar_utc(dt: datetime | str) -> datetime:
    if isinstance(dt, str):
        parsed = datetime.fromisoformat(dt.replace("Z", "+00:00"))
    else:
        parsed = dt
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def dia_en_zona(iso_utc: str, tz_name: str = "UTC") -> str:
    return _normalizar_utc(iso_utc).astimezone(ZoneInfo(tz_name)).date().isoformat()


def rechazar_migracion_intentos_heredados(intentos_heredados: list[dict]) -> None:
    """Impide inferir las cuatro valoraciones FSRS desde registros heredados incompletos."""
    for idx, intento in enumerate(intentos_heredados, 1):
        if "rating" not in intento or "cardId" not in intento:
            raise ValueError(
                f"Registro heredado {idx}: carece de valoración explícita (rating) e ID de tarjeta (cardId). "
                "No se permite deducir historiales FSRS automáticamente."
            )


def revisar_tarjeta_experimental(
    estado: EstadoTarjetaFSRS,
    *,
    rating: str,
    evidence: str,
    at: datetime | str,
    tz_name: str = "UTC",
) -> tuple[EstadoTarjetaFSRS, dict]:
    """Calcula la siguiente revisión FSRS sin inflar dominio cuando hubo ayuda o error."""
    if rating not in VALORACIONES:
        raise ValueError(f"Valoración inválida: {rating}")
    if evidence not in EVIDENCIAS:
        raise ValueError(f"Evidencia inválida: {evidence}")
    ahora_utc = _normalizar_utc(at)
    counts_as_mastery = evidence == "autonomous" and rating in ("good", "easy")
    # Una respuesta con pista, teoría, solución revelada, error u omisión no puede
    # registrarse como acierto autónomo en el algoritmo adaptativo.
    rating_efectivo = rating if evidence == "autonomous" else "again"

    fsrs_mod = _cargar_fsrs()
    Rating = fsrs_mod.Rating
    Card = fsrs_mod.Card
    State = fsrs_mod.State
    Scheduler = fsrs_mod.Scheduler

    mapa_rating = {
        "again": Rating.Again,
        "hard": Rating.Hard,
        "good": Rating.Good,
        "easy": Rating.Easy,
    }
    mapa_estado_inv = {
        State.Learning: "learning",
        State.Review: "review",
        State.Relearning: "relearning",
    }
    card = Card()
    if estado.state != "new" and estado.last_review_at:
        card.stability = estado.stability
        card.difficulty = estado.difficulty
        card.last_review = _normalizar_utc(estado.last_review_at)
        card.due = _normalizar_utc(estado.due_at) if estado.due_at else ahora_utc
        rev_map = {v: k for k, v in mapa_estado_inv.items()}
        card.state = rev_map.get(estado.state, State.Learning)
        if hasattr(card, "step") and estado.state in ("learning", "relearning"):
            card.step = 0

    scheduler = Scheduler()
    nueva_card, _log = scheduler.review_card(card, mapa_rating[rating_efectivo], ahora_utc)
    due_utc = _normalizar_utc(nueva_card.due)
    intervalo_dias = max(0, (due_utc.date() - ahora_utc.date()).days)
    # Si hubo ayuda no punitiva (pista/teoría/solución), asegurar al menos 1 día si el paso es < 1 día
    due_at_final = due_utc
    if evidence in ("with_hint", "theory_consulted", "solution_revealed") and due_utc < ahora_utc + timedelta(days=1):
        due_at_final = ahora_utc + timedelta(days=1)
        intervalo_dias = max(1, (due_at_final.date() - ahora_utc.date()).days)

    nuevo_estado = EstadoTarjetaFSRS(
        card_id=estado.card_id,
        state=mapa_estado_inv.get(nueva_card.state, "learning"),
        stability=float(nueva_card.stability) if nueva_card.stability is not None else None,
        difficulty=float(nueva_card.difficulty) if nueva_card.difficulty is not None else None,
        due_at=due_at_final.isoformat(timespec="seconds").replace("+00:00", "Z"),
        last_review_at=ahora_utc.isoformat(timespec="seconds").replace("+00:00", "Z"),
        reps=estado.reps + 1,
        lapses=estado.lapses + (1 if rating_efectivo == "again" and estado.state == "review" else 0),
        params_version="py-fsrs-default",
        scheduler_mode=MODO_FSRS,
    )
    meta = {
        "requestedRating": rating,
        "effectiveRating": rating_efectivo,
        "evidence": evidence,
        "countsAsMastery": counts_as_mastery,
        "dueDayLocal": dia_en_zona(nuevo_estado.due_at, tz_name),
        "intervalDays": intervalo_dias,
    }
    return nuevo_estado, meta


def asegurar_tabla_fsrs(db: sqlite3.Connection) -> None:
    db.execute("""
        CREATE TABLE IF NOT EXISTS card_fsrs_state (
            card_id TEXT PRIMARY KEY REFERENCES review_cards(id) ON DELETE CASCADE,
            state TEXT NOT NULL,
            stability REAL,
            difficulty REAL,
            due_at TEXT NOT NULL,
            last_review_at TEXT NOT NULL DEFAULT '',
            reps INTEGER NOT NULL DEFAULT 0,
            lapses INTEGER NOT NULL DEFAULT 0,
            params_version TEXT NOT NULL DEFAULT 'none',
            updated_at TEXT NOT NULL
        )
    """)


def activar_fsrs_experimental(db: sqlite3.Connection, card_id: str, *, ahora_utc: str) -> EstadoTarjetaFSRS:
    """Activación voluntaria y aislada por tarjeta sin borrar ni alterar el historial clásico."""
    row = db.execute("SELECT id FROM review_cards WHERE id=?", (card_id,)).fetchone()
    if not row:
        raise ValueError("Tarjeta inexistente.")
    asegurar_tabla_fsrs(db)
    estado = EstadoTarjetaFSRS(card_id=card_id, due_at=_normalizar_utc(ahora_utc).isoformat(timespec="seconds").replace("+00:00", "Z"))
    with db:
        db.execute("""
            INSERT OR IGNORE INTO card_fsrs_state(
                card_id, state, stability, difficulty, due_at, last_review_at, reps, lapses, params_version, updated_at
            ) VALUES(?,?,?,?,?,?,?,?,?,?)
        """, (
            estado.card_id, estado.state, estado.stability, estado.difficulty,
            estado.due_at, estado.last_review_at, estado.reps, estado.lapses,
            estado.params_version, _normalizar_utc(ahora_utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        ))
        db.execute("UPDATE review_cards SET scheduler_mode=? WHERE id=?", (MODO_FSRS, card_id))
    return estado


def desactivar_fsrs_experimental(db: sqlite3.Connection, card_id: str) -> None:
    """Vuelta atrás inmediata al planificador clásico conservando review_cards y card_reviews."""
    with db:
        db.execute("UPDATE review_cards SET scheduler_mode=? WHERE id=?", (MODO_CLASICO, card_id))
