# Contributing

Thank you for your interest in improving **Biblioteca de repasos**.

## Development Setup

Runtime requires only **Python 3.11+** (no `pip install` needed). For compiling Excalidraw maps and running browser/accessibility tests, install **Node.js 20+**:

```bash
npm install
npx playwright install chromium
```

## Making Changes

1. Fork the repository and create a branch from `main`.
2. Keep changes focused and preserve the project's core invariants:
   - **Zero external Python runtime dependencies** (`stdlib` + `sqlite3` only).
   - **Offline-first frontend:** no remote CDNs, web fonts, or tracking scripts.
   - **Keyboard & mobile parity:** `>= 44×44 px` touch targets, visible focus rings, `prefers-reduced-motion` support, and zero horizontal overflow at `375×812`.
   - **No copyrighted third-party course PDFs or personal data** in commits.
3. If you edit demo course sources under `contenido/cursos/` or map recipes under `contenido/pizarras/`, recompile them:
   ```bash
   npm run compile:demo
   ```
4. Verify everything passes before opening a pull request:
   ```bash
   npm run check:demo
   npm run test:unit
   npm run test:e2e
   ```

## Issue & PR Guidelines

- For bugs, include OS, Python/Node version, steps to reproduce, and whether it happens with `npm run demo` (in-memory DB) or `python3 servidor.py`.
- For features or authoring improvements, explain the study workflow problem first and keep the UI calm and print-friendly.
