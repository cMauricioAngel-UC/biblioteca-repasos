```json meta
{
  "id": "demo-calc-transformaciones",
  "unit": 1,
  "week": 1,
  "title": "Transformaciones en el plano",
  "shortTitle": "Transformaciones",
  "goal": "Predecir traslaciones y escalados horizontales y verticales de una curva base mediante el orden algebraico correcto.",
  "points": 5,
  "prerequisites": ["demo-calc-unicidad"],
  "keyFact": "Factoriza primero b(x − h). Un punto (u; v) de la curva base pasa a (h + u/b; a·v + k).",
  "practice": {
    "mode": "split",
    "recall": [
      {"variantId": "v1-guiado", "letter": "a", "question": "¿Por qué conviene factorizar b antes de leer el desplazamiento h?", "ruleId": "factorizar"}
    ]
  },
  "sourceRef": [
    {
      "sourceId": "openstax-precalc-1-5",
      "rango": "§1.5",
      "cita": "Transformaciones rígidas y no rígidas de funciones (adaptación original)"
    }
  ]
}
```

# Teoría

## Seguir un punto paso a paso {id="punto-base"}

En lugar de memorizar reglas aisladas para cada símbolo de $g(x)=a\cdot f(b(x-h))+k$, resulta más confiable seguir a un único punto $(u;v)$ de la función base $y=f(x)$. [[r#factorizar:Escribe siempre el argumento como $b(x-h)$ antes de leer el traslado horizontal.]]

Las operaciones horizontales actúan «al revés» sobre la entrada porque deben igualarse a $u$: de $b(x-h)=u$ se despeja $x=h+u/b$. Las operaciones verticales actúan de forma directa sobre la salida: $y=a\cdot v+k$.

```json graph
{
  "type": "transformaciones",
  "base": {
    "kind": "sqrt",
    "a": 1,
    "b": 1,
    "h": 0,
    "k": 0,
    "label": "√x"
  },
  "domain": [-5, 10],
  "range": [-7, 7],
  "equalAspect": true,
  "formulaTemplate": "a·√(b(x − h)) + k",
  "params": {
    "a": {
      "label": "Escala vertical a",
      "min": -2,
      "max": 2,
      "step": 0.5,
      "value": 1
    },
    "b": {
      "label": "Escala horizontal b",
      "min": 0.5,
      "max": 3,
      "step": 0.5,
      "value": 2
    },
    "h": {
      "label": "Traslado horizontal h",
      "min": -4,
      "max": 4,
      "step": 0.5,
      "value": -2
    },
    "k": {
      "label": "Traslado vertical k",
      "min": -4,
      "max": 4,
      "step": 0.5,
      "value": 1
    }
  },
  "stages": [
    {
      "marker": 1,
      "label": "Base",
      "note": "Curva elemental y = √x con dominio [0; +∞).",
      "applyParams": {"a": 1, "b": 1, "h": 0, "k": 0}
    },
    {
      "marker": 2,
      "label": "Horizontal",
      "note": "Se comprime entre 2 y se traslada 2 unidades a la izquierda.",
      "applyParams": {"a": 1, "b": 2, "h": -2, "k": 0}
    },
    {
      "marker": 3,
      "label": "Vertical",
      "note": "Se eleva 1 unidad para obtener y = √(2x + 4) + 1.",
      "applyParams": {"a": 1, "b": 2, "h": -2, "k": 1}
    }
  ]
}
```

## Errores frecuentes

- **Leer $+4$ como un traslado de $4$ unidades:** en $\sqrt{2x+4}$ hay que factorizar $2(x+2)$, por lo que el desplazamiento real es $h=-2$.

# Práctica

## Variante 1 · Guiado {id="v1-guiado" level="guiado" sourceRef="openstax-precalc-1-5:§1.5"}

### Inciso a (5 pts)

Ordena los pasos para transformar un punto base $(u;v)$ hacia la gráfica de $g(x)=a\cdot f(b(x-h))+k$ y luego indica la imagen del punto $(4;2)$ de $y=\sqrt{x}$ bajo $y=\sqrt{2x+4}+1$.

#### Pista

Iguala el argumento interior $b(x-h)$ a $u$ y despeja $x$ antes de modificar la ordenada.

#### Guía

- Escribe $2x+4 = 2(x+2)$, de modo que $b=2$, $h=-2$, $a=1$ y $k=1$.
- Calcula primero la nueva abscisa y después la nueva altura.

#### Solución

- De $2(x+2)=4$ se obtiene $x+2=2 \implies x=0$.
- Nueva altura: $y=1\cdot 2 + 1 = 3$.
- El punto $(4;2)$ pasa a $(0;3)$. Verificación: $\sqrt{2(0)+4}+1 = \sqrt{4}+1 = 3$.

```json parsons
{
  "id": "demo-orden-transformaciones",
  "title": "Secuencia de transformación por puntos",
  "instruction": "Ordena los pasos para hallar la imagen de (u; v) bajo a·f(b(x − h)) + k.",
  "initialOrder": ["s3", "s1", "s4", "s2"],
  "correctOrder": ["s1", "s2", "s3", "s4"],
  "steps": [
    {
      "id": "s1",
      "text": "Factorizar el argumento como $b(x-h)$ para leer $b$ y $h$."
    },
    {
      "id": "s2",
      "text": "Plantear $b(x-h)=u$ con la abscisa base $u$."
    },
    {
      "id": "s3",
      "text": "Despejar la nueva abscisa: $x = h + u/b$."
    },
    {
      "id": "s4",
      "text": "Calcular la nueva ordenada $y = a\\cdot v + k$ manteniendo $x$."
    }
  ],
  "hints": [
    "Primero asegúrate de tener la forma factorizada b(x − h).",
    "El último paso actualiza la coordenada vertical."
  ]
}
```
