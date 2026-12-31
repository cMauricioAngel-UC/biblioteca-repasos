// El catálogo solo aporta números y rótulos. Las fórmulas visibles nunca se interpretan.
import {
  MODOS_VECTORES,
  vectorUnitario,
  prepararVectores,
  dibujarVectores,
  tablaVectores,
  mandosVectores,
  enlazarInteraccionVectores,
  valoresImpresosVectores,
  tituloModo,
} from "./vectores.js";
const EPS = 1e-9;
const polinomio = (coefs, x) => coefs.reduce((y, c) => y * x + c, 0);
const dentro = (x, [min, max]) => min <= x && x <= max;
const contiene = ({ from, to, incFrom = true, incTo = true }, x) =>
  (from == null || x > from || (incFrom && x === from)) && (to == null || x < to || (incTo && x === to));
const rama = (fn, x) => fn.branches?.find((r) => contiene(r, x));
const cociente = (p, q) => (Math.abs(q) < EPS ? NaN : p / q);

export function valor(fn, x, signo = 1) {
  if (!fn || !Number.isFinite(x)) return NaN;
  const { a = 1, b = 1, h = 0, k = 0, cx = 0, cy = 0 } = fn;
  const u = b * (x - h);
  switch (fn.kind) {
    case "exp":
    case "log":
      if (!(fn.base > 0) || fn.base === 1) return NaN;
      return a * (fn.kind === "exp" ? fn.base ** u : u > 0 ? Math.log(u) / Math.log(fn.base) : NaN) + k;
    case "poly":
      return polinomio(fn.coefs, x);
    case "rational":
      return cociente(polinomio(fn.num, x), polinomio(fn.den, x));
    case "sqrt":
      return a * Math.sqrt(u) + k;
    case "abs":
      return a * Math.abs(u) + k;
    case "power":
      return [2, 3, 4].includes(fn.exp) ? a * u ** fn.exp + k : NaN;
    case "reciprocal":
      return cociente(a, u) + k;
    case "circle":
      return cy + signo * Math.sqrt(fn.radius ** 2 - (x - cx) ** 2);
    case "piecewise":
      return valor(rama(fn, x)?.fn, x);
    case "polyline": {
      const i = fn.points.findIndex(([t]) => t >= x);
      if (i < 0) return NaN;
      const [t, y] = fn.points[i];
      if (t === x) return y;
      if (!i) return NaN;
      const [s, z] = fn.points[i - 1];
      return z + ((y - z) * (x - s)) / (t - s);
    }
    default:
      return NaN;
  }
}

const ordenar = (xs) => xs.sort((a, b) => a - b).filter((x, i) => !i || x - xs[i - 1] > EPS);

// Los ceros de la derivada separan intervalos monótonos. Incluir los extremos
// permite encontrar también tangencias (raíces pares y la sonda en el vértice).
function raices(coefs) {
  const c = coefs.slice();
  while (c[0] === 0) c.shift();
  const grado = c.length - 1;
  if (grado < 1) return [];
  if (grado === 1) return [-c[1] / c[0]];
  const limite = 1 + Math.max(...c.slice(1).map((n) => Math.abs(n / c[0])));
  const criticos = raices(c.slice(0, -1).map((v, i) => (grado - i) * v));
  const bordes = [-limite, ...criticos.filter((x) => Math.abs(x) < limite), limite];
  const f = (x) => polinomio(c, x);
  const ceros = bordes.filter((x) => Math.abs(f(x)) < EPS);
  for (let i = 1; i < bordes.length; i++) {
    let a = bordes[i - 1],
      b = bordes[i];
    if (ceros.includes(a) || ceros.includes(b) || f(a) * f(b) >= 0) continue;
    for (let j = 0; j < 60; j++) {
      const m = (a + b) / 2;
      if (f(a) * f(m) > 0) a = m;
      else b = m;
    }
    ceros.push((a + b) / 2);
  }
  return ordenar(ceros.map((x) => +x.toPrecision(13)));
}
const formato = new Intl.NumberFormat("es-ES", { useGrouping: false, maximumFractionDigits: 4 });
const num = (n) => formato.format(Math.abs(n) < EPS ? 0 : n).replace("-", "−");
const punto = (x, y) => "(" + num(x) + ";\u00a0" + num(y) + ")";
const escala = (a, b, i, j) => (v) => i + ((j - i) * (v - a)) / (b - a);

function nodo(tag, clase, texto) {
  const e = document.createElement(tag);
  e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function vector(tag, clase, atributos) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  e.setAttribute("class", clase);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  return e;
}

function lienzo() {
  const svg = vector("svg", "ilustracion", { viewBox: "0 0 460 224", role: "img" });
  function linea(x1, y1, x2, y2, estilo = "eje") {
    svg.append(vector("line", estilo, { x1, y1, x2, y2 }));
  }
  function franja(x, y, width, height) {
    svg.append(vector("rect", "sombra", { x, y, width, height }));
  }
  function texto(x, y, valor, anchor = "middle", clase = "") {
    const label = vector("text", clase, { x, y, "text-anchor": anchor });
    label.textContent = valor;
    svg.append(label);
  }
  function marca(cx, cy, clase = "lleno", r = 4.5) {
    svg.append(vector("circle", clase, { cx, cy, r }));
  }
  // Cerca de un límite, el punto móvil y el hueco pueden quedar a menos
  // de un píxel. El contorno mantiene visible la sonda sin cerrar el extremo.
  function abierto(x, y, sx, sy) {
    if (Math.hypot(x - sx, y - sy) < 8) marca(sx, sy, "cercania", 9);
    marca(x, y, "hueco", 5);
  }
  function curva(a, b, X, Y, f) {
    const pasos = 128;
    const puntos = Array.from({ length: pasos + 1 }, (_, i) => {
      const x = a + ((b - a) * i) / pasos;
      return X(x).toFixed(3) + "," + Y(f(x)).toFixed(3);
    });
    svg.append(vector("polyline", "curva", { points: puntos.join(" ") }));
  }
  function trama(x, y, w, h, pasos = 4) {
    for (let i = 0; i <= pasos; i++) {
      const u = x + (w * i) / pasos,
        v = y + (h * i) / pasos;
      linea(u, y, u, y + h, "rejilla");
      linea(x, v, x + w, v, "rejilla");
    }
  }
  return { svg, linea, franja, texto, marca, abierto, curva, trama };
}

// Cada plano reserva espacio exterior para ejes y rótulos. La escala física se
// conserva en circunferencias y en tarifas, donde importa la pendiente visual.
function plano(g, centro, titulo, [a, b], [min, max], igual = false) {
  const h = 136,
    w = igual ? (h * (b - a)) / (max - min) : 164;
  const X = escala(a, b, centro - w / 2, centro + w / 2);
  const Y = escala(min, max, 174, 38);
  const x0 = X(Math.max(a, Math.min(0, b))),
    y0 = Y(Math.max(min, Math.min(0, max)));
  g.texto(centro, 23, titulo, "middle", "rotulo");
  function ejes() {
    g.trama(X(a), Y(max), w, h);
    g.linea(X(a) - 6, y0, X(b) + 6, y0);
    g.linea(x0, Y(max) - 5, x0, Y(min) + 5);
  }
  function proyectar(x, y) {
    g.linea(X(x), y0, X(x), Y(y), "guia");
    g.linea(x0, Y(y), X(x), Y(y), "guia");
    g.marca(x0, Y(y), "sonda", 3);
    g.marca(X(x), Y(y), "sonda", 5);
  }
  return { X, Y, ejes, proyectar, x0, y0 };
}

function salidasCirculo(circle, x) {
  return [...new Set([valor(circle, x), valor(circle, x, -1)].filter(Number.isFinite))];
}

function vertical(g, { probe, parabola, circle }, [x]) {
  const { min, max } = probe;
  const { radius: r, cx = 0, cy = 0 } = circle;
  const y = valor(parabola, x);
  const salidas = salidasCirculo(circle, x);
  const tope = valor(parabola, Math.max(Math.abs(min), Math.abs(max)));
  const p = plano(g, 115, parabola.label, [min, max], [Math.min(0, tope), Math.max(0, tope)]);
  const limite = Math.max(Math.abs(min), Math.abs(max), Math.abs(cx) + r, Math.abs(cy) + r);
  const c = plano(g, 345, circle.label, [-limite, limite], [-limite, limite], true);
  if (r < limite) g.franja(c.X(cx - r), 38, c.X(cx + r) - c.X(cx - r), 136);
  for (const { X, ejes } of [p, c]) {
    ejes();
    g.linea(X(x), 32, X(x), 180, "vertical");
  }
  g.curva(min, max, p.X, p.Y, (t) => valor(parabola, t));
  g.marca(c.X(cx), c.Y(cy), "curva", c.X(r) - c.X(0));
  g.marca(p.X(x), p.Y(y), "sonda", 5);
  for (const v of salidas) g.marca(c.X(x), c.Y(v), "sonda", 5);
  g.texto(p.X(min) - 7, p.Y(tope) + 5, num(tope), "end");
  g.texto(c.X(-limite) - 8, c.Y(cy + r) + 5, num(cy + r), "end");
  g.texto(c.X(-limite) - 8, c.Y(cy - r) + 5, num(cy - r), "end");
  const cortes = salidas.length === 1 ? "1 corte" : salidas.length + " cortes";
  g.texto(p.X(min), 207, num(min));
  g.texto(p.X(max), 207, num(max));
  g.texto(115, 207, "1 corte");
  g.texto(345, 207, cortes);
  return [
    parabola.name + " · " + punto(x, y),
    circle.name + " · " + (salidas.map((v) => punto(x, v)).join(" y ") || "sin cortes"),
  ];
}

const regla = (r) => "x " + r.op + " " + num(r.value);
function admite({ op, value }, x) {
  if (op === "≥") return x >= value;
  if (op === "≤") return x <= value;
  return x !== value;
}

function dominio(g, { probe, rules }, [x], activas) {
  const X = escala(probe.min, probe.max, 118, 432);
  const vigentes = rules.filter((_, i) => activas[i]);
  const limites = (op) => vigentes.filter((r) => r.op === op).map((r) => r.value);
  const a = Math.max(...limites("≥")),
    b = Math.min(...limites("≤"));
  const excluidos = [...new Set(limites("≠"))].filter((v) => v >= a && v <= b).sort((u, v) => u - v);
  const izq = X(Math.max(a, probe.min)),
    der = X(Math.min(b, probe.max));
  const fila = (i) => 32 + (i * 141) / rules.length;
  const base = fila(rules.length);
  if (der > izq) g.franja(izq, 10, der - izq, base + 9);
  const marcas = [...new Set(rules.map((r) => r.value))];
  for (const v of marcas) {
    g.linea(X(v), 10, X(v), base + 14, "guia");
    g.texto(X(v), 211, num(v));
  }
  g.linea(X(x), 10, X(x), base + 14, "vertical");
  function tramo(l, r, y, estilo) {
    g.linea(l, y, r, y, estilo);
    for (const [u, dir] of [
      [l, 1],
      [r, -1],
    ]) {
      if (u !== X(probe.min) && u !== X(probe.max)) continue;
      for (const v of [-5, 5]) g.linea(u, y, u + dir * 7, y + v, estilo);
    }
  }
  rules.forEach((r, i) => {
    const y = fila(i);
    g.texto(18, y + 5, regla(r), "start", activas[i] ? "" : "omitida");
    g.linea(X(probe.min), y, X(probe.max), y);
    if (!activas[i]) return;
    tramo(X(r.op === "≥" ? r.value : probe.min), X(r.op === "≤" ? r.value : probe.max), y, "parcial");
    g.marca(X(r.value), y, r.op === "≠" ? "hueco" : "lleno");
  });
  g.texto(18, base + 5, "Dominio", "start", "rotulo");
  g.linea(X(probe.min), base, X(probe.max), base);
  const vacio = a > b || (a === b && excluidos.includes(a));
  if (!vacio) {
    tramo(izq, der, base, "curva");
    for (const v of [a, b]) if (Number.isFinite(v)) g.marca(X(v), base);
    for (const v of excluidos) g.marca(X(v), base, "hueco", 5);
  }
  const extremos = [a, ...excluidos.filter((v) => v > a && v < b), b];
  const cerrada = (v) => Number.isFinite(v) && !excluidos.includes(v);
  const intervalo = vacio
    ? "∅"
    : extremos
        .slice(1)
        .map((fin, i) => {
          const inicio = extremos[i];
          return (cerrada(inicio) ? "[" : "⟨") + num(inicio) + "; " + num(fin) + (cerrada(fin) ? "]" : "⟩");
        })
        .join(" ∪ ");
  const fallos = vigentes.filter((r) => !admite(r, x));
  return ["D = " + intervalo, fallos.length ? "Falla " + fallos.map(regla).join(" y ") : "Valor admitido"];
}

// Cocientes de polinomios monótonos en [min, max), sin polos en el tramo.
function rango(g, { probe, curves }, [x]) {
  const { min, max } = probe;
  return curves.map(({ label, fn }, i) => {
    const f = (t) => valor(fn, t);
    const a = f(min),
      b = f(max),
      bajo = Math.min(a, b),
      alto = Math.max(a, b);
    const centro = 115 + 230 * i;
    const { X, Y, ejes, proyectar, x0 } = plano(g, centro, label, [min, max], [bajo, alto]);
    g.franja(x0 - 7, Y(alto), 14, Y(bajo) - Y(alto));
    ejes();
    g.linea(x0, Y(a), x0, Y(b), "parcial");
    g.linea(X(min), Y(a), x0, Y(a), "guia");
    g.linea(X(max), Y(b), x0, Y(b), "guia");
    g.curva(min, max, X, Y, f);
    g.marca(X(min), Y(a));
    proyectar(x, f(x));
    g.abierto(X(max), Y(b), X(x), Y(f(x)));
    // La escala queda fuera de la curva. Separar 0 del extremo más próximo
    // cuando sus ordenadas estén a menos de una línea de texto.
    const cero = bajo < 0 && alto > 0;
    const cercaArriba = cero && Y(0) - Y(alto) < 20;
    const cercaAbajo = cero && Y(bajo) - Y(0) < 20;
    const marcaY = (valor, ajuste = 0) => g.texto(X(min) - 8, Y(valor) + 5 + ajuste, num(valor), "end", "marca-y");
    marcaY(alto, cercaArriba ? -7 : 0);
    marcaY(bajo, cercaAbajo ? 7 : 0);
    if (cero) marcaY(0, cercaArriba ? 7 : cercaAbajo ? -7 : 0);
    g.texto(X(min), 207, num(min));
    g.texto(X(max), 207, num(max));
    g.texto(centro, 207, (a < b ? "[" : "⟨") + num(bajo) + "; " + num(alto) + (a < b ? "⟩" : "]"));
    return label + " → " + num(f(x));
  });
}

// Un plano con márgenes para cotas, escala común opcional y rejilla legible.
function cartesiano(g, { domain: [a, b], range: [min, max], equalAspect, shade, physicalDomain }) {
  g.svg.setAttribute("viewBox", "0 0 400 300");
  const unidad = Math.min(336 / (b - a), 244 / (max - min));
  const w = equalAspect ? unidad * (b - a) : 336;
  const h = equalAspect ? unidad * (max - min) : 244;
  const X = escala(a, b, 210 - w / 2, 210 + w / 2);
  const Y = escala(min, max, 142 + h / 2, 142 - h / 2);
  const x0 = X(Math.max(a, Math.min(0, b))),
    y0 = Y(Math.max(min, Math.min(0, max)));
  if (shade) g.franja(X(shade.from), Y(max), X(shade.to) - X(shade.from), h);
  if (physicalDomain) {
    const franja = (l, r) => {
      if (r > l) g.svg.append(vector("rect", "no-fisica", { x: X(l), y: Y(max), width: X(r) - X(l), height: h }));
    };
    franja(a, physicalDomain.min);
    franja(physicalDomain.max, b);
  }
  function marcas(l, r) {
    const potencia = 10 ** Math.floor(Math.log10((r - l) / 5));
    const paso = potencia * [1, 2, 2.5, 5, 10].find((n) => n * potencia >= (r - l) / 6);
    const ticks = [];
    for (let i = Math.ceil(l / paso); i <= Math.floor(r / paso); i++) ticks.push(i * paso);
    return ticks;
  }
  for (const x of marcas(a, b)) {
    g.linea(X(x), Y(min), X(x), Y(max), "rejilla");
    g.texto(X(x), Y(min) + 22, num(x));
  }
  for (const y of marcas(min, max)) {
    g.linea(X(a), Y(y), X(b), Y(y), "rejilla");
    g.texto(X(a) - 9, Y(y) + 5, num(y), "end");
  }
  g.linea(X(a), y0, X(b), y0);
  g.linea(x0, Y(min), x0, Y(max));
  function marca(x, y, clase, r) {
    if (dentro(x, [a, b]) && dentro(y, [min, max])) g.marca(X(x), Y(y), clase, r);
  }
  function sonda(x, y) {
    g.linea(X(x), Y(min), X(x), Y(max), "vertical");
    marca(x, y, "sonda", 5);
  }
  // Recortar segmentos en coordenadas matemáticas antes de proyectar. Los
  // subintervalos abiertos nunca comparten polilínea, ni al ocultar una capa.
  function curva(f, { desde = a, hasta = b, cortes = [], clase = "curva" } = {}) {
    const l = Math.max(a, desde),
      r = Math.min(b, hasta);
    if (!(r > l)) return;
    const bordes = ordenar([l, ...cortes.filter((x) => x > l && x < r), r]);
    for (let i = 1; i < bordes.length; i++) {
      const izq = bordes[i - 1],
        der = bordes[i];
      const puntos = [];
      function emitir() {
        if (puntos.length > 1) g.svg.append(vector("polyline", clase, { points: puntos.join(" ") }));
        puntos.length = 0;
      }
      const par = (x, y) => X(x).toFixed(4) + "," + Y(y).toFixed(4);
      let previo;
      for (let j = 0; j <= 360; j++) {
        // Concentrar muestras junto a extremos, raíces y polos.
        const x = izq + ((der - izq) * (1 - Math.cos((Math.PI * j) / 360))) / 2;
        const y = f(x);
        if (!Number.isFinite(y)) {
          emitir();
          previo = null;
          continue;
        }
        if (previo) {
          const [u, v] = previo;
          for (const borde of v < y ? [min, max] : [max, min]) {
            if ((v - borde) * (y - borde) < 0) puntos.push(par(u + ((x - u) * (borde - v)) / (y - v), borde));
          }
        }
        if (dentro(y, [min, max])) puntos.push(par(x, y));
        else emitir();
        previo = [x, y];
      }
      emitir();
    }
  }
  return { X, Y, curva, marca, sonda };
}
// Los dos paneles de la lámina conservan sus escalas y su cota de salto.
// Tanto los límites como el coste y las unidades proceden del mismo panel.
function tramos(g, { panels }, valores) {
  const doble = panels.length === 2;
  return panels.flatMap((panel, i) => {
    const {
      fn,
      label,
      xLabel,
      yUnit,
      domain: [a, b],
      range,
      threshold,
      shade,
      equalAspect,
      readoutPrefix,
    } = panel;
    const centro = i ? 336 : 140;
    const p = doble ? plano(g, centro, label, [a, b], range, equalAspect) : cartesiano(g, panel);
    const { X, Y } = p;
    if (doble) {
      if (shade) g.franja(X(shade.from), 38, X(shade.to) - X(shade.from), 136);
      p.ejes();
    }
    const x = valores[i],
      y = valor(fn, x);
    const marcas = [];
    const ramas = fn.branches || [{ from: a, to: b, fn }];
    for (const r of ramas) {
      const l = r.from ?? a,
        u = r.to ?? b,
        f = (t) => valor(r.fn, t);
      if (!doble) p.curva(f, { desde: l, hasta: u, clase: "curva tramo" });
      else if (r.fn.kind === "poly" && r.fn.coefs.length <= 2) g.linea(X(l), Y(f(l)), X(u), Y(f(u)), "curva tramo");
      else g.curva(l, u, X, Y, f);
      for (const [t, cerrado] of [
        [r.from, r.incFrom],
        [r.to, r.incTo],
      ]) {
        if (t != null && (!threshold || t === threshold.x) && dentro(t, [a, b]) && dentro(f(t), range))
          marcas.push({ t, v: f(t), cerrado: cerrado !== false });
      }
    }
    if (threshold) {
      const { x: u, openY, closedY, jumpLabel, note } = threshold;
      g.linea(X(u), 38, X(u), 174, "guia");
      for (const v of [openY, closedY]) {
        g.linea(p.x0, Y(v), X(u), Y(v), "guia");
        g.texto(p.x0 - 8, Y(v) + 5, num(v), "end");
      }
      const borde = X(b) + 7;
      g.linea(borde, Y(openY), borde, Y(closedY), "eje cota");
      for (const v of [openY, closedY]) g.linea(borde - 4, Y(v), borde + 4, Y(v), "eje cota");
      g.texto(borde + 5, Y((openY + closedY) / 2) + 5, jumpLabel, "start", "salto");
      g.texto(X(u), 196, num(u), "middle", "marca-x");
      g.texto(centro, 218, note);
    } else if (doble) {
      g.texto(X(a) - 15, Y(valor(fn, a)) + 5, num(valor(fn, a)), "end", "marca-y");
      g.texto(X(a), 205, num(a));
      g.texto(X(b), 205, num(b));
      g.texto(centro, 205, xLabel);
    }
    for (const m of marcas) if (m.cerrado) g.marca(X(m.t), Y(m.v));
    if (!doble) p.sonda(x, y);
    else if (Number.isFinite(y)) p.proyectar(x, y);
    for (const m of marcas) if (!m.cerrado) g.abierto(X(m.t), Y(m.v), X(x), Y(y));
    const tag = rama(fn, x)?.tag;
    const salida = Number.isFinite(y) ? num(y) : "sin imagen";
    const lectura = [
      readoutPrefix + "(" + num(x) + ") = " + salida + (tag ? " · " + tag : yUnit ? " " + yUnit : ""),
    ];
    const bordes = marcas.filter((m) => m.t === x);
    if (bordes.length > 1)
      lectura.push(bordes.map((m) => punto(x, m.v) + (m.cerrado ? " incluido" : " abierto")).join(" · "));
    return lectura;
  });
}

function cadena(s, x) {
  const u = dentro(x, s.innerDomain) ? valor(s.inner, x) : NaN;
  const y = dentro(u, s.outerDomain) ? valor(s.outer, u) : NaN;
  return [x, u, y];
}

function composicion(g, s, [x]) {
  const valores = cadena(s, x);
  const entradas = ["x", "g(x)", "f(g(x))"];
  valores.forEach((v, i) => {
    const cx = 70 + 160 * i;
    if (i) {
      const fin = cx - 45;
      g.linea(fin - 70, 112, fin, 112, "parcial");
      for (const d of [-6, 6]) g.linea(fin - 8, 112 + d, fin, 112, "parcial");
    }
    g.marca(cx, 112, "nodo-cadena", 38);
    g.texto(cx, 48, entradas[i], "middle", "rotulo");
    g.texto(cx, 119, Number.isFinite(v) ? num(v) : "—", "middle", "resultado");
  });
  const mensaje = !Number.isFinite(valores[1])
    ? "x ∉ Dom(g)"
    : "g(x) " +
      (dentro(valores[1], s.outerDomain) ? "∈" : "∉") +
      " Dom(f) = [" +
      s.outerDomain.map(num).join("; ") +
      "]";
  g.texto(230, 194, mensaje);
  return [mensaje, Number.isFinite(valores[2]) ? "f(g(x)) = " + num(valores[2]) : "Composición sin imagen"];
}

function transformada(base, { a, b, h, k }, x) {
  return a * valor(base, b * (x - h)) + k;
}

function transformaciones(g, s, estado) {
  const p = cartesiano(g, s);
  const { params } = estado;
  const { a, b, h, k } = params;
  function dibujar(f, origen, escala, clase) {
    const opciones = { clase };
    if (s.base.kind === "sqrt" && escala) opciones[escala > 0 ? "desde" : "hasta"] = origen;
    if (s.base.kind === "reciprocal") opciones.cortes = [origen];
    p.curva(f, opciones);
  }
  dibujar((x) => valor(s.base, x), 0, 1, "curva base");
  dibujar((x) => transformada(s.base, params, x), h, b, "curva transformada");
  for (const u of s.keyPointsBase) {
    const v = valor(s.base, u);
    if (b) p.marca(h + u / b, a * v + k, "lleno", 4);
    p.marca(u, v, "punto-base", 3);
  }
  return ["Base punteada · " + s.base.label, "Trazo continuo · transformación"];
}

function inversa(g, s, estado) {
  const {
    restriccion: r,
    reflejar,
    valores: [y, a],
  } = estado;
  const p = cartesiano(g, s);
  const coefs = [...s.fn.coefs];
  coefs[coefs.length - 1] -= y;
  const cortes = raices(coefs).filter((x) => contiene(r, x));
  const f = (x) => valor(s.fn, x);
  p.curva(f, { desde: r.from, hasta: r.to });
  p.curva(() => y, { clase: "horizontal" });
  for (const x of cortes) p.marca(x, y, "sonda", 5);
  const datos = ["y = " + num(y) + " · " + (cortes.length === 1 ? "1 corte" : cortes.length + " cortes")];
  if (r.invertible) {
    p.marca(r.to, f(r.to), "lleno", 4);
    datos.push("Dom(f⁻¹) en el plano · [" + r.inverseDomain.map(num).join("; ") + "]");
    if (reflejar) {
      const [desde, hasta] = r.inverseDomain;
      p.curva((x) => x, { clase: "diagonal" });
      p.curva((x) => valor(s.inverseFn, x), { desde, hasta, clase: "curva inversa" });
      p.marca(desde, valor(s.inverseFn, desde), "sonda", 4);
      const b = f(a);
      if (contiene(r, a) && dentro(b, r.inverseDomain)) {
        g.linea(p.X(a), p.Y(b), p.X(b), p.Y(a), "guia");
        p.marca(a, b, "lleno", 5);
        p.marca(b, a, "sonda", 5);
        datos.push("y = x · " + punto(a, b) + " ↔ " + punto(b, a));
      }
    }
  }
  return datos;
}

const rotulos = {
  av: "AV",
  agujero: "Agujeros",
  asintota: "AH / OA",
  cruces: "Cruces",
  par: "Par · toca",
  impar: "Impar · cruza",
};
const funcion = (s) =>
  s.mode === "polynomial"
    ? { kind: "poly", coefs: s.numCoefs }
    : { kind: "rational", num: s.numCoefs, den: s.denCoefs };
const exclusiones = (s) => [...(s.verticalAsymptotes || []), ...(s.holes || [])].map((v) => v.x);

function racional(g, s, { valores: [x], capas }) {
  const p = cartesiano(g, s);
  const fn = funcion(s),
    y = valor(fn, x);
  const { roots = [], endBehavior, verticalAsymptotes = [], endAsymptote, holes = [], crossings = [] } = s;
  const datos = [Number.isFinite(y) ? punto(x, y) : num(x) + " · fuera del dominio"];
  if (Number.isFinite(y) && !dentro(y, s.range)) datos.push("El punto queda fuera de la ventana.");
  if (endBehavior) datos.push("Izquierda → " + endBehavior.left + " · derecha → " + endBehavior.right);
  if (s.physicalDomain) {
    const { min, max, label } = s.physicalDomain;
    datos.push(label + (dentro(x, [min, max]) ? "" : " · fuera del modelo"));
  }
  if (capas.has("av")) {
    for (const polo of verticalAsymptotes) {
      const u = p.X(polo.x);
      g.linea(u, p.Y(s.range[0]), u, p.Y(s.range[1]), "asintota av");
      datos.push(polo.label + " · izq. " + polo.leftSign + " / der. " + polo.rightSign);
    }
  }
  if (capas.has("asintota") && endAsymptote) {
    p.curva((t) => polinomio(endAsymptote.coefs, t), { clase: "asintota final" });
    datos.push(endAsymptote.label);
  }
  p.curva((t) => valor(fn, t), { cortes: exclusiones(s) });
  p.sonda(x, y);
  for (const raiz of roots) {
    const paridad = raiz.multiplicity % 2 ? "impar" : "par";
    if (!capas.has(paridad)) continue;
    p.marca(raiz.x, 0, "raiz " + paridad, 6);
    datos.push(raiz.label + " · m = " + raiz.multiplicity);
  }
  if (capas.has("agujero"))
    for (const hueco of holes) {
      g.abierto(p.X(hueco.x), p.Y(hueco.y), p.X(x), p.Y(y));
      datos.push(hueco.label);
    }
  if (capas.has("cruces")) {
    if (!crossings.length) datos.push("Sin cruces con la asíntota final");
    for (const cruce of crossings) {
      p.marca(cruce.x, cruce.y, "cruce", 7);
      datos.push(cruce.label);
    }
  }
  return datos;
}

// Cada familia comparte una sola evaluación entre la tabla, la lectura y el SVG.
function muestraMS(s, t) {
  switch (s.type) {
    case "exp-log": return [t, valor({ kind: "exp", base: s.base }, t)];
    case "circulo-unitario": return [t, ...vectorUnitario(t)];
    case "sistema-lineal": return [t, s.total - t, t - s.diferencia];
    case "limite-lateral": {
      const a = s.centro;
      return [a - t, 2 * a - t, a + t, 2 * a + t];
    }
  }
}

const columnasMS = new Map([
  ["exp-log", ["Exponente", "Potencia"]],
  ["circulo-unitario", ["Grados", "Coseno", "Seno"]],
  ["sistema-lineal", ["x", "Suma fija", "Diferencia fija"]],
  ["limite-lateral", ["x izq.", "f izq.", "x der.", "f der."]],
]);

function compararMS(g, s, { valores: [t] }) {
  const [a, b, c, d] = muestraMS(s, t);
  const panel = (x, label, dom, ran, igual) => {
    const p = plano(g, x, label, dom, ran, igual);
    p.ejes();
    p.curva = (min, max, fn) => g.curva(min, max, p.X, p.Y, fn);
    return p;
  };
  if (s.type === "exp-log") {
    const { min, max } = s.probe;
    const pot = x => valor({ kind: "exp", base: s.base }, x);
    const top = Math.max(pot(min), pot(max));
    const p = panel(116, "Potencia", [min, max], [0, top]);
    const q = panel(344, "Logaritmo", [0, top], [min, max]);
    p.curva(min, max, pot);
    q.curva(Math.min(pot(min), pot(max)), top, x => valor({ kind: "log", base: s.base }, x));
    p.proyectar(a, b);
    q.proyectar(b, a);
    g.texto(116, 205, punto(a, b));
    g.texto(344, 205, punto(b, a));
    return ["Base " + num(s.base), "Exponente " + num(a), "Potencia " + num(b)];
  }
  if (s.type === "circulo-unitario") {
    const p = panel(108, "Círculo unitario", [-1, 1], [-1, 1], true);
    const q = panel(343, "Altura en una vuelta", [0, 360], [-1, 1]);
    g.svg.append(vector("circle", "curva", { cx: p.X(0), cy: p.Y(0), r: 68, fill: "none" }));
    g.linea(p.X(0), p.Y(0), p.X(b), p.Y(c), "curva");
    p.proyectar(b, c);
    q.curva(0, 360, x => vectorUnitario(x)[1]);
    q.proyectar(a, c);
    g.linea(p.X(b), p.Y(c), q.X(a), q.Y(c), "guia");
    g.texto(108, 205, punto(b, c));
    g.texto(343, 205, num(a) + "°");
    return ["Coseno " + num(b), "Seno " + num(c)];
  }
  if (s.type === "sistema-lineal") {
    const { min, max } = s.probe;
    const y = [min, max].flatMap(x => muestraMS(s, x).slice(1));
    for (const [cx, label, i, v] of [[116, "Suma constante", 1, b], [344, "Diferencia constante", 2, c]]) {
      const p = panel(cx, label, [min, max], [Math.min(...y), Math.max(...y)]);
      p.curva(min, max, x => muestraMS(s, x)[i]);
      p.proyectar(t, v);
      g.texto(cx, 205, punto(t, v));
    }
    return ["Separación vertical " + num(Math.abs(b - c)), Math.abs(b - c) < EPS ? "Solución común" : "Ordenadas distintas"];
  }
  // (x² − a²)/(x − a) coincide con x + a únicamente fuera de a.
  const m = s.centro, r = s.probe.max * 1.2;
  const p = panel(116, "Cociente con hueco", [m-r, m+r], [2*m-r, 2*m+r]);
  p.curva(m-r, m+r, x => x + m);
  for (const [x,y] of [[a,b],[c,d]]) p.proyectar(x,y);
  g.abierto(p.X(m), p.Y(2*m), p.X(a), p.Y(b));
  g.texto(116, 205, "Excluido x = " + num(m));
  const q = panel(344, "Distancia al límite", [0, r], [0, r]);
  q.curva(0, r, x => x);
  q.proyectar(t, t);
  g.texto(344, 205, "Error " + num(t));
  return ["Izquierda " + punto(a,b), "Derecha " + punto(c,d), "Límite " + num(2*m)];
}

const modos = new Map([
  ["vertical-test", vertical],
  ["domain-lines", dominio],
  ["bounded-range", rango],
  ["piecewise-pair", tramos],
  ["piecewise-single", tramos],
  ["composition-chain", composicion],
]);
const familias = new Map([
  ...Array.from(columnasMS.keys(), key => [key, compararMS]),
  ["transformaciones", transformaciones],
  ["inversa-reflexion", inversa],
  ["racional-asintotas", racional],
]);

// Los valores de la tabla se calculan solo al solicitarla. La tabla de signos
// incluye ceros del numerador y exclusiones incluso si sus capas están ocultas.
const decimal = (n) => num(n).replace("−", "-").replace(",", "{,}");
const math = (n) => (Number.isFinite(n) ? "$" + decimal(n) + "$" : "—");
const parMath = (x, y) =>
  Number.isFinite(x) && Number.isFinite(y) ? "$(" + [x, y].map(decimal).join(";\\,") + ")$" : "—";

function signos(s) {
  const fn = funcion(s);
  const excluidos = exclusiones(s);
  const xs = ordenar([...(s.roots?.map((r) => r.x) ?? raices(s.numCoefs)), ...excluidos]);
  const bordes = [-Infinity, ...xs, Infinity];
  const rows = [];
  bordes.slice(1).forEach((b, i) => {
    const a = bordes[i];
    const x = !Number.isFinite(a) ? (Number.isFinite(b) ? b - 1 : 0) : !Number.isFinite(b) ? a + 1 : (a + b) / 2;
    const y = valor(fn, x);
    rows.push(["⟨" + num(a) + "; " + num(b) + "⟩", y > 0 ? "$+$" : y < 0 ? "$-$" : "$0$"]);
    if (Number.isFinite(b))
      rows.push([math(b), excluidos.some((t) => Math.abs(t - b) < EPS) ? "No definida" : "$0$"]);
  });
  return { columns: ["Intervalo o punto", "Signo"], rows };
}

function muestras(probe, x, extras = []) {
  const { min, max } = probe;
  return ordenar([min, x, max, ...extras].filter((t) => dentro(t, [min, max])));
}

function datosTabla(s, e) {
  if (s.type === "vectores-2d") return tablaVectores(s, e);
  const {
    valores: [x],
    params,
    restriccion,
  } = e;
  if (columnasMS.has(s.type)) {
    const { min, max } = s.probe;
    const valores = ordenar([min, x, (min + max) / 2, max]);
    return { columns: columnasMS.get(s.type), rows: valores.map(t => muestraMS(s, t).map(math)) };
  }
  if (s.type === "transformaciones") {
    const { a, b, h, k } = params;
    return {
      columns: ["Base $(u; v)$", "Transformación $(x; y)$"],
      rows: s.keyPointsBase.map((u) => {
        const v = valor(s.base, u);
        return [parMath(u, v), parMath(h + u / b, a * v + k)];
      }),
    };
  }
  if (s.type === "inversa-reflexion") {
    const { min, max, step } = s.mirrorPoint;
    const xs = Array.from({ length: 1 + Math.round((max - min) / step) }, (_, i) => min + i * step);
    return {
      columns: ["$f$", "$f^{-1}$"],
      rows: xs
        .filter((t) => contiene(restriccion, t))
        .map((t) => {
          const y = valor(s.fn, t);
          return [
            parMath(t, y),
            restriccion.invertible && dentro(y, restriccion.inverseDomain) ? parMath(y, t) : "Sin inversa",
          ];
        }),
    };
  }
  if (s.type === "racional-asintotas") {
    if (!s.physicalDomain) return signos(s);
    const fn = funcion(s),
      { min, max } = s.physicalDomain;
    const xs = muestras(s.probe, x, [
      min,
      ...exclusiones(s),
      ...(s.lateralJumps || []).map((j) => j.x),
      ...[0.25, 0.5, 0.75].map((t) => min + t * (max - min)),
    ]);
    return {
      columns: [s.probe.label, "Valor", "Modelo"],
      rows: xs.map((t) => [math(t), math(valor(fn, t)), dentro(t, [min, max]) ? "Físico" : "Fuera"]),
    };
  }
  if (s.mode === "composition-chain") {
    const { min, max, step } = s.probe;
    return {
      columns: ["$x$", "$g(x)$", "$g(x) \\in D_f$", "$f(g(x))$"],
      rows: Array.from({ length: 1 + Math.round((max - min) / step) }, (_, i) => {
        const [t, u, y] = cadena(s, min + i * step);
        return [math(t), math(u), dentro(u, s.outerDomain) ? "Sí" : "No", math(y)];
      }),
    };
  }
  if (s.panels)
    return {
      columns: ["Tramo", "Entrada", "Imagen"],
      rows: s.panels.flatMap((panel, i) => {
        const limites = panel.fn.branches?.flatMap((r) => [r.from, r.to]).filter(Number.isFinite) || [];
        return muestras(
          panel.probe,
          e.valores[i],
          limites.flatMap((t) => [t - panel.probe.step, t, t + panel.probe.step]),
        ).map((t) => [rama(panel.fn, t)?.tag || panel.label, math(t), math(valor(panel.fn, t))]);
      }),
    };
  if (s.rules)
    return {
      columns: ["$x$", "Restricciones activas", "Admisión"],
      rows: muestras(
        s.probe,
        x,
        s.rules.map((r) => r.value),
      ).map((t) => {
        const fallos = s.rules.filter((r, i) => e.activas[i] && !admite(r, t));
        return [math(t), fallos.map(regla).join(", ") || "Cumple todas", fallos.length ? "No" : "Sí"];
      }),
    };
  if (s.curves)
    return {
      columns: ["$x$", ...s.curves.map((c) => c.label)],
      rows: muestras({ ...s.probe, max: s.probe.max - s.probe.step }, x, [0]).map((t) => [
        math(t),
        ...s.curves.map((c) => math(valor(c.fn, t))),
      ]),
    };
  const { cx, radius } = s.circle;
  return {
    columns: ["$x$", s.parabola.name, s.circle.name],
    rows: muestras(s.probe, x, [cx - radius, cx, cx + radius]).map((t) => [
      math(t),
      math(valor(s.parabola, t)),
      salidasCirculo(s.circle, t).map(num).join(" y ") || "Sin cortes",
    ]),
  };
}

function boton(texto, accion, clase = "") {
  const b = nodo("button", clase, texto);
  b.type = "button";
  b.onclick = accion;
  return b;
}

// Un tema puede describir parámetros en varios pasos antes de la figura.
export function vincularParametro(elemento, clave) {
  elemento.dataset.param = clave;
  function resaltar(param) {
    const tema = elemento.closest("#panel-guia, article") || elemento.closest("section");
    if (!tema) return;
    const secciones = tema.querySelectorAll("section.paso");
    for (const section of secciones.length ? secciones : [tema]) {
      if (param) section.dataset.activeParam = param;
      else delete section.dataset.activeParam;
    }
  }
  const activar = () => resaltar(clave);
  const restaurar = () => {
    const foco = document.activeElement.closest("[data-param]");
    resaltar(foco?.dataset.param);
  };
  elemento.addEventListener("pointerenter", activar);
  elemento.addEventListener("focusin", activar);
  elemento.addEventListener("input", activar);
  elemento.addEventListener("pointerleave", restaurar);
  elemento.addEventListener("focusout", restaurar);
}

function formulaViva(template, params) {
  const formula = nodo("div", "formula-viva");
  formula.append("y = ");
  for (const token of template.split(/\b([abhk])\b/)) {
    if (!Object.hasOwn(params, token)) {
      formula.append(token);
      continue;
    }
    const v = params[token];
    const parte = nodo("span", "termino", v < 0 ? "(" + num(v) + ")" : num(v));
    parte.dataset.param = token;
    formula.append(parte);
  }
  return formula;
}

function mandos(s, e, cambiar) {
  const controles = nodo("div", "mandos");
  const sincronizar = [];
  function grupo(nombre, clase = "restricciones") {
    const grupo = nodo("div", clase);
    grupo.setAttribute("role", "group");
    grupo.setAttribute("aria-label", nombre);
    controles.append(grupo);
    return grupo;
  }
  function opcion(grupo, etiqueta, activa, accion) {
    const b = boton(etiqueta, () => {
      accion();
      cambiar();
    });
    sincronizar.push(() => b.setAttribute("aria-pressed", String(activa())));
    grupo.append(b);
  }
  if (s.rules) {
    const fila = grupo("Restricciones activas");
    s.rules.forEach((r, i) =>
      opcion(
        fila,
        regla(r),
        () => e.activas[i],
        () => (e.activas[i] = !e.activas[i]),
      ),
    );
  }
  if (s.domainRestrictions) {
    const fila = grupo("Dominio de la función");
    for (const r of s.domainRestrictions)
      opcion(
        fila,
        r.label,
        () => e.restriccion === r,
        () => {
          e.restriccion = r;
          e.reflejar = r.invertible;
          const etapa = s.stages?.findIndex((p) => p.applyRestriction === r.id && p.showReflection === e.reflejar);
          if (etapa >= 0) e.etapa = etapa;
        },
      );
  }
  if (e.capas.size || s.layers?.length) {
    const fila = grupo("Capas de la gráfica");
    for (const clave of s.layers || ["par", "impar"]) {
      opcion(
        fila,
        rotulos[clave],
        () => e.capas.has(clave),
        () => (e.capas.has(clave) ? e.capas.delete(clave) : e.capas.add(clave)),
      );
    }
  }
  const sondas = s.params
    ? Object.entries(s.params)
    : (s.panels?.map((p) => p.probe) || (s.horizontalProbe ? [s.horizontalProbe, s.mirrorPoint] : [s.probe])).map(
        (sonda) => [null, sonda],
      );
  const deslizadores = nodo("div", "deslizadores");
  controles.append(deslizadores);
  sondas.forEach(([clave, config], i) => {
    const { label, min, max, step, value, locked } = config;
    const fila = nodo("label", "deslizador");
    const cifra = nodo("span", "valor");
    cifra.setAttribute("aria-hidden", "true");
    const input = nodo("input", "");
    Object.assign(input, { type: "range", min, max, step, value, disabled: !!locked });
    input.setAttribute("aria-label", label);
    if (s.mode === "bounded-range") {
      input.max = max - step;
      input.setAttribute("aria-description", "Desde " + num(min) + " incluido hasta " + num(max) + " excluido.");
    }
    if (clave) vincularParametro(fila, clave);
    else e.valores.push(value);
    input.oninput = () => {
      if (clave) {
        e.params[clave] = input.valueAsNumber;
        e.manual = true;
      } else e.valores[i] = input.valueAsNumber;
      cambiar();
    };
    sincronizar.push(() => {
      fila.hidden = config === s.mirrorPoint && !e.reflejar;
      const v = clave ? e.params[clave] : e.valores[i];
      input.value = v;
      cifra.textContent = num(v);
      input.setAttribute("aria-valuetext", num(v));
    });
    fila.append(nodo("span", "", label), cifra, input);
    deslizadores.append(fila);
  });
  if (s.lateralJumps?.length) {
    const fila = grupo("Saltos laterales", "saltos");
    fila.append(nodo("span", "", "Límites laterales"));
    for (const salto of s.lateralJumps)
      fila.append(
        boton(salto.label, () => {
          e.valores[0] = salto.x;
          cambiar();
        }),
      );
  }
  return { controles, actualizar: () => sincronizar.forEach((fn) => fn()) };
}

function secuencia(s, e, cambiar) {
  const bloque = nodo("div", "secuenciador");
  const acciones = nodo("div", "etapas");
  const pie = nodo("div", "nota-etapa");
  pie.setAttribute("role", "status");
  const ir = (i) => {
    e.etapa = i;
    e.manual = false;
    const etapa = s.stages[i];
    if (etapa.applyParams)
      Object.assign(e.params, parametros, ...s.stages.slice(0, i + 1).map((p) => p.applyParams));
    if (etapa.applyLayers) e.capas = new Set(etapa.applyLayers);
    if (etapa.applyRestriction) e.restriccion = s.domainRestrictions.find((r) => r.id === etapa.applyRestriction);
    e.reflejar = !!etapa.showReflection;
    cambiar();
  };
  // El botón conserva el foco cuando se llega a un extremo por teclado.
  const anterior = boton("Anterior", () => {
    if (e.etapa > 0) ir(e.etapa - 1);
  });
  const siguiente = boton("Siguiente", () => {
    if (e.etapa + 1 < s.stages.length) ir(e.etapa + 1);
  });
  const pasos = s.stages.map(({ marker, label }, i) => {
    const b = boton(String.fromCodePoint(0x245f + marker), () => ir(i), "indicador");
    b.append(nodo("span", "solo-lector", " " + label));
    return b;
  });
  acciones.append(anterior, ...pasos, siguiente);
  const iniciales = [...e.valores];
  const parametros = { ...e.params };
  const capas = [...e.capas];
  bloque.append(
    acciones,
    pie,
    boton(
      "Reiniciar",
      () => {
        e.valores = [...iniciales];
        e.params = { ...parametros };
        e.capas = new Set(capas);
        ir(0);
      },
      "reiniciar",
    ),
  );
  function actualizar() {
    anterior.setAttribute("aria-disabled", String(e.etapa <= 0));
    siguiente.setAttribute("aria-disabled", String(e.etapa === pasos.length - 1));
    pasos.forEach((b, i) => {
      if (i === e.etapa) b.setAttribute("aria-current", "step");
      else b.removeAttribute("aria-current");
    });
    const paso = s.stages[e.etapa];
    if (s.horizontalProbe && !e.etapa && e.valores[0] !== s.horizontalProbe.value) {
      pie.replaceChildren(
        nodo("strong", "", paso.label),
        " · Compara el número de cortes antes y después de restringir el dominio.",
      );
      return;
    }
    pie.replaceChildren(
      nodo("strong", "", e.manual ? "Ajuste manual" : paso.label),
      " · " + (e.manual ? "Reinicia para volver a la curva base." : paso.note),
    );
  }
  return { bloque, actualizar, ir };
}

let contador = 0;
function barra(s, interior, pantalla, tabla, actualizarTabla) {
  const barra = nodo("div", "barra-grafica");
  if (s.views?.includes("tabla")) {
    const tabs = nodo("div", "vistas");
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", "Vista de la figura");
    const id = "grafica-" + ++contador;
    const paneles = [pantalla, tabla];
    function elegir(indice, enfocar = true) {
      paneles.forEach((panel, i) => {
        const activo = indice === i;
        panel.hidden = !activo;
        tabs.children[i].tabIndex = activo ? 0 : -1;
        tabs.children[i].setAttribute("aria-selected", String(activo));
      });
      if (indice === 1) actualizarTabla();
      if (enfocar) tabs.children[indice].focus();
    }
    paneles.forEach((panel, i) => {
      const tab = boton(i ? s.tableLabel || "Tabla" : "Gráfica", () => elegir(i));
      tab.id = id + "-tab-" + i;
      panel.id = id + "-vista-" + i;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-controls", panel.id);
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", tab.id);
      panel.tabIndex = 0;
      tab.onkeydown = (event) => {
        const destino = { ArrowLeft: 1 - i, ArrowRight: 1 - i, Home: 0, End: 1 }[event.key];
        if (destino === undefined) return;
        event.preventDefault();
        elegir(destino);
      };
      tabs.append(tab);
    });
    barra.append(tabs);
    elegir(0, false);
  }
  if (s.fullscreen) {
    // Mover el mismo contenido conserva sliders, tabla y estado al ampliar.
    const dialogo = nodo("dialog", "grafica-dialogo");
    dialogo.setAttribute("aria-label", "Figura ampliada");
    const ampliar = boton(
      "Ampliar",
      () => {
        if (dialogo.open) return dialogo.close();
        interior.parentElement.style.minHeight = interior.offsetHeight + "px";
        interior.before(dialogo);
        dialogo.append(interior);
        ampliar.textContent = "Cerrar";
        dialogo.showModal();
        ampliar.focus();
      },
      "ampliar",
    );
    dialogo.onclose = () => {
      dialogo.replaceWith(interior);
      interior.parentElement.style.removeProperty("min-height");
      ampliar.textContent = "Ampliar";
      ampliar.focus();
    };
    barra.append(ampliar);
  }
  return barra;
}

export function explorar(spec, alt, ctx = {}) {
  if (spec?.type === "transformaciones") {
    const puntos = [0, 1, 4].filter(x => Number.isFinite(valor(spec.base, x)));
    spec = { views: ["grafica", "tabla"], keyPointsBase: puntos, ...spec };
  }
  const esVector2d = spec?.type === "vectores-2d" && MODOS_VECTORES.includes(spec?.mode);
  const plano = spec?.type === "plano-sonda";
  const dibujar = esVector2d ? dibujarVectores : plano ? modos.get(spec.mode) : familias.get(spec?.type);
  if (!dibujar) return null;
  const bloque = nodo("div", "grafica");
  bloque.dataset.tipo = spec.type;
  if (spec.mode) bloque.dataset.modo = spec.mode;
  const interior = nodo("div", "explorador");
  const pantalla = nodo("div", "grafica-viva");
  const datos = nodo("div", "datos-grafica");
  datos.hidden = true;
  const lateral = nodo("div", "ajustes");
  const lectura = nodo("div", "lectura-grafica");
  lectura.setAttribute("role", "status");
  lectura.setAttribute("aria-atomic", "true");

  if (esVector2d) {
    const specBarra = { views: ["grafica", "tabla"], fullscreen: true, ...spec };
    const estado = prepararVectores(spec);
    const svg = vector("svg", "ilustracion", { viewBox: "0 0 420 420", role: "img" });
    pantalla.append(svg);
    let ultimaGeo = null;
    let resultadosIniciales = [];
    const panel = mandosVectores(spec, estado, actualizar);
    lateral.append(panel.controles, lectura, panel.ayuda);
    async function actualizarTabla() {
      const crearTabla = ctx.tabla || (await import("./comun.js")).tabla;
      datos.replaceChildren(crearTabla(datosTabla(spec, estado), spec.tableLabel || "Tabla de valores"));
    }
    function actualizar() {
      const info = dibujarVectores(svg, spec, estado, { interactivo: !ctx.compact });
      ultimaGeo = info.geo;
      panel.actualizar(info);
      svg.setAttribute("aria-label", [tituloModo(spec.mode), ...info.resultados].filter(Boolean).join(". "));
      lectura.replaceChildren(...info.resultados.map((t) => nodo("span", "", t)));
      if (!datos.hidden) actualizarTabla();
      return info;
    }
    const inicio = actualizar();
    resultadosIniciales = inicio.resultados;
    const papel = vector("svg", "ilustracion grafica-impresa", { viewBox: "0 0 420 420", role: "img" });
    dibujarVectores(papel, spec, prepararVectores(spec), { interactivo: false });
    papel.setAttribute("aria-label", [tituloModo(spec.mode), ...resultadosIniciales].filter(Boolean).join(". "));
    const impreso = valoresImpresosVectores(spec, resultadosIniciales);
    if (ctx.compact) bloque.append(pantalla, papel);
    else {
      enlazarInteraccionVectores(pantalla, svg, spec, estado, actualizar, () => ultimaGeo);
      interior.append(barra(specBarra, interior, pantalla, datos, actualizarTabla), pantalla, datos, lateral);
      bloque.append(interior, papel, impreso);
    }
    return bloque;
  }

  const estado = {
    valores: [],
    activas: spec.rules?.map(() => true),
    params: Object.fromEntries(Object.entries(spec.params || {}).map(([k, p]) => [k, p.value])),
    restriccion: spec.domainRestrictions?.find((r) => r.id === spec.defaultRestriction),
    capas: new Set(spec.defaultLayers ?? (spec.mode === "polynomial" ? ["par", "impar"] : [])),
    etapa: 0,
  };
  const panel = mandos(spec, estado, actualizar);
  const pasos = spec.stages?.length && secuencia(spec, estado, actualizar);
  const formula = nodo("div", "formula");
  if (spec.formulaTemplate) lateral.append(formula);
  lateral.append(panel.controles, lectura);
  if (pasos) lateral.append(pasos.bloque);
  async function actualizarTabla() {
    const crearTabla = ctx.tabla || (await import("./comun.js")).tabla;
    datos.replaceChildren(crearTabla(datosTabla(spec, estado), spec.tableLabel || "Valores de la gráfica"));
  }
  function actualizar() {
    panel.actualizar();
    if (pasos) pasos.actualizar();
    if (spec.formulaTemplate) formula.replaceChildren(formulaViva(spec.formulaTemplate, estado.params));
    const g = lienzo();
    const resultados = plano ? dibujar(g, spec, estado.valores, estado.activas) : dibujar(g, spec, estado);
    if (spec.mode === "bounded-range" && estado.valores[0] >= spec.probe.max - spec.probe.step)
      resultados.push("El extremo x = " + num(spec.probe.max) + " queda fuera del dominio.");
    g.svg.setAttribute("aria-label", [alt || spec.caption, ...resultados].filter(Boolean).join(". "));
    pantalla.replaceChildren(g.svg);
    lectura.replaceChildren(...resultados.map((t) => nodo("span", "", t)));
    if (!datos.hidden) actualizarTabla();
  }
  actualizar();
  const papel = pantalla.firstChild.cloneNode(true);
  papel.classList.add("grafica-impresa");
  if (alt) papel.setAttribute("aria-label", alt);
  if (ctx.compact) bloque.append(pantalla, papel);
  else {
    interior.append(barra(spec, interior, pantalla, datos, actualizarTabla), pantalla, datos, lateral);
    bloque.append(interior, papel);
    if (pasos) pasos.ir(0);
  }
  return bloque;
}
