```json meta
{
  "id": "demo-calc-asintotas",
  "unit": 1,
  "week": 2,
  "title": "Agujeros y asíntotas en funciones racionales",
  "shortTitle": "Racionales",
  "goal": "Distinguir discontinuidades removibles de asíntotas verticales y hallar el comportamiento lejano de un cociente de polinomios.",
  "points": 5,
  "prerequisites": ["demo-calc-unicidad", "demo-calc-transformaciones"],
  "keyFact": "Factoriza antes de cancelar. El agujero hereda la altura de la forma reducida; el polo restante genera una asíntota vertical.",
  "practice": {
    "mode": "split",
    "recall": [
      {"variantId": "v1-guiado", "letter": "a", "question": "¿Con qué expresión calculas la coordenada vertical de un agujero?", "ruleId": "agujero"}
    ]
  },
  "sourceRef": [
    {
      "sourceId": "openstax-precalc-3-7",
      "rango": "§3.7",
      "cita": "Funciones racionales, discontinuidades removibles y asíntotas (adaptación original)"
    }
  ]
}
```

# Teoría

## Factorización antes de simplificar {id="agujero-vs-polo"}

En una función racional $r(x)=P(x)/Q(x)$, las raíces del denominador quedan excluidas del dominio original aunque un factor común se cancele después. [[r#agujero:Un factor común que desaparece del denominador produce un agujero; un factor que permanece produce una asíntota vertical.]]

Considera el ejemplo original $r(x)=\frac{x^3-2x^2-x+2}{x^2+x-6}=\frac{(x-2)(x^2-1)}{(x-2)(x+3)}$.

El dominio excluye $x=2$ y $x=-3$. Para todo $x\ne 2$, la expresión equivale a $\tilde{r}(x)=(x^2-1)/(x+3)$. Al evaluar $\tilde{r}(2)=3/5=0.6$ aparece el agujero $(2;\,0.6)$. En cambio, $x=-3$ permanece en el denominador y genera una asíntota vertical. Al dividir $x^2-1$ entre $x+3$ se obtiene el cociente $x-3$ con residuo $8$, de modo que la asíntota oblicua es $y=x-3$.

```json graph
{
  "type": "racional-asintotas",
  "mode": "rational",
  "caption": "Explora el agujero en x = 2, la asíntota vertical en x = −3 y el salto de signo entre ambos lados del polo.",
  "wide": true,
  "domain": [-9, 7],
  "range": [-40, 35],
  "numCoefs": [1, -2, -1, 2],
  "denCoefs": [1, 1, -6],
  "holes": [
    {
      "x": 2,
      "y": 0.6,
      "label": "Agujero (2; 0,6)"
    }
  ],
  "verticalAsymptotes": [
    {
      "x": -3,
      "label": "AV x = −3",
      "leftSign": "−∞",
      "rightSign": "+∞"
    }
  ],
  "endAsymptote": {
    "kind": "oblique",
    "coefs": [1, -3],
    "label": "OA y = x − 3"
  },
  "crossings": [],
  "layers": ["agujero", "av", "asintota", "cruces"],
  "defaultLayers": ["agujero", "av"],
  "probe": {
    "label": "Sonda x",
    "min": -8,
    "max": 6,
    "step": 0.1,
    "value": -2.8
  },
  "lateralJumps": [
    {"label": "−3⁻", "x": -3.1},
    {"label": "−3⁺", "x": -2.9}
  ],
  "views": ["grafica", "tabla"],
  "fullscreen": true,
  "tableLabel": "Tabla de signos"
}
```

## Errores frecuentes

- **Olvidar el agujero tras simplificar:** cancelar $(x-2)$ simplifica el cálculo, pero no añade $x=2$ al dominio original.
- **Suponer el mismo signo en ambos lados:** en un polo de multiplicidad impar ($1$), la rama cambia de signo al cruzar la asíntota.

# Práctica

## Variante 1 · Guiado {id="v1-guiado" level="guiado" sourceRef="openstax-precalc-3-7:§3.7"}

### Inciso a (5 pts)

Para $r(x)=\dfrac{(x-2)(x^2-1)}{(x-2)(x+3)}$, identifica el dominio, las coordenadas del agujero, la asíntota vertical y la asíntota oblicua.

#### Pista

Cancela $(x-2)$ únicamente después de anotar las restricciones $x\ne 2$ y $x\ne -3$.

#### Guía

- Evalúa la forma simplificada $(x^2-1)/(x+3)$ en $x=2$ para la ordenada del agujero.
- Realiza la división de polinomios de $x^2-1$ entre $x+3$ para obtener el cociente lineal.

#### Solución

- Dominio: $\mathbb{R}\setminus\{-3,\,2\}$.
- Agujero en $(2;\, 3/5)$.
- Asíntota vertical: $x=-3$ (tiende a $-\infty$ por la izquierda y a $+\infty$ por la derecha).
- División: $x^2-1=(x-3)(x+3)+8$, luego la asíntota oblicua es $y=x-3$.
