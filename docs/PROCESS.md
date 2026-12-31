# Engineering Process & Evolution

This document records how **Biblioteca de repasos** evolved from a single-course exam pilot into a general-purpose, local-first editorial study workbench — including deliberate reversions, architectural pivots, AI-assisted development workflows (Codex and Antigravity), verified outcomes, and external references.

---

## 1. Initial State (2026-11-29)

The project started as a minimal, single-course pilot designed for discrete mathematics exam review:

- **One course, one dark theme** (`A23`-inspired dark palette with neon accents), a static JSON catalog, and a lightweight Python HTTP server backed by SQLite.
- **Immediate pain points discovered in real study use:**
  1. Opening the app showed a promotional carousel before the actual exercise prompt.
  2. There was no keyboard-only or mobile-first ergonomics at `375×812`.
  3. Switching courses overwrote a single global resume pointer instead of remembering each course's active problem.
  4. Adding exercises or updating theory required hand-editing large JSON files with escaped LaTeX strings and no automated validation.

---

## 2. Iterative Progress & Key Architectural Decisions (December 2026)

Across **14 repository milestones** and **31 recorded Codex design, audit, and engineering sessions** — followed by parallel implementation passes in Antigravity — the workbench went through five distinct architectural phases:

### Phase A · Ergonomics & Reversions (Dec 1–10)
- **Deliberate reversion:** Early experiments added decorative bento grids and heavy visual effects inspired by showcase sites. Testing them during real study sessions showed they distracted from problem-solving and buried prompts below the fold, so they were **reverted** in favor of direct entry into the active exercise, a **Concentration mode** that pauses auxiliary hints, per-course resume state, attempt comparison diffs, and an in-browser custom exercise editor.
- **Linux desktop integration:** Added optional `systemd --user` + FreeDesktop `.desktop` launcher (`escritorio.py`) that reuses a single local server instance and supports clean shutdown.

### Phase B · Consolidation & WebGL2 Course Hub (Dec 11–13)
- Consolidated scattered prototypes into a single project layout (`web/`, `contenido/`, `herramientas/`, `pruebas/`).
- Built a custom zero-dependency **WebGL2 course polyhedron** (`web/opcion-c/`) for the Courses hub (icosahedron for up to 20 faces, golden-spiral convex hull beyond 20), paired with **100 % equivalent keyboard/list navigation** and automatic fallback when WebGL2 or motion preferences disable animation.
- Built the **coordinate-free semantic Excalidraw map compiler** (`herramientas/excalidraw/compilar-mapa.mjs`): authors declare concept nodes, roles, formulas, and internal links in `*.mapa.json`, and the compiler computes layout deterministically and validates geometry before writing `.excalidraw` v2 files.

### Phase C · Editorial Pivot & Modular Course Compiler (Dec 14–21)
- Replaced the dark prototype aesthetic with an **offline warm-paper editorial system** (`#FAF9F6` paper, `#161614` graphite ink, `#142C3C` navy header, `Source Serif 4` / `IBM Plex Sans` / `IBM Plex Mono`, local `KaTeX`, zero external CDNs).
- Introduced the **split-pane Practice workbench** (`~35 % / ~65 %` on desktop, collapsible on mobile) combining progressive 3-level aids (`Hint → Next step → Worked solution`), an **Excalidraw whiteboard** on `#F2F0E8` warm stock, plain-text draft autosave, and physical-notebook tracking.
- Authored **`herramientas/compilar-curso.py`** (Markdown/JSON → validated `contenido/repasos.json`, `contenido/indice-agente.json`, and lightweight `dist/manifest.json`), eliminating manual JSON escaping and verifying every KaTeX formula with the bundled local `katex.min.js`.
- Built **declarative interactive math graphics** (`web/editorial/graficas.js`) covering 5 reusable families: `plano-sonda`, `transformaciones`, `inversa-reflexion`, `racional-asintotas`, and `vectores-2d`, each synchronized with an accessible tabular view and print stylesheet (`@media print` A4 cheatsheets).

### Phase D · Active Recall, Spaced Repetition & Interaction Craft (Dec 22–29)
- Added **active recall markup** directly in Markdown theory (`[[t:term]]` definitions, `[[r#id:rule]]` highlighted rules) linked to pre-hint retrieval questions in Practice.
- Implemented **spaced repetition scheduling** based on *whether hints were opened before submitting*:
  - Needs reinforcement → **1 day**
  - Solved with hint/guide/sheet/solution or external help → **2 days**
  - Unassisted solve → **4 → 10 → 21 days**
- Added the **Active Error Journal**, grouping recurring mistakes by topic and cause (`concepto`, `calculo`, `planteamiento`, `formula`) and automatically archiving an error only after **two unassisted successes on distinct calendar days** (and distinct variants when available).
- Refined interaction craft (`@media (hover: hover)`, stable font weights across active states, `>= 44×44 px` touch targets, `>= 16 px` mobile inputs, reduced-motion handling, `::view-transition` safeguards).

### Phase E · "From Overview to Detail" & Open-Source Extraction (Dec 30–31)
- Co-designed in Codex and implemented in a parallel Antigravity engineering pass (**49/49 topics verified at both `1440×900` and `375×812`**, plus A4 print stylesheet fixes for inline SVG backgrounds and responsive figures): a unified **Overview → Selection → Detail → Return** reading pattern that preserves context, scroll/slider state, and focus return without duplicating assets.
- Prepared this **MIT-licensed public edition** (`v0.1.0`) in an isolated repository with:
  - Dynamic optional PDF catalog loading (`contenido/libros.json`, zero personal/copyrighted books shipped).
  - Configurable timezone (`BIBLIOTECA_TZ`, default `UTC`).
  - Two **100 % original MIT-licensed demo courses** exercising every core engine capability (`plano-sonda`, `transformaciones`, `racional-asintotas`, `vectores-2d`, Parsons step-ordering, 3 variants, A4 cheatsheet, semantic Excalidraw map).
  - Reproducible stdlib `unittest` + Playwright E2E + `@axe-core/playwright` CI pipeline on GitHub Actions.

---

## 3. Verified Results (`v0.1.0`)

| Check | Scope | Result |
| --- | --- | --- |
| Python runtime dependencies | `servidor.py` | **0 external packages** (`stdlib` + `sqlite3` WAL) |
| Offline frontend assets | `web/` | KaTeX, Excalidraw, PDF.js, Lucide, and OFL fonts bundled locally |
| Course compiler (`--check --emit-manifest`) | `demo-calculo` (3 topics) & `demo-vectores` (2 topics) | **0 drift**, **195 KaTeX expressions** validated (187 + 8) |
| Semantic Excalidraw map compiler | `mapa-vectores.mapa.json` | Deterministic **16.9 KB** Excalidraw v2 scene |
| Unit & API tests (`unittest`) | Health, catalog, optional books, magic-byte sniffing, autosave, idempotent attempts, custom exercises, board optimistic locking (`409`), review Markdown export, compiler integrity | **12 / 12 passing** |
| E2E & WCAG 2.1 AA (`Playwright + axe-core`) | Desktop `1440×900` & Mobile `375×812` (home, theory+KaTeX, practice+Parsons, A4 sheet, Excalidraw map route, overflow check, a11y audit) | **12 / 12 passing** (0 critical/serious violations) |

---

## 4. Technical & Educational References

- **SQLite Write-Ahead Logging & Online Backup API** — https://www.sqlite.org/wal.html · https://www.sqlite.org/backup.html
- **FreeDesktop Desktop Entry Specification** — https://specifications.freedesktop.org/desktop-entry/latest/recognized-keys.html
- **W3C WCAG 2.1 / 2.2 AA & axe-core** — https://www.w3.org/TR/WCAG22/ · https://github.com/dequelabs/axe-core
- **KaTeX** (fast offline math typesetting) — https://katex.org/
- **Excalidraw** (editable concept maps & scratchpad) — https://excalidraw.com/
- **PDF.js** (client-side PDF rendering) — https://mozilla.github.io/pdf.js/
- **OpenStax *Precalculus 2e*** (CC BY 4.0, cited for conceptual reference in demo topics) — https://openstax.org/books/precalculus-2e/pages/1-1-functions-and-function-notation
- **OpenStax *Calculus Volume 3*** (CC BY 4.0, cited for dot product reference in demo topics) — https://openstax.org/books/calculus-volume-3/pages/2-3-the-dot-product
