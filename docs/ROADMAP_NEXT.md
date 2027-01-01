# Hoja de ruta evolutiva (`ROADMAP_NEXT`)

Este documento planifica la evolución de **Biblioteca de repasos** desde `v0.5.0` (después de P1–P3) hacia una plataforma de estudio modular, offline-first, interoperable y con migración progresiva a Rust.

El registro histórico de `v0.1.0`–`v0.5.0` y P1–P3 se conserva intacto en [ROADMAP_OSS.md](ROADMAP_OSS.md).

Convención de estado:
- `[x]` Implementado y verificado con evidencia reproducible.
- `[ ]` Pendiente o bloqueado (el bloqueo se indica explícitamente).

---

## H0 · Auditoría, referencias, estado inicial y arquitectura

- [x] **H0.1 · Auditoría de ambos repositorios, líneas base y toolchains.** Verificar `git status`, ramas, identidades de autor, ausencia de modificaciones ajenas en OSS, trabajo concurrente en privado, `check:demo`, `test:unit`, `test:e2e` y `check:privacy`. **Evidencia.** OSS limpio en `3f3ecc5` (`check:demo` 3+2 temas / 187+8 KaTeX, `test:unit` 35/35, `test:e2e` 38/38, `check:privacy` 888 archivos). Privado preservado en `8f65698` con cambios concurrentes intactos (`test:unit` 12/12). Toolchains detectados: Node `v26.15.0`, Python `3.14.10`, `uv 0.13.14`, SQLite `3.55.0`, `gh 2.108.0`, Chromium `159`, `webkit2gtk-4.1 2.54.6`. Bloqueo detectado: `rustc`, `cargo`, `rustup`, `wasm-pack` y `cargo-tauri` ausentes.
- [x] **H0.2 · Documentar referencias comparativas y matriz de licencias.** Crear [REFERENCES.md](REFERENCES.md) cubriendo repetición espaciada, conocimiento/escritura, educación/contenidos, visualización e interacción, arquitectura/distribución, frontera legal MIT vs. AGPL/GPL y comparación de 8 tareas equivalentes.
- [x] **H0.3 · Publicar `docs/ROADMAP_NEXT.md` con dependencias y bloqueos.**

---

## H1 · Repasar desde el contexto (edición pública OSS y edición privada)

Objetivo: unir teoría, práctica, ayudas progresivas, diario de errores y variantes con tarjetas de repaso contextuales sin duplicar el historial de dominio.

- [x] **H1.1 · Persistencia SQLite, API `/api/tarjetas`, exportación y modo estático Pages.** Tablas `review_cards` y `card_reviews`, validación segura sin rutas privadas, regla *ayuda ≠ dominio*, exportación `anki`/`quizlet`/`csv`/`tsv` con paridad frente a `herramientas/tarjetas.py` y soporte offline en `web/compartido/transporte.js`. **Evidencia.** Commit `cdf680d`, `test_tarjetas_contexto.py` y `test_tarjetas_contrato.py` OK.
- [x] **H1.2 · Compositor contextual y sesión de repaso accesible.** Módulos compartidos `web/compartido/tarjetas.js` y `tarjetas.css`, integración en teoría (`demo-vec-componentes` y lectura continua), práctica (ayuda/error/intento) y progreso (`#tarjetas`), revelado por botón y teclado (`Space`/`Enter`), valoraciones `1`–`4`, enlaces de vuelta a explicación, ejercicio y **Practicar otra variante**, y exportación desde la UI. Traducción ES/EN en `web/compartido/idioma.js`. **Evidencia.** Commit `cdf680d`, capturas reales a `1440×900` y `375×812` revisadas y corregidos `scroll-margin-top` y estilos de botones del diálogo.
- [x] **H1.3 · Pruebas unitarias, E2E (1440×900 y 375×812), axe y capturas en OSS.** `pruebas/test_tarjetas_contexto.py` y `pruebas/tarjetas-contexto.spec.mjs` verificando `demo-vec-componentes`, un tema con variantes (`demo-calc-unicidad`), teclado, retorno y exportación. **Evidencia.** Unit `38/38` OK y Playwright `4/4` OK con cero violaciones axe (`wcag2a..wcag22aa`).
- [x] **H1.4 · Transferencia selectiva y pruebas aisladas en la edición privada.** Portar `tarjetas.js`/`tarjetas.css` y hunks compatibles a `servidor.py` y UI privada sin alterar trabajo concurrente ni tocar `data/progreso.sqlite3`. **Evidencia.** Privado: `tarjetas_contexto.py` `1/1` OK, `test:unit` `12/12` OK, `test:e2e` `122/122` OK, `test:e2e:editorial` `5/5` OK y `data/progreso.sqlite3` intacto (`2026-12-21`).

---

## H2 · Primer componente en Rust con paridad frente a Python

Objetivo: validador y conversor CSV/TSV/Anki/Quizlet equivalente a `herramientas/tarjetas.py`.

- [x] **H2.1 · Fixtures diferenciales compartidas, pruebas de contrato y benchmark base Python.** Crear `pruebas/fixtures/tarjetas/casos.json`, `pruebas/test_tarjetas_contrato.py` (con adaptador `--binario` listo para Rust) y `herramientas/bench_tarjetas.py`. Verificar también ida y vuelta real contra `anki==26.11` en entorno temporal aislado. **Evidencia.** Commit `237166b`, `test_tarjetas_contrato.py` `4/4` OK e `intercambio_anki` `1/1` OK con `anki==26.11` (`0.075 s`). Línea base `python-3.14.10`: 1 000 tarjetas (`validar_csv` `4.12 ms` / `427.7 KiB`, `csv_a_anki` `4.77 ms` / `542.9 KiB`, `anki_a_tsv` `4.45 ms` / `541.7 KiB`, `csv_a_quizlet` `8.75 ms` / `541.8 KiB`); 10 000 tarjetas (`validar_csv` `45.87 ms` / `3798.0 KiB`, `csv_a_anki` `75.26 ms` / `4257.2 KiB`, `anki_a_tsv` `69.30 ms` / `4302.1 KiB`, `csv_a_quizlet` `112.01 ms` / `3797.9 KiB`).
- [ ] **H2.2 · Crate Rust (`biblioteca-interop` / CLI) con paridad diferencial, `cargo fmt`, `clippy` y `test`.** **Bloqueado por entorno:** `rustc`, `cargo` y `rustup` no están instalados en el sistema y no está autorizado instalar paquetes con privilegios ni ejecutar instaladores remotos. *Reanudar cuando:* se provea un toolchain Rust estable (`rustc` + `cargo`) en un entorno aislado o del usuario y ejecutar `cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test` + `python3 pruebas/test_tarjetas_contrato.py --binario <ruta-bin>`.
- [ ] **H2.3 · Medición comparativa real Python vs. Rust (tiempo, memoria, tamaño y distribución).** Depende de H2.2. No se afirma mejora de rendimiento sin mediciones.

---

## H3 · Interoperabilidad avanzada y vista previa de importaciones

- [x] **H3.1 · Vista previa y endurecimiento de seguridad en `herramientas/tarjetas.py`.** Límites de tamaño, rechazo de enlaces simbólicos, modo `--previsualizar` (JSON sin escritura) con altas nuevas, duplicadas, existentes, incompatibilidades por fila y separación entre contenido e historial. **Evidencia.** Commit `c98e9f5`, `test_interoperabilidad.py` OK.
- [x] **H3.2 · Evolución segura de `herramientas/obsidian.py`.** Soporte de enlaces a encabezados (`[[Nota#Sección]]`) y bloques (`[[Nota#^bloque]]`), metadatos frontmatter seguros (`title`, `tags`, `id`) sin ejecución de código, validación de recursos locales permitidos (sin traversal, symlinks ni contenido activo) y modo `--previsualizar`. **Evidencia.** Commit `c98e9f5`, `test_interoperabilidad.py` y `test_obsidian.py` OK.
- [x] **H3.3 · Pruebas unitarias de interoperabilidad (`pruebas/test_interoperabilidad.py`).** **Evidencia.** `21` pruebas (`test_tarjetas`, `test_obsidian`, `test_interoperabilidad`, `test_tarjetas_contrato`, `test_fsrs_adaptador`) sin fallos.
- [ ] **H3.4 · Evaluación de paquetes `.apkg`, Moodle XML, QTI y H5P.** Pendiente para iteraciones futuras cuando exista un caso de uso concreto y evidencia de necesidad.

---

## H4 · Cursos modulares y mantenimiento asistido por IA

- [ ] **H4.1 · Esquema formal de paquete v2 (objetivos, prerrequisitos, licencias, referencias, recursos y pruebas).** Evolucionar `herramientas/paquetes.py` manteniendo compatibilidad con paquetes v1 (`demo-calculo`, `demo-vectores`).
- [ ] **H4.2 · Flujo GUI/CLI para validar y editar un solo concepto con cualquier agente (sin API obligatoria).**

---

## H5 · Planificación adaptativa experimental con FSRS

- [x] **H5.1 · Adaptador opcional `herramientas/fsrs_adaptador.py` (cero dependencias obligatorias).** Estado individual por tarjeta, 4 valoraciones (`again`, `hard`, `good`, `easy`), 7 evidencias pedagógicas, rechazo de conversión automática de intentos heredados, delegación dinámica a `py-fsrs` (MIT) si está instalado y migración voluntaria/reversible en tabla paralela `card_fsrs_state` (desactivado por defecto). **Evidencia.** Commit `af1f80c`.
- [x] **H5.2 · Pruebas sintéticas reproducibles (`pruebas/test_fsrs_adaptador.py`).** Tarjetas nuevas, atrasadas, cambios de fecha/zona horaria (`UTC`, `America/Lima`, cambio horario `America/New_York`), lapses/reinicios, pistas/soluciones que nunca inflan dominio y reversibilidad completa. **Evidencia.** Verificado `4/4` OK contra `py-fsrs==6.3.5` real en entorno virtual aislado (`0.013 s`).

---

## H6 · Experiencia de estudio integrada y refinamiento visual

- [ ] **H6.1 · Acceso directo «Repasos pendientes» y navegación unificada en portada.** Preparar muestra funcional verificada a 1440×900 y 375×812 antes de extender cambios visuales mayores.
- [ ] **H6.2 · Revisión manual con teclado, lector de pantalla (NVDA/Orca/VoiceOver) y teléfono físico.**

---

## H7 · Prototipo nativo con Tauri 2

- [ ] **H7.1 · Workspace Tauri 2 con permisos mínimos (`capabilities`), CSP estricta y reutilización de `web/`.** **Bloqueado por entorno:** `rustc`, `cargo`, `rustup` y `cargo-tauri` no están instalados (las librerías del sistema `webkit2gtk-4.1`, `gtk+-3.0`, `librsvg-2.0`, `openssl` y `libsoup-3.0` sí están presentes; `ayatana-appindicator3-0.1` es opcional). *Reanudar cuando:* exista toolchain Rust + CLI de Tauri 2 y núcleo H2.2 validado.

---

## H8 · Distribución, accesibilidad, rendimiento y mantenimiento OSS

- [x] **H8.1 · Actualizar documentación (`ARCHITECTURE.md`, `AUTHORING.md`, `README.md`, `docs/README.es.md`, `CONTRIBUTING.md`) con solo las capacidades verificadas.**
- [x] **H8.2 · Pasar suite completa OSS (demo, unit, E2E, print, Pages, matrix, privacidad y auditoría de commits).** **Evidencia.** `check:demo` OK (3+2 temas, 187+8 KaTeX, mapa sin cambios), `test:unit` `50` (`49` OK + `1` skipped sin `py-fsrs` opcional; `4/4` OK en venv temporal con `py-fsrs==6.3.5`), `test:e2e` `42/42` OK, `test:print` OK, `build:pages` (`539` archivos) y `test:pages` OK, `test:matrix` `8/8` OK (cero violaciones axe `wcag2a..wcag22aa` en escritorio/móvil, local/Pages, ES/EN), `check:privacy` (`--`, `--index`, `--dir _site`) OK.
- [ ] **H8.3 · Subir rama `feat/contextual-review-rust-core` y abrir Pull Request en borrador (sin merge ni release).** Se ejecuta tras este commit.
- [ ] **H8.4 · Validación real con al menos un estudiante y un docente (recorridos voluntarios sin recopilar datos personales).** Pendiente de ejecución humana posterior.
