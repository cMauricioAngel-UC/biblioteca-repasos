// Motor matemático y visual para la familia declarativa "vectores-2d" (ALGA).
// Todas las funciones matemáticas puras pueden ejecutarse sin DOM (Node / QA).
const EPS = 1e-9;
export const MIN_COMP = -6;
export const MAX_COMP = 6;
export const MIN_RANGO = 4;
export const MAX_RANGO = 14;
export const MODOS_VECTORES = ["componentes", "suma", "norma", "producto", "proyeccion"];
const DOS_VECTORES = new Set(["suma", "producto", "proyeccion"]);

const formato1 = new Intl.NumberFormat("es-ES", { useGrouping: false, maximumFractionDigits: 1 });
const formato2 = new Intl.NumberFormat("es-ES", { useGrouping: false, maximumFractionDigits: 2 });
const formato4 = new Intl.NumberFormat("es-ES", { useGrouping: false, maximumFractionDigits: 4 });

export function limpiarCero(n) {
  return Math.abs(n) < EPS ? 0 : n;
}

export function entero(valor, defecto = 0) {
  const n = Number(valor);
  if (!Number.isFinite(n)) return defecto;
  return limpiarCero(Math.max(MIN_COMP, Math.min(MAX_COMP, Math.round(n))));
}

export function normalizarVec(vec, defecto = [0, 0]) {
  if (!Array.isArray(vec) || vec.length < 2) return [entero(defecto[0]), entero(defecto[1])];
  return [entero(vec[0], defecto[0]), entero(vec[1], defecto[1])];
}

export function usaDosVectores(mode) {
  return DOS_VECTORES.has(mode);
}

export function gcd(a, b) {
  let x = Math.abs(Math.trunc(a));
  let y = Math.abs(Math.trunc(b));
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

export function reducirFraccion(num, den) {
  if (!Number.isFinite(num) || !Number.isFinite(den) || Math.abs(den) < EPS) return null;
  const n = Math.round(num);
  const d = Math.round(den);
  if (d === 0) return null;
  if (n === 0) return { num: 0, den: 1 };
  const signo = d < 0 ? -1 : 1;
  const g = gcd(n, d);
  return { num: (signo * n) / g, den: Math.abs(d) / g };
}

export function raizSimplificada(n) {
  const valor = Math.max(0, Math.round(n));
  if (valor === 0) return { k: 0, rad: 0, texto: "0", latex: "0", exacta: true };
  let k = 1;
  let rad = valor;
  for (let p = 2; p * p <= rad; p++) {
    while (rad % (p * p) === 0) {
      k *= p;
      rad /= p * p;
    }
  }
  if (rad === 1) return { k, rad: 1, texto: String(k), latex: String(k), exacta: true };
  const prefijo = k === 1 ? "" : String(k);
  return {
    k,
    rad,
    texto: prefijo + "√" + rad,
    latex: prefijo + "\\sqrt{" + rad + "}",
    exacta: false,
  };
}

export function formatearNum(n, decimales = 2) {
  if (!Number.isFinite(n)) return "—";
  const f = decimales > 2 ? formato4 : decimales === 1 ? formato1 : formato2;
  return f.format(limpiarCero(n)).replace("-", "−");
}

export function formatearPar(x, y, decimales = 2) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return "—";
  return "(" + formatearNum(x, decimales) + ";\u00a0" + formatearNum(y, decimales) + ")";
}

export function formatearFraccion(frac) {
  if (!frac) return "—";
  if (frac.den === 1) return formatearNum(frac.num, 0);
  return formatearNum(frac.num, 0) + "/" + frac.den;
}

export function formatearFraccionLatex(frac) {
  if (!frac) return "—";
  if (frac.den === 1) return String(frac.num);
  const signo = frac.num < 0 ? "-" : "";
  return signo + "\\frac{" + Math.abs(frac.num) + "}{" + frac.den + "}";
}

function latexNum(n, decimales = 2) {
  if (!Number.isFinite(n)) return "—";
  return formatearNum(n, decimales).replace("−", "-").replace(",", "{,}");
}

function mathInline(expr) {
  return "$" + expr + "$";
}

function parLatex(x, y, decimales = 2) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return "—";
  return mathInline("(" + latexNum(x, decimales) + ";\\," + latexNum(y, decimales) + ")");
}

function parFraccionTexto(par) {
  if (!par) return "—";
  return "(" + formatearFraccion(par[0]) + ";\u00a0" + formatearFraccion(par[1]) + ")";
}

function parFraccionLatex(par) {
  if (!par) return "—";
  return mathInline("\\left(" + formatearFraccionLatex(par[0]) + ";\\," + formatearFraccionLatex(par[1]) + "\\right)");
}

export function esNulo(w) {
  return Math.abs(w[0]) < EPS && Math.abs(w[1]) < EPS;
}

export function norma2(w) {
  return limpiarCero(w[0] * w[0] + w[1] * w[1]);
}

export function norma(w) {
  return limpiarCero(Math.hypot(w[0], w[1]));
}

export function dot(u, v) {
  return limpiarCero(u[0] * v[0] + u[1] * v[1]);
}

export function det2(u, v) {
  return limpiarCero(u[0] * v[1] - u[1] * v[0]);
}

export function direccionGrados(w) {
  if (esNulo(w)) return null;
  let deg = (Math.atan2(w[1], w[0]) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  if (Math.abs(deg - 360) < EPS) deg = 0;
  return limpiarCero(deg);
}

export function cuadrante(w) {
  const [x, y] = w;
  if (Math.abs(x) < EPS && Math.abs(y) < EPS) return "Origen (vector nulo)";
  if (Math.abs(y) < EPS) return x > 0 ? "Semieje +x" : "Semieje −x";
  if (Math.abs(x) < EPS) return y > 0 ? "Semieje +y" : "Semieje −y";
  if (x > 0 && y > 0) return "Cuadrante I (+, +)";
  if (x < 0 && y > 0) return "Cuadrante II (−, +)";
  if (x < 0 && y < 0) return "Cuadrante III (−, −)";
  return "Cuadrante IV (+, −)";
}

export function tituloModo(mode) {
  return (
    {
      componentes: "Componentes y dirección en ℝ²",
      suma: "Suma y resta vectorial en ℝ²",
      norma: "Módulo, versor y dirección en ℝ²",
      producto: "Producto escalar, ángulo y ortogonalidad",
      proyeccion: "Proyección ortogonal y descomposición en ℝ²",
    }[mode] || "Vectores en ℝ²"
  );
}

function describirDesplazamiento([x, y]) {
  if (x === 0 && y === 0) return "Sin desplazamiento (vector nulo)";
  const partes = [];
  if (x !== 0) partes.push(Math.abs(x) + (x > 0 ? " a la derecha" : " a la izquierda"));
  if (y !== 0) partes.push(Math.abs(y) + (y > 0 ? " hacia arriba" : " hacia abajo"));
  return partes.join(" y ");
}

function formatearNormaExacta(raiz, valor) {
  return raiz.exacta ? raiz.texto : raiz.texto + " ≈ " + formatearNum(valor, 2);
}

function formatearNormaLatex(raiz, valor) {
  return raiz.exacta
    ? mathInline(raiz.latex)
    : mathInline(raiz.latex + " \\approx " + latexNum(valor, 2));
}

export function calcularVector2D(mode, uRaw, vRaw = [0, 0]) {
  const u = normalizarVec(uRaw, [3, 2]);
  const v = normalizarVec(vRaw, [2, 6]);
  const uNulo = esNulo(u);
  const vNulo = esNulo(v);
  const uN2 = norma2(u);
  const vN2 = norma2(v);
  const uNorm = norma(u);
  const vNorm = norma(v);
  const uNormExacta = raizSimplificada(uN2);
  const vNormExacta = raizSimplificada(vN2);

  if (mode === "componentes") {
    const dirDeg = direccionGrados(u);
    const dirRad = dirDeg == null ? null : (dirDeg * Math.PI) / 180;
    return {
      mode,
      u,
      uNulo,
      normaU2: uN2,
      normaU: uNorm,
      normaUExacta: uNormExacta,
      direccionDeg: dirDeg,
      direccionRad: dirRad,
      ubicacion: cuadrante(u),
      desplazamiento: describirDesplazamiento(u),
      opuesto: [limpiarCero(-u[0]), limpiarCero(-u[1])],
    };
  }

  if (mode === "suma") {
    const suma = [limpiarCero(u[0] + v[0]), limpiarCero(u[1] + v[1])];
    const resta = [limpiarCero(u[0] - v[0]), limpiarCero(u[1] - v[1])];
    const sumaN2 = norma2(suma);
    const restaN2 = norma2(resta);
    const normaSuma = norma(suma);
    const normaResta = norma(resta);
    const det = det2(u, v);
    const prod = dot(u, v);
    const sumaNula = esNulo(suma);
    const restaNula = esNulo(resta);
    const paralelos = !uNulo && !vNulo && det === 0;
    let relacion;
    if (uNulo && vNulo) relacion = "Ambos vectores son nulos";
    else if (uNulo) relacion = "u es nulo: u + v = v y u − v = −v";
    else if (vNulo) relacion = "v es nulo: u + v = u y u − v = u";
    else if (sumaNula) relacion = "Vectores opuestos (paralelos, u + v = 0)";
    else if (restaNula) relacion = "Vectores iguales (paralelos, u − v = 0)";
    else if (paralelos && prod > 0) relacion = "Paralelos del mismo sentido (u₁v₂ − u₂v₁ = 0)";
    else if (paralelos && prod < 0) relacion = "Paralelos de sentidos opuestos (u₁v₂ − u₂v₁ = 0)";
    else relacion = "No paralelos (área del paralelogramo = " + Math.abs(det) + ")";
    return {
      mode,
      u,
      v,
      uNulo,
      vNulo,
      suma,
      resta,
      sumaNula,
      restaNula,
      normaU2: uN2,
      normaU: uNorm,
      normaUExacta: uNormExacta,
      normaV2: vN2,
      normaV: vNorm,
      normaVExacta: vNormExacta,
      normaSuma2: sumaN2,
      normaSuma,
      normaSumaExacta: raizSimplificada(sumaN2),
      normaResta2: restaN2,
      normaResta,
      normaRestaExacta: raizSimplificada(restaN2),
      det,
      paralelos,
      relacion,
      desigualdadTriangular: normaSuma <= uNorm + vNorm + EPS,
    };
  }

  if (mode === "norma") {
    const dirDeg = direccionGrados(u);
    const dirRad = dirDeg == null ? null : (dirDeg * Math.PI) / 180;
    const unitario = uNulo ? null : [limpiarCero(u[0] / uNorm), limpiarCero(u[1] / uNorm)];
    const unitarioExacto =
      uNulo || !uNormExacta.exacta
        ? null
        : [reducirFraccion(u[0], uNormExacta.k), reducirFraccion(u[1], uNormExacta.k)];
    const normaUnitario = unitario ? norma(unitario) : null;
    const arctanCalc = uNulo || u[0] === 0 ? null : limpiarCero((Math.atan(u[1] / u[0]) * 180) / Math.PI);
    const anguloRef = arctanCalc == null ? null : Math.abs(arctanCalc);
    let notaCuadrante;
    if (uNulo) notaCuadrante = "Sin dirección: el vector nulo no tiene ángulo";
    else if (u[0] === 0) notaCuadrante = "Sobre el eje vertical (x = 0, no se evalúa y/x)";
    else if (u[1] === 0) notaCuadrante = u[0] > 0 ? "Sobre semieje +x (θ = 0°)" : "Sobre semieje −x (θ = 180°)";
    else if (u[0] < 0 && u[1] > 0)
      notaCuadrante = "arctan(y/x) = " + formatearNum(arctanCalc) + "° → sumar 180° (C-II)";
    else if (u[0] < 0 && u[1] < 0)
      notaCuadrante = "arctan(y/x) = " + formatearNum(arctanCalc) + "° → sumar 180° (C-III)";
    else if (u[0] > 0 && u[1] < 0)
      notaCuadrante = "arctan(y/x) = " + formatearNum(arctanCalc) + "° → sumar 360° (C-IV)";
    else notaCuadrante = "arctan(y/x) = " + formatearNum(arctanCalc) + "° coincide directo (C-I)";

    return {
      mode,
      u,
      uNulo,
      normaU2: uN2,
      normaU: uNorm,
      normaUExacta: uNormExacta,
      unitario,
      unitarioExacto,
      normaUnitario,
      esUnitario: uN2 === 1,
      direccionDeg: dirDeg,
      direccionRad: dirRad,
      ubicacion: cuadrante(u),
      arctanCalc,
      anguloRef,
      requiereAjuste180: !uNulo && u[0] < 0,
      notaCuadrante,
    };
  }

  if (mode === "producto") {
    const prod = dot(u, v);
    const det = det2(u, v);
    const areaParalelogramo = Math.abs(det);
    const uPerp = [limpiarCero(-u[1]), limpiarCero(u[0])];
    let cosTheta = null;
    let anguloDeg = null;
    let anguloRad = null;
    let ortogonales = false;
    let clasificacion;
    if (uNulo || vNulo) {
      ortogonales = true;
      clasificacion = "Vector nulo: ángulo indefinido (u · v = 0 por convenio algebraico)";
    } else if (prod === 0) {
      cosTheta = 0;
      anguloDeg = 90;
      anguloRad = Math.PI / 2;
      ortogonales = true;
      clasificacion = "Ortogonales (90°)";
    } else if (det === 0 && prod > 0) {
      cosTheta = 1;
      anguloDeg = 0;
      anguloRad = 0;
      clasificacion = "Paralelos del mismo sentido (0°)";
    } else if (det === 0 && prod < 0) {
      cosTheta = -1;
      anguloDeg = 180;
      anguloRad = Math.PI;
      clasificacion = "Paralelos de sentidos opuestos (180°)";
    } else {
      cosTheta = Math.max(-1, Math.min(1, prod / (uNorm * vNorm)));
      anguloRad = Math.acos(cosTheta);
      anguloDeg = (anguloRad * 180) / Math.PI;
      clasificacion = prod > 0 ? "Ángulo agudo (u · v > 0)" : "Ángulo obtuso (u · v < 0)";
    }
    return {
      mode,
      u,
      v,
      uNulo,
      vNulo,
      normaU2: uN2,
      normaU: uNorm,
      normaUExacta: uNormExacta,
      normaV2: vN2,
      normaV: vNorm,
      normaVExacta: vNormExacta,
      producto: prod,
      det,
      areaParalelogramo,
      uPerp,
      cosTheta,
      anguloDeg,
      anguloRad,
      ortogonales,
      clasificacion,
    };
  }

  // mode === "proyeccion"
  const prod = dot(u, v);
  const det = det2(u, v);
  if (vNulo) {
    return {
      mode: "proyeccion",
      u,
      v,
      uNulo,
      vNulo: true,
      definida: false,
      normaU2: uN2,
      normaU: uNorm,
      normaUExacta: uNormExacta,
      normaV2: 0,
      normaV: 0,
      normaVExacta: vNormExacta,
      producto: 0,
      escalar: null,
      escalarFrac: null,
      componente: null,
      proyeccion: null,
      proyeccionExacta: null,
      ortogonal: null,
      ortogonalExacta: null,
      normaProy: null,
      normaOrt: null,
      normaProy2: null,
      normaOrt2: null,
      controlOrtogonal: null,
      sumaCuadrados: null,
      ortogonales: false,
      paralelos: false,
      estado: "Vector guía v nulo: proyección y componente no definidas (‖v‖ = 0)",
    };
  }

  const escalar = prod / vN2;
  const escalarFrac = reducirFraccion(prod, vN2);
  const componente = limpiarCero(prod / vNorm);
  const proyeccion = [limpiarCero(escalar * v[0]), limpiarCero(escalar * v[1])];
  const proyeccionExacta = [reducirFraccion(prod * v[0], vN2), reducirFraccion(prod * v[1], vN2)];
  const ortogonal = [limpiarCero(u[0] - proyeccion[0]), limpiarCero(u[1] - proyeccion[1])];
  const ortogonalExacta = [
    reducirFraccion(u[0] * vN2 - prod * v[0], vN2),
    reducirFraccion(u[1] * vN2 - prod * v[1], vN2),
  ];
  const normaProy2 = norma2(proyeccion);
  const normaOrt2 = norma2(ortogonal);
  const normaProy = norma(proyeccion);
  const normaOrt = norma(ortogonal);
  const controlOrtogonal = limpiarCero(dot(ortogonal, v));
  const sumaCuadrados = limpiarCero(normaProy2 + normaOrt2);
  const ortogonales = prod === 0;
  const paralelos = det === 0;
  let estado;
  if (uNulo) estado = "u es nulo: proyección nula (0; 0) y residuo u⊥ = (0; 0)";
  else if (ortogonales) estado = "Ortogonales (u · v = 0): proyección nula (0; 0) y u⊥ = u";
  else if (paralelos) estado = "Paralelos: toda la flecha recae sobre v (proy_v(u) = u, u⊥ = 0)";
  else if (prod > 0) estado = "Ángulo agudo: sombra en el mismo sentido que v (Comp > 0)";
  else estado = "Ángulo obtuso: sombra en sentido opuesto a v (Comp < 0)";

  return {
    mode: "proyeccion",
    u,
    v,
    uNulo,
    vNulo: false,
    definida: true,
    normaU2: uN2,
    normaU: uNorm,
    normaUExacta: uNormExacta,
    normaV2: vN2,
    normaV: vNorm,
    normaVExacta: vNormExacta,
    producto: prod,
    escalar: limpiarCero(escalar),
    escalarFrac,
    componente,
    proyeccion,
    proyeccionExacta,
    ortogonal,
    ortogonalExacta,
    normaProy,
    normaOrt,
    normaProy2,
    normaOrt2,
    controlOrtogonal,
    sumaCuadrados,
    ortogonales,
    paralelos,
    estado,
  };
}

export function rangoMinimo(mode, calc, opts = {}) {
  const puntos = [calc.u];
  if (mode === "componentes" && opts.mostrarOpuesto) puntos.push(calc.opuesto);
  if (mode === "norma") puntos.push([1, 1], [-1, -1]);
  if (mode === "suma") {
    puntos.push(calc.v);
    const vista = opts.vistaSuma || "ambas";
    if (vista !== "resta") puntos.push(calc.suma);
    if (vista !== "suma") puntos.push(calc.resta, [-calc.v[0], -calc.v[1]]);
  }
  if (mode === "producto") {
    puntos.push(calc.v);
    if (opts.mostrarPerp) puntos.push(calc.uPerp);
  }
  if (mode === "proyeccion") {
    puntos.push(calc.v);
    if (calc.definida) puntos.push(calc.proyeccion);
  }
  let maximo = 2;
  for (const [x, y] of puntos) {
    if (Number.isFinite(x)) maximo = Math.max(maximo, Math.abs(x));
    if (Number.isFinite(y)) maximo = Math.max(maximo, Math.abs(y));
  }
  return Math.min(MAX_RANGO, Math.max(MIN_RANGO, Math.ceil(maximo) + 1));
}

export function resumenLectura(mode, calc) {
  if (mode === "componentes") {
    if (calc.uNulo) {
      return [
        "u = (0; 0) · uₓ = 0, uᵧ = 0",
        "‖u‖ = 0 · Vector nulo (dirección indefinida)",
      ];
    }
    return [
      "u = " + formatearPar(calc.u[0], calc.u[1], 0) + " · " + calc.desplazamiento,
      "‖u‖ = " + formatearNormaExacta(calc.normaUExacta, calc.normaU) + " · " + calc.ubicacion,
      "Dirección θ = " + formatearNum(calc.direccionDeg) + "° (" + formatearNum(calc.direccionRad) + " rad)",
    ];
  }

  if (mode === "suma") {
    return [
      "u = " + formatearPar(calc.u[0], calc.u[1], 0) + " · v = " + formatearPar(calc.v[0], calc.v[1], 0),
      "u + v = " +
        formatearPar(calc.suma[0], calc.suma[1], 0) +
        " · ‖u + v‖ = " +
        formatearNormaExacta(calc.normaSumaExacta, calc.normaSuma),
      "u − v = " +
        formatearPar(calc.resta[0], calc.resta[1], 0) +
        " · ‖u − v‖ = " +
        formatearNormaExacta(calc.normaRestaExacta, calc.normaResta),
      calc.relacion,
    ];
  }

  if (mode === "norma") {
    if (calc.uNulo) {
      return [
        "u = (0; 0) · ‖u‖ = 0",
        "Versor û no definido (no se puede dividir entre 0)",
        calc.notaCuadrante,
      ];
    }
    const exacto = calc.unitarioExacto ? parFraccionTexto(calc.unitarioExacto) + " = " : "";
    return [
      "u = " +
        formatearPar(calc.u[0], calc.u[1], 0) +
        " · ‖u‖ = " +
        formatearNormaExacta(calc.normaUExacta, calc.normaU),
      "Versor û = " + exacto + formatearPar(calc.unitario[0], calc.unitario[1], 3) + " · ‖û‖ = 1",
      "θ = " + formatearNum(calc.direccionDeg) + "° (" + formatearNum(calc.direccionRad) + " rad) · " + calc.ubicacion,
      calc.notaCuadrante,
    ];
  }

  if (mode === "producto") {
    const lineas = [
      "u = " + formatearPar(calc.u[0], calc.u[1], 0) + " · v = " + formatearPar(calc.v[0], calc.v[1], 0),
      "u · v = " + formatearNum(calc.producto, 0) + " · " + calc.clasificacion,
    ];
    if (calc.anguloDeg != null) {
      lineas.push(
        "θ = " +
          formatearNum(calc.anguloDeg) +
          "° · cos θ = " +
          formatearNum(calc.cosTheta, 3) +
          " · Área |u₁v₂ − u₂v₁| = " +
          formatearNum(calc.areaParalelogramo, 0),
      );
    } else {
      lineas.push("Área |u₁v₂ − u₂v₁| = 0 · Giro +90° u⊥ = " + formatearPar(calc.uPerp[0], calc.uPerp[1], 0));
    }
    if (calc.anguloDeg != null) {
      lineas.push("Giro +90°: u⊥ = " + formatearPar(calc.uPerp[0], calc.uPerp[1], 0));
    }
    return lineas;
  }

  // proyeccion
  if (!calc.definida) {
    return [
      "u = " + formatearPar(calc.u[0], calc.u[1], 0) + " · v = (0; 0)",
      calc.estado,
      "Cambia al menos una componente de v para proyectar u sobre su recta guía.",
    ];
  }
  const proyTxt =
    parFraccionTexto(calc.proyeccionExacta) +
    (calc.proyeccionExacta.some((f) => f.den > 1) ? " ≈ " + formatearPar(calc.proyeccion[0], calc.proyeccion[1], 2) : "");
  const ortTxt =
    parFraccionTexto(calc.ortogonalExacta) +
    (calc.ortogonalExacta.some((f) => f.den > 1) ? " ≈ " + formatearPar(calc.ortogonal[0], calc.ortogonal[1], 2) : "");
  return [
    "u = " +
      formatearPar(calc.u[0], calc.u[1], 0) +
      " · v = " +
      formatearPar(calc.v[0], calc.v[1], 0) +
      " · u · v = " +
      formatearNum(calc.producto, 0),
    "Comp_v(u) = " + formatearNum(calc.componente, 2) + " · proy_v(u) = " + proyTxt,
    "u⊥ = " + ortTxt + " · u⊥ · v = " + formatearNum(calc.controlOrtogonal, 2),
    "Pitágoras: " +
      formatearNum(calc.normaProy2, 2) +
      " + " +
      formatearNum(calc.normaOrt2, 2) +
      " = " +
      formatearNum(calc.normaU2, 0) +
      " = ‖u‖² · " +
      calc.estado,
  ];
}

export function tablaVectores(spec, estado) {
  const mode = spec.mode;
  const c = calcularVector2D(mode, estado.u, estado.v);

  if (mode === "componentes") {
    return {
      columns: ["Magnitud", "Valor", "Lectura geométrica"],
      rows: [
        ["Vector $\\mathbf{u}$", parLatex(c.u[0], c.u[1], 0), c.desplazamiento],
        ["Componente horizontal $u_x$", mathInline(latexNum(c.u[0], 0)), c.u[0] === 0 ? "Sin avance en $x$" : c.u[0] > 0 ? "Hacia $+x$" : "Hacia $-x$"],
        ["Componente vertical $u_y$", mathInline(latexNum(c.u[1], 0)), c.u[1] === 0 ? "Sin cambio en $y$" : c.u[1] > 0 ? "Hacia $+y$" : "Hacia $-y$"],
        ["Módulo $\\|\\mathbf{u}\\|$", formatearNormaLatex(c.normaUExacta, c.normaU), c.uNulo ? "Longitud cero" : "Hipotenusa $\\sqrt{u_x^2+u_y^2}$"],
        [
          "Dirección $\\theta$",
          c.direccionDeg == null ? "No definida" : mathInline(latexNum(c.direccionDeg) + "^\\circ"),
          c.direccionRad == null ? "El vector nulo carece de dirección" : mathInline(latexNum(c.direccionRad) + "\\text{ rad}") + " · " + c.ubicacion,
        ],
        ["Opuesto $-\\mathbf{u}$", parLatex(c.opuesto[0], c.opuesto[1], 0), "Invierte ambos signos y conserva la longitud"],
      ],
    };
  }

  if (mode === "suma") {
    return {
      columns: ["Expresión", "Componentes", "Módulo / criterio"],
      rows: [
        ["$\\mathbf{u}$", parLatex(c.u[0], c.u[1], 0), formatearNormaLatex(c.normaUExacta, c.normaU)],
        ["$\\mathbf{v}$", parLatex(c.v[0], c.v[1], 0), formatearNormaLatex(c.normaVExacta, c.normaV)],
        ["Suma $\\mathbf{u}+\\mathbf{v}$", parLatex(c.suma[0], c.suma[1], 0), formatearNormaLatex(c.normaSumaExacta, c.normaSuma)],
        ["Resta $\\mathbf{u}-\\mathbf{v}$", parLatex(c.resta[0], c.resta[1], 0), formatearNormaLatex(c.normaRestaExacta, c.normaResta)],
        [
          "Desigualdad triangular",
          mathInline(latexNum(c.normaSuma) + " \\le " + latexNum(c.normaU + c.normaV)),
          "$\\|\\mathbf{u}+\\mathbf{v}\\| \\le \\|\\mathbf{u}\\|+\\|\\mathbf{v}\\|$",
        ],
        ["Producto cruzado $u_1v_2-u_2v_1$", mathInline(latexNum(c.det, 0)), c.relacion],
      ],
    };
  }

  if (mode === "norma") {
    return {
      columns: ["Magnitud", "Valor", "Verificación"],
      rows: [
        ["Vector $\\mathbf{u}$", parLatex(c.u[0], c.u[1], 0), c.ubicacion],
        ["Norma al cuadrado $\\|\\mathbf{u}\\|^2$", mathInline(latexNum(c.normaU2, 0)), "$u_x^2 + u_y^2$"],
        ["Módulo $\\|\\mathbf{u}\\|$", formatearNormaLatex(c.normaUExacta, c.normaU), c.uNulo ? "Vector nulo" : c.esUnitario ? "Ya tiene norma 1" : "Escala la longitud"],
        [
          "Versor $\\hat{\\mathbf{u}}=\\mathbf{u}/\\|\\mathbf{u}\\|$",
          c.uNulo
            ? "No definido"
            : c.unitarioExacto
              ? parFraccionLatex(c.unitarioExacto) + " $\\approx$ " + parLatex(c.unitario[0], c.unitario[1], 3)
              : parLatex(c.unitario[0], c.unitario[1], 3),
          c.uNulo ? "División entre cero prohibida" : "$\\|\\hat{\\mathbf{u}}\\| = 1$ sobre la circunferencia unitaria",
        ],
        [
          "Dirección $\\theta\\in[0^\\circ,360^\\circ)$",
          c.direccionDeg == null ? "No definida" : mathInline(latexNum(c.direccionDeg) + "^\\circ"),
          c.direccionRad == null ? "Sin dirección" : mathInline(latexNum(c.direccionRad) + "\\text{ rad}"),
        ],
        ["Control de cuadrante", c.arctanCalc == null ? "—" : mathInline("\\arctan(y/x)=" + latexNum(c.arctanCalc) + "^\\circ"), c.notaCuadrante],
      ],
    };
  }

  if (mode === "producto") {
    return {
      columns: ["Magnitud", "Valor", "Interpretación"],
      rows: [
        ["Vector $\\mathbf{u}$", parLatex(c.u[0], c.u[1], 0), "$\\|\\mathbf{u}\\|=$ " + formatearNormaLatex(c.normaUExacta, c.normaU)],
        ["Vector $\\mathbf{v}$", parLatex(c.v[0], c.v[1], 0), "$\\|\\mathbf{v}\\|=$ " + formatearNormaLatex(c.normaVExacta, c.normaV)],
        ["Producto escalar $\\mathbf{u}\\cdot\\mathbf{v}$", mathInline(latexNum(c.producto, 0)), c.clasificacion],
        [
          "Coseno $\\cos\\theta$",
          c.cosTheta == null ? "No definido" : mathInline(latexNum(c.cosTheta, 3)),
          c.cosTheta == null ? "Uno de los vectores es nulo" : "$|\\cos\\theta| \\le 1$ (Cauchy-Schwarz)",
        ],
        [
          "Ángulo $\\theta$",
          c.anguloDeg == null ? "No definido" : mathInline(latexNum(c.anguloDeg) + "^\\circ"),
          c.anguloRad == null ? "—" : mathInline(latexNum(c.anguloRad) + "\\text{ rad}"),
        ],
        ["Giro $+90^\\circ$ ($\\mathbf{u}^\\perp$)", parLatex(c.uPerp[0], c.uPerp[1], 0), "$\\mathbf{u}\\cdot\\mathbf{u}^\\perp = 0$"],
        [
          "Producto cruz en $XY$",
          mathInline(latexNum(c.det, 0) + "\\mathbf{k}"),
          "Área del paralelogramo: " + mathInline(latexNum(c.areaParalelogramo, 0)),
        ],
      ],
    };
  }

  // proyeccion
  if (!c.definida) {
    return {
      columns: ["Magnitud", "Valor", "Diagnóstico"],
      rows: [
        ["Vector proyectado $\\mathbf{u}$", parLatex(c.u[0], c.u[1], 0), "$\\|\\mathbf{u}\\|=$ " + formatearNormaLatex(c.normaUExacta, c.normaU)],
        ["Vector guía $\\mathbf{v}$", parLatex(0, 0, 0), "$\\|\\mathbf{v}\\|^2 = 0$"],
        ["Componente $\\operatorname{Comp}_{\\mathbf{v}}\\mathbf{u}$", "No definida", "Requiere $\\mathbf{v} \\ne \\mathbf{0}$"],
        ["Proyección $\\operatorname{proy}_{\\mathbf{v}}\\mathbf{u}$", "No definida", "No se puede dividir entre $\\|\\mathbf{v}\\|^2 = 0$"],
        ["Residuo $\\mathbf{u}_\\perp$", "No definido", "Ajusta $\\mathbf{v}$ fuera del origen"],
      ],
    };
  }
  return {
    columns: ["Magnitud", "Exacto", "Decimal / control"],
    rows: [
      ["Vector $\\mathbf{u}$", parLatex(c.u[0], c.u[1], 0), "$\\|\\mathbf{u}\\|^2=$ " + mathInline(latexNum(c.normaU2, 0))],
      ["Guía $\\mathbf{v}$", parLatex(c.v[0], c.v[1], 0), "$\\|\\mathbf{v}\\|^2=$ " + mathInline(latexNum(c.normaV2, 0))],
      ["Producto $\\mathbf{u}\\cdot\\mathbf{v}$", mathInline(latexNum(c.producto, 0)), c.estado],
      [
        "Factor $\\frac{\\mathbf{u}\\cdot\\mathbf{v}}{\\|\\mathbf{v}\\|^2}$",
        mathInline(formatearFraccionLatex(c.escalarFrac)),
        mathInline(latexNum(c.escalar, 3)),
      ],
      [
        "Componente $\\operatorname{Comp}_{\\mathbf{v}}\\mathbf{u}$",
        mathInline("\\frac{" + c.producto + "}{" + c.normaVExacta.latex + "}"),
        mathInline(latexNum(c.componente, 2)),
      ],
      [
        "Proyección $\\operatorname{proy}_{\\mathbf{v}}\\mathbf{u}$",
        parFraccionLatex(c.proyeccionExacta),
        parLatex(c.proyeccion[0], c.proyeccion[1], 2),
      ],
      [
        "Componente ortogonal $\\mathbf{u}_\\perp$",
        parFraccionLatex(c.ortogonalExacta),
        parLatex(c.ortogonal[0], c.ortogonal[1], 2),
      ],
      [
        "Control ortogonal $\\mathbf{u}_\\perp\\cdot\\mathbf{v}$",
        mathInline("0"),
        "Confirmado: " + mathInline(latexNum(c.controlOrtogonal, 2)),
      ],
      [
        "Control pitagórico",
        mathInline("\\|\\operatorname{proy}_{\\mathbf{v}}\\mathbf{u}\\|^2 + \\|\\mathbf{u}_\\perp\\|^2 = \\|\\mathbf{u}\\|^2"),
        mathInline(latexNum(c.normaProy2, 2) + " + " + latexNum(c.normaOrt2, 2) + " = " + latexNum(c.normaU2, 0)),
      ],
    ],
  };
}

// --- Capa visual SVG y controles (solo se ejecuta en navegador) ---

const SVG_NS = "http://www.w3.org/2000/svg";
const VB_SIZE = 420;
const PLOT_L = 48;
const PLOT_T = 34;
const PLOT_S = 332;
const PLOT_R = PLOT_L + PLOT_S;
const PLOT_B = PLOT_T + PLOT_S;

function domNodo(tag, clase, texto) {
  const e = document.createElement(tag);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function svgNodo(tag, clase, attrs = {}) {
  const e = document.createElementNS(SVG_NS, tag);
  if (clase) e.setAttribute("class", clase);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

export function prepararVectores(spec) {
  const u = normalizarVec(spec.u, [3, 2]);
  const v = usaDosVectores(spec.mode) ? normalizarVec(spec.v, [2, 6]) : [0, 0];
  const calc = calcularVector2D(spec.mode, u, v);
  const minR = rangoMinimo(spec.mode, calc, { vistaSuma: "ambas" });
  const rangoInicial = Math.min(MAX_RANGO, Math.max(minR, spec.range || 6));
  return {
    u: [...u],
    v: [...v],
    inicialU: [...u],
    inicialV: [...v],
    rango: rangoInicial,
    rangoInicial,
    rangoManual: false,
    vistaSuma: "ambas",
    mostrarOpuesto: false,
    mostrarPerp: false,
    activo: "u",
  };
}

function pasoRejilla(R) {
  return R <= 8 ? 1 : 2;
}

function pasoMarcas(R) {
  if (R <= 5) return 1;
  if (R <= 10) return 2;
  return 3;
}

function flechaSvg(contenedor, x1, y1, x2, y2, clase) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1.5) {
    contenedor.append(svgNodo("circle", "vec-origen-nulo " + clase, { cx: x1.toFixed(2), cy: y1.toFixed(2), r: 4.5 }));
    return;
  }
  const ux = dx / len;
  const uy = dy / len;
  const headLen = Math.min(11, Math.max(6, len * 0.42));
  const headHalf = headLen * 0.42;
  const sx = x2 - ux * headLen * 0.72;
  const sy = y2 - uy * headLen * 0.72;
  contenedor.append(
    svgNodo("line", "vec-trazo " + clase, {
      x1: x1.toFixed(2),
      y1: y1.toFixed(2),
      x2: sx.toFixed(2),
      y2: sy.toFixed(2),
    }),
  );
  const bx = x2 - ux * headLen;
  const by = y2 - uy * headLen;
  const p1 = x2.toFixed(2) + "," + y2.toFixed(2);
  const p2 = (bx - uy * headHalf).toFixed(2) + "," + (by + ux * headHalf).toFixed(2);
  const p3 = (bx + uy * headHalf).toFixed(2) + "," + (by - ux * headHalf).toFixed(2);
  contenedor.append(svgNodo("polygon", "vec-punta " + clase, { points: p1 + " " + p2 + " " + p3 }));
}

function cuadroRecto(contenedor, ox, oy, d1, d2, tam = 9, clase = "vec-recto") {
  const l1 = Math.hypot(d1[0], d1[1]);
  const l2 = Math.hypot(d2[0], d2[1]);
  if (l1 < EPS || l2 < EPS) return;
  const u1x = (d1[0] / l1) * tam;
  const u1y = (d1[1] / l1) * tam;
  const u2x = (d2[0] / l2) * tam;
  const u2y = (d2[1] / l2) * tam;
  const d =
    "M " +
    (ox + u1x).toFixed(2) +
    " " +
    (oy + u1y).toFixed(2) +
    " L " +
    (ox + u1x + u2x).toFixed(2) +
    " " +
    (oy + u1y + u2y).toFixed(2) +
    " L " +
    (ox + u2x).toFixed(2) +
    " " +
    (oy + u2y).toFixed(2);
  contenedor.append(svgNodo("path", clase, { d }));
}

function arcoDireccion(contenedor, cx, cy, r, deg, clase = "vec-arco") {
  if (deg == null || deg < 1 || r < 8) return;
  const rad = (deg * Math.PI) / 180;
  const x1 = cx + r;
  const y1 = cy;
  const x2 = cx + r * Math.cos(rad);
  const y2 = cy - r * Math.sin(rad);
  const grande = deg > 180 ? 1 : 0;
  const d =
    "M " +
    x1.toFixed(2) +
    " " +
    y1.toFixed(2) +
    " A " +
    r.toFixed(2) +
    " " +
    r.toFixed(2) +
    " 0 " +
    grande +
    " 0 " +
    x2.toFixed(2) +
    " " +
    y2.toFixed(2);
  contenedor.append(svgNodo("path", clase, { d }));
}

function arcoEntre(contenedor, cx, cy, r, u, v, clase = "vec-arco") {
  if (esNulo(u) || esNulo(v) || r < 8) return null;
  const a1 = Math.atan2(u[1], u[0]);
  const delta = Math.atan2(det2(u, v), dot(u, v));
  if (Math.abs(delta) < 0.02) return a1;
  const a2 = Math.abs(Math.abs(delta) - Math.PI) < 1e-6 ? a1 + Math.PI : a1 + delta;
  const sweep = delta > 0 || Math.abs(Math.abs(delta) - Math.PI) < 1e-6 ? 0 : 1;
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy - r * Math.sin(a1);
  const x2 = cx + r * Math.cos(a2);
  const y2 = cy - r * Math.sin(a2);
  const sector =
    "M " +
    cx.toFixed(2) +
    " " +
    cy.toFixed(2) +
    " L " +
    x1.toFixed(2) +
    " " +
    y1.toFixed(2) +
    " A " +
    r.toFixed(2) +
    " " +
    r.toFixed(2) +
    " 0 0 " +
    sweep +
    " " +
    x2.toFixed(2) +
    " " +
    y2.toFixed(2) +
    " Z";
  contenedor.append(svgNodo("path", "vec-sector", { d: sector }));
  const arco =
    "M " +
    x1.toFixed(2) +
    " " +
    y1.toFixed(2) +
    " A " +
    r.toFixed(2) +
    " " +
    r.toFixed(2) +
    " 0 0 " +
    sweep +
    " " +
    x2.toFixed(2) +
    " " +
    y2.toFixed(2);
  contenedor.append(svgNodo("path", clase, { d: arco }));
  return a1 + (Math.abs(Math.abs(delta) - Math.PI) < 1e-6 ? Math.PI / 2 : delta / 2);
}

function posicionarEtiquetas(svg, etiquetas) {
  const ancho = (txt) => Math.max(18, txt.length * 7.6 + 8);
  const items = etiquetas.map((e) => ({ ...e, w: ancho(e.texto) }));
  const acotar = (it) => {
    it.x = Math.max(PLOT_L + it.w / 2 + 3, Math.min(PLOT_R - it.w / 2 - 3, it.x));
    it.y = Math.max(PLOT_T + 15, Math.min(PLOT_B - 6, it.y));
  };
  for (const it of items) acotar(it);
  for (let paso = 0; paso < 8; paso++) {
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minX = (a.w + b.w) / 2 + 4;
        const minY = 17;
        if (Math.abs(dx) < minX && Math.abs(dy) < minY) {
          const empujeY = (minY - Math.abs(dy)) / 2 + 1;
          const dir = dy === 0 ? (i % 2 ? -1 : 1) : Math.sign(dy);
          a.y -= dir * empujeY;
          b.y += dir * empujeY;
          acotar(a);
          acotar(b);
        }
      }
    }
  }
  for (const it of items) {
    const t = svgNodo("text", "vec-etiqueta " + (it.clase || ""), {
      x: it.x.toFixed(1),
      y: it.y.toFixed(1),
      "text-anchor": "middle",
    });
    t.textContent = it.texto;
    svg.append(t);
  }
}

function etiquetaDesdePunta(x1, y1, x2, y2, texto, clase, extra = 16) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1.5) return { x: x2 + 16, y: y2 - 12, texto, clase };
  const ux = dx / len;
  const uy = dy / len;
  return {
    x: x2 + ux * extra,
    y: y2 + uy * extra + 4,
    texto,
    clase,
  };
}

function etiquetaEnMedio(x1, y1, x2, y2, texto, clase, lado = 1, offset = 14) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * lado;
  const ny = (dx / len) * lado;
  return {
    x: (x1 + x2) / 2 + nx * offset,
    y: (y1 + y2) / 2 + ny * offset + 4,
    texto,
    clase,
  };
}

function rectaSoporte(contenedor, X, Y, R, v) {
  if (esNulo(v)) return;
  const [vx, vy] = v;
  const ts = [];
  if (Math.abs(vx) > EPS) {
    for (const bx of [-R, R]) {
      const t = bx / vx;
      const y = t * vy;
      if (Math.abs(y) <= R + EPS) ts.push(t);
    }
  }
  if (Math.abs(vy) > EPS) {
    for (const by of [-R, R]) {
      const t = by / vy;
      const x = t * vx;
      if (Math.abs(x) <= R + EPS) ts.push(t);
    }
  }
  if (ts.length < 2) return;
  const tMin = Math.min(...ts);
  const tMax = Math.max(...ts);
  contenedor.append(
    svgNodo("line", "vec-recta-guia", {
      x1: X(tMin * vx).toFixed(2),
      y1: Y(tMin * vy).toFixed(2),
      x2: X(tMax * vx).toFixed(2),
      y2: Y(tMax * vy).toFixed(2),
    }),
  );
}

export function dibujarVectores(svg, spec, estado, { interactivo = true } = {}) {
  const mode = spec.mode;
  const calc = calcularVector2D(mode, estado.u, estado.v);
  const minR = rangoMinimo(mode, calc, estado);
  const R = estado.rangoManual ? Math.max(minR, Math.min(MAX_RANGO, estado.rango)) : Math.max(estado.rangoInicial, minR);
  estado.rango = R;

  // Escala isotrópica estricta (1 unidad en x === 1 unidad en y, sin deformación).
  const pxPorUnidad = PLOT_S / (2 * R);
  const cx = PLOT_L + PLOT_S / 2;
  const cy = PLOT_T + PLOT_S / 2;
  const X = (x) => cx + x * pxPorUnidad;
  const Y = (y) => cy - y * pxPorUnidad;

  svg.setAttribute("viewBox", "0 0 " + VB_SIZE + " " + VB_SIZE);
  svg.replaceChildren();

  // Fondo del plano y rejilla
  const pasoG = pasoRejilla(R);
  for (let k = -Math.floor(R / pasoG) * pasoG; k <= R; k += pasoG) {
    if (k === 0) continue;
    const gx = X(k).toFixed(2);
    const gy = Y(k).toFixed(2);
    svg.append(svgNodo("line", "rejilla", { x1: gx, y1: PLOT_T, x2: gx, y2: PLOT_B }));
    svg.append(svgNodo("line", "rejilla", { x1: PLOT_L, y1: gy, x2: PLOT_R, y2: gy }));
  }

  // Marco sutil del plano
  svg.append(svgNodo("rect", "vec-marco", { x: PLOT_L, y: PLOT_T, width: PLOT_S, height: PLOT_S }));

  // Ejes coordenados con puntas sutiles y rótulos fuera de la zona de vectores
  svg.append(svgNodo("line", "eje", { x1: PLOT_L, y1: cy, x2: PLOT_R + 5, y2: cy }));
  svg.append(svgNodo("line", "eje", { x1: cx, y1: PLOT_B, x2: cx, y2: PLOT_T - 5 }));
  svg.append(
    svgNodo("polygon", "vec-eje-punta", {
      points: PLOT_R + 9 + "," + cy + " " + (PLOT_R + 2) + "," + (cy - 3.5) + " " + (PLOT_R + 2) + "," + (cy + 3.5),
    }),
  );
  svg.append(
    svgNodo("polygon", "vec-eje-punta", {
      points: cx + "," + (PLOT_T - 9) + " " + (cx - 3.5) + "," + (PLOT_T - 2) + " " + (cx + 3.5) + "," + (PLOT_T - 2),
    }),
  );

  const ejX = svgNodo("text", "vec-eje-rotulo", { x: PLOT_R + 15, y: cy + 4, "text-anchor": "start" });
  ejX.textContent = "x";
  const ejY = svgNodo("text", "vec-eje-rotulo", { x: cx, y: PLOT_T - 13, "text-anchor": "middle" });
  ejY.textContent = "y";
  svg.append(ejX, ejY);

  // Marcas numéricas en bordes exteriores (sin recorte ni choques con vectores)
  const pasoM = pasoMarcas(R);
  for (let k = -Math.floor(R / pasoM) * pasoM; k <= R; k += pasoM) {
    const tx = svgNodo("text", "vec-marca", { x: X(k).toFixed(1), y: PLOT_B + 18, "text-anchor": "middle" });
    tx.textContent = formatearNum(k, 0);
    svg.append(tx);
    const ty = svgNodo("text", "vec-marca", { x: PLOT_L - 8, y: (Y(k) + 4).toFixed(1), "text-anchor": "end" });
    ty.textContent = formatearNum(k, 0);
    svg.append(ty);
  }

  // Nota de escala isotrópica al pie del lienzo
  const pieEscala = svgNodo("text", "vec-escala", { x: cx, y: VB_SIZE - 10, "text-anchor": "middle" });
  pieEscala.textContent = "Escala 1:1 · plano [−" + R + "; " + R + "]²";
  svg.append(pieEscala);

  const etiquetas = [];
  const ux = X(calc.u[0]);
  const uy = Y(calc.u[1]);
  const vx = usaDosVectores(mode) ? X(calc.v[0]) : cx;
  const vy = usaDosVectores(mode) ? Y(calc.v[1]) : cy;

  if (mode === "componentes") {
    if (!calc.uNulo) {
      if (calc.u[0] !== 0 && calc.u[1] !== 0) {
        cuadroRecto(svg, ux, cy, [cx - ux, 0], [0, uy - cy], Math.min(9, pxPorUnidad * 0.45));
      }
      if (calc.u[0] !== 0) {
        svg.append(svgNodo("line", "vec-comp-x", { x1: cx, y1: cy, x2: ux, y2: cy }));
        etiquetas.push({ x: (cx + ux) / 2, y: cy + (calc.u[1] >= 0 ? 18 : -8), texto: "uₓ = " + formatearNum(calc.u[0], 0), clase: "vec-txt-focal" });
      }
      if (calc.u[1] !== 0) {
        svg.append(svgNodo("line", "vec-comp-y", { x1: ux, y1: cy, x2: ux, y2: uy }));
        etiquetas.push({ x: ux + (calc.u[0] >= 0 ? 28 : -28), y: (cy + uy) / 2 + 4, texto: "uᵧ = " + formatearNum(calc.u[1], 0), clase: "vec-txt-v" });
      }
      const lenPx = Math.hypot(ux - cx, uy - cy);
      const rArco = Math.min(28, Math.max(14, lenPx * 0.4));
      arcoDireccion(svg, cx, cy, rArco, calc.direccionDeg, "vec-arco-focal");
      if (calc.direccionDeg >= 10) {
        const aMid = ((calc.direccionDeg / 2) * Math.PI) / 180;
        etiquetas.push({
          x: cx + (rArco + 21) * Math.cos(aMid),
          y: cy - (rArco + 21) * Math.sin(aMid) + 4,
          texto: formatearNum(calc.direccionDeg, 1) + "°",
          clase: "vec-txt-focal",
        });
      }
    }
    if (estado.mostrarOpuesto && !calc.uNulo) {
      const ox = X(calc.opuesto[0]);
      const oy = Y(calc.opuesto[1]);
      flechaSvg(svg, cx, cy, ox, oy, "vec-aux");
      etiquetas.push(etiquetaDesdePunta(cx, cy, ox, oy, "−u", "vec-txt-aux"));
    }
    flechaSvg(svg, cx, cy, ux, uy, "vec-u");
    const etiqU = etiquetaDesdePunta(cx, cy, ux, uy, "u " + formatearPar(calc.u[0], calc.u[1], 0), "vec-txt-u", 24);
    etiqU.y += calc.u[1] >= 0 ? -7 : 10;
    etiquetas.push(etiqU);
  } else if (mode === "suma") {
    const vista = estado.vistaSuma || "ambas";
    const sx = X(calc.suma[0]);
    const sy = Y(calc.suma[1]);
    const rx = X(calc.resta[0]);
    const ry = Y(calc.resta[1]);

    if (vista !== "resta" && !calc.uNulo && !calc.vNulo && !calc.paralelos) {
      svg.append(svgNodo("line", "guia", { x1: ux, y1: uy, x2: sx, y2: sy }));
      svg.append(svgNodo("line", "guia", { x1: vx, y1: vy, x2: sx, y2: sy }));
    }
    if (vista === "resta" && !calc.vNulo) {
      const nvx = X(-calc.v[0]);
      const nvy = Y(-calc.v[1]);
      flechaSvg(svg, cx, cy, nvx, nvy, "vec-aux");
      svg.append(svgNodo("line", "guia", { x1: ux, y1: uy, x2: rx, y2: ry }));
      svg.append(svgNodo("line", "guia", { x1: nvx, y1: nvy, x2: rx, y2: ry }));
      etiquetas.push(etiquetaDesdePunta(cx, cy, nvx, nvy, "−v", "vec-txt-aux"));
    }

    flechaSvg(svg, cx, cy, ux, uy, "vec-u");
    flechaSvg(svg, cx, cy, vx, vy, "vec-v");
    etiquetas.push(etiquetaDesdePunta(cx, cy, ux, uy, "u", "vec-txt-u"));
    etiquetas.push(etiquetaDesdePunta(cx, cy, vx, vy, "v", "vec-txt-v"));

    if (vista !== "resta") {
      flechaSvg(svg, cx, cy, sx, sy, "vec-focal");
      etiquetas.push(etiquetaDesdePunta(cx, cy, sx, sy, "u+v", "vec-txt-focal"));
    }
    if (vista === "ambas") {
      // Desde la punta de v hacia la punta de u (regla del paralelogramo).
      flechaSvg(svg, vx, vy, ux, uy, "vec-sec");
      etiquetas.push(etiquetaEnMedio(vx, vy, ux, uy, "u−v", "vec-txt-sec", -1, 15));
    } else if (vista === "resta") {
      flechaSvg(svg, vx, vy, ux, uy, "vec-sec-guia");
      flechaSvg(svg, cx, cy, rx, ry, "vec-sec");
      etiquetas.push(etiquetaDesdePunta(cx, cy, rx, ry, "u−v", "vec-txt-sec"));
    }
  } else if (mode === "norma") {
    // Circunferencia unitaria r = 1 siempre a escala real 1:1
    svg.append(svgNodo("circle", "vec-circulo-u", { cx, cy, r: pxPorUnidad.toFixed(2) }));
    etiquetas.push({ x: cx + pxPorUnidad + 14, y: cy + 14, texto: "r=1", clase: "vec-txt-aux" });

    if (!calc.uNulo) {
      if (calc.u[0] !== 0 && calc.u[1] !== 0) {
        svg.append(svgNodo("line", "guia", { x1: cx, y1: cy, x2: ux, y2: cy }));
        svg.append(svgNodo("line", "guia", { x1: ux, y1: cy, x2: ux, y2: uy }));
        cuadroRecto(svg, ux, cy, [cx - ux, 0], [0, uy - cy], Math.min(8, pxPorUnidad * 0.4));
      }
      const rArco = Math.min(26, Math.max(12, pxPorUnidad * 0.65));
      arcoDireccion(svg, cx, cy, rArco, calc.direccionDeg, "vec-arco-v");
    }

    flechaSvg(svg, cx, cy, ux, uy, "vec-u");
    etiquetas.push(etiquetaDesdePunta(cx, cy, ux, uy, "u", "vec-txt-u"));

    if (calc.unitario) {
      const hx = X(calc.unitario[0]);
      const hy = Y(calc.unitario[1]);
      flechaSvg(svg, cx, cy, hx, hy, "vec-focal");
      svg.append(svgNodo("circle", "vec-punto-focal", { cx: hx.toFixed(2), cy: hy.toFixed(2), r: 3.5 }));
      etiquetas.push(etiquetaDesdePunta(cx, cy, hx, hy, "û", "vec-txt-focal", 15));
    }
  } else if (mode === "producto") {
    if (estado.mostrarPerp && !calc.uNulo) {
      const px = X(calc.uPerp[0]);
      const py = Y(calc.uPerp[1]);
      flechaSvg(svg, cx, cy, px, py, "vec-sec-guia");
      cuadroRecto(svg, cx, cy, [ux - cx, uy - cy], [px - cx, py - cy], 9, "vec-recto-sec");
      etiquetas.push(etiquetaDesdePunta(cx, cy, px, py, "u⊥", "vec-txt-sec"));
    }

    if (!calc.uNulo && !calc.vNulo) {
      if (calc.ortogonales) {
        cuadroRecto(svg, cx, cy, [ux - cx, uy - cy], [vx - cx, vy - cy], 12, "vec-recto-focal");
        const bx = (ux - cx) / Math.hypot(ux - cx, uy - cy) + (vx - cx) / Math.hypot(vx - cx, vy - cy);
        const by = (uy - cy) / Math.hypot(ux - cx, uy - cy) + (vy - cy) / Math.hypot(vx - cx, vy - cy);
        const bl = Math.hypot(bx, by) || 1;
        etiquetas.push({ x: cx + (bx / bl) * 28, y: cy + (by / bl) * 28 + 4, texto: "90°", clase: "vec-txt-focal" });
      } else {
        const minLen = Math.min(Math.hypot(ux - cx, uy - cy), Math.hypot(vx - cx, vy - cy));
        const rArco = Math.min(32, Math.max(14, minLen * 0.42));
        const aMid = arcoEntre(svg, cx, cy, rArco, calc.u, calc.v, "vec-arco-focal");
        if (aMid != null && calc.anguloDeg > 0) {
          etiquetas.push({
            x: cx + (rArco + 17) * Math.cos(aMid),
            y: cy - (rArco + 17) * Math.sin(aMid) + 4,
            texto: formatearNum(calc.anguloDeg, 1) + "°",
            clase: "vec-txt-focal",
          });
        }
      }
    }

    flechaSvg(svg, cx, cy, ux, uy, "vec-u");
    flechaSvg(svg, cx, cy, vx, vy, "vec-v");
    etiquetas.push(etiquetaDesdePunta(cx, cy, ux, uy, "u", "vec-txt-u"));
    etiquetas.push(etiquetaDesdePunta(cx, cy, vx, vy, "v", "vec-txt-v"));
  } else {
    // proyeccion
    if (calc.definida) {
      rectaSoporte(svg, X, Y, R, calc.v);
      const px = X(calc.proyeccion[0]);
      const py = Y(calc.proyeccion[1]);
      flechaSvg(svg, cx, cy, vx, vy, "vec-guia-v");
      etiquetas.push(etiquetaDesdePunta(cx, cy, vx, vy, "v", "vec-txt-aux"));

      // Proyección vectorial sobre la recta de v
      flechaSvg(svg, cx, cy, px, py, "vec-focal");
      svg.append(svgNodo("circle", "vec-punto-focal", { cx: px.toFixed(2), cy: py.toFixed(2), r: 3.5 }));

      // Componente ortogonal u⊥ desde el pie proy_v(u) hasta la punta de u
      if (!esNulo(calc.ortogonal)) {
        const dirGuia = esNulo(calc.proyeccion) ? [vx - cx, vy - cy] : [cx - px, cy - py];
        cuadroRecto(svg, px, py, dirGuia, [ux - px, uy - py], 10, "vec-recto");
        flechaSvg(svg, px, py, ux, uy, "vec-v");
        etiquetas.push(etiquetaEnMedio(px, py, ux, uy, "u⊥", "vec-txt-v", 1, 14));
      }
      if (!esNulo(calc.proyeccion)) {
        const ladoProy = det2(calc.v, calc.u) >= 0 ? 1 : -1;
        etiquetas.push(etiquetaEnMedio(cx, cy, px, py, "proy", "vec-txt-focal", ladoProy, 20));
      } else {
        etiquetas.push({ x: cx + 22, y: cy + 16, texto: "proy=0", clase: "vec-txt-focal" });
      }
    } else {
      flechaSvg(svg, cx, cy, vx, vy, "vec-guia-v");
      etiquetas.push({ x: cx + 20, y: cy + 16, texto: "v = (0; 0)", clase: "vec-txt-aux" });
    }
    flechaSvg(svg, cx, cy, ux, uy, "vec-u");
    etiquetas.push(etiquetaDesdePunta(cx, cy, ux, uy, "u", "vec-txt-u"));
  }

  // Punto fijo en el origen
  svg.append(svgNodo("circle", "vec-origen", { cx, cy, r: 2.8 }));

  // Asas interactivas en las puntas (solo en pantalla; ocultas en impresión)
  if (interactivo) {
    const asas = usaDosVectores(mode)
      ? [
          ["u", ux, uy, "vec-asa-u"],
          ["v", vx, vy, mode === "proyeccion" ? "vec-asa-aux" : "vec-asa-v"],
        ]
      : [["u", ux, uy, "vec-asa-u"]];
    for (const [nombre, ax, ay, clase] of asas) {
      svg.append(
        svgNodo("circle", "asa-aro " + clase + (estado.activo === nombre ? " activa" : ""), {
          cx: ax.toFixed(2),
          cy: ay.toFixed(2),
          r: 6.5,
        }),
      );
      svg.append(
        svgNodo("circle", "asa-hit", {
          cx: ax.toFixed(2),
          cy: ay.toFixed(2),
          r: 22,
          "data-vector": nombre,
        }),
      );
    }
  }

  posicionarEtiquetas(svg, etiquetas);

  const resultados = resumenLectura(mode, calc);
  return {
    calc,
    resultados,
    rangoEfectivo: R,
    minRango: minR,
    geo: { cx, cy, pxPorUnidad, R },
  };
}

export function mandosVectores(spec, estado, cambiar) {
  const mode = spec.mode;
  const controles = domNodo("div", "mandos mandos-vectores");
  const sincronizar = [];

  function grupoOpciones(nombre) {
    const g = domNodo("div", "restricciones");
    g.setAttribute("role", "group");
    g.setAttribute("aria-label", nombre);
    controles.append(g);
    return g;
  }

  function botonOpcion(grupo, etiqueta, activo, accion) {
    const b = domNodo("button", "", etiqueta);
    b.type = "button";
    b.onclick = () => {
      accion();
      cambiar();
    };
    sincronizar.push(() => b.setAttribute("aria-pressed", String(activo())));
    grupo.append(b);
  }

  if (mode === "componentes") {
    const g = grupoOpciones("Capas auxiliares");
    botonOpcion(g, "Mostrar −u", () => estado.mostrarOpuesto, () => (estado.mostrarOpuesto = !estado.mostrarOpuesto));
  } else if (mode === "suma") {
    const g = grupoOpciones("Operación visible");
    for (const [id, nombre] of [
      ["ambas", "Ambas"],
      ["suma", "Solo u + v"],
      ["resta", "Solo u − v"],
    ]) {
      botonOpcion(g, nombre, () => estado.vistaSuma === id, () => (estado.vistaSuma = id));
    }
  } else if (mode === "producto") {
    const g = grupoOpciones("Capas auxiliares");
    botonOpcion(g, "Mostrar u⊥ (+90°)", () => estado.mostrarPerp, () => (estado.mostrarPerp = !estado.mostrarPerp));
  }

  const deslizadores = domNodo("div", "deslizadores vectores-sliders");
  controles.append(deslizadores);

  function agregarDeslizador(etiqueta, ariaLabel, leer, escribir, claseExtra = "") {
    const fila = domNodo("label", "deslizador " + claseExtra);
    const cifra = domNodo("span", "valor");
    cifra.setAttribute("aria-hidden", "true");
    const input = domNodo("input", "");
    Object.assign(input, { type: "range", min: MIN_COMP, max: MAX_COMP, step: 1, value: leer() });
    input.setAttribute("aria-label", ariaLabel);
    input.oninput = () => {
      escribir(entero(input.valueAsNumber));
      cambiar();
    };
    sincronizar.push(() => {
      const v = leer();
      input.value = String(v);
      const txt = formatearNum(v, 0);
      cifra.textContent = txt;
      input.setAttribute("aria-valuetext", txt);
    });
    fila.append(domNodo("span", "", etiqueta), cifra, input);
    deslizadores.append(fila);
  }

  agregarDeslizador(
    "uₓ",
    "Componente horizontal de u",
    () => estado.u[0],
    (n) => {
      estado.u[0] = n;
      estado.activo = "u";
    },
    "deslizador-u",
  );
  agregarDeslizador(
    "uᵧ",
    "Componente vertical de u",
    () => estado.u[1],
    (n) => {
      estado.u[1] = n;
      estado.activo = "u";
    },
    "deslizador-u",
  );

  if (usaDosVectores(mode)) {
    agregarDeslizador(
      "vₓ",
      "Componente horizontal de v",
      () => estado.v[0],
      (n) => {
        estado.v[0] = n;
        estado.activo = "v";
      },
      mode === "proyeccion" ? "deslizador-guia" : "deslizador-v",
    );
    agregarDeslizador(
      "vᵧ",
      "Componente vertical de v",
      () => estado.v[1],
      (n) => {
        estado.v[1] = n;
        estado.activo = "v";
      },
      mode === "proyeccion" ? "deslizador-guia" : "deslizador-v",
    );
  }

  // Control de rango ajustable que nunca recorta ejes, puntas ni etiquetas
  const filaRango = domNodo("label", "deslizador deslizador-rango");
  const cifraRango = domNodo("span", "valor");
  cifraRango.setAttribute("aria-hidden", "true");
  const inputRango = domNodo("input", "");
  Object.assign(inputRango, { type: "range", min: MIN_RANGO, max: MAX_RANGO, step: 1, value: estado.rango });
  inputRango.setAttribute("aria-label", "Rango del plano coordenado");
  inputRango.oninput = () => {
    estado.rangoManual = true;
    estado.rango = Math.max(Number(inputRango.min), Math.min(MAX_RANGO, Math.round(inputRango.valueAsNumber)));
    cambiar();
  };
  filaRango.append(domNodo("span", "", "Rango del plano"), cifraRango, inputRango);
  controles.append(filaRango);

  const acciones = domNodo("div", "vectores-acciones");
  const reiniciar = domNodo("button", "reiniciar", "Reiniciar");
  reiniciar.type = "button";
  reiniciar.onclick = () => {
    estado.u = [...estado.inicialU];
    estado.v = [...estado.inicialV];
    estado.rango = estado.rangoInicial;
    estado.rangoManual = false;
    estado.vistaSuma = "ambas";
    estado.mostrarOpuesto = false;
    estado.mostrarPerp = false;
    estado.activo = "u";
    cambiar();
  };
  acciones.append(reiniciar);
  controles.append(acciones);

  const ayuda = domNodo(
    "p",
    "vectores-ayuda",
    usaDosVectores(mode)
      ? "Arrastra las puntas en el plano o usa los deslizadores. Con el plano enfocado: flechas mueven u, Mayús + flechas mueven v."
      : "Arrastra la punta de u en el plano o usa los deslizadores. Con el plano enfocado: flechas ajustan u.",
  );

  return {
    controles,
    ayuda,
    actualizar: (info) => {
      sincronizar.forEach((fn) => fn());
      const minR = info?.minRango ?? MIN_RANGO;
      const rActual = info?.rangoEfectivo ?? estado.rango;
      inputRango.min = String(minR);
      inputRango.value = String(rActual);
      const etiquetaR = "±" + rActual;
      cifraRango.textContent = etiquetaR;
      inputRango.setAttribute("aria-valuetext", "De menos " + rActual + " a " + rActual);
    },
  };
}

export function enlazarInteraccionVectores(pantalla, svg, spec, estado, cambiar, getGeo) {
  const dos = usaDosVectores(spec.mode);
  let arrastrando = null;

  pantalla.setAttribute(
    "aria-description",
    dos
      ? "Usa las flechas para mover u, Mayús más flechas para mover v e Inicio para reiniciar."
      : "Usa las flechas para mover u e Inicio para reiniciar.",
  );

  function puntoSvg(event) {
    const ctm = svg.getScreenCTM?.();
    if (ctm) {
      const pt = svg.createSVGPoint();
      pt.x = event.clientX;
      pt.y = event.clientY;
      const loc = pt.matrixTransform(ctm.inverse());
      return [loc.x, loc.y];
    }
    const r = svg.getBoundingClientRect();
    return [((event.clientX - r.left) / (r.width || 1)) * VB_SIZE, ((event.clientY - r.top) / (r.height || 1)) * VB_SIZE];
  }

  function elegirVector(sx, sy, target) {
    const hit = target?.closest?.(".asa-hit");
    const geo = getGeo();
    if (!geo) return null;
    const candidatos = dos
      ? [
          ["u", geo.cx + estado.u[0] * geo.pxPorUnidad, geo.cy - estado.u[1] * geo.pxPorUnidad],
          ["v", geo.cx + estado.v[0] * geo.pxPorUnidad, geo.cy - estado.v[1] * geo.pxPorUnidad],
        ]
      : [["u", geo.cx + estado.u[0] * geo.pxPorUnidad, geo.cy - estado.u[1] * geo.pxPorUnidad]];

    if (hit) {
      const nombre = hit.getAttribute("data-vector");
      // Si u y v coinciden en el mismo punto, priorizar el vector activo.
      if (dos && estado.u[0] === estado.v[0] && estado.u[1] === estado.v[1]) return estado.activo;
      return nombre;
    }
    let mejor = null;
    let distMin = 28;
    for (const [nombre, px, py] of candidatos) {
      const d = Math.hypot(sx - px, sy - py);
      if (d < distMin || (Math.abs(d - distMin) < 1 && nombre === estado.activo)) {
        distMin = d;
        mejor = nombre;
      }
    }
    return mejor;
  }

  function actualizarDesdePuntero(event) {
    const geo = getGeo();
    if (!arrastrando || !geo) return;
    const [sx, sy] = puntoSvg(event);
    const nx = entero((sx - geo.cx) / geo.pxPorUnidad);
    const ny = entero((geo.cy - sy) / geo.pxPorUnidad);
    const destino = arrastrando === "v" ? estado.v : estado.u;
    if (destino[0] === nx && destino[1] === ny) return;
    destino[0] = nx;
    destino[1] = ny;
    cambiar();
  }

  svg.addEventListener("pointerdown", (event) => {
    if (event.button && event.button !== 0) return;
    const [sx, sy] = puntoSvg(event);
    const elegido = elegirVector(sx, sy, event.target);
    if (!elegido) return;
    event.preventDefault();
    arrastrando = elegido;
    estado.activo = elegido;
    svg.dataset.arrastrando = elegido;
    try {
      svg.setPointerCapture(event.pointerId);
    } catch {}
    actualizarDesdePuntero(event);
  });

  svg.addEventListener("pointermove", (event) => {
    if (!arrastrando) return;
    event.preventDefault();
    actualizarDesdePuntero(event);
  });

  const soltar = (event) => {
    if (!arrastrando) return;
    arrastrando = null;
    delete svg.dataset.arrastrando;
    try {
      if (svg.hasPointerCapture?.(event.pointerId)) svg.releasePointerCapture(event.pointerId);
    } catch {}
  };
  svg.addEventListener("pointerup", soltar);
  svg.addEventListener("pointercancel", soltar);

  pantalla.addEventListener("keydown", (event) => {
    if (event.target !== pantalla) return;
    if (event.key === "Home" || event.key === "r" || event.key === "R") {
      event.preventDefault();
      estado.u = [...estado.inicialU];
      estado.v = [...estado.inicialV];
      estado.rango = estado.rangoInicial;
      estado.rangoManual = false;
      cambiar();
      return;
    }
    if (dos && (event.key === "u" || event.key === "U" || event.key === "v" || event.key === "V")) {
      event.preventDefault();
      estado.activo = event.key.toLowerCase();
      cambiar();
      return;
    }
    const delta = {
      ArrowRight: [1, 0],
      ArrowLeft: [-1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    }[event.key];
    if (!delta) return;
    event.preventDefault();
    const objetivo = dos && event.shiftKey ? "v" : estado.activo;
    estado.activo = objetivo;
    const vec = objetivo === "v" ? estado.v : estado.u;
    const nx = entero(vec[0] + delta[0]);
    const ny = entero(vec[1] + delta[1]);
    if (vec[0] === nx && vec[1] === ny) return;
    vec[0] = nx;
    vec[1] = ny;
    cambiar();
  });
}

export function valoresImpresosVectores(spec, resultados) {
  const caja = domNodo("div", "valores-impresos");
  caja.append(domNodo("p", "valores-impresos-titulo", "Valores de referencia · " + tituloModo(spec.mode)));
  const lista = domNodo("ul", "valores-impresos-lista");
  for (const linea of resultados) lista.append(domNodo("li", "", linea));
  caja.append(lista);
  return caja;
}

// El mismo par sirve al diagrama circular, a la onda y a la tabla accesible.
export function vectorUnitario(grados) {
  const t = grados * Math.PI / 180;
  return [Math.cos(t), Math.sin(t)].map(v => Math.abs(v) < 1e-12 ? 0 : v);
}
