# Engineering decisions

[Project history in Spanish](STORY.md) · [Architecture](ARCHITECTURE.md) · [Roadmap](ROADMAP_OSS.md)

## From a personal tool to a public repository

The author recalls a single-course exam pilot. These experiments predate the public Git history. The links below identify what a reader can verify today.

| Problem | Experiment and decision | How to inspect the result |
| --- | --- | --- |
| The opening carousel and decorative tiles pushed the exercise below the fold. | The author reverted the tiles. The course browser remains separate from direct practice links. | Follow a [block URL](../web/compartido/rutas.js) and inspect the prompt in [practice](../web/practica.js). |
| A single resume pointer lost the previous course when switching subjects. | Store the last topic per collection. | Look for collection_resume in [the local server](../servidor.py). |
| Changing explanations inside a large JSON file made errors hard to isolate. | Keep a topic and its exercises together. Compile Markdown or JSON into a shared catalog. | Run the [compiler checks](../pruebas/test_compilador.py) and compare [the source](../contenido/cursos/demo-calculo/semana-01/02-transformaciones-plano.md) with its graph. |
| Maintaining a bespoke illustration for every new topic was costly. | Use the editorial layout and an automatic opening when a topic has no scene. The initial distribution included unreferenced scene data, since removed. | Inspect the [renderer](../web/editorial/pliego.js) and the test with an unknown topic in [Playwright](../pruebas/demo-e2e.spec.mjs). |
| A personal collection could not serve as a redistributable example. | Publish the engine under MIT with original demos. Keep progress and personal media outside the distribution. | Review [licensing](../THIRD_PARTY_NOTICES.md), [exclusions](../.gitignore) and [privacy checks](../herramientas/privacidad.py). |

## Evidence and limits

The [v0.1.0 run](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/runs/52909261892) covered 12 Python cases and 12 browser cases across two viewport sizes. The original automated accessibility check covered home and the sheet with two axe tags and a severity filter. It missed contrast in the reading panel. A green practice test also missed the broken Transformations theory. The current tests open those routes directly and [print to memory](../pruebas/impresion.mjs).

For AI-assisted edits, review one topic at a time. Resolve each source, solve the exercise independently, check the generated diff and try the result. Tests cannot verify attribution, mathematical truth, learning outcomes or full [WCAG conformance](https://www.w3.org/TR/WCAG22/).
