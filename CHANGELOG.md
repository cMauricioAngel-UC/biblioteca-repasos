# Changelog

All notable changes to the open-source edition of **Biblioteca de repasos** will be documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

- Preview a Markdown note and its JSON metadata as a local exercise from the checkout with `pruebas/servidor_temporal.py --nota`.
- Export the question and solution of a reviewed note with `--origen nota`. Reject repeated direct questions or solutions before compilation can discard one.
- Write and read Anki plain-text headers and check duplicate questions. Test a two-note round trip through the Anki 26.11 backend in CI.

## [0.5.0] - 2027-01-01

[Try the five public topics](https://cmauricioangel-uc.github.io/biblioteca-repasos/) or download the Python wheel from the [GitHub release](https://github.com/cMauricioAngel-UC/biblioteca-repasos/releases/tag/v0.5.0).

- Demo fixes, read-only map checks, A4 printing and Node 24 workflows.
- A static demo build with browser-only progress and an opt-in Pages deployment.
- Local course packs, a Markdown note converter and two-column card profiles.
- A Python wheel with separate writable profiles and an ES/EN interface for core study controls.
- Neutral user and group metadata in source archives, checked before publication.
- Removed unused scene data and an unreferenced chapter prototype present in v0.1.0.
  The public edition uses the automatic renderer for every topic. This change
  affects new distributions and leaves the historical tag intact.
- Cross-mode accessibility tests and distribution checks. Manual review remains open.

## [0.1.0] - 2026-12-31

Initial public open-source release (MIT License).

### Added
- **Zero-dependency Python backend (`servidor.py`):** local-only HTTP server (`127.0.0.1`) using Python standard library + SQLite (`WAL` mode) for autosaved drafts, idempotent attempt history, spaced-repetition scheduling (`1 / 2 / 4 / 10 / 21` days), active error journal, custom exercises, optimistic-locking whiteboards, optional PDF library support, Markdown review export, and SQLite backup download.
- **Dynamic optional book catalog:** loads local PDF metadata from `contenido/libros.json` when present (see `contenido/libros.example.json`), keeping personal libraries completely decoupled from the repository.
- **Configurable timezone (`BIBLIOTECA_TZ`):** defaults to `UTC` with safe fallback when system `tzdata` is absent.
- **Offline editorial UI (`web/`):** unified warm-paper system (`#FAF9F6` / `#142C3C`), bundled `Source Serif 4`, `IBM Plex Sans`, `IBM Plex Mono`, local `KaTeX`, `Excalidraw` split-pane workspace, `PDF.js` reader, and `WebGL2` course polyhedron with full keyboard/list parity.
- **Declarative math graphics & Markdown compiler:** `herramientas/compilar-curso.py` compiles Markdown and JSON course sources into validated `contenido/repasos.json`, `contenido/indice-agente.json`, and per-course `dist/manifest.json`, validating every KaTeX expression and declarative graph spec.
- **Semantic Excalidraw map compiler:** `herramientas/excalidraw/compilar-mapa.mjs` turns coordinate-free JSON recipes (`*.mapa.json`) into Excalidraw v2 scenes with embedded palette/typography tokens (`tokens.json`).
- **Original MIT-licensed demo courses:** `demo-calculo` (3 topics, 187 KaTeX expressions, `plano-sonda`, `transformaciones`, `racional-asintotas`, Parsons problem, 3 variants, A4 cheatsheet) and `demo-vectores` (2 topics, 8 KaTeX expressions, `vectores-2d`, compiled Excalidraw map).
- **Automated verification & CI:** stdlib `unittest` API/compiler suites, Playwright E2E + `@axe-core/playwright` WCAG 2.1 AA checks across desktop (`1440×900`) and mobile (`375×812`), and GitHub Actions workflow (`.github/workflows/ci.yml`).
- **Engineering chronicle & documentation:** `README.md`, `docs/README.es.md`, `docs/PROCESS.md`, `docs/ARCHITECTURE.md`, `docs/AUTHORING.md`, `docs/DESIGN.md`, `CONTRIBUTING.md`, `SECURITY.md`, and `THIRD_PARTY_NOTICES.md`.
