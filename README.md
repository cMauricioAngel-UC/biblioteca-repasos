# Biblioteca de repasos

[![CI](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/workflows/ci.yml/badge.svg)](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-1E3A5F.svg)](LICENSE)
[![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B%20stdlib-142C3C.svg)](#quick-start)

**Local-first, offline editorial study & spaced-repetition workbench** with zero Python runtime dependencies, declarative interactive math graphics, a Markdown→catalog compiler, semantic Excalidraw concept maps, and printable A4 cheatsheets.

[Leer en español](docs/README.es.md) · [Engineering Process](docs/PROCESS.md) · [Architecture](docs/ARCHITECTURE.md) · [Authoring Guide](docs/AUTHORING.md)

## Quick Start

Requires only **Python 3.11+** (no `pip install` needed).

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
```

## Development

[Origin](docs/STORY.md) · [Engineering decisions](docs/PROCESS.md) · [Roadmap](docs/ROADMAP_OSS.md)

## License

MIT License — see [LICENSE](LICENSE). Vendored third-party components retain their original licenses in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
