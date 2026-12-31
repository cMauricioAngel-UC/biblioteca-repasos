// Motor declarativo de dibujos nacidos de conceptos para Excalidraw v2.
// Sin catálogos rígidos por libro: cualquier receta puede componer trazos orgánicos,
// figuras, conectores, personas expresivas (estilo Rothstein/Lill/Caviglioli) y
// símbolos reutilizables (estilo Zsolt LEGO / Idea Shapers / Visual Frameworks).
import { createHash } from "node:crypto";
import { cadena, campos, lista, medir } from "./lienzo.mjs";
import { pintarSvgComoExcalidraw } from "./svg-a-excalidraw.mjs";

const TINTAS = {
  tinta: "#14283a",
  azul: "#1e5273",
  rojo: "#9b1c1c",
  coral: "#9b1c1c",
  verde: "#0f5c4d",
  ambar: "#7c4a03",
  ocre: "#7c4a03",
  lila: "#5b3275",
  morado: "#5b3275",
  gris: "#475569",
  blanco: "#ffffff",
};

const FONDOS = {
  amarillo: "#ffec99",
  intuicion: "#ffec99",
  celeste: "#a5d8ff",
  formula: "#a5d8ff",
  menta: "#b2f2bb",
  verificacion: "#b2f2bb",
  cian: "#ccefef",
  concepto: "#ccefef",
  rosa: "#ffc9c9",
  alerta: "#ffc9c9",
  lavanda: "#eebefa",
  sintesis: "#eebefa",
  papel: "#faf7f2",
  blanco: "#ffffff",
  crema: "#fff6f0",
  oscuro: "#14283a",
  slate: "#3e5469",
  medio: "#7c8a96",
  transparente: "transparent",
};

const ESTILOS_LINEA = {
  solido: "solid",
  guion: "dashed",
  punteado: "dotted",
};

const RELLENOS = {
  hachure: "hachure",
  trama: "hachure",
  cruzado: "cross-hatch",
  "cross-hatch": "cross-hatch",
  solido: "solid",
  solid: "solid",
};

function semilla(clave) {
  return parseInt(createHash("sha1").update(clave).digest("hex").slice(0, 8), 16);
}

function resolverTinta(valor, acento, predeterminado = TINTAS.tinta) {
  if (!valor) return predeterminado;
  if (valor === "acento") return acento;
  if (Object.hasOwn(TINTAS, valor)) return TINTAS[valor];
  if (/^#[0-9a-fA-F]{6}$/.test(valor)) return valor;
  throw Error("Color de tinta desconocido en boceto: " + valor);
}

function resolverFondo(valor, acento) {
  if (!valor) return "transparent";
  if (valor === "acento") return acento;
  if (Object.hasOwn(FONDOS, valor)) return FONDOS[valor];
  if (Object.hasOwn(TINTAS, valor)) return TINTAS[valor];
  if (/^#[0-9a-fA-F]{6}$/.test(valor)) return valor;
  throw Error("Color de fondo desconocido en boceto: " + valor);
}

function esOscuro(hex) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return false;
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((c) => {
      const x = parseInt(c, 16) / 255;
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.22;
}

function num(v, nombre, min = -20, max = 120) {
  if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max)
    throw Error(`${nombre}: se espera un número entre ${min} y ${max}.`);
  return v;
}

// Interpola una curva orgánica Catmull-Rom con micro-variación determinista de mano alzada.
export function suavizarTrazo(puntos, id, { pasos = 8, temblor = 1.15, cerrado = false } = {}) {
  if (puntos.length < 2) return puntos;
  const base = cerrado ? [...puntos, puntos[0]] : puntos;
  const n = base.length;
  const fase = (semilla(id) % 360) * (Math.PI / 180);
  const out = [];
  if (n === 2) {
    const [x0, y0] = base[0],
      [x1, y1] = base[1];
    const largo = Math.hypot(x1 - x0, y1 - y0) || 1;
    const nx = -(y1 - y0) / largo,
      ny = (x1 - x0) / largo;
    const total = Math.max(8, Math.min(36, Math.round(largo / 14)));
    for (let i = 0; i <= total; i++) {
      const t = i / total;
      const env = Math.sin(t * Math.PI);
      const w = (Math.sin(t * 2.7 * Math.PI + fase) * 0.75 + Math.sin(t * 6.3 * Math.PI + fase) * 0.35) * temblor * env;
      out.push([x0 + (x1 - x0) * t + nx * w, y0 + (y1 - y0) * t + ny * w]);
    }
    return out;
  }
  const at = (k) => base[Math.max(0, Math.min(n - 1, k))];
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1),
      p1 = at(i),
      p2 = at(i + 1),
      p3 = at(i + 2);
    for (let s = 0; s < pasos; s++) {
      const t = s / pasos;
      const t2 = t * t,
        t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      const u = (i + t) / (n - 1);
      const env = cerrado ? 1 : Math.sin(u * Math.PI);
      const ox = Math.sin(u * 5.2 * Math.PI + fase) * temblor * env;
      const oy = Math.cos(u * 4.4 * Math.PI + fase * 1.3) * temblor * env;
      out.push([x + ox, y + oy]);
    }
  }
  out.push(base[n - 1]);
  return out;
}

// Genera puntos de un arco u óvalo a mano alzada (abierto o con pequeño cierre natural).
export function arcoLibre(cx, cy, rx, ry, a0, a1, id, pasos = 22, temblor = 1.2) {
  const fase = (semilla(id) % 360) * (Math.PI / 180);
  return Array.from({ length: pasos + 1 }, (_, i) => {
    const t = i / pasos;
    const a = a0 + (a1 - a0) * t;
    const w = (Math.sin(t * 3.5 * Math.PI + fase) * 0.65 + Math.cos(t * 7.1 * Math.PI + fase) * 0.35) * temblor;
    return [cx + (rx + w) * Math.cos(a), cy + (ry + w * 0.85) * Math.sin(a)];
  });
}

function dibujarPersona(l, prefijo, x, y, r, color, opts) {
  const modo = opts.modo ?? "busto";
  const exp = opts.expresion ?? "calma";
  const gesto = opts.gesto ?? "mirar";
  const mirar = opts.mirar ?? "frente";
  const dx = mirar === "der" ? r * 0.16 : mirar === "izq" ? -r * 0.16 : 0;
  const sw = 1.65;
  const headY = modo === "cara" ? y : modo === "busto" ? y - r * 0.55 : y - r * 1.15;

  // Cabeza orgánica a mano (inspirada en Ingrid Lill & Lisa Rothstein: misma base simple)
  l.curva(
    prefijo + "-cab",
    arcoLibre(x, headY, r * 0.92, r * 1.02, -0.15, Math.PI * 2 + 0.08, prefijo + "-cab", 26, r * 0.045),
    color,
    sw,
    "freedraw",
  );

  // Ojos (dos trazos cortos)
  const ojoY = headY - r * 0.14;
  for (const [k, sx] of [-0.32, 0.32].entries()) {
    const ox = x + sx * r + dx;
    if (exp === "aha" || exp === "alerta") {
      l.curva(
        prefijo + "-ojo-" + k,
        arcoLibre(ox, ojoY, r * 0.14, r * 0.16, 0, Math.PI * 2, prefijo + "-o" + k, 12, r * 0.02),
        color,
        sw * 0.85,
        "freedraw",
      );
    } else {
      l.curva(
        prefijo + "-ojo-" + k,
        suavizarTrazo(
          [
            [ox, ojoY - r * 0.09],
            [ox + r * 0.02, ojoY + r * 0.09],
          ],
          prefijo + "-o" + k,
          { temblor: r * 0.015 },
        ),
        color,
        sw * 1.05,
        "freedraw",
      );
    }
  }

  // Nariz sencilla en "L" suave
  l.curva(
    prefijo + "-nariz",
    suavizarTrazo(
      [
        [x + dx * 0.8, headY - r * 0.02],
        [x + dx * 0.8 - r * 0.06, headY + r * 0.16],
        [x + dx * 0.8 + r * 0.1, headY + r * 0.18],
      ],
      prefijo + "-n",
      { pasos: 5, temblor: r * 0.015 },
    ),
    color,
    sw * 0.8,
    "freedraw",
  );

  // Cejas (la magia de 2 líneas de Lisa Rothstein)
  const cejaY = ojoY - r * 0.25;
  if (exp === "duda") {
    l.curva(prefijo + "-c0", suavizarTrazo([[x - r * 0.48 + dx, cejaY + r * 0.05], [x - r * 0.16 + dx, cejaY - r * 0.02]], prefijo + "-c0", { temblor: 0.4 }), color, sw * 0.85, "freedraw");
    l.curva(prefijo + "-c1", suavizarTrazo([[x + r * 0.15 + dx, cejaY - r * 0.06], [x + r * 0.48 + dx, cejaY - r * 0.16]], prefijo + "-c1", { temblor: 0.4 }), color, sw * 0.85, "freedraw");
  } else if (exp === "tension" || exp === "enfoque") {
    l.curva(prefijo + "-c0", suavizarTrazo([[x - r * 0.48 + dx, cejaY - r * 0.08], [x - r * 0.14 + dx, cejaY + r * 0.09]], prefijo + "-c0", { temblor: 0.4 }), color, sw * 0.9, "freedraw");
    l.curva(prefijo + "-c1", suavizarTrazo([[x + r * 0.14 + dx, cejaY + r * 0.09], [x + r * 0.48 + dx, cejaY - r * 0.08]], prefijo + "-c1", { temblor: 0.4 }), color, sw * 0.9, "freedraw");
  } else if (exp === "alerta" || exp === "aha") {
    l.curva(prefijo + "-c0", suavizarTrazo([[x - r * 0.48 + dx, cejaY], [x - r * 0.32 + dx, cejaY - r * 0.14], [x - r * 0.14 + dx, cejaY - r * 0.02]], prefijo + "-c0", { temblor: 0.4 }), color, sw * 0.85, "freedraw");
    l.curva(prefijo + "-c1", suavizarTrazo([[x + r * 0.14 + dx, cejaY - r * 0.02], [x + r * 0.32 + dx, cejaY - r * 0.14], [x + r * 0.48 + dx, cejaY]], prefijo + "-c1", { temblor: 0.4 }), color, sw * 0.85, "freedraw");
    // Chispas de idea arriba de la cabeza en "aha"
    if (exp === "aha") {
      for (const [k, ang] of [-2.2, -1.57, -0.94].entries()) {
        l.curva(
          prefijo + "-rayo-" + k,
          suavizarTrazo(
            [
              [x + Math.cos(ang) * r * 1.25, headY + Math.sin(ang) * r * 1.25],
              [x + Math.cos(ang) * r * 1.68, headY + Math.sin(ang) * r * 1.68],
            ],
            prefijo + "-r" + k,
            { temblor: 0.4 },
          ),
          color,
          sw * 0.85,
          "freedraw",
        );
      }
    }
  }

  // Boca
  const bocaY = headY + r * 0.46;
  const bocaPts =
    exp === "feliz" || exp === "calma" || exp === "aha"
      ? [
          [x - r * 0.34 + dx * 0.5, bocaY - r * 0.06],
          [x + dx * 0.5, bocaY + r * 0.16],
          [x + r * 0.34 + dx * 0.5, bocaY - r * 0.06],
        ]
      : exp === "duda"
        ? [
            [x - r * 0.28 + dx * 0.5, bocaY + r * 0.04],
            [x + dx * 0.5, bocaY - r * 0.04],
            [x + r * 0.28 + dx * 0.5, bocaY + r * 0.06],
          ]
        : exp === "alerta"
          ? arcoLibre(x + dx * 0.5, bocaY + r * 0.02, r * 0.16, r * 0.16, 0, Math.PI * 2, prefijo + "-bo", 12, 0.3)
          : [
              [x - r * 0.32 + dx * 0.5, bocaY + r * 0.12],
              [x + dx * 0.5, bocaY - r * 0.08],
              [x + r * 0.32 + dx * 0.5, bocaY + r * 0.12],
            ];
  l.curva(
    prefijo + "-boca",
    exp === "alerta" ? bocaPts : suavizarTrazo(bocaPts, prefijo + "-boca", { pasos: 6, temblor: r * 0.02 }),
    color,
    sw * 0.9,
    "freedraw",
  );

  if (modo === "cara") return;

  // Busto o cuerpo estilo Keyhole Ken / Star Person (Rothstein & Caviglioli)
  const cuelloY = headY + r * 1.05;
  const baseY = modo === "busto" ? cuelloY + r * 1.25 : cuelloY + r * 1.65;
  l.curva(
    prefijo + "-torso",
    suavizarTrazo(
      [
        [x - r * 0.78, baseY],
        [x - r * 0.65, cuelloY + r * 0.2],
        [x, cuelloY],
        [x + r * 0.65, cuelloY + r * 0.2],
        [x + r * 0.78, baseY],
      ],
      prefijo + "-torso",
      { pasos: 6, temblor: r * 0.04 },
    ),
    color,
    sw,
    "freedraw",
  );

  // Brazos según gesto
  if (gesto === "senalar") {
    const dir = mirar === "izq" ? -1 : 1;
    l.curva(
      prefijo + "-brazo",
      suavizarTrazo(
        [
          [x + dir * r * 0.62, cuelloY + r * 0.42],
          [x + dir * r * 1.35, cuelloY + r * 0.22],
          [x + dir * r * 1.95, cuelloY - r * 0.08],
        ],
        prefijo + "-br",
        { pasos: 5, temblor: r * 0.03 },
      ),
      color,
      sw,
      "freedraw",
    );
  } else if (gesto === "equilibrio" || gesto === "comparar") {
    for (const [k, dir] of [-1, 1].entries()) {
      l.curva(
        prefijo + "-br-" + k,
        suavizarTrazo(
          [
            [x + dir * r * 0.62, cuelloY + r * 0.45],
            [x + dir * r * 1.25, cuelloY + r * 0.32],
            [x + dir * r * 1.72, cuelloY + r * (k === 0 ? 0.12 : 0.42)],
          ],
          prefijo + "-eq-" + k,
          { pasos: 5, temblor: r * 0.03 },
        ),
        color,
        sw,
        "freedraw",
      );
    }
  } else if (gesto === "crear" || gesto === "saltar") {
    for (const [k, dir] of [-1, 1].entries()) {
      l.curva(
        prefijo + "-up-" + k,
        suavizarTrazo(
          [
            [x + dir * r * 0.62, cuelloY + r * 0.42],
            [x + dir * r * 1.15, cuelloY - r * 0.15],
            [x + dir * r * 1.48, cuelloY - r * 0.65],
          ],
          prefijo + "-up-" + k,
          { pasos: 5, temblor: r * 0.03 },
        ),
        color,
        sw,
        "freedraw",
      );
    }
  }

  if (modo === "cuerpo") {
    const pasoPierna = gesto === "saltar" ? 0.95 : 0.55;
    l.curva(
      prefijo + "-p0",
      suavizarTrazo(
        [
          [x - r * 0.28, baseY],
          [x - r * (0.38 + pasoPierna * 0.35), baseY + r * 0.72],
          [x - r * (0.45 + pasoPierna * 0.65), baseY + r * 1.32],
        ],
        prefijo + "-p0",
        { pasos: 5, temblor: r * 0.03 },
      ),
      color,
      sw,
      "freedraw",
    );
    l.curva(
      prefijo + "-p1",
      suavizarTrazo(
        [
          [x + r * 0.28, baseY],
          [x + r * (0.38 + pasoPierna * 0.35), baseY + r * 0.72],
          [x + r * (0.45 + pasoPierna * 0.65), baseY + r * 1.32],
        ],
        prefijo + "-p1",
        { pasos: 5, temblor: r * 0.03 },
      ),
      color,
      sw,
      "freedraw",
    );
  }
}

function dibujarSimbolo(l, prefijo, nombre, x, y, r, color, fondo) {
  const sw = 1.75;
  if (nombre === "ojo") {
    l.curva(
      prefijo + "-sup",
      suavizarTrazo(
        [
          [x - r * 1.25, y],
          [x - r * 0.45, y - r * 0.62],
          [x + r * 0.45, y - r * 0.62],
          [x + r * 1.25, y],
        ],
        prefijo + "-sup",
        { pasos: 6, temblor: r * 0.03 },
      ),
      color,
      sw,
      "freedraw",
    );
    l.curva(
      prefijo + "-inf",
      suavizarTrazo(
        [
          [x - r * 1.25, y],
          [x - r * 0.45, y + r * 0.62],
          [x + r * 0.45, y + r * 0.62],
          [x + r * 1.25, y],
        ],
        prefijo + "-inf",
        { pasos: 6, temblor: r * 0.03 },
      ),
      color,
      sw,
      "freedraw",
    );
    l.agregar(prefijo + "-iris", "ellipse", x - r * 0.38, y - r * 0.38, r * 0.76, r * 0.76, {
      strokeColor: color,
      backgroundColor: fondo !== "transparent" ? fondo : color,
      fillStyle: fondo !== "transparent" ? "hachure" : "solid",
      strokeWidth: sw,
      roughness: 2,
    });
    return;
  }
  if (nombre === "bombilla") {
    l.curva(
      prefijo + "-bulbo",
      arcoLibre(x, y - r * 0.18, r * 0.68, r * 0.68, Math.PI * 0.72, Math.PI * 2.28, prefijo + "-b", 20, r * 0.03),
      color,
      sw,
      "freedraw",
    );
    l.curva(
      prefijo + "-cuello",
      suavizarTrazo(
        [
          [x - r * 0.42, y + r * 0.34],
          [x - r * 0.28, y + r * 0.75],
          [x + r * 0.28, y + r * 0.75],
          [x + r * 0.42, y + r * 0.34],
        ],
        prefijo + "-c",
        { pasos: 4, temblor: r * 0.02 },
      ),
      color,
      sw,
      "freedraw",
    );
    l.curva(prefijo + "-base", suavizarTrazo([[x - r * 0.24, y + r * 0.96], [x + r * 0.24, y + r * 0.96]], prefijo + "-bs", { temblor: 0.4 }), color, sw, "freedraw");
    for (const [k, ang] of [-2.4, -1.57, -0.74, -0.1, -3.04].entries()) {
      l.curva(
        prefijo + "-luz-" + k,
        suavizarTrazo(
          [
            [x + Math.cos(ang) * r * 0.94, y - r * 0.18 + Math.sin(ang) * r * 0.94],
            [x + Math.cos(ang) * r * 1.28, y - r * 0.18 + Math.sin(ang) * r * 1.28],
          ],
          prefijo + "-l" + k,
          { temblor: 0.3 },
        ),
        color,
        sw * 0.8,
        "freedraw",
      );
    }
    return;
  }
  if (nombre === "balanza") {
    l.curva(prefijo + "-pie", suavizarTrazo([[x - r * 0.45, y + r * 0.85], [x, y + r * 0.15], [x + r * 0.45, y + r * 0.85], [x - r * 0.45, y + r * 0.85]], prefijo + "-pie", { pasos: 4, temblor: r * 0.02 }), color, sw, "freedraw");
    l.curva(prefijo + "-barra", suavizarTrazo([[x - r * 1.25, y + r * 0.15], [x + r * 1.25, y + r * 0.15]], prefijo + "-bar", { temblor: r * 0.02 }), color, sw * 1.1, "freedraw");
    return;
  }
  if (nombre === "estrella") {
    const pts = [];
    for (let i = 0; i <= 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? r * 0.95 : r * 0.42;
      pts.push([x + Math.cos(ang) * rad, y + Math.sin(ang) * rad]);
    }
    l.curva(prefijo + "-est", suavizarTrazo(pts, prefijo + "-est", { pasos: 3, temblor: r * 0.02 }), color, sw, "freedraw");
    return;
  }
  if (nombre === "espiral") {
    const pts = Array.from({ length: 42 }, (_, i) => {
      const t = i / 41;
      const ang = t * Math.PI * 5.2;
      const rad = r * (0.08 + 0.92 * t);
      return [x + Math.cos(ang) * rad, y + Math.sin(ang) * rad];
    });
    l.curva(prefijo + "-esp", pts, color, sw, "freedraw");
    return;
  }
  if (nombre === "lupa") {
    l.curva(prefijo + "-aro", arcoLibre(x - r * 0.18, y - r * 0.18, r * 0.62, r * 0.62, 0, Math.PI * 2 + 0.1, prefijo + "-aro", 22, r * 0.03), color, sw, "freedraw");
    l.curva(prefijo + "-mango", suavizarTrazo([[x + r * 0.28, y + r * 0.28], [x + r * 1.05, y + r * 1.05]], prefijo + "-mg", { temblor: r * 0.03 }), color, sw * 1.35, "freedraw");
    return;
  }
  if (nombre === "puente") {
    l.curva(prefijo + "-arco", suavizarTrazo([[x - r * 1.3, y + r * 0.45], [x - r * 0.55, y - r * 0.35], [x + r * 0.55, y - r * 0.35], [x + r * 1.3, y + r * 0.45]], prefijo + "-arc", { pasos: 6, temblor: r * 0.03 }), color, sw * 1.1, "freedraw");
    l.curva(prefijo + "-calz", suavizarTrazo([[x - r * 1.4, y - r * 0.35], [x + r * 1.4, y - r * 0.35]], prefijo + "-cz", { temblor: r * 0.02 }), color, sw, "freedraw");
    for (const [k, px] of [-0.7, 0, 0.7].entries()) {
      l.curva(prefijo + "-pil-" + k, suavizarTrazo([[x + px * r, y - r * 0.35], [x + px * r, y + r * 0.45]], prefijo + "-pl" + k, { temblor: 0.4 }), color, sw * 0.85, "freedraw");
    }
    return;
  }
  if (nombre === "libro") {
    l.curva(prefijo + "-izq", suavizarTrazo([[x, y - r * 0.55], [x - r * 0.6, y - r * 0.75], [x - r * 1.15, y - r * 0.5], [x - r * 1.15, y + r * 0.65], [x - r * 0.55, y + r * 0.45], [x, y + r * 0.65]], prefijo + "-li", { pasos: 4, temblor: r * 0.02 }), color, sw, "freedraw");
    l.curva(prefijo + "-der", suavizarTrazo([[x, y - r * 0.55], [x + r * 0.6, y - r * 0.75], [x + r * 1.15, y - r * 0.5], [x + r * 1.15, y + r * 0.65], [x + r * 0.55, y + r * 0.45], [x, y + r * 0.65]], prefijo + "-ld", { pasos: 4, temblor: r * 0.02 }), color, sw, "freedraw");
    l.curva(prefijo + "-lomo", suavizarTrazo([[x, y - r * 0.55], [x, y + r * 0.65]], prefijo + "-lm", { temblor: 0.4 }), color, sw * 1.2, "freedraw");
    return;
  }
  if (nombre === "onda") {
    const pts = Array.from({ length: 28 }, (_, i) => {
      const t = i / 27;
      return [x - r * 1.3 + t * r * 2.6, y + Math.sin(t * Math.PI * 4) * r * 0.45];
    });
    l.curva(prefijo + "-on", pts, color, sw, "freedraw");
    return;
  }
  if (nombre === "bucle") {
    const pts = arcoLibre(x, y, r * 0.78, r * 0.78, -Math.PI * 0.85, Math.PI * 0.82, prefijo + "-bu", 24, r * 0.03);
    l.curva(prefijo + "-bu", pts, color, sw, "freedraw");
    const fin = pts.at(-1);
    l.curva(prefijo + "-punta", suavizarTrazo([[fin[0] - r * 0.25, fin[1] - r * 0.15], fin, [fin[0] - r * 0.05, fin[1] - r * 0.34]], prefijo + "-pt", { pasos: 3, temblor: 0.3 }), color, sw, "freedraw");
    return;
  }
  if (nombre === "prisma") {
    l.curva(prefijo + "-tri", suavizarTrazo([[x, y - r * 0.85], [x + r * 0.92, y + r * 0.75], [x - r * 0.92, y + r * 0.75], [x, y - r * 0.85]], prefijo + "-tr", { pasos: 4, temblor: r * 0.02 }), color, sw, "freedraw");
    return;
  }
  throw Error("Símbolo desconocido en boceto: " + nombre);
}

// Renderiza un boceto declarativo completo (o una ilustración SVG de código) dentro de (cx, cy, w, h).
// No dibuja ningún marco ni tarjeta envolvente: el dibujo respira directo sobre el papel.
export function dibujarBoceto(l, idBase, boceto, cx, cy, w, h, acento) {
  campos(boceto, ["titulo", "subtitulo", "elementos", "ilustracion", "enlace"], "boceto");
  let yTop = cy - h / 2;
  let altoDibujo = h;
  if (boceto.titulo) {
    const tit = cadena(boceto.titulo, "boceto.titulo", 44);
    const med = medir(tit, l.display.fontFamily, 1) || 1;
    const tamTit = Math.max(24, Math.min(40, Math.floor((w - 24) / med)));
    l.texto(idBase + "-tit", tit, cx, yTop + 26, { voz: l.display, tam: tamTit, color: acento, max: w - 16 });
    yTop += 58;
    altoDibujo -= 58;
  }
  if (boceto.subtitulo) {
    const sub = cadena(boceto.subtitulo, "boceto.subtitulo", 84, 2);
    const nLin = sub.split("\n").length;
    l.texto(idBase + "-sub", sub, cx, yTop + 16 * nLin, { tam: 21, max: w - 20 });
    yTop += 34 * nLin + 10;
    altoDibujo -= 34 * nLin + 10;
  }
  if (boceto.ilustracion) {
    if (boceto.elementos) throw Error("Usa 'ilustracion' o 'elementos' en el mismo boceto, no ambos.");
    pintarSvgComoExcalidraw(
      l,
      idBase,
      boceto.ilustracion,
      cx,
      yTop + altoDibujo / 2,
      w - 24,
      Math.max(160, altoDibujo - 16),
    );
    return;
  }
  const elems = lista(boceto.elementos, "boceto.elementos", 1, 64);
  const padX = w * 0.03;
  const padY = Math.max(10, altoDibujo * 0.04);
  const bx = cx - w / 2 + padX;
  const by = yTop + padY;
  const bw = w - 2 * padX;
  const bh = Math.max(120, altoDibujo - 2 * padY);
  const px = (nx) => bx + (num(nx, "x") / 100) * bw;
  const py = (ny) => by + (num(ny, "y") / 100) * bh;
  const sx = (nw) => (num(nw, "w", 0.5, 100) / 100) * bw;
  const sy = (nh) => (num(nh, "h", 0.5, 100) / 100) * bh;
  const escalaBase = Math.min(bw, bh);

  elems.forEach((el, k) => {
    const eid = `${idBase}-e${k}`;
    const tipo = el?.tipo;
    if (tipo === "trazo") {
      campos(el, ["tipo", "puntos", "color", "grosor", "suave", "cerrado", "temblor"], "trazo");
      const pts = lista(el.puntos, "trazo.puntos", 2, 80).map(([nx, ny]) => [px(nx), py(ny)]);
      const color = resolverTinta(el.color, acento);
      const grosor = Math.max(1.1, Math.min(4.2, num(el.grosor ?? 2.6, "grosor", 0.8, 18) * 0.58));
      const temblor = num(el.temblor ?? 1.2, "temblor", 0, 8);
      const finales = el.suave === false ? pts : suavizarTrazo(pts, eid, { cerrado: Boolean(el.cerrado), temblor });
      l.curva(eid, finales, color, grosor, "freedraw");
      return;
    }

    if (tipo === "marcador") {
      campos(el, ["tipo", "desde", "hasta", "fondo", "grosor", "texto", "tam", "max"], "marcador");
      const [x1, y1] = el.desde.map((v, i) => (i === 0 ? px(v) : py(v)));
      const [x2, y2] = el.hasta.map((v, i) => (i === 0 ? px(v) : py(v)));
      const fondo = resolverFondo(el.fondo ?? "amarillo", acento);
      const grosor = num(el.grosor ?? 18, "marcador.grosor", 6, 36);
      const grupo = `${eid}-g`;
      l.curva(eid + "-mk", suavizarTrazo([[x1, y1], [x2, y2]], eid, { temblor: 1.8 }), fondo, grosor, "freedraw", {
        groupIds: [grupo],
      });
      if (el.texto) {
        const tam = num(el.tam ?? 22, "tam", 14, 42);
        const mx = (x1 + x2) / 2,
          my = (y1 + y2) / 2;
        l.texto(eid + "-tx", cadena(el.texto, "marcador.texto", 72, 2), mx, my, {
          tam,
          max: el.max ? sx(el.max) : bw * 0.94,
          color: esOscuro(fondo) ? TINTAS.blanco : TINTAS.tinta,
          grupo,
        });
      }
      return;
    }

    if (tipo === "forma") {
      campos(
        el,
        ["tipo", "forma", "x", "y", "w", "h", "fondo", "relleno", "borde", "grosor", "rugosidad", "estilo", "angulo", "texto", "tam", "voz"],
        "forma",
      );
      const f = el.forma ?? "caja";
      const fx = px(el.x),
        fy = py(el.y);
      const fw = sx(el.w),
        fh = f === "circulo" ? fw : sy(el.h ?? el.w);
      const fondo = resolverFondo(el.fondo ?? "transparente", acento);
      const borde =
        el.borde && Object.hasOwn(FONDOS, el.borde) ? FONDOS[el.borde] : resolverTinta(el.borde, acento);
      const relleno = RELLENOS[el.relleno ?? "hachure"];
      if (!relleno) throw Error("Relleno desconocido: " + el.relleno);
      const strokeStyle = ESTILOS_LINEA[el.estilo ?? "solido"];
      const angle = ((el.angulo ?? 0) * Math.PI) / 180;
      const tieneTextoEnFondo = Boolean(el.texto && fondo !== "transparent");
      const grupo = tieneTextoEnFondo ? `${eid}-g` : undefined;

      if (f === "triangulo") {
        const pts = [
          [fx, fy - fh / 2],
          [fx + fw / 2, fy + fh / 2],
          [fx - fw / 2, fy + fh / 2],
          [fx, fy - fh / 2],
        ];
        l.curva(eid, suavizarTrazo(pts, eid, { pasos: 4, temblor: 1.1 }), borde, num(el.grosor ?? 2.2, "grosor", 1, 10), "freedraw");
      } else {
        const exType = f === "elipse" || f === "circulo" ? "ellipse" : f === "rombo" ? "diamond" : "rectangle";
        l.agregar(eid, exType, fx - fw / 2, fy - fh / 2, fw, fh, {
          strokeColor: borde,
          backgroundColor: fondo,
          fillStyle: relleno,
          strokeWidth: num(el.grosor ?? 2.2, "grosor", 0.5, 10),
          strokeStyle,
          roughness: num(el.rugosidad ?? 2, "rugosidad", 0, 2),
          angle,
          ...(exType === "rectangle" ? { roundness: { type: 3 } } : {}),
          ...(grupo ? { groupIds: [grupo] } : {}),
        });
      }
      if (el.texto) {
        const voz = el.voz === "display" ? l.display : el.voz === "mono" ? l.mono : l.mano;
        const tam = num(el.tam ?? 20, "tam", 14, 42);
        const colorTxt = esOscuro(fondo) ? TINTAS.blanco : TINTAS.tinta;
        l.texto(eid + "-tx", cadena(el.texto, "forma.texto", 72, 2), fx, fy, {
          voz,
          tam,
          max: Math.max(fw * 0.94, 160),
          color: colorTxt,
          ...(grupo ? { grupo } : {}),
        });
      }
      return;
    }

    if (tipo === "curva") {
      campos(el, ["tipo", "puntos", "color", "grosor", "flecha", "doble", "estilo", "etiqueta", "etiquetaPos", "tam"], "curva");
      const pts = lista(el.puntos, "curva.puntos", 2, 24).map(([nx, ny]) => [px(nx), py(ny)]);
      const color = resolverTinta(el.color, acento, acento);
      const grosor = num(el.grosor ?? 2.4, "grosor", 1, 10);
      const esFlecha = el.flecha !== false;
      const strokeStyle = ESTILOS_LINEA[el.estilo ?? "solido"];
      l.curva(eid, pts, color, grosor, esFlecha ? "arrow" : "line", {
        strokeStyle,
        ...(esFlecha && el.doble ? { startArrowhead: "arrow" } : {}),
      });
      if (el.etiqueta) {
        const mid = el.etiquetaPos
          ? [px(el.etiquetaPos[0]), py(el.etiquetaPos[1])]
          : pts[Math.floor(pts.length / 2)];
        l.texto(eid + "-lab", cadena(el.etiqueta, "curva.etiqueta", 44, 2), mid[0], mid[1], {
          tam: num(el.tam ?? 19, "tam", 14, 34),
          max: bw * 0.55,
          color,
        });
      }
      return;
    }

    if (tipo === "texto") {
      campos(el, ["tipo", "texto", "x", "y", "voz", "tam", "color", "max"], "texto");
      const voz = el.voz === "display" ? l.display : el.voz === "mono" ? l.mono : l.mano;
      const tam = num(el.tam ?? 21, "tam", 14, 110);
      const color = resolverTinta(el.color, acento);
      const s = cadena(el.texto, "boceto.texto", 96, 3);
      const maxW = el.max ? sx(el.max) : bw * 0.96;
      const anchoMedido = medir(s, voz.fontFamily, tam);
      const tamFinal = anchoMedido > maxW ? Math.max(15, Math.floor((tam * maxW) / anchoMedido)) : tam;
      l.texto(eid, s, px(el.x), py(el.y), { voz, tam: tamFinal, color, max: maxW + 12 });
      return;
    }

    if (tipo === "persona") {
      campos(el, ["tipo", "x", "y", "escala", "modo", "expresion", "gesto", "mirar", "color"], "persona");
      const r = escalaBase * 0.082 * num(el.escala ?? 1, "escala", 0.4, 2.5);
      const color = resolverTinta(el.color, acento);
      dibujarPersona(l, eid, px(el.x), py(el.y), r, color, el);
      return;
    }

    if (tipo === "simbolo") {
      campos(el, ["tipo", "nombre", "x", "y", "escala", "color", "fondo"], "simbolo");
      const r = escalaBase * 0.095 * num(el.escala ?? 1, "escala", 0.4, 2.8);
      const color = resolverTinta(el.color, acento);
      const fondo = resolverFondo(el.fondo ?? "transparente", acento);
      dibujarSimbolo(l, eid, el.nombre, px(el.x), py(el.y), r, color, fondo);
      return;
    }

    throw Error("Tipo de primitiva desconocido en boceto: " + tipo);
  });
}
