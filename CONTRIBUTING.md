# Contributing

Thank you for your interest in improving **Biblioteca de repasos**.

## Development Setup

Runtime requires only **Python 3.11+** (no `pip install` needed). For compiling Excalidraw maps and running browser/accessibility tests, install **Node.js 24 and Poppler**:

```bash
npm ci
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
   npm run test:print
   npm run build:pages && npm run test:pages && npm run test:matrix
   npm run check:privacy && npm run check:privacy -- --index
   ```

## Trying the project with someone

Ask first and let the participant stop at any time. Use the public examples.
Give one task before offering help.

- A student can [try the browser demo](https://cmauricioangel-uc.github.io/biblioteca-repasos/),
  register an attempt, create a contextual review card after asking for help,
  reveal it with the keyboard (`Space`/`Enter`) under **Progress** (`#tarjetas`),
  reload and find it again.
- A teacher can [edit the two-box example](docs/AUTHORING.md#vista-previa-de-una-nota)
  so each box has four pencils, check the updated answer in practice, and preview
  an import with `python3 herramientas/tarjetas.py --previsualizar` or
  `python3 herramientas/obsidian.py --previsualizar`.

With permission, note the step they reached, whether they needed help, what
they expected to happen, and any confusing wording. Keep names, personal notes,
answers, and recordings out of public reports — use synthetic examples only.
Reproduce a problem with the sample before filing a public issue.

## Issue & PR Guidelines

English and Spanish reports are welcome. Include the release or short Git
revision, OS, browser, viewport, local or static mode, interface language
and relevant runtime versions. Give exact steps, the expected result, what
you observed and a tiny synthetic example. Try a fresh temporary session.
Avoid real notes, course files, personal paths, screenshots, credentials,
databases and raw logs. Summarize the error in your own words.

For example, to report a regression in duplicate handling, start with
the two synthetic rows from the [teacher walkthrough](README.md#for-teachers).
Repeat the first row as row three and run the converter without
`--salida`. Expected behavior is an error on row three with no output file.
State the actual result of your run. No account or student data is needed.

For feature requests, describe the task that is difficult, the steps that
lead to it and how a proposed change would help a student or teacher.
Keep pull requests small and include the regression test and its result.
See [local release checks](docs/ARCHITECTURE.md) before preparing artifacts.
