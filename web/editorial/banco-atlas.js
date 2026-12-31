// Coordenadas matemáticas en una malla de 12 por 8. Las figuras del margen
// aíslan una operación, sin volver a cargar el explorador del ejemplo central.
const azul = "#1E3A5F";
const cobre = "#A83B0B";
const tinta = "#596573";
const papel = "#FAF9F6";
function elemento(tipo, attrs) {
  const n = document.createElementNS("http://www.w3.org/2000/svg", tipo);
  for (const [key, value] of Object.entries(attrs)) n.setAttribute(key, value);
  return n;
}

function lienzo(alt) {
  const svg = elemento("svg", { viewBox: "0 0 310 220", role: "img", "aria-label": alt });
  const x = (a) => 155 + a * 24;
  const y = (b) => 110 - b * 24;
  const trazo = (puntos, color = azul, guia = false) => {
    const points = puntos.map(([a, b]) => `${x(a).toFixed(2)},${y(b).toFixed(2)}`).join(" ");
    svg.append(
      elemento("polyline", {
        points,
        fill: "none",
        stroke: color,
        "stroke-width": guia ? 1.5 : 3,
        "stroke-linejoin": "round",
        "stroke-dasharray": guia ? "6 4" : "none",
      }),
    );
  };
  const punto = (a, b, color = cobre, abierto = false) =>
    svg.append(
      elemento("circle", {
        cx: x(a),
        cy: y(b),
        r: 5,
        fill: abierto ? papel : color,
        stroke: color,
        "stroke-width": 2.5,
      }),
    );
  const rotulo = (a, b, s, color = tinta) => {
    const t = elemento("text", { x: x(a), y: y(b), fill: color, "font-size": 16, "text-anchor": "middle" });
    t.textContent = s;
    svg.append(t);
  };
  function ejes() {
    trazo(
      [
        [-6, 0],
        [6, 0],
      ],
      tinta,
      true,
    );
    trazo(
      [
        [0, -4],
        [0, 4],
      ],
      tinta,
      true,
    );
    rotulo(6, -0.75, "x");
    rotulo(-0.5, 4, "y");
  }
  function flecha(a, b, c, d, color = azul) {
    const t = Math.atan2(d - b, c - a);
    const ala = (signo) => [c - 0.5 * Math.cos(t + signo * 0.48), d - 0.5 * Math.sin(t + signo * 0.48)];
    trazo(
      [
        [a, b],
        [c, d],
      ],
      color,
    );
    trazo([ala(-1), [c, d], ala(1)], color);
  }
  const curva = (desde, hasta, fn, color) =>
    trazo(
      Array.from({ length: 181 }, (_, i) => fn(desde + ((hasta - desde) * i) / 180)),
      color,
    );
  const funcion = (a, b, f, c) => curva(a, b, (t) => [t, f(t)], c);
  return { svg, trazo, punto, rotulo, ejes, flecha, curva, funcion };
}

const figuras = {
  "ms-s1-correspondencia": [
    "Una vertical corta la circunferencia en dos puntos.",
    "Circunferencia $x^2+y^2=9$",
    "Dos salidas para $x=1$",
    (g) => {
      g.curva(0, 2 * Math.PI, (t) => [3 * Math.cos(t), 3 * Math.sin(t)]);
      g.trazo(
        [
          [1, -4],
          [1, 4],
        ],
        cobre,
      );
      for (const s of [-1, 1]) g.punto(1, s * Math.sqrt(8));
    },
  ],
  "ms-s1-dominio": [
    "Semirrecta desde dos con un hueco en cinco.",
    "$\\sqrt{x-2}/(x-5)$",
    "$x\\ge 2$, salvo $x=5$",
    (g) => {
      g.trazo(
        [
          [-5, 0],
          [5, 0],
        ],
        tinta,
        true,
      );
      g.flecha(-3, 0, 5, 0);
      g.trazo([[-3, 0.4], [-3, 2], [1.5, 2], [1.5, 0.4]], tinta, true);
      g.rotulo(-0.75, 2.7, "Raíz definida", azul);
      g.rotulo(1.5, -2.2, "División por cero", cobre);
      g.punto(-3, 0, azul);
      g.punto(1.5, 0, cobre, true);
      g.rotulo(-3, -1, "2", azul);
      g.rotulo(1.5, -1, "5", cobre);
    },
  ],
  "ms-s1-rango-acotado": [
    "El mínimo de la parábola está dentro del intervalo. El extremo derecho está excluido.",
    "$y=x^2/4,\\ -2\\le x<4$",
    "Rango $[0,4)$",
    (g) => {
      g.funcion(-2, 4, (x) => (x * x) / 4);
      g.punto(-2, 1, azul);
      g.punto(4, 4, cobre, true);
      g.trazo(
        [
          [-3, 0],
          [-3, 4],
        ],
        cobre,
      );
      g.punto(-3, 0);
      g.punto(-3, 4, cobre, true);
      g.rotulo(-4.5, 2, "rango", cobre);
    },
  ],
  "ms-s1-modelado": [
    "La tarifa permanece fija hasta dos unidades y luego aumenta con el consumo.",
    "Cargo fijo de 1 hasta $x=2$",
    "Después, $1+(x-2)$",
    (g) => {
      g.trazo([
        [0, 1],
        [2, 1],
      ]);
      g.trazo(
        [
          [2, 1],
          [5, 4],
        ],
        cobre,
      );
      g.punto(2, 1, azul);
      g.rotulo(2, -1, "2");
    },
  ],
  "ms-s2-graficas-tramos": [
    "A la izquierda de cero el tramo termina abierto. El segundo incluye cero.",
    "$x<0$: valor 1",
    "$x\\ge0$: valor 3",
    (g) => {
      g.trazo([
        [-5, 1],
        [0, 1],
      ]);
      g.trazo(
        [
          [0, 3],
          [5, 3],
        ],
        cobre,
      );
      g.punto(0, 1, azul, true);
      g.punto(0, 3);
      g.rotulo(0.75, 1, "1");
      g.rotulo(-0.75, 3, "3");
    },
  ],
  "ms-s2-transformaciones": [
    "El vértice de la parábola avanza dos unidades a la derecha.",
    "$y=x^2$",
    "$y=(x-2)^2$",
    (g) => {
      g.funcion(-2, 2, (x) => x * x);
      g.funcion(0, 4, (x) => (x - 2) ** 2, cobre);
      g.flecha(0, -1, 2, -1, cobre);
      g.rotulo(1, -2, "+2");
    },
  ],
  "ms-s2-algebra-composicion": [
    "Dos pasa primero por g y da tres. Al elevar tres al cuadrado se obtiene nueve.",
    "$g(2)=2+1=3$",
    "$f(g(2))=3^2=9$",
    (g) => {
      g.flecha(-4, 0, -1, 0);
      g.flecha(1, 0, 4, 0, cobre);
      for (const [a, s] of [
        [-5, "2"],
        [0, "3"],
        [5, "9"],
      ])
        g.rotulo(a, -0.25, s);
      g.rotulo(-2.5, 1, "g", azul);
      g.rotulo(2.5, 1, "f", cobre);
    },
  ],
  "ms-s3-inversas": [
    "La función y su inversa se reflejan en la diagonal y = x.",
    "$y=x^2$, con $x\\ge0$",
    "$y=\\sqrt{x}$",
    (g) => {
      g.trazo(
        [
          [-3, -3],
          [4, 4],
        ],
        tinta,
        true,
      );
      g.funcion(0, 2, (x) => x * x);
      g.curva(0, 2, (t) => [t * t, t], cobre);
      g.rotulo(-2, -3.5, "y = x");
    },
  ],
  "ms-s3-polinomiales": [
    "La curva toca el eje en menos dos y lo cruza en dos.",
    "$y=(x+2)^2(x-2)/8$",
    "Raíz doble en $-2$, simple en $2$",
    (g) => {
      g.funcion(-4, 3, (x) => ((x + 2) ** 2 * (x - 2)) / 8);
      g.punto(-2, 0);
      g.punto(2, 0);
      g.rotulo(-2, 0.7, "−2");
      g.rotulo(2, 0.7, "2");
    },
  ],
  "ms-s3-racionales-intro": [
    "Las dos ramas se acercan a los ejes sin tocarlos.",
    "$y=2/x$",
    "Asíntotas $x=0$ e $y=0$",
    (g) => {
      g.trazo(
        [
          [-6, 0],
          [6, 0],
        ],
        cobre,
        true,
      );
      g.trazo(
        [
          [0, -4],
          [0, 4],
        ],
        cobre,
        true,
      );
      g.funcion(-5, -0.5, (x) => 2 / x);
      g.funcion(0.5, 5, (x) => 2 / x);
    },
  ],
  "ms-s4-ah-oa-cruces": [
    "La curva cruza la asíntota horizontal en cero.",
    "$y=1+4x/(x^2+1)$",
    "Cruce con $y=1$ en $x=0$",
    (g) => {
      g.trazo(
        [
          [-6, 1],
          [6, 1],
        ],
        cobre,
        true,
      );
      g.funcion(-5.8, 5.8, (x) => 1 + (4 * x) / (x * x + 1));
      g.punto(0, 1);
    },
  ],
  "ms-s4-modelado-racional": [
    "Al repartir un coste fijo entre más unidades, el promedio se aproxima a uno.",
    "Coste medio $1+2/x$",
    "Límite $1$ al crecer $x$",
    (g) => {
      g.trazo(
        [
          [0, 1],
          [6, 1],
        ],
        cobre,
        true,
      );
      g.funcion(2 / 3, 6, (x) => 1 + 2 / x);
      g.rotulo(-1, 0.8, "1", cobre);
    },
  ],
  "alga-s1-posicion": [
    "El desplazamiento de A a B tiene seis unidades horizontales y tres verticales.",
    "$A=(-3,-1), B=(3,2)$",
    "$\\overrightarrow{AB}=(6,3)$",
    (g) => {
      g.trazo(
        [
          [-3, -1],
          [3, -1],
          [3, 2],
        ],
        azul,
        true,
      );
      g.trazo([[2.6, -1], [2.6, -0.6], [3, -0.6]], tinta);
      g.rotulo(0, -1.85, "Δx = 6");
      g.rotulo(4.45, 0.45, "Δy = 3");
      g.flecha(-3, -1, 3, 2, cobre);
      g.rotulo(-3.5, -1.5, "A");
      g.rotulo(3.5, 2.3, "B");
    },
  ],
  "alga-s1-operaciones": [
    "Se suma el segundo vector desde la punta del primero. La diagonal es la resultante.",
    "$u=(4,0), v=(2,3)$",
    "$u+v=(6,3)$",
    (g) => {
      g.flecha(-3, -2, 1, -2);
      g.flecha(1, -2, 3, 1);
      g.flecha(-3, -2, 3, 1, cobre);
      g.rotulo(-1, -3, "u", azul);
      g.rotulo(3, -1, "v", azul);
    },
  ],
  "alga-s1-norma-direccion": [
    "Un versor comparte dirección con el vector de longitud cinco.",
    "$v=(4,3),\\ \\|v\\|=5$",
    "$\\hat v=(4/5,3/5)$",
    (g) => {
      g.trazo(
        [
          [0, 0],
          [4, 0],
          [4, 3],
        ],
        tinta,
        true,
      );
      g.flecha(0, 0, 4, 3);
      g.flecha(0, 0, 0.8, 0.6, cobre);
      g.rotulo(1.5, 2.4, "5", azul);
      g.rotulo(2, -1, "4");
      g.rotulo(4.6, 1.4, "3");
    },
  ],
  "alga-s1-punto-ortogonal": [
    "Dos vectores forman un ángulo recto y su producto escalar es cero.",
    "$u=(4,2), v=(-1,2)$",
    "$u\\cdot v=-4+4=0$",
    (g) => {
      g.flecha(0, 0, 4, 2);
      g.flecha(0, 0, -1, 2);
      g.trazo(
        [
          [0.8, 0.4],
          [0.4, 1.2],
          [-0.4, 0.8],
        ],
        cobre,
      );
      g.rotulo(-2, 2, "v");
      g.rotulo(4, 2.7, "u");
    },
  ],
  "alga-s2-proyeccion": [
    "El pie de la perpendicular cae en tres sobre el eje horizontal.",
    "$u=(3,3)$",
    "$\\operatorname{proy}_{i}u=(3,0)$",
    (g) => {
      g.flecha(0, 0, 3, 3);
      g.flecha(0, 0, 3, 0, cobre);
      g.trazo(
        [
          [3, 3],
          [3, 0],
        ],
        tinta,
        true,
      );
      g.trazo(
        [
          [2.5, 0],
          [2.5, 0.5],
          [3, 0.5],
        ],
        cobre,
      );
    },
  ],
  "alga-s3-espacio-r3": [
    "El punto se proyecta sobre el plano base. La altura se mide en la dirección z.",
    "$P=(3,2,2)$",
    "Proyección en $xy$: $(3,2,0)$",
    (g) => {
      espacio(g);
      g.trazo(
        [
          [-1, -2],
          [2, -2],
          [3.6, -1],
          [0.6, -1],
          [-1, -2],
        ],
        azul,
        true,
      );
      g.trazo(
        [
          [3.6, -1],
          [3.6, 1],
        ],
        cobre,
      );
      g.punto(3.6, 1);
      g.rotulo(4.3, 1, "P");
    },
  ],
  "alga-s4-cosenos-directores": [
    "El coseno del ángulo con el eje x es la razón entre componente y longitud.",
    "$v=(4,3,0)$",
    "$\\cos\\alpha=4/5$",
    (g) => {
      g.flecha(0, 0, 4, 3);
      g.flecha(0, 0, 4, 0, cobre);
      g.curva(0, Math.atan2(3, 4), (t) => [1.4 * Math.cos(t), 1.4 * Math.sin(t)], cobre);
      g.rotulo(2, 0.45, "α", cobre);
    },
  ],
  "alga-s4-vectorial-mixto": [
    "El producto vectorial es perpendicular a la base. El producto mixto mide volumen orientado.",
    "Base de área $\\|u\\times v\\|$",
    "Volumen $|(u\\times v)\\cdot w|$",
    (g) => {
      const base = [
        [-3, -2],
        [1, -2],
        [3, -1],
        [-1, -1],
        [-3, -2],
      ];
      g.trazo(base);
      g.trazo(
        base.map(([a, b]) => [a, b + 3]),
        azul,
        true,
      );
      for (const [a, b] of base.slice(1))
        g.trazo(
          [
            [a, b],
            [a, b + 3],
          ],
          tinta,
          true,
        );
      g.flecha(-3, -2, -3, 1, cobre);
      g.rotulo(-3.7, 0, "w", cobre);
      g.rotulo(-1, -3, "u");
      g.rotulo(-2, 0, "v");
    },
  ],
  "alga-vectores": [
    "La altura perpendicular puede ser menor que la arista oblicua.",
    "Base $B$ y arista $w$",
    "Volumen $B\\,h$",
    (g) => {
      g.trazo([
        [-4, -2],
        [2, -2],
        [4, -1],
        [-2, -1],
        [-4, -2],
      ]);
      g.flecha(-4, -2, -2, 2);
      g.trazo(
        [
          [-2, 2],
          [-2, -2],
        ],
        cobre,
        true,
      );
      g.trazo(
        [
          [-2, -1.5],
          [-1.5, -1.5],
          [-1.5, -2],
        ],
        cobre,
      );
      g.rotulo(-1.4, 0.3, "h", cobre);
      g.rotulo(-4, 0, "w");
      g.rotulo(1, -1.75, "B");
    },
  ],
  "alga-rectas": [
    "Dos rectas de igual dirección con desplazamiento vertical no se cortan.",
    "Dirección común $(2,1,0)$",
    "Paralelas distintas",
    (g) => {
      g.trazo([
        [-5, -1],
        [5, 4],
      ]);
      g.trazo(
        [
          [-5, -4],
          [5, 1],
        ],
        cobre,
      );
      g.rotulo(-4, 0.5, "r", azul);
      g.rotulo(4, -0.6, "s", cobre);
    },
  ],
  "alga-elipse": [
    "El semieje horizontal mide cuatro y el vertical dos.",
    "$x^2/16+y^2/4=1$",
    "$a=4,\\ b=2$",
    (g) => {
      g.curva(0, 2 * Math.PI, (t) => [4 * Math.cos(t), 2 * Math.sin(t)]);
      g.trazo(
        [
          [0, 2],
          [0, 0],
          [4, 0],
        ],
        cobre,
      );
      g.rotulo(2, -0.8, "4", cobre);
      g.rotulo(0.7, 0.85, "2", cobre);
    },
  ],
  "alga-polares": [
    "Rosa de tres pétalos que pasa por el polo cuando el seno se anula.",
    "$r=4\\sin(3\\theta)$",
    "Polo en $\\theta=k\\pi/3$",
    (g) => {
      g.curva(0, Math.PI, (t) => [4 * Math.sin(3 * t) * Math.cos(t), 4 * Math.sin(3 * t) * Math.sin(t)]);
      g.punto(0, 0);
    },
  ],
};

function espacio(g) {
  g.flecha(-1, -2, 4, -2, tinta);
  g.flecha(-1, -2, 3, 0.5, tinta);
  g.flecha(-1, -2, -1, 3, tinta);
  g.rotulo(4.6, -2.2, "x");
  g.rotulo(2.9, 1, "y");
  g.rotulo(-1, 3.5, "z");
}

const secuencias = {
  "ms-s1-rango-acotado": ["rango-acotado", "$y=x^2/4,\\ -2\\le x<4$", "Rango $[0,4)$"],
  "ms-s2-graficas-tramos": ["tramos", "$x<0$: valor 1", "$x\\ge 0$: valor 3"],
  "ms-s2-transformaciones": ["transformaciones", "$y=x^2$", "$y=(x-2)^2$"],
  "ms-s3-inversas": ["inversa-u1", "$y=x^2$, con $x\\ge 0$", "$y=\\sqrt{x}$"],
  "ms-s3-polinomiales": ["polinomiales", "$y=(x+2)^2(x-2)/8$", "Raíz doble en $-2$, simple en $2$"],
  "ms-s3-racionales-intro": ["racionales-intro", "$y=2/x$", "Asíntotas $x=0$ e $y=0$"],
  "ms-s4-ah-oa-cruces": ["ah-oa-cruces", "$y=1+4x/(x^2+1)$", "Cruce con $y=1$ en $x=0$"],
  "ms-s4-modelado-racional": ["modelado-racional", "Coste medio $1+2/x$", "Límite $1$ al crecer $x$"],
  "ms-s5-exponenciales": ["exponencial", "Base dos. La potencia pasa por (2, 4).", "Su inversa pasa por (4, 2)."],
  "ms-s6-circulo": ["circulo", "El radio gira 30°.", "El seno conserva la altura de 1/2."],
  "ms-s7-inversas-trig": ["ramas", "30° y 150° tienen el mismo seno.", "Solo 30° está en la rama principal."],
  "ms-s9-matrices": ["filas", "La segunda fila duplica la primera.", "Tras restar queda un solo pivote."],
  "ms-s10-inversa": ["inversa", "La identidad sustituye a la matriz inicial.", "A la derecha aparece la inversa."],
  "ms-s11-sistemas": ["sistemas", "Las rectas se cortan en (4, 2).", "La suma es seis y la diferencia es dos."],
  "ms-s13-limites": ["limites", "La recta tiene un hueco en (2, 4).", "Los dos lados se acercan a cuatro."],
  "ms-s14-racionalizacion": ["conjugada", "La franja mide $d=a-b$.", "El área restante es $(a-b)(a+b)$."],
  "cpt2-u1-introduccion-expositivo": [
    "introduccion",
    "El marco sitúa el tema.",
    "El anticipo guía la lectura.",
  ],
  "cpt2-u1-parrafos-desarrollo-1": [
    "desarrollo",
    "La definición fija un rasgo.",
    "El ejemplo lo hace observable.",
  ],
  "cpt2-u1-parrafos-desarrollo-2": ["contraste", "Compara bajo el mismo criterio.", "Explica la diferencia."],
  "cpt2-u1-conclusion-sintesis": ["cierre", "Recupera lo desarrollado.", "Cierra sin abrir otro tema."],
  "cpt2-u1-ideas-estructura": [
    "jerarquia",
    "El subtema acota el tema.",
    "El apoyo depende de la idea central.",
  ],
  "mn-u1-ciclo-bpm": ["ciclo", "Mide antes de cambiar.", "Contrasta después con la misma métrica."],
  "mn-u1-arquitectura-empresarial-bpm": ["arquitectura", "Del mapa al proceso.", "Del proceso a la tarea."],
  "mn-u1-madurez-organizacion-bpm": [
    "madurez",
    "Un proceso puede ser repetible.",
    "Mejorarlo exige evidencia del efecto.",
  ],
  "mn-u2-compuertas": ["compuertas", "La decisión deja pasar una rama.", "La unión exclusiva admite esa única llegada."],
  "gia-u1-contenidos-multimedia": ["multimedia", "Alinea vista y oído sin relleno.", "Exige práctica con pista."],
  "gia-u1-curacion-reelaboracion": ["curacion", "Filtra con criterio explícito.", "Añade síntesis y cita la fuente."],
  "gia-u1-muro": ["muro", "Separa síntoma y posible causa.", "Repite la misma tarea para comprobar el cambio."],
  "gia-u1-creditos": ["creditos", "Consulta la licencia en la ficha original.", "Menciona las transformaciones."],
  "mn-u2-introduccion-modelamiento": [
    "modelo",
    "Un evento indica un estado.",
    "La tarea transforma la entrada.",
  ],
};

export function ancla(topic) {
  const recuerdo = topic.practice?.recall?.[0];
  const pregunta = recuerdo?.question || "¿Qué regla se usa aquí?";
  const regla = recuerdo?.rule || topic.keyFact || topic.theory.steps[0].title;
  const secuencia = secuencias[topic.id];
  if (secuencia) {
    const [archivo, uno, dos] = secuencia;
    return { archivo, alt: `${uno} ${dos}`, claves: [uno, dos], pregunta, regla };
  }
  const ficha = figuras[topic.id];
  if (!ficha) {
    const pasos = topic.theory.steps;
    const g = lienzo("Secuencia de lectura desde el primer apartado hasta el último.");
    g.flecha(-5, 0, 5, 0);
    pasos.forEach((_, i) => {
      g.punto(-5 + (i * 9) / Math.max(pasos.length - 1, 1), 0, i ? cobre : azul);
    });
    return { dibujo: g.svg, claves: [pasos[0].title, pasos.at(-1).title], pregunta, regla };
  }
  const [alt, uno, dos, trazar] = ficha;
  const g = lienzo(alt);
  if (
    (topic.id.startsWith("ms-") && !["ms-s1-dominio", "ms-s2-algebra-composicion"].includes(topic.id)) ||
    ["alga-s1-posicion", "alga-elipse", "alga-polares"].includes(topic.id)
  )
    g.ejes();
  trazar(g);
  return { dibujo: g.svg, claves: [uno, dos], pregunta, regla };
}
