# Authoring Courses & Concept Maps

Everything in **Biblioteca de repasos** is authored as plain-text UTF-8 files (Markdown, JSON, and coordinate-free map recipes) and compiled deterministically.

## 1. Course Structure

Create a directory under `contenido/cursos/<course-slug>/` containing:

- `curso.json`: metadata (`schemaVersion: 2`, `collectionId`, `course`, `title`, `description`, `units`, `weekMeta`, `weeks`, `sources`, optional `courseGuide`, `resources`, `labs`, and `overviewBoard`).
- One `.md` or `.json` file per topic listed in `curso.json`'s `weeks` array.

Compile and verify with:

```bash
python3 herramientas/compilar-curso.py contenido/cursos/demo-calculo --emit-manifest
python3 herramientas/compilar-curso.py contenido/cursos/demo-calculo --check --emit-manifest
```

The compiler validates:
- JSON structure and finite numeric constants.
- Local resource paths under `contenido/`.
- Every inline `$...$` KaTeX expression using the bundled local `web/vendor/katex/katex.min.js`.
- Declarative graph specifications and Parsons permutations.
- Synchronization between `contenido/repasos.json`, `contenido/indice-agente.json`, and `dist/manifest.json`.

## 2. Active-Recall Markup (Markdown Topics)

Inside `# Teoría`, you can annotate concepts and rules directly in prose:

- `[[t:función]]` — marks a key term rendered in weighted serif type.
- `[[r#unicidad:Every input maps to exactly one output.]]` — highlights a rule and anchors it so Practice recall questions (`practice.recall[].ruleId`) can reference it before showing hints.
- `> [!nota-margen]` — margin note paired with the current section.
- `> [!tabla]` — caption for the following Markdown table.

Inside `# Práctica`, headings `## Variante 1 · Guiado {id="v1-guiado" level="guiado" sourceRef="sourceId:range"}` define practice variants, each with `### Inciso a (5 pts)` and optional `#### Pista`, `#### Guía`, and `#### Solución` sections.

## 3. Declarative Interactive Graphs

Embed a fenced ```` ```json graph ```` block (or `"graph"` field in JSON topics) using one of the supported engines in `web/editorial/graficas.js`:

| `type` | Purpose |
| --- | --- |
| `plano-sonda` | Vertical-line test, curve probing, and synchronized table |
| `transformaciones` | Live `(a, b, h, k)` parameter sliders and step-by-step stage presets |
| `inversa-reflexion` | Reflection of points across `y = x` |
| `racional-asintotas` | Holes, vertical/horizontal/oblique asymptotes, and lateral sign jumps |
| `vectores-2d` | 2D components, norm, unit vector, dot product, angle, and projection |

## 4. Parsons Step-Ordering Blocks

Inside a practice variant, embed a ```` ```json parsons ```` block with `id`, `title`, `instruction`, `initialOrder`, `correctOrder`, `steps` (`id`, `text`), and optional `hints`. The compiler verifies that `initialOrder` and `correctOrder` are valid permutations of `steps`.

## 5. Semantic Excalidraw Maps (`*.mapa.json`)

Write a coordinate-free JSON recipe under `contenido/pizarras/<dir>/`:

```json
{
  "layout": "flujo-visual",
  "titulo": "Map Title",
  "curso": "demo-vectores",
  "papel": "#faf7f2",
  "estaciones": [
    {
      "titulo": "First step",
      "formula": "v = B − A",
      "nota": { "rol": "intuicion_o_idea", "texto": "Short intuition note." },
      "enlaces": [{ "tema": "demo-vec-componentes", "titulo": "Open topic" }],
      "hacia": "Next"
    }
  ],
  "regla": "Short takeaway rule (1–2 lines, ≤ 72 chars)."
}
```

Compile all recipes deterministically with:

```bash
node herramientas/excalidraw/compilar-mapa.mjs --all
```

Palette and font tokens live in `herramientas/excalidraw/tokens.json`.

## Paquetes locales v1

Un paquete reúne `curso.json` (esquema 2), las rutas relativas de `weeks` y
`paquete.json`. El último declara `version` 1, `origen` estable, `licencia`,
`dependencias` (ID de tema a lista de requisitos del curso) y `recursos`
(URL exacta de cada recurso preinstalado). Mantén `collectionId` y los ID de
tema al corregir un texto para conservar el progreso. El manifiesto ligero
`dist/manifest.json` describe el resultado y carece de las fuentes necesarias
para instalarlo. Las demos incluyen ambos ejemplos.

Ejecuta `python3 herramientas/paquetes.py contenido/cursos/demo-vectores`.
La validación trabaja en una copia temporal con el compilador del clon y su
KaTeX. Solo procesa Markdown y JSON. Rechaza enlaces simbólicos y recursos
ajenos al inventario. Los ejecutables, complementos y recursos arbitrarios
quedan fuera de v1. Revisa los textos y los derechos antes de usarlos.

### Instalación privada desde el clon

El comando anterior previsualiza las altas y los cambios sin escribir en el
perfil. Corrige cualquier conflicto y añade `--aplicar` para confirmar.
Instala un paquete a la vez. El directorio ignorado `data/paquetes` contiene
generaciones completas. Cada una incluye catálogo, índice, procedencias y
manifiestos. El archivo `actual` cambia al final. El primer paquete inicia
un catálogo independiente, sin fusionar automáticamente las demos.

```bash
python3 herramientas/paquetes.py contenido/cursos/demo-vectores --aplicar
rev=$(cat data/paquetes/actual)
python3 servidor.py --catalogo "data/paquetes/$rev/repasos.json" --database data/prueba.sqlite3
```

Para volver a la versión previa usa el valor anterior de `rev` al iniciar el
servidor. Conserva la misma base para continuar estudiando. Usa otra base
si cambias a una colección ajena con ID coincidentes. El origen declarado
ayuda a detectar colisiones, pero no autentica al autor. No publiques el perfil.

### Corregir un tema con ayuda de IA

1. Busca el ID en `indice-agente.json`. Localiza su fuente entre las rutas de
   `curso.json → weeks`. En JSON usa el campo `id` y en Markdown el bloque
   `json meta`. Trabaja en una copia privada si el material no es público.
2. Da al asistente solo esa fuente y las referencias autorizadas. Pide una
   propuesta de cambio y una lista de dudas. Conserva el ID, las citas y el
   nivel. Verifica cada `sourceRef` contra la fuente y el rango declarado.
3. Resuelve la consigna por separado y coteja la solución, unidades y casos
   límite. Si falta evidencia, deja el tema en borrador.
4. Previsualiza con `paquetes.py`. Comprueba que solo cambia el ID elegido,
   revisa el diff de su fuente, catálogo, índice y manifiesto. Repite el
   proceso y exige la misma revisión. Para las demos mantenidas en el clon,
   usa `npm run compile:demo`, `npm run check:demo` y `git diff`.
5. Antes de distribuir, una persona revisa exactitud, procedencia, licencia y
   privacidad. La edición manual sigue el mismo proceso sin servicios de IA.

### Vista previa de una nota

Prueba la [nota de ejemplo](../pruebas/ejemplos/doble.md) y su
[ficha](../pruebas/ejemplos/doble.json) con Python 3.11+ y Node.js 24.
Desde la raíz de `main`, ejecuta
`python3 pruebas/servidor_temporal.py --nota pruebas/ejemplos/doble.md`.
Se abre **El doble**. Si añades `--sin-abrir`, copia en el navegador la
dirección local que aparece en la terminal.

1. Pulsa **Ir a práctica**. Resuelve el problema y registra el intento.
   Al comparar con la solución deben aparecer seis lápices. Cierra con Ctrl+C.
2. Crea una carpeta nueva dentro de `data/`, que Git ignora, y copia allí
   ambos archivos. En la copia de `doble.md` cambia «tres» por «cuatro»,
   «seis» por «ocho» y `3+3=6` por `4+4=8`.
3. Repite el comando con la ruta de la copia. Comprueba que la pregunta
   cambió, que la solución da ocho y que la sesión empieza sin intentos.

Para otra nota propia usa el mismo nombre base para el Markdown y el JSON.
Actualiza el ID, el objetivo, la regla, la fuente y la cita. El ejemplo
convierte el [enlace interno de Obsidian](https://obsidian.md/help/links)
`[[Número|valor]]` en «valor» porque la ficha declara «Número» en `enlaces`.
Revisa cualquier aviso sobre propiedades omitidas. Un enlace sin resolver,
una incrustación o una consigna ausente impiden abrir la vista previa.

El proceso compila un único tema en una carpeta temporal y mantiene los
intentos en memoria. No instala paquetes ni modifica tus archivos. Usa
material propio y revisado. El navegador puede recordar la dirección local
con el ID del tema. Esta función pertenece al clon de `main`. La demo web
y el paquete v0.5.0 permiten estudiar los ejemplos incluidos.

### Una nota de Obsidian

Para conservar la conversión usa `python3 herramientas/obsidian.py nota.md ficha.json data/conversion` con
una carpeta nueva. El primer título de nivel 1 da nombre al tema. Separa la
teoría de la práctica con `## Consigna` y añade `## Solución` si la tienes.
La ficha JSON aporta `meta` (ID, semana, unidad, puntos, objetivo, regla y
referencias del formato anterior), `sources` y un diccionario `enlaces` de
destinos conocidos a texto. Las referencias conocidas pasan a texto y se
respeta el alias. Revisa propiedades omitidas, incrustaciones y enlaces
pendientes. El conversor no lee otras notas. Copia las entradas revisadas de
`fuentes.json` a `sources` y agrega `tema.md` a `weeks` en tu paquete.
Un borrador incompleto no se instala. La [prueba de conversión](../pruebas/test_obsidian.py)
muestra cómo preparar y validar un paquete a partir de los archivos generados.

### Tarjetas de texto

Usa dos columnas UTF-8 sin encabezado, pregunta y respuesta.
`python3 herramientas/tarjetas.py pares.csv --origen csv --destino tsv`
valida sin escribir. Añade `--salida data/pares.tsv` para crear un archivo
nuevo en una carpeta existente. Los perfiles CSV y TSV admiten comillas y
saltos internos. Las posibles fórmulas de hoja de cálculo se rechazan sin
alterar el original. Escribe valores negativos como `$-2$` si usas matemáticas.
El contenido se trata como texto. No se importan programaciones ni historiales.

Para inspeccionar un lote sin escribir ni abortar ante el primer duplicado,
añade `--previsualizar`:

```bash
python3 herramientas/tarjetas.py pares.csv --origen csv --destino anki --previsualizar
```

El comando devuelve JSON con filas nuevas, duplicadas, incompatibilidades por
fila, advertencias de saltos internos y `"incluye_historial": false`. Rechaza
enlaces simbólicos y archivos mayores a 10 MiB.

### Benchmark y contrato diferencial de tarjetas

Las fixtures compartidas viven en `pruebas/fixtures/tarjetas/casos.json` y se
verifican contra `herramientas/tarjetas.py` y `servidor.format_cards_export`
mediante:

```bash
python3 -m unittest pruebas/test_tarjetas_contrato.py -v
python3 herramientas/bench_tarjetas.py --tamanos 1000 10000
```

La prueba de contrato acepta también `--binario <ruta>` para validar futuras
implementaciones externas (por ejemplo, Rust) con las mismas fixtures.

### Notas de Obsidian: encabezados, bloques, frontmatter y vista previa

`herramientas/obsidian.py` admite enlaces a encabezados (`[[Nota#Sección]]`),
bloques (`[[Nota#^bloque]]`) y alias (`[[Nota#Sección|alias]]`) declarados en
`ficha["enlaces"]`. El frontmatter YAML básico lee de forma segura `title`, `id`
y `tags` sin `eval` ni dependencias externas. Si la ficha declara `recursos`,
cada ruta relativa se valida contra traversal (`..`), enlaces simbólicos,
tamaños mayores a 10 MiB y contenido activo (`<script`, `javascript:`, `on*=`).

Usa `--previsualizar` para revisar el resultado en JSON sin crear archivos:

```bash
python3 herramientas/obsidian.py nota.md ficha.json --previsualizar
```

### De una nota a una tarjeta

Desde el clon de `main`, con Node.js 24 y Python 3.11+, prueba el mismo
ejercicio que acabas de revisar en la [vista previa](#vista-previa-de-una-nota).
En una terminal POSIX, ejecuta

```bash
mkdir -p data
ejemplo=$(mktemp -d ./data/nota.XXXXXX)
python3 herramientas/tarjetas.py pruebas/ejemplos/doble.md --origen nota --destino anki --salida "$ejemplo/doble.txt"
python3 herramientas/tarjetas.py "$ejemplo/doble.txt" --origen anki --destino quizlet --salida "$ejemplo/doble.tsv"
python3 herramientas/tarjetas.py "$ejemplo/doble.tsv" --origen quizlet --destino csv
```

Cada paso debe indicar **1 tarjeta válida**. Abre el TSV. Debes ver la
pregunta de las dos cajas y la respuesta de seis lápices en una sola línea.
La fórmula viaja como texto. Cambia la nota en una copia y repite la prueba
en una carpeta nueva para comprobar que se actualizan ambos campos.

El origen `nota` requiere el Markdown y la ficha JSON del mismo nombre.
Compila el tema antes de extraer la consigna y la solución. Solo acepta
práctica directa, sin variantes ni bloques Parsons. La teoría, las pistas,
las fuentes y el progreso quedan fuera. Conserva la nota original.

### Qué se ha probado en cada herramienta

- **[Anki](https://docs.ankiweb.net/manual/importing/text-files)**. El perfil
  escribe `#separator:tab` y `#html:false` para que una desigualdad conserve
  sus signos. Lee también el TSV antiguo sin cabeceras. Para volver, elige
  [notas en texto plano](https://docs.ankiweb.net/manual/exporting), dos
  campos, sin HTML, etiquetas, mazo, tipo ni identificadores. Otras directivas
  se rechazan. Para conservar el texto al volver, usa una línea por campo.
  Anki puede convertir saltos internos en espacios. Las preguntas repetidas
  dentro del archivo se rechazan. Comprueba las coincidencias con las notas
  existentes antes de importar, porque Anki puede actualizarlas.
- **[Quizlet](https://help.quizlet.com/hc/en-us/articles/360029977151-Creating-sets-by-importing-content)**.
  El perfil usa tabulador entre término y definición y salto de línea entre
  tarjetas. Si aparecen dentro de un campo, la validación indica la fila.
  La prueba local lee y escribe el texto. La importación web requiere cuenta.
- **[Obsidian](https://obsidian.md/help/links)**. Se prueban archivos Markdown
  con enlaces y alias, incluida la conversión de la nota anterior. No hace
  falta abrir una bóveda ni instalar un complemento.

La [prueba de integración](../pruebas/intercambio_anki.py) importa dos notas
sintéticas en una colección temporal del [motor de Anki](https://pypi.org/project/anki/),
las exporta y compara los campos. Para repetirla en Linux usa un entorno
de pruebas independiente. El servidor y el conversor siguen funcionando
sin instalar Anki.

```bash
python3 -m venv .venv
.venv/bin/python -m pip install --only-binary=:all: anki==26.11
.venv/bin/python -m pruebas.intercambio_anki
```

Falta comprobar las interfaces de usuario. Al hacerlo, registra versión,
opciones, número de filas y diferencias con los ejemplos. Ningún comando
de conversión sube las notas a una cuenta.
