# Biblioteca de repasos

[![CI](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/workflows/ci.yml/badge.svg)](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-1E3A5F.svg)](LICENSE)
[![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B%20stdlib-142C3C.svg)](#local-setup)

**Local-first, offline editorial study & spaced-repetition workbench** with zero Python runtime dependencies, declarative interactive math graphics, a Markdown→catalog compiler, semantic Excalidraw concept maps, and printable A4 cheatsheets.

[Leer en español](docs/README.es.md) · [Engineering Process](docs/PROCESS.md) · [Architecture](docs/ARCHITECTURE.md) · [Authoring Guide](docs/AUTHORING.md)

## Try it in your browser

[Open the demo](https://cmauricioangel-uc.github.io/biblioteca-repasos/) to explore five topics without installing anything or signing in. Select **EN** for English controls. Lessons are in Spanish.

Progress stays in this browser. Use **Clear demo** to remove it on a shared device. For backups and editable maps, run the local edition.

## Local setup

Requires **Python 3.11+**. For a packaged copy, download the [v0.5.0 wheel and checksums](https://github.com/cMauricioAngel-UC/biblioteca-repasos/releases/tag/v0.5.0) and follow the verification and launch steps in the release notes.

To edit courses or run from source, clone the repository. The server runs without `pip install`.

```bash
git clone https://github.com/cMauricioAngel-UC/biblioteca-repasos.git
cd biblioteca-repasos
python3 servidor.py --open
```

Want to try the included **MIT-licensed demo courses** without creating a database file?

```bash
python3 pruebas/servidor_temporal.py
```

The app opens at `http://127.0.0.1:8765` (or the printed random port in temporary mode) with two original demo courses:
- **Cálculo y Funciones (`CALC`):** 3 Markdown topics, 187 validated KaTeX expressions, `plano-sonda`, `transformaciones`, `racional-asintotas`, Parsons step ordering, 3 variants, and an A4 printable cheatsheet.
- **Vectores en ℝ² (`VEC`):** 2 JSON topics, `vectores-2d` interactive graph, and a semantic Excalidraw map compiled from a coordinate-free JSON recipe.

### For students

Open the [demo](https://cmauricioangel-uc.github.io/biblioteca-repasos/) or run `python3 pruebas/servidor_temporal.py` from the repository root.
Select **EN** for English controls, then **Show list** if needed.
Choose **Cálculo y Funciones (Demo)** → **Transformaciones en el plano**
→ **Open practice**. In the step ordering exercise, move a step, use
**Hint**, choose **Solved** and **Save attempt**. Reload and open
**Progress** (under **Menu** on mobile). Check that one topic is solved.
Closing the temporary server discards the session. For persistent study
use `python3 servidor.py --open`. Course content stays in Spanish.

**Review from context.** From any theory page (`Create card`), practice help panel,
or logged error (`Create review card`), edit the question and answer with live KaTeX
preview and save. Cards created with help remain marked and do **not** count as
autonomous mastery. Open **Progress** (or `#tarjetas`) to reveal answers with the
button or **Space/Enter**, rate recall (`1`–`4`), jump back to the explanation or
another exercise variant, and export compatible **Anki**, **Quizlet**, **CSV**, or
**TSV** text files.

### For teachers

**Try a note as a student.** From a current checkout of `main`, with Python
3.11+ and Node.js 24 for the math check, run the following command.

```bash
python3 pruebas/servidor_temporal.py --nota pruebas/ejemplos/doble.md
```

In **El doble**, select **Ir a práctica**. Enter `6`, choose **Resuelto**,
then **Registrar intento** and **Comparar con la solución**. Stop with
Ctrl+C to discard the session. [Edit a copy of the note and its JSON file](docs/AUTHORING.md#vista-previa-de-una-nota)
to try a different exercise. This preview runs from source only.

**Exchange cards.**
Try a local two-card round trip in a POSIX shell from this checkout.
The converter writes a new tab-separated file, then reads it back for validation.

```bash
mkdir -p data
ejemplo=$(mktemp -d ./data/demo.XXXXXX)
printf '2 + 3,5\n3 × 4,12\n' > "$ejemplo/pares.csv"
python3 herramientas/tarjetas.py "$ejemplo/pares.csv" --origen csv --destino quizlet --salida "$ejemplo/pares.tsv"
python3 herramientas/tarjetas.py "$ejemplo/pares.tsv" --origen quizlet --destino csv
```

Both commands should report `2 tarjetas válidas`. The example needs no account.
You can also [export a reviewed note](docs/AUTHORING.md#de-una-nota-a-una-tarjeta)
and run the [Anki round-trip test](pruebas/intercambio_anki.py) in a temporary collection.
It leaves the course catalogue unchanged. See the [authoring guide](docs/AUTHORING.md)
for Markdown notes, local packs, Anki and Quizlet text formats, and the
[packaging instructions](docs/ARCHITECTURE.md) for a local wheel.
See [Contributing](CONTRIBUTING.md) to report a reproducible issue.

## Screenshots

| Interactive theory & graphs | Split-pane practice & Parsons |
| --- | --- |
| ![Theory view with KaTeX and interactive rational asymptotes graph](docs/screenshots/theory-graph.png) | ![Split-pane practice with progressive aids and Parsons step ordering](docs/screenshots/practice-split.png) |

| Printable A4 cheatsheet | Mobile view (`375×812`) |
| --- | --- |
| ![Printable A4 cheatsheet rendered offline with KaTeX](docs/screenshots/printable-sheet.png) | ![Mobile course view with zero horizontal overflow](docs/screenshots/mobile-course.png) |

## Key Features

- **Zero-dependency backend (`servidor.py`):** Python standard library + SQLite (`WAL` mode) bound strictly to `127.0.0.1`, with online SQLite backup (`GET /api/respaldo`) and Markdown review export (`python3 servidor.py --review`).
- **Hint-aware spaced repetition:** reinforcement resets to **1 day**, assisted solves schedule **2 days**, and unassisted solves follow **4 → 10 → 21 days**.
- **Active Error Journal:** groups recurring mistakes by topic and cause (`concepto`, `calculo`, `planteamiento`, `formula`) and archives them after two unassisted successes on distinct days (and distinct variants when present).
- **Split-pane Practice workbench:** progressive 3-level aids (`Hint → Next step → Worked solution`) with pre-hint recall prompts, Parsons step ordering, draft autosave, attempt comparison diffs, custom in-browser exercises, and an integrated Excalidraw scratchpad.
- **Offline editorial typography & math:** locally bundled `Source Serif 4`, `IBM Plex Sans`, `IBM Plex Mono`, `KaTeX`, `Excalidraw`, `PDF.js`, and `Lucide` (see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).
- **Optional local PDF library:** drop metadata into `contenido/libros.json` (template: [contenido/libros.example.json](contenido/libros.example.json)) and PDFs into `data/libros/` (gitignored).
- **Configurable timezone:** set `BIBLIOTECA_TZ` (defaults to `UTC`, e.g. `BIBLIOTECA_TZ=America/Lima`).

## Authoring, Testing & CI

For compiling Excalidraw maps and running automated tests, install **Node.js 24**:

```bash
npm ci
npx playwright install chromium

npm run compile:demo   # Recompile demo courses + Excalidraw map
npm run check:demo     # Verify zero drift & validate all KaTeX expressions
npm run test:unit
npm run test:e2e
npm run check:privacy
npm run test:print  # Chromium + poppler-utils
npm run build:pages && npm run test:pages && npm run test:matrix
```

## Development

[Origin](docs/STORY.md) · [Engineering decisions](docs/PROCESS.md) · [Roadmap](docs/ROADMAP_OSS.md)

## License

MIT License — see [LICENSE](LICENSE). Vendored third-party components retain their original licenses in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
