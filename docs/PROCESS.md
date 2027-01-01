# Engineering decisions

[Project history in Spanish](STORY.md) · [Architecture](ARCHITECTURE.md) · [Roadmap](ROADMAP_OSS.md)

## From a personal tool to a public repository

Before the local exam pilot, the author experimented with generating a whole lesson in a single response, then kept weekly HTML notes. In ZCode the author could change a shared template and check the result against a local note. Gemini Web helped compare alternative designs. Feedback from Antigravity led to changes to study controls tested with Codex. The [account in Spanish](STORY.md) distinguishes recollection from private working notes. These experiments predate the public Git history. The links below show the resulting design.

| Problem | Experiment and decision | How to inspect the result |
| --- | --- | --- |
| The opening carousel and decorative tiles pushed the exercise below the fold. | The author reverted the tiles. The course browser remains separate from direct practice links. | Follow a [block URL](../web/compartido/rutas.js) and inspect the prompt in [practice](../web/practica.js). |
| A single resume pointer lost the previous course when switching subjects. | Store the last topic per collection. | Look for collection_resume in [the local server](../servidor.py). |
| A correct answer could follow a hint. | Record when help was used and distinguish that attempt when scheduling another review. | Compare the two synthetic attempts in [the interval test](../pruebas/dias.spec.mjs). |
| Changing explanations inside a large JSON file made errors hard to isolate. | Keep a topic and its exercises together. Compile Markdown or JSON into a shared catalog. | Run the [compiler checks](../pruebas/test_compilador.py) and compare [the source](../contenido/cursos/demo-calculo/semana-01/02-transformaciones-plano.md) with its graph. |
| Maintaining a bespoke illustration for every new topic was costly. | Use the editorial layout and an automatic opening when a topic has no scene. The initial distribution included unreferenced scene data, since removed. | Inspect the [renderer](../web/editorial/pliego.js) and the test with an unknown topic in [Playwright](../pruebas/demo-e2e.spec.mjs). |
| A personal collection could not serve as a redistributable example. | Publish the engine under MIT with original demos. Keep progress and personal media outside the distribution. | Review [licensing](../THIRD_PARTY_NOTICES.md), [exclusions](../.gitignore) and [privacy checks](../herramientas/privacidad.py). |

## Public maintenance record

The first public baseline and the first packaged release were close together. Dates below use UTC. Private prototypes explain the design. Only activity in this repository counts toward its public maintenance history.

| When | What prompted the work | Change and evidence | Remaining limit |
| --- | --- | --- | --- |
| 2026-12-31 · [v0.1.0](https://github.com/cMauricioAngel-UC/biblioteca-repasos/releases/tag/v0.1.0) | [CI passed](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/runs/52909261892) while opening the Transformations reading still failed. | [Share graph and table points](https://github.com/cMauricioAngel-UC/biblioteca-repasos/commit/64ff7abdd2086e3fb72c79b37fe473e1dbb6f3f3) and exercise the slider in [browser tests](../pruebas/demo-e2e.spec.mjs). | Practice alone cannot validate the reading. |
| 2027-01-01 · release preparation | [Python 3.11 reported two empty archives](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/runs/53064555717/job/164317324496) in the distribution tests. | [Reset the stream after ZIP detection](https://github.com/cMauricioAngel-UC/biblioteca-repasos/commit/3b8ed0775187c735b9262ae962dd656a2ef4aa22) and compare the extracted bytes. [The next run passed](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/runs/53064845984). | The [archive checks](../pruebas/test_candidato.py) cover known cases. Inspect the release inventory separately. |
| 2027-01-01 · [v0.5.0](https://github.com/cMauricioAngel-UC/biblioteca-repasos/releases/tag/v0.5.0) | A source archive could identify the machine that built it. | [Remove owner metadata](https://github.com/cMauricioAngel-UC/biblioteca-repasos/commit/bd4fea00ce189a2ac37b8c17474798e7de26390c) and reject it in [CI](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/runs/53068247674). | The release packages contain the study app. Use a checkout for authoring tools. |
| 2027-01-01 · after release | How could a teacher check an edited exercise before installing a course? | [Preview one note](https://github.com/cMauricioAngel-UC/biblioteca-repasos/commit/79e70cb5a48752b6719b503a8228034dac11f52e) in an isolated session. [CI](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/runs/53088693063) exercises both viewport sizes. | The teaching scenario is a test case. A trial with a teacher is pending. |
| 2027-01-01 · after release | The original [text profiles](https://github.com/cMauricioAngel-UC/biblioteca-repasos/commit/2d2b94abc6fe48548223ad846b83dd633d85d2af) could read their own output. Anki inferred HTML on an inequality and matched repeated questions by their first field. | [Declare plain text and guard duplicate questions](https://github.com/cMauricioAngel-UC/biblioteca-repasos/commit/006eb83fc8e3738e3bc7a692096d711c394928cf). [CI](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/runs/53098921660) imports and re-exports two notes through Anki 26.11. | [Reproduction and limits](AUTHORING.md#qué-se-ha-probado-en-cada-herramienta) cover a fresh collection and the text formats. Product interfaces still need manual checks. |

### Keeping this record useful

1. When a real defect or a support question arrives, reproduce it with an original example. Record the affected version, expected result and observed result. Ask permission before quoting feedback. Leave personal material out of the report.
2. For a code fix, show which check fails before the change. Keep the regression test with the fix. Run the [contributor checks](../CONTRIBUTING.md#making-changes), including the [Anki test](../pruebas/intercambio_anki.py) when the exchange format changes.
3. Link the change and the CI run for the same revision. For a release, compare the previous tag with the candidate and follow the [publication checks](ROADMAP_OSS.md#decisiones-de-publicación-y-adopción). Record what actually shipped in the [changelog](../CHANGELOG.md).
4. Revisit the original example on the released version. Record the result and anything still open. Add a row when there is new evidence, including failed attempts that change a decision. Keep the same case open across releases if necessary.

## Evidence and limits

The [v0.1.0 run](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/runs/52909261892) covered 12 Python cases and 12 browser cases across two viewport sizes. The original automated accessibility check covered home and the sheet with two axe tags and a severity filter. It missed contrast in the reading panel. A green practice test also missed the broken Transformations theory. The current tests open those routes directly and [print to memory](../pruebas/impresion.mjs).

For AI-assisted edits, review one topic at a time. Resolve each source, solve the exercise independently, check the generated diff and try the result. Tests cannot verify attribution, mathematical truth, learning outcomes or full [WCAG conformance](https://www.w3.org/TR/WCAG22/).
