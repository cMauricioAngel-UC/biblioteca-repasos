# Architecture

**Biblioteca de repasos** is intentionally simple to run, audit, and back up: one local Python server, one SQLite database in WAL mode, static offline frontend modules, and two deterministic build-time compilers.

```text
contenido/
  cursos/<course>/*.md | *.json  ──▶  herramientas/compilar-curso.py
                                        ├── contenido/repasos.json
                                        ├── contenido/indice-agente.json
                                        └── contenido/cursos/<course>/dist/manifest.json

  pizarras/<dir>/*.mapa.json     ──▶  herramientas/excalidraw/compilar-mapa.mjs
                                        └── contenido/pizarras/<dir>/*.excalidraw

servidor.py (127.0.0.1, Python stdlib + SQLite WAL)
  ├── Serves static offline UI (web/) + local assets (/recursos/, /pizarras/, /libros/)
  ├── Persists drafts, attempts, spaced-repetition state, error journal,
  │   custom exercises, study batches, annotations, and personal whiteboards
  └── Exposes Markdown review export & SQLite online backup
```

## Backend (`servidor.py`)

- **Runtime:** Python 3.11+ standard library only (`http.server`, `sqlite3`, `zoneinfo`, `hashlib`, `json`, `urllib`).
- **Binding:** Strictly loopback (`127.0.0.1`). Mutating `POST` routes verify local origin/request rules.
- **Timezone:** Configured via `BIBLIOTECA_TZ` environment variable (default `UTC`, safe fallback if system `tzdata` is unavailable).
- **Optional PDF Library:** Loaded dynamically from `contenido/libros.json` (see `contenido/libros.example.json`). When absent, `/api/libros` cleanly returns an empty catalog.
- **Database:** `data/progreso.sqlite3` (created automatically on first run; gitignored) with WAL journaling and online backup support via `GET /api/respaldo`.

### HTTP Endpoints

| Method & Path | Purpose |
| --- | --- |
| `GET /api/estado` | Server identity, project root, and active database path |
| `GET /api/contenido` | Compiled catalog merged with user-created exercises |
| `GET /api/progreso` | Resume pointers, drafts, attempt history, help events, error journal, and active batch |
| `POST /api/progreso` | Record `open`, `draft`, `solution`, `help`, `attempt` (UUID idempotency), `review`, `checkpoint`, `error_status`, `fresh` |
| `POST /api/ejercicios` | Create a persistent custom exercise in SQLite |
| `GET / POST /api/pizarra` | Fetch, duplicate, or save personal Excalidraw copies with optimistic revision locking (`409 Conflict` on stale write) |
| `GET / POST /api/taller` | Save per-topic workspace state with optimistic revisioning |
| `GET / POST /api/tanda` | Create and advance interleaved practice batches |
| `GET /api/libros` | Optional local PDF catalog |
| `GET / POST /api/lectura` | Reading position and color-coded annotations for local PDFs |
| `GET / POST /api/lectura/adjuntos` | Upload/fetch reader attachments (validated by magic bytes: PNG, JPEG, GIF, WebP, PDF) |
| `GET /api/archivo` | Exportable archive of solved items, drafts, and boards |
| `GET /api/revision` | Markdown study-review export (also available offline via `python3 servidor.py --review`) |
| `GET /api/tarjetas` | List contextual review cards linked to theory, practice, or logged errors (`?curso=`, `?tema=`, `?incluir_archivadas=1`) |
| `POST /api/tarjetas` | Create (`201`, idempotent by UUID), update, delete, or review contextual cards with explicit rating (`again`, `hard`, `good`, `easy`) and learning evidence (`autonomous`, `with_hint`, `theory_consulted`, `solution_revealed`, `conceptual_error`, `procedural_error`, `omitted`) |
| `GET /api/tarjetas/exportar` | Export contextual cards as UTF-8 `anki`, `quizlet`, `csv`, or `tsv` with the same spreadsheet-formula and duplicate checks as `herramientas/tarjetas.py` (`422` on row-level format errors) |
| `GET /api/respaldo` | Download consistent SQLite snapshot (via SQLite Backup API) |

### Contextual Review Cards (H1)

`servidor.py` adds two idempotent SQLite tables (`review_cards` and `card_reviews`, with foreign keys enabled) without modifying the existing `attempts` or `attempt_error` tables:

- Cards store provenance (`course_id`, `topic_id`, optional `variant_id`, `part_key`, `source_kind`, `source_anchor`, `error_cause`, `error_attempt_id`) and never accept arbitrary filesystem paths.
- A card created after asking for help (`created_with_help = 1`) does **not** record an attempt or count as autonomous mastery.
- During review, only `autonomous` evidence rated `good` or `easy` increments `masteryReviews`. Hints, consulted theory, revealed solutions, errors, and skipped items keep `counts_as_mastery = 0` and reset the card streak.
- Static GitHub Pages mode (`web/compartido/transporte.js`) implements `/api/tarjetas` and `/api/tarjetas/exportar` strictly inside the browser using `localStorage` under the existing `prefijoDemo` namespace (cleared by **Borrar demo**).

### Optional Experimental FSRS Adapter (H5)

`herramientas/fsrs_adaptador.py` isolates an optional, disabled-by-default adapter over `py-fsrs` (MIT):

- Zero mandatory runtime dependencies: `pyproject.toml` keeps `dependencies = []`, and `py-fsrs` is imported dynamically only when present in a separate environment.
- Verified against `py-fsrs==6.3.5` in an isolated temporary virtual environment (`pruebas/test_fsrs_adaptador.py`, 4/4 OK).
- Refuses to infer `rating` or `cardId` from legacy `attempts` rows.
- Non-autonomous evidence (`with_hint`, `theory_consulted`, `solution_revealed`, `conceptual_error`, `procedural_error`, `omitted`) is mapped defensively to effective `again` with `countsAsMastery = False`.
- Voluntary, reversible per-card opt-in writes to a separate `card_fsrs_state` table; disabling restores `scheduler_mode = 'classic'` without deleting `review_cards` or `card_reviews`.

## Frontend (`web/`)

- **Zero CDN requests:** fonts, icons, KaTeX, Excalidraw, and PDF.js are vendored directly under `web/` with original license files intact (see `THIRD_PARTY_NOTICES.md`).
- **Two UI zones:**
  - *Index Zone*: `web/opcion-c/` (Courses hub with optional WebGL2 polyhedron + list parity, course page, global search).
  - *Sheet / Workbench Zone*: `web/editorial/` (continuous reading, declarative math graphs, A4 printable cheatsheets) and `web/index.html` + `web/taller/` (split-pane Practice, Parsons step ordering, progressive aids, Excalidraw whiteboard, Progress, Batches).
- **Routing:**
  - `/` — Courses hub
  - `/?curso=<id>&tema=<topicId>&estudio=1` — Course / Theory view
  - `/web/index.html?curso=<id>#bloque/<courseId>/<topicId>` — Practice split-pane
  - `/web/editorial/lamina.html?id=<sheetId>` — Printable A4 cheatsheet
  - `/web/libros/` — Optional local PDF reader

## Testing & CI

- `pruebas/servidor_temporal.py` starts the real server with an in-memory SQLite database (`:memory:`). With [`--nota`](AUTHORING.md#vista-previa-de-una-nota), it compiles a single topic in a temporary directory, then serves it with a separate, empty book profile. Stopping the server discards the attempts.
- `pruebas/test_servidor.py` & `pruebas/test_compilador.py` use stdlib `unittest`.
- `pruebas/demo-e2e.spec.mjs` runs Playwright + `@axe-core/playwright` on desktop (`1440×900`) and mobile (`375×812`).
- `.github/workflows/ci.yml` executes compiler drift checks, map compilation, unit tests, and E2E/accessibility checks on every push and pull request.

## Día de estudio

Las marcas históricas permanecen en UTC. El servidor resuelve
`BIBLIOTECA_TZ` al arrancar y entrega `timeZone` con el progreso.
Usa un nombre IANA disponible tanto en el sistema como en el navegador.
El valor predeterminado, la demo estática y el respaldo ante una zona
desconocida son UTC. Para usar el día peruano inicia el servidor con
`BIBLIOTECA_TZ=America/Lima python3 servidor.py`.

## Decisión de planificación de repasos

Conservamos el planificador actual. El diario mide intentos por tema y
registra cuándo se pidió ayuda. El modelo de [py-fsrs 6.3.5](https://pypi.org/project/fsrs/6.3.5/)
(MIT, requiere `typing-extensions`) agenda por tarjeta. Una autoevaluación
binaria y el uso de ayudas dejan indeterminada la elección entre Again,
Hard, Good y Easy. La prueba `dias.spec.mjs` reproduce estas situaciones.

| Historial sintético | Próximo repaso | Información ausente |
| --- | --- | --- |
| Por reforzar | 1 día | Valoración de la tarjeta e identidad del ítem |
| Resuelto tras pista | 2 días | Valoración explícita y estado de memoria |
| Tres aciertos autónomos | 21 días | Valoraciones de cada revisión y continuidad entre variantes |

La exportación a Anki permite estudiar pares de texto en un planificador
externo. El historial del tema permanece en Biblioteca. No convertimos una
pista en una calificación ni copiamos vencimientos entre productos.

Para reevaluar un adaptador opcional harían falta un ID estable por tarjeta,
valoración explícita en cada revisión, fechas, versión de parámetros y
estado persistido (fase, estabilidad, dificultad, vencimiento y última
revisión). Empezar con tarjetas nuevas y un historial paralelo evitaría
inventar revisiones anteriores. Medir carga de repaso y recuerdo diferido
con participación voluntaria antes de adoptarlo. Desactivar el adaptador
debería restituir la cola original directamente desde los intentos. No
se añade ninguna dependencia al servidor.

## Datos y recursos instalados

El clon sigue usando `data/progreso.sqlite3` y `contenido/libros.json`.
La distribución instalada lee sus recursos desde el paquete y conserva
el estado en `$XDG_DATA_HOME/biblioteca-repasos` (por defecto bajo
`~/.local/share`). Para aislar el perfil completo, define
`BIBLIOTECA_DATOS` con una carpeta privada. Contendrá la base, la
configuración opcional `libros.json` y `libros/`. La opción `--database`
tiene prioridad para SQLite. Ninguna base se mueve al cambiar de perfil.

### Construir la distribución

Desde un clon limpio con Python 3.11 o posterior y el paquete de desarrollo
[build](https://build.pypa.io/), ejecuta `python -m build`. La distribución
fuente contiene el inventario de lectura `herramientas/distribucion.txt`.
El wheel incluye el servidor, la interfaz, los avisos de licencia y el
catálogo compilado con sus recursos. La autoría y la construcción de mapas
requieren el clon, Node 24 y `npm ci`. La lectura instalada funciona sin
npm y sin dependencias Python adicionales.

### Ejecutar el wheel local

Puedes construir el wheel o descargarlo junto con `SHA256SUMS` de la
[versión 0.5.0](https://github.com/cMauricioAngel-UC/biblioteca-repasos/releases/tag/v0.5.0).
En Linux, para comprobar solo el wheel descargado, abre la carpeta que contiene
ambos archivos y ejecuta lo siguiente.

```bash
grep -F '  biblioteca_repasos-0.5.0-py3-none-any.whl' SHA256SUMS | sha256sum --check -
```

Comprueba que el resultado sea `OK` antes de ejecutarlo. Usa la ruta del wheel
descargado o la de tu compilación local y elige uno de los dos métodos.
Si deseas abrir el navegador añade `--open`.

```bash
WHEEL="$PWD/dist/biblioteca_repasos-0.5.0-py3-none-any.whl"
uvx --from "$WHEEL" biblioteca-repasos
# Alternativa tras cerrar con Ctrl+C
pipx run --spec "$WHEEL" biblioteca-repasos
```

Para verificar ambos métodos en Linux ejecuta
`python pruebas/distribucion.py "$WHEEL"`. Se comprueban la ayuda,
la apertura en loopback, los recursos y la persistencia entre procesos.
El comando requiere una copia local del wheel. No presupone publicación en PyPI.

### Idioma de la interfaz

El selector ES/EN cambia los controles principales del catálogo, curso,
teoría, hoja A4, mapa, práctica y progreso, incluidos avisos de almacenamiento
y errores de carga. El valor inicial es español. Si el navegador bloquea la
escritura, el cambio dura hasta salir de la página. La demo separa su clave por
ruta. Los identificadores, las fórmulas, las respuestas y el texto del autor
se conservan. Las fechas nuevas usan la región elegida y la zona de estudio.

La traducción es parcial. Quedan en su idioma original el lector de libros,
la interfaz interna de Excalidraw, laboratorios, tandas, filtros avanzados,
rúbricas, detalles del historial y algunos mensajes dinámicos. Para añadir
un control propio, incluir su selector y su par de textos en
`web/compartido/idioma.js`. Evitar selectores de contenido editorial.

### Cobertura de accesibilidad

Tras `npm run build:pages`, ejecuta `npm run test:matrix` con Chromium y
Poppler. Cada combinación de idioma, tamaño y modo recorre once vistas,
incluye los cinco temas y usa progreso aislado. La prueba desactiva WebGL,
prefiere movimiento reducido, simula ampliación CSS al 200 % para entrar
al curso y comprueba foco y navegación de teclado en la práctica y el mapa.

Las infracciones de axe hacen fallar la prueba. Para los casos que axe no
puede decidir, consultar las rutas y reglas de la salida y los selectores
en `.playwright-cli/matriz/*/axe-incompletos.json`. Antes de declarar un
nivel de accesibilidad, revisar esos casos con teclado y lector de pantalla,
el texto alternativo de diagramas, la lectura de fórmulas, el orden de foco
y el zoom real del navegador al 200 %. Registrar el navegador, tecnología
de apoyo y resultados. La prueba automatizada por sí sola no acredita WCAG.

### Comprobar un candidato desde una revisión limpia

En un clon limpio del SHA elegido, prepara Python 3.11 o posterior, Node 24,
Chromium, Poppler y la herramienta de desarrollo `python -m pip install build`.
No reutilices una carpeta de salida de otra versión.

```bash
git status --short
git rev-parse HEAD
npm ci
npx playwright install chromium
npm run check:privacy && npm run check:privacy -- --index
npm run check:demo && npm run test:unit && npm run test:e2e
npm run build:pages && npm run test:pages && npm run test:print && npm run test:matrix
python -m herramientas.registro_ci python -m build
python -m herramientas.candidato
python pruebas/distribucion.py dist/*.whl
sha256sum dist/*
git status --short
```

Detenerse ante cambios inesperados o un error. `herramientas.candidato`
contrasta nombre y versión de npm, lockfile, pyproject, CHANGELOG y metadatos
Python. Examina el historial disponible, el TAR de HEAD, Pages, wheel y sdist,
incluidos contenedores ZIP y TAR internos. Rechaza nombres de usuario y grupo
del equipo de compilación y exige identificadores numéricos neutros en TAR.
Compara licencias y recursos con el
clon y rechaza dependencias de ejecución. Se usa para artefactos producidos
por este proyecto. En CI los comandos de pruebas pasan por
`herramientas.registro_ci` antes de imprimir. Para revisar un registro guardado
usa `python -m herramientas.candidato --registro archivo.log`. Revisar aparte
los mensajes del proveedor y el historial completo si el clon es superficial.

Guardar SHA de Git, versiones de herramientas y sumas de los archivos exactos
que se vayan a publicar. El procedimiento reconstruye el contenido y comprueba
cada archivo. Los tiempos y el entorno de construcción pueden cambiar las
sumas entre compilaciones. Verificar de nuevo tras cualquier corrección.
Se requiere revisión de procedencia y licencias antes de un tag o despliegue.
