```json meta
{
  "id": "demo-calc-unicidad",
  "unit": 1,
  "week": 1,
  "title": "Unicidad y criterio de la recta vertical",
  "shortTitle": "Unicidad",
  "goal": "Distinguir funciones de relaciones usando pares ordenados y el criterio geométrico de la recta vertical.",
  "points": 5,
  "keyFact": "Si (x; y₁) y (x; y₂) pertenecen a una función f, entonces y₁ = y₂. En el plano, toda vertical corta la gráfica a lo sumo una vez.",
  "diagram": "/recursos/demo/recta-vertical.svg",
  "diagramAlt": "Parábola cortada en un solo punto por una recta vertical frente a una circunferencia cortada en dos puntos.",
  "viewBox": "0 0 400 220",
  "practice": {
    "mode": "split",
    "recall": [
      {"variantId": "v1-guiado", "letter": "a", "question": "Si dos pares comparten la primera componente, ¿qué condición debe cumplirse?", "ruleId": "unicidad"},
      {"variantId": "v2-practica", "letter": "a", "question": "¿Cuántos cortes permite una vertical en la gráfica de una función?", "ruleId": "vertical"},
      {"variantId": "v3-examen", "letter": "a", "question": "Al evaluar una expresión con dominio restringido, ¿qué verificas primero?", "ruleId": "unicidad"}
    ]
  },
  "sourceRef": [
    {
      "sourceId": "openstax-precalc-1-1",
      "rango": "§1.1",
      "cita": "Definición de función y prueba de la recta vertical (adaptación original)"
    }
  ]
}
```

# Teoría

## Por qué cada entrada exige una salida única {id="salida-unica"}

Imagina una tabla que vincula el número de serie de una bicicleta con el color de su cuadro. Dos bicicletas distintas pueden tener el mismo color sin ningún conflicto. Lo contradictorio sería que un mismo número de serie apareciera registrado con dos colores diferentes al mismo tiempo. Ese principio define una [[t:función]]. [[r#unicidad:Cada entrada del dominio admite exactamente una salida.]]

En forma de pares ordenados $(x;y)$, la condición se escribe así: si $(x;y_1)\in f$ y $(x;y_2)\in f$, entonces necesariamente $y_1=y_2$. Repetir una salida con entradas distintas —como $\{(1;5),(2;5)\}$— es válido; repetir una entrada con salidas distintas —como $\{(1;5),(1;7)\}$— rompe la regla.

> [!nota-margen]
> Una salida repetida no viola la definición; solo una entrada repetida con salidas distintas impide que exista función.

## La prueba geométrica en el plano {id="recta-vertical"}

Cuando la relación se presenta dibujada, resulta imposible revisar todos los pares uno por uno. El [[t:criterio de la recta vertical]] resume la prueba en una sola acción visual: traza rectas verticales $x=c$ y cuenta las intersecciones con la curva. [[r#vertical:Toda vertical debe cortar la gráfica a lo sumo una vez.]]

Si una vertical no corta la curva, esa abscisa simplemente no pertenece al dominio. En cambio, basta una sola vertical con dos o más cortes para descartar la curva como función de $x$.

```json graph
{
  "type": "plano-sonda",
  "mode": "vertical-test",
  "views": [
    "grafica",
    "tabla"
  ],
  "fullscreen": true,
  "wide": true,
  "caption": "Desplaza la recta vertical x = c y compara el número de salidas en la parábola y en la circunferencia.",
  "probe": {
    "label": "Entrada x",
    "min": -4,
    "max": 4,
    "step": 0.1,
    "value": 0
  },
  "parabola": {
    "a": 1,
    "label": "y = x²",
    "kind": "power",
    "exp": 2,
    "name": "Parábola"
  },
  "circle": {
    "radius": 3,
    "label": "x² + y² = 9",
    "kind": "circle",
    "cx": 0,
    "cy": 0,
    "name": "Circunferencia"
  }
}
```

## Errores frecuentes

- **Rechazar salidas repetidas:** en $\{(0;4),(3;4)\}$, las entradas son distintas ($0\ne 3$), así que sí es función.
- **Evaluar solo los bordes:** aunque la circunferencia tiene un único punto tangente en $x=3$, falla en cualquier valor de $(-3;3)$.

# Práctica

## Variante 1 · Guiado {id="v1-guiado" level="guiado" sourceRef="openstax-precalc-1-1:§1.1"}

### Inciso a (5 pts)

Si el conjunto $f = \{(3; 8),\, (3; 2m + 2),\, (m; 5),\, (m^2; 1)\}$ define una función, determina el valor de $m$ y calcula $f(m^2) + f(3)$.

#### Pista

Iguala las salidas de los dos pares cuya entrada es $3$.

#### Guía

- Por unicidad, dos pares con la misma primera componente deben compartir la segunda.
- Tras hallar $m$, reescribe el conjunto completo para comprobar que no aparezca una nueva colisión.

#### Solución

- De $(3; 8)$ y $(3; 2m + 2)$ se obtiene $2m + 2 = 8 \implies m = 3$.
- Al sustituir: $f = \{(3; 8),\, (3; 8),\, (3; 5),\, (9; 1)\}$.
- **Verificación de consistencia:** si el enunciado pide que sea función, $(3; 8)$ y $(3; 5)$ generan conflicto. Este caso muestra por qué la comprobación global final es obligatoria: ningún valor real de $m$ hace que este conjunto sea función.

## Variante 2 · Práctica {id="v2-practica" level="practica" sourceRef="openstax-precalc-1-1:§1.1"}

### Inciso a (5 pts)

Determina $k$ para que $g = \{(1; 4),\, (1; k - 1),\, (2; k),\, (k; 9)\}$ sea función y evalúa $g(k)$.

#### Pista

Plantea la igualdad para la entrada repetida $1$ y luego inspecciona todas las primeras componentes.

#### Guía

- Iguala las segundas componentes de los pares con $x = 1$.
- Sustituye el valor obtenido en todos los pares antes de leer $g(k)$.

#### Solución

- $k - 1 = 4 \implies k = 5$.
- Conjunto reconstruido: $\{(1; 4),\, (2; 5),\, (5; 9)\}$.
- Todas las entradas (1, 2, 5) son distintas; por lo tanto, $g$ es función y $g(5) = 9$.

## Variante 3 · Examen {id="v3-examen" level="examen" sourceRef="openstax-precalc-1-1:§1.1"}

### Inciso a (5 pts)

Explica si la relación $x = y^2$ define a $y$ como función de $x$ en el intervalo $x > 0$ y proporciona un contraejemplo numérico.

#### Pista

Elige un cuadrado perfecto positivo y despeja todas las soluciones reales para $y$.

#### Guía

- La prueba de la recta vertical exige encontrar al menos un valor de $x$ con dos valores reales de $y$.

#### Solución

- No define a $y$ como función de $x$.
- Contraejemplo: para $x = 4$, existen dos salidas reales: $y = 2$ y $y = -2$, pues $2^2 = (-2)^2 = 4$.
