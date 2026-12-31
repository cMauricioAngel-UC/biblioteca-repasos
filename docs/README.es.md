# Biblioteca de repasos (Español)

[![CI](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/workflows/ci.yml/badge.svg)](https://github.com/cMauricioAngel-UC/biblioteca-repasos/actions/workflows/ci.yml)
[![Licencia: MIT](https://img.shields.io/badge/Licencia-MIT-1E3A5F.svg)](../LICENSE)

**Entorno editorial local-first y sin conexión para estudiar, practicar y repasar con repetición espaciada**, con servidor Python sin dependencias externas (`stdlib + SQLite WAL`), gráficas matemáticas declarativas, compilador Markdown→catálogo, mapas semánticos en Excalidraw y hojas A4 imprimibles.

[English README](../README.md) · [Proceso y evolución](PROCESS.md) · [Arquitectura](ARCHITECTURE.md) · [Guía de autoría](AUTHORING.md) · [Sistema visual](DESIGN.md)

## Inicio rápido

Solo necesitas **Python 3.11+** (no requiere `pip install`).

```bash
git clone https://github.com/cMauricioAngel-UC/biblioteca-repasos.git
cd biblioteca-repasos
python3 servidor.py --open
```

Para probar los **cursos demo originales bajo licencia MIT** sin escribir una base de datos en disco:

```bash
python3 pruebas/servidor_temporal.py
```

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
```

## Biblioteca PDF opcional y zona horaria

- Para usar el lector PDF local, copia `contenido/libros.example.json` a `contenido/libros.json` (ignorado por Git) y coloca tus archivos en `data/libros/`.
- La zona horaria del calendario de repaso se configura con `BIBLIOTECA_TZ` (por defecto `UTC`; por ejemplo, `BIBLIOTECA_TZ=America/Lima`).

## Licencia

Distribuido bajo licencia **MIT** ([LICENSE](../LICENSE)). Los componentes de terceros empaquetados localmente conservan sus licencias originales en [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
