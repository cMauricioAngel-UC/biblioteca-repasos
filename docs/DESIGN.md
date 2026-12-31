# Design System & Accessibility

The UI uses a single offline warm-paper editorial design system across every view, targeting calm readability and WCAG 2.2 AA contrast.

## Color Tokens

| Role | Value | Notes |
| --- | --- | --- |
| Top navigation bar | `#142C3C` | Persistent dark navy header (~48 px), monochrome icons |
| Primary paper | `#FAF9F6` | Reading, catalog, practice, reader, and A4 sheets |
| Secondary paper | `#F2F0E8` | Excalidraw board, table headers, PDF tray |
| Primary ink | `#161614` | Headings, prompts, and prose (`17.2:1` on `#FAF9F6`) |
| Secondary ink | `#57534E` | Metadata, captions, secondary controls (`7.25:1`) |
| Structural hairlines | `#DDD8CE` | 1 px rules instead of heavy card boxes |
| Primary accent | `#1E3A5F` | Links, focus rings, primary buttons (`10.9:1`) |
| Data / focal accent | `#C84B11` | Curves, focal arrows, and chart markers (labels `#A83B0B`, `6.05:1`) |
| Technical axes | `#626E79` | Coordinate axes and auxiliary strokes (`4.95:1`) |

## Offline Typography

All fonts are bundled locally under `web/tipografias/` with SIL OFL 1.1 licenses:

- **Source Serif 4** — page titles, prompts, and long-form reading (`17 px / 1.7`, max measure `66 ch`).
- **IBM Plex Sans** — navigation, controls, tabs, and tables.
- **IBM Plex Mono** — course codes, section numbers, dates, coordinates, and `tabular-nums` metrics.
- **KaTeX** — bundled locally under `web/vendor/katex/`.

## Accessibility Contracts

- Full keyboard navigation across course hub (list alternative equivalent to the WebGL2 polyhedron), topic index, Parsons controls, and dialogs.
- Minimum `44×44 px` touch targets on interactive controls.
- `prefers-reduced-motion: reduce` disables inertia and continuous transitions.
- Print stylesheets (`@media print`) turn interactive cheatsheets into single-page A4 handouts.
- Verified automatically with `@axe-core/playwright` (`wcag2a`, `wcag2aa`) on both desktop (`1440×900`) and mobile (`375×812`).
