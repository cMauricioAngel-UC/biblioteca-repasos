# Biblioteca de repasos (Español)

[![CI](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/workflows/ci.yml/badge.svg)](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/workflows/ci.yml)
[![Licencia: MIT](https://img.shields.io/badge/Licencia-MIT-1E3A5F.svg)](../LICENSE)

**Entorno editorial local-first y sin conexión para estudiar, practicar y repasar con repetición espaciada**, con servidor Python sin dependencias externas (`stdlib + SQLite WAL`), gráficas matemáticas declarativas, compilador Markdown→catálogo, mapas semánticos en Excalidraw y hojas A4 imprimibles.

[English README](../README.md) · [Proceso y evolución](PROCESS.md) · [Arquitectura](ARCHITECTURE.md) · [Guía de autoría](AUTHORING.md) · [Sistema visual](DESIGN.md)

## Probar en el navegador

[Abre la demo](https://cmauricioangel-uc.github.io/biblioteca-repasos/) para explorar cinco temas sin instalar nada ni iniciar sesión.

El progreso queda en este navegador. Si compartes el equipo, pulsa **Borrar demo** al terminar. Para crear respaldos y editar mapas, usa la edición local.

## Inicio local

Necesitas **Python 3.11+**. Para usar el paquete, descarga el [wheel y las sumas de la versión 0.5.0](https://github.com/cMauricioAngel-UC/biblioteca-repasos/releases/tag/v0.5.0) y sigue la [guía de verificación y arranque](ARCHITECTURE.md#ejecutar-el-wheel-local).

Para editar cursos o ejecutar desde el código fuente, clona el repositorio. El servidor funciona sin `pip install`.

```bash
git clone https://github.com/cMauricioAngel-UC/biblioteca-repasos.git
cd biblioteca-repasos
python3 servidor.py --open
```

Para probar los **cursos demo originales bajo licencia MIT** sin escribir una base de datos en disco:

```bash
python3 pruebas/servidor_temporal.py
```

### Para estudiantes

Abre la [demo](https://cmauricioangel-uc.github.io/biblioteca-repasos/) o ejecuta `python3 pruebas/servidor_temporal.py` desde la raíz del repositorio.
Si aparece **Ver lista**, ábrela. Elige **Cálculo y Funciones (Demo)**
→ **Transformaciones en el plano** → **Abrir práctica**.
En el ejercicio de ordenar pasos mueve uno, usa **Pista**, elige
**Resuelto** y pulsa **Registrar intento**. Recarga y abre **Progreso**
(en móvil está en **Menú**). Debe figurar un tema resuelto. Al cerrar
el servidor temporal se descarta la sesión. Para conservar el progreso
ejecuta `python3 servidor.py --open`. El botón **EN** cambia los controles
principales y conserva los textos del curso.

**Repasar desde el contexto.** Desde cualquier explicación (**Crear tarjeta**),
ayuda de práctica o error registrado (**Crear tarjeta de repaso**), edita la
pregunta y respuesta con vista previa KaTeX y guárdala. Si se creó con ayuda,
conserva el aviso y **no** suma dominio autónomo. Abre **Progreso** (o `#tarjetas`)
para revelar la respuesta con el botón o **Espacio/Enter**, valorar el recuerdo
(`1`–`4`), volver a la explicación u otra variante del ejercicio y exportar en
texto compatible con **Anki**, **Quizlet**, **CSV** o **TSV**.

### Para docentes

**Prueba una nota como estudiante.** Desde un clon actualizado de `main`,
con Python 3.11+ y Node.js 24 para validar las fórmulas, ejecuta lo siguiente.

```bash
python3 pruebas/servidor_temporal.py --nota pruebas/ejemplos/doble.md
```

En **El doble**, pulsa **Ir a práctica**. Escribe `6`, elige **Resuelto** y
pulsa **Registrar intento** y **Comparar con la solución**. Cierra con
Ctrl+C para descartar la sesión. [Edita una copia de la nota y su ficha](AUTHORING.md#vista-previa-de-una-nota)
para probar otro ejercicio. Esta vista previa solo se ofrece desde el clon.

**Intercambia tarjetas.**
Prueba con dos tarjetas locales desde la raíz del clon en una terminal POSIX.
El primer comando de Python crea un archivo tabulado y el segundo verifica
que se puede volver a leer.

```bash
mkdir -p data
ejemplo=$(mktemp -d ./data/demo.XXXXXX)
printf '2 + 3,5\n3 × 4,12\n' > "$ejemplo/pares.csv"
python3 herramientas/tarjetas.py "$ejemplo/pares.csv" --origen csv --destino quizlet --salida "$ejemplo/pares.tsv"
python3 herramientas/tarjetas.py "$ejemplo/pares.tsv" --origen quizlet --destino csv
```

Ambos deben indicar `2 tarjetas válidas`. La prueba funciona sin cuenta
y deja el catálogo intacto. La [guía de autoría](AUTHORING.md) explica
cómo convertir una nota Markdown, validar paquetes e intercambiar texto
con Anki y Quizlet. Prueba también a [pasar la nota del doble a una tarjeta](AUTHORING.md#de-una-nota-a-una-tarjeta).
Consulta [cómo usar un wheel local](ARCHITECTURE.md)
o [cómo informar de un problema reproducible](../CONTRIBUTING.md).

## Cursos demo incluidos

- **Cálculo y Funciones (`CALC`):** 3 temas en Markdown, 187 expresiones KaTeX validadas, gráficas declarativas (`plano-sonda`, `transformaciones`, `racional-asintotas`), ejercicio de ordenamiento de pasos (**Parsons**), 3 variantes (`Guiado`, `Práctica`, `Examen`) y hoja de consulta A4 imprimible.
- **Vectores en ℝ² (`VEC`):** 2 temas en JSON, gráfica interactiva `vectores-2d` y mapa conceptual compilado para Excalidraw desde una receta sin coordenadas (`*.mapa.json`).

[Origen](STORY.md) · [Decisiones](PROCESS.md) · [Hoja de ruta](ROADMAP_OSS.md)

## Pruebas y verificación

Con **Node.js 24** instalado:

```bash
npm ci
npx playwright install chromium

npm run check:demo   # Verifica cero deriva y valida KaTeX + mapa Excalidraw
npm run test:unit
npm run test:e2e
npm run check:privacy
npm run test:print  # Chromium + poppler-utils
npm run build:pages && npm run test:pages && npm run test:matrix
```

## Biblioteca PDF opcional y zona horaria

- Para usar el lector PDF local, copia `contenido/libros.example.json` a `contenido/libros.json` (ignorado por Git) y coloca tus archivos en `data/libros/`.
- La zona horaria del calendario de repaso se configura con `BIBLIOTECA_TZ` (por defecto `UTC`; por ejemplo, `BIBLIOTECA_TZ=America/Lima`).

## Licencia

Distribuido bajo licencia **MIT** ([LICENSE](../LICENSE)). Los componentes de terceros empaquetados localmente conservan sus licencias originales en [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
