# Referencias comparativas y decisiones de licencia

Este documento registra las referencias activas consultadas para evolucionar **Biblioteca de repasos**, los criterios de evaluación aplicados, la frontera de licencias frente al núcleo **MIT** y una comparación por **ocho tareas equivalentes** de estudio.

> Criterio editorial: no se equiparan estrellas de GitHub con usabilidad. No se copian interfaces, marcas, recursos gráficos ni código incompatible con la licencia MIT.

## 1. Matriz de referencias y licencias

### Aprendizaje y repetición espaciada

| Referencia | Licencia | Offline / local | Estado y encaje | Decisión en Biblioteca |
| --- | --- | --- | --- | --- |
| [Anki (`ankitects/anki`)](https://github.com/ankitects/anki) | AGPL-3.0 (núcleo escritorio) | Sí | Activo; PyPI `anki==26.11` incluye `rslib` y planificadores SM-2/FSRS. Referente de interoperabilidad de texto (`#separator:tab`, `#html:false`). | **Solo interoperabilidad por formato** y prueba aislada opcional en CI. **Prohibido** copiar código AGPL al núcleo MIT. |
| [AnkiDroid](https://github.com/ankidroid/Anki-Android) | GPL-3.0 | Sí | Activo; cliente Android sincronizado con AnkiWeb. Referente de estudio táctil en móvil. | Solo referencia de UX móvil y compatibilidad vía exportación de texto. Sin incorporación de código GPL. |
| [FSRS (`fsrs-rs`)](https://github.com/open-spaced-repetition/fsrs-rs) | BSD-3-Clause | Sí | Activo (línea v7.0.0 en crates.io). Implementación Rust mantenida de *Free Spaced Repetition Scheduler*. | Candidato principal para futura fase Rust nativa cuando haya toolchain disponible. |
| [FSRS (`py-fsrs`)](https://github.com/open-spaced-repetition/py-fsrs) | MIT | Sí | Activo en PyPI (`fsrs` 6.3.x). API limpia con `Scheduler`, `Card` y cuatro valoraciones. | Dependencia **opcional y experimental** en `herramientas/fsrs_adaptador.py` (desactivada por defecto). |
| [RemNote](https://www.remnote.com/) | Propietario / freemium | Parcial | Integra notas y tarjetas inline con soporte SM-2/FSRS y ayudas de IA. | Referente de flujo *nota → tarjeta*, descartado como base por dependencia de cuenta y cierre de código. |
| [Mochi](https://mochi.cards/) | Propietario | Sí | Tarjetas en Markdown con interfaz limpia y minimalista. | Referente de baja fricción en edición Markdown; descartado como dependencia por licencia cerrada. |
| [Quizlet](https://quizlet.com/) | Propietario / suscripción | Limitado | Muy usado en aula para repaso rápido por texto tabulado, pero con funciones clave tras muro de pago. | Solo perfil de exportación/importación de texto plano (`quizlet`), sin integración de cuenta ni envío externo. |

### Conocimiento y escritura

| Referencia | Licencia | Offline / local | Estado y encaje | Decisión en Biblioteca |
| --- | --- | --- | --- | --- |
| [Obsidian](https://obsidian.md/) | Propietario (gratuito uso personal/educativo) | Sí (bóveda local) | Ecosistema masivo de Markdown plano con wikilinks, encabezados, bloques y frontmatter. | Referente de autoría local. Se importa un subconjunto seguro sin plugins ni ejecución de código (`herramientas/obsidian.py`). |
| [Obsidian Spaced Repetition](https://github.com/st3v3nmw/obsidian-spaced-repetition) | MIT | Sí | Plugin comunitario activo que mantiene tarjetas junto al apunte. | Inspiración de trazabilidad tarjeta ↔ nota. No se incrusta código porque depende de la API de Obsidian. |
| [Logseq](https://logseq.com/) | AGPL-3.0 | Sí | Outliner local con PDFs, bloques y repasos integrados. | Referente de lectura + anotación + tarjetas; sin copia de código por AGPL. |
| [SiYuan](https://github.com/siyuan-note/siyuan) | AGPL-3.0 | Sí (SQLite por bloques) | Arquitectura local-first basada en SQLite y referencias por bloque. | Referente arquitectónico (unidad conceptual en SQLite); sin copia de código por AGPL. |
| [Jupyter Book](https://jupyterbook.org/) y [MyST Markdown](https://mystmd.org/) | BSD-3-Clause | Sí | Publicación científica y educativa modular con referencias cruzadas y matemáticas. | Referente para evolucionar los paquetes de curso versionados y metadatos declarativos. |
| [Quarto](https://quarto.org/) | MIT (CLI v1.4+) | Sí | Compilación reproducible offline de Markdown y código a HTML, PDF y diapositivas. | Alternativa complementaria de publicación; no reemplaza el bucle interactivo de práctica y repaso. |

### Educación y contenidos

| Referencia | Licencia | Offline / local | Estado y encaje | Decisión en Biblioteca |
| --- | --- | --- | --- | --- |
| [Moodle](https://moodle.org/) | GPL-3.0 | App móvil offline / servidor local | LMS estándar en universidades; referencia de bancos XML/QTI y rúbricas. | Solo evaluación futura de formatos abiertos (Moodle XML, QTI). Sin código GPL. |
| [Kolibri](https://learningequality.org/kolibri/) | MIT | Sí (diseñado offline-first) | Plataforma educativa comunitaria para entornos sin red estable. | Referente directo de distribución local y simplicidad para docentes sin programación. |
| [H5P](https://h5p.org/) | MIT | Parcial (paquetes HTML5) | Estándar abierto para ejercicios interactivos empaquetables. | Candidato futuro de evaluación cuando exista un caso de uso concreto en cursos. |
| [OpenStax](https://openstax.org/) | CC BY 4.0 | Sí (PDF / web) | Libros universitarios revisados por pares con atribución abierta. | Fuente citada en los cursos demo originales (`demo-calculo`, `demo-vectores`). |
| [MIT OpenCourseWare](https://ocw.mit.edu/) | CC BY-NC-SA | Sí (descargas) | Estructura clara por unidad, semana, objetivos y evaluaciones. | Referente de organización curricular en la vista de curso. |
| [Khan Academy](https://www.khanacademy.org/) | Propietario (contenido CC en parte) | Limitado | Progresión guiada con pistas antes de mostrar la solución. | Inspiración pedagógica para pistas escalonadas; sin dependencia técnica. |
| [Runestone Academy](https://interactive-ebooks.com/) | MIT / GPL (según repo) | Autohospedable | Libros interactivos con **problemas Parsons** (ordenamiento de pasos). | Inspiración pedagógica de los bloques Parsons ya implementados con implementación propia. |
| [PrairieLearn](https://www.prairielearn.com/) | AGPL-3.0 | Autohospedable | Ejercicios parametrizados/variantes para dominio real en STEM. | Inspiración conceptual de variantes y comprobación diferida; sin copia de código AGPL. |
| [Kiwix](https://www.kiwix.org/) | GPL-3.0 | Sí (archivos ZIM) | Distribución compacta de archivos de conocimiento sin conexión. | Referente de empaquetado offline de solo lectura; sin copia de código GPL. |

### Visualización e interacción

| Referencia | Licencia | Offline / local | Estado y encaje | Decisión en Biblioteca |
| --- | --- | --- | --- | --- |
| [Excalidraw](https://github.com/excalidraw/excalidraw) | MIT | Sí (vendored) | Activo (línea 0.18.x). Pizarra libre para bocetos y mapas conceptuales. | **Integrado y empaquetado localmente** (`web/taller/vendor/`), compilable desde recetas JSON. |
| [GeoGebra](https://www.geogebra.org/) | Gratuita uso educativo no comercial (propietario) | Sí (instaladores) | Potente en geometría y cálculo dinámico. | Descartado como núcleo embebido por restricciones de licencia frente a MIT; las gráficas declarativas locales cubren el uso base. |
| [Desmos](https://www.desmos.com/) | Propietario | Apps móviles | Excelente interacción de deslizadores y curvas. | Referente UX para `transformaciones` y `plano-sonda`; sin dependencia externa. |
| [PhET Interactive Simulations](https://phet.colorado.edu/) | CC BY / código abierto HTML5 | Sí (HTML5 offline) | Simulaciones científicas listas para usar sin red. | Candidato de enlace/incrustación opcional en cursos que declaren recursos compatibles. |

### Arquitectura y distribución

| Referencia | Licencia | Offline / local | Estado y encaje | Decisión en Biblioteca |
| --- | --- | --- | --- | --- |
| [Tauri 2](https://github.com/tauri-apps/tauri) | MIT / Apache-2.0 | Sí | Estable desde v2.0 (escritorio + móvil), sistema de *capabilities* ACL y CSP estricta con no-acceso por defecto al SO. | Candidato objetivo para H7 (`biblioteca-desktop`) cuando el toolchain Rust esté disponible en el entorno. |
| [Rust](https://www.rust-lang.org/) | MIT / Apache-2.0 | Sí | Binarios nativos sin runtime pesado, seguridad de memoria y soporte `wasm`. | Migración progresiva prevista empezando por el validador/conversor CSV/TSV (`herramientas/tarjetas.py`). |
| [WebAssembly](https://webassembly.org/) | Estándar abierto W3C | Sí | Permite reutilizar lógica Rust en navegador cuando el coste lo justifique. | Evaluar solo si un módulo compartido (p. ej. validación o cálculo) supera al JS actual en mantenimiento o rendimiento. |
| [SQLite](https://www.sqlite.org/) | Dominio público | Sí | Motor embebido ACID con modo WAL y API de respaldo online. | **En producción** en `servidor.py` como almacén único del progreso, intentos y tarjetas contextuales. |
| [JupyterLite](https://jupyterlite.readthedocs.io/) | BSD-3-Clause | Sí (WebAssembly) | Notebooks ejecutables en navegador sin servidor Python remoto. | Candidato futuro para laboratorios de programación sin instalación. |

## 2. Frontera legal y criterios de reutilización

- **Núcleo público bajo MIT.** Toda dependencia obligatoria o código copiado al repositorio debe ser compatible con MIT (p. ej. MIT, Apache-2.0, BSD-2/3-Clause, ISC, dominio público).
- **Aislamiento estricto de copyleft fuerte (AGPL/GPL).** Anki (AGPL-3.0), AnkiDroid (GPL-3.0), Logseq (AGPL-3.0), SiYuan (AGPL-3.0), Moodle (GPL-3.0), PrairieLearn (AGPL-3.0) y Kiwix (GPL-3.0) se estudian como especificaciones de formato, flujos de estudio o pruebas externas aisladas; no se enlazan ni se copian al núcleo.
- **Dependencias Python de ejecución: cero.** `pyproject.toml` mantiene `dependencies = []`. Tanto `anki==26.11` (prueba de intercambio) como `py-fsrs` (evaluación experimental) se usan solo en entornos opcionales y temporales.

## 3. Comparación por 8 tareas equivalentes

| # | Tarea | Anki (escritorio) | Obsidian + plugin SRS | RemNote | Biblioteca de repasos (con H1–H5) | Fricción principal resuelta o pendiente |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Crear una tarjeta desde una nota** | Copiar/pegar en diálogo *Add*, elegir mazo y tipo de nota (5+ pasos). | Escribir separador inline en Markdown; depende de convención de plugin. | Crear *rem* con sintaxis `>>` o `::` dentro del documento. | Desde teoría, práctica o error: botón **Crear tarjeta** pre-rellena pregunta/respuesta con procedencia, vista previa KaTeX y aviso si hubo ayuda. | Mantiene la regla *ayuda ≠ dominio* y evita salir del tema. |
| 2 | **Comenzar un repaso** | Abrir app → elegir mazo → *Study Now* (muy rápido). | Abrir vista de mazo del plugin dentro de la bóveda. | Cola global / por carpeta. | `Progreso` o `#tarjetas` → **Mostrar respuesta** (botón o `Space`/`Enter`) → 4 valoraciones (`1`–`4`). | Falta un acceso directo global «Repasos pendientes» aún más visible en la portada (previsto en H6). |
| 3 | **Recuperar una explicación después de equivocarse** | Solo si el usuario pegó la explicación en el campo *Back* o instaló add-on. | Salto al archivo origen desde el enlace del plugin. | Contextual al *rem* padre. | Cada tarjeta enlaza a **Ver explicación** (teoría/paso) y **Abrir ejercicio** (variante exacta). | Conecta directamente el fallo con la lección viva y la gráfica interactiva. |
| 4 | **Corregir una pregunta** | *Edit* durante el repaso o buscar en *Browse*. | Editar el Markdown y re-escanear la bóveda. | Editar inline en el documento. | Editar en el mismo compositor desde la lista de tarjetas (sin perder historial) o editar el tema fuente `.md` conservando su ID. | Recompilación modular sin reconstruir todo el curso. |
| 5 | **Importar contenido** | *File → Import* CSV/TSV/APKG con mapeo de columnas y advertencias. | Copiar `.md` a la bóveda o usar plugin de importación. | Importador web/Markdown (funciones avanzadas ligadas a cuenta). | `tarjetas.py --previsualizar` (sin escribir) y `obsidian.py --previsualizar` (frontmatter seguro, `#encabezado`, `#^bloque`, límites de tamaño). | Falta interfaz gráfica de importación masiva y evaluación `.apkg` (pendientes). |
| 6 | **Reanudar una sesión** | Retoma cola del día desde SQLite local. | Retoma según metadatos del archivo. | Sincroniza en nube (requiere cuenta). | `lastByCollection`, borradores automáticos, ancla de lectura y estado persistente en SQLite WAL (o `localStorage` aislado en Pages). | Funciona sin cuenta y sin conexión. |
| 7 | **Exportar los datos** | `.apkg` o `.txt` TSV plano; respaldo `.colpkg`. | Archivos Markdown planos en disco. | Exportación Markdown/JSON/CSV (más ágil en escritorio). | Respaldo SQLite online (`/api/respaldo`), `revision.md` y exportación de tarjetas `anki` / `quizlet` / `csv` / `tsv` con validación de fórmulas. | Ida y vuelta de texto verificada contra el motor Anki 26.11 en CI. |
| 8 | **Estudiar desde un teléfono** | AnkiDroid (Android, gratis) o AnkiMobile (iOS, pago). | App móvil + sincronización de bóveda. | App móvil sincronizada en nube. | Web adaptable (`375×812`, objetivos `≥ 44×44 px`, sin overflow); en local requiere LAN o copia estática en navegador. | **Pendiente:** app móvil nativa o sincronización offline entre dispositivos (fuera de alcance actual). |

## 4. Motivos de descarte y límites honestos

- **No convertir Biblioteca en un clone de Anki ni en un dashboard SaaS.** La unidad de producto sigue siendo el *concepto estudiable* (teoría + gráfica + práctica + variantes + errores + tarjetas + repasos), no solo mazos aislados.
- **No depender de servicios de IA ni APIs obligatorias.** La edición modular con esquemas claros permite que cualquier agente o docente revise fragmentos locales sin enviar datos del estudiante a terceros.
- **No afirmar compatibilidad de interfaz donde solo se probó formato/motor.** Las pruebas automatizadas cubren CSV/TSV, reglas de cabecera y el motor `anki.collection.Collection` en colección temporal; la verificación manual en las UIs de Anki desktop, AnkiDroid, Quizlet y Obsidian sigue abierta.
