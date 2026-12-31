// Motor declarativo para Matemática Superior (perfil "plano").
// Primitivas: "curva-sonda", "rectas-dominio", "cadena-composicion", "matriz-determinante",
// "matriz-inversa", "sistema-parametro". Cero ramas por topic.id.

const SVG_NS = "http://www.w3.org/2000/svg";
const fmt = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 3, useGrouping: false });
const num = (n) => (Number.isFinite(n) ? fmt.format(Math.abs(n) < 1e-9 ? 0 : n).replace("-", "−") : "—");
const par = (x, y) => `(${num(x)}; ${num(y)})`;

function el(tag, clase, txt) {
  const n = document.createElement(tag);
  if (clase) n.className = clase;
  if (txt != null) n.textContent = txt;
  return n;
}

function svgEl(tag, attrs = {}, txt) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  if (txt != null) n.textContent = txt;
  return n;
}

function evalCurva(c, x) {
  switch (c.kind) {
    case "circle": {
      const y2 = c.r * c.r - (x - (c.cx || 0)) ** 2;
      if (Math.abs(y2) < 1e-7) return [c.cy || 0];
      if (y2 < 0) return [];
      const dy = Math.sqrt(y2);
      return [(c.cy || 0) + dy, (c.cy || 0) - dy];
    }
    case "power":
      return [(c.a ?? 1) * (x - (c.h || 0)) ** (c.exp || 2) + (c.k || 0)];
    case "linear": {
      const incF = c.incFrom !== false;
      const incT = c.incTo !== false;
      if (c.from != null && (x < c.from || (!incF && Math.abs(x - c.from) < 1e-9))) return [];
      if (c.to != null && (x > c.to || (!incT && Math.abs(x - c.to) < 1e-9))) return [];
      return [c.m * x + c.b];
    }
    case "rational": {
      const den = c.den.reduce((a, coef) => a * x + coef, 0);
      if (Math.abs(den) < 1e-6) return [];
      const numV = c.num.reduce((a, coef) => a * x + coef, 0);
      return [numV / den];
    }
    case "rational-hole": {
      if ((c.holes || []).some((h) => Math.abs(x - h.x) < 1e-4)) return [];
      if ((c.poles || []).some((p) => Math.abs(x - p) < 1e-4)) return [];
      const den = c.den.reduce((a, coef) => a * x + coef, 0);
      if (Math.abs(den) < 1e-6) return [];
      const numV = c.num.reduce((a, coef) => a * x + coef, 0);
      return [numV / den];
    }
    case "poly":
      return [c.coefs.reduce((a, coef) => a * x + coef, 0)];
    case "cooling":
      return [c.Ta + (c.T0 - c.Ta) * Math.exp(-c.k * x)];
    case "trig-wave":
      return [c.A * Math.cos(c.w * x + c.phi) + c.c];
    case "unit-chord": {
      // Devuelve los dos ángulos en [0, 2pi) para sin(theta) = val
      const y2 = 1 - x * x;
      if (y2 < 0) return [];
      return [Math.sqrt(y2), -Math.sqrt(y2)];
    }
    case "limit-abs": {
      const den = 3 * x - 1;
      if (Math.abs(den) < 0.05) return [];
      const rad = 4 * x * x + 7 * x;
      if (rad < 0) return [];
      return [Math.sqrt(rad) / den];
    }
    case "diff-squares": {
      if (Math.abs(x) < 1e-7 || 9 + x < 0) return [];
      return [(Math.sqrt(9 + x) - 3) / x];
    }
    case "discrete": {
      const rx = Math.round(x);
      if (rx < c.min || rx > c.max) return [];
      return [c.base + c.step * rx];
    }
    case "transform": {
      return [c.a * (x - c.h) ** 2 + c.k];
    }
    default:
      return [];
  }
}

function crearTablaSimple(titulo, columnas, filas) {
  const wrap = el("div", "pliego-tabla-wrap");
  const table = document.createElement("table");
  table.append(el("caption", "", titulo));
  const thead = table.createTHead().insertRow();
  for (const col of columnas) {
    const th = el("th", "", col);
    th.scope = "col";
    thead.append(th);
  }
  const tbody = table.createTBody();
  for (const fila of filas) {
    const tr = tbody.insertRow();
    fila.forEach((celda, i) => {
      const node = el(i === 0 ? "th" : "td", "", String(celda));
      if (i === 0) node.scope = "row";
      tr.append(node);
    });
  }
  wrap.append(table);
  return wrap;
}

function montarCurvaSonda(escena, slotVisual, slotControles, perfil) {
  const { probe, curvas, detalle: detCfg } = escena;
  const state = {
    x: escena.entradaInicial ?? probe.value ?? 0,
    curvaIdx: escena.curvaInicialIdx ?? 0,
    enDetalle: false,
    verTabla: false,
    extra: escena.estadoExtra ? { ...escena.estadoExtra } : {},
  };

  const barra = el("div", "pliego-lamina-barra");
  const titulo = el("span", "pliego-lamina-titulo");
  const acciones = el("div", "pliego-lamina-acciones");
  const btnOrigen = el("button", "pliego-btn pliego-btn-texto", escena.etiquetaSalto || "Ir a 0");
  btnOrigen.type = "button";
  const btnDetalle = el("button", "pliego-btn pliego-btn-texto", detCfg?.etiqueta || perfil.etiquetaDetalle);
  btnDetalle.type = "button";
  btnDetalle.dataset.pliegoAccion = "detalle";
  btnDetalle.setAttribute("aria-pressed", "false");
  const btnTabla = el("button", "pliego-btn pliego-btn-texto", "Ver tabla");
  btnTabla.type = "button";
  btnTabla.setAttribute("aria-pressed", "false");
  acciones.append(btnOrigen, btnDetalle, btnTabla);
  barra.append(titulo, acciones);

  const svgMarco = el("div", "pliego-svg-marco");
  const escalaChip = el("span", "pliego-escala-chip");
  escalaChip.hidden = true;
  const tablaWrap = el("div");
  tablaWrap.hidden = true;

  const sonda = el("div", "pliego-sonda");
  const sLabel = el("label", "", `${probe.simbolo || "x"} = `);
  const out = el("output", "", num(state.x));
  sLabel.htmlFor = `ms-sonda-${escena.id}`;
  out.htmlFor = sLabel.htmlFor;
  sLabel.append(out);
  const btnMenos = el("button", "pliego-btn", "−");
  btnMenos.type = "button";
  btnMenos.setAttribute("aria-label", `Disminuir ${probe.label || "entrada"}`);
  const range = document.createElement("input");
  range.type = "range";
  range.id = sLabel.htmlFor;
  range.min = String(probe.min);
  range.max = String(probe.max);
  range.step = String(probe.step);
  range.value = String(state.x);
  range.setAttribute("aria-label", probe.label || "Entrada");
  const btnMas = el("button", "pliego-btn", "+");
  btnMas.type = "button";
  btnMas.setAttribute("aria-label", `Aumentar ${probe.label || "entrada"}`);
  sonda.append(sLabel, btnMenos, range, btnMas);

  const lectura = el("div", "pliego-lectura");
  lectura.setAttribute("aria-live", "polite");
  lectura.setAttribute("aria-atomic", "true");

  // Selector de curva (conserva la entrada x al cambiar!)
  const grupoCurvas = el("div", "pliego-grupo");
  if (curvas.length > 1) {
    grupoCurvas.setAttribute("role", "group");
    grupoCurvas.setAttribute("aria-label", escena.etiquetaSelector || "Elegir curva o estado");
  }
  const btnsCurva = curvas.map((c, idx) => {
    const b = el("button", "pliego-btn", c.nombre);
    b.type = "button";
    b.setAttribute("aria-pressed", String(idx === state.curvaIdx));
    b.onclick = () => {
      state.curvaIdx = idx;
      btnsCurva.forEach((n, i) => n.setAttribute("aria-pressed", String(i === idx)));
      pintar();
    };
    return b;
  });
  if (curvas.length > 1) grupoCurvas.append(...btnsCurva);

  // Botones de salto rápido declarativos
  const grupoSaltos = el("div", "pliego-grupo");
  if (Array.isArray(escena.saltos) && escena.saltos.length) {
    grupoSaltos.setAttribute("role", "group");
    grupoSaltos.setAttribute("aria-label", "Valores destacados");
    for (const s of escena.saltos) {
      const b = el("button", "pliego-btn", s.etiqueta);
      b.type = "button";
      b.onclick = () => mover(s.valor);
      grupoSaltos.append(b);
    }
  }

  function calcularBounds(c) {
    if (state.enDetalle) {
      if (typeof detCfg?.boundsFn === "function") return detCfg.boundsFn(c, state.x);
      if (detCfg?.bounds) return detCfg.bounds;
      // Zoom dinámico centrado en la sonda conservando ambos cortes y referencia de eje
      const ys = evalCurva(c, state.x);
      const [xmin, xmax, ymin, ymax] = c.bounds || escena.bounds;
      if (c.kind === "circle") {
        // Conserva ambos cortes verticales y el eje y completo
        const padX = Math.max(1.2, (xmax - xmin) * 0.24);
        const minY = Math.min(ymin, ...(ys.length ? ys : [ymin])) - 0.8;
        const maxY = Math.max(ymax, ...(ys.length ? ys : [ymax])) + 0.8;
        return [
          Math.max(xmin, Math.min(0, state.x) - padX * 0.6),
          Math.min(xmax, Math.max(0, state.x) + padX * 0.8),
          minY,
          maxY,
        ];
      }
      const spanX = (xmax - xmin) * 0.45;
      const cx = state.x;
      const yRef = ys.length ? ys[0] : (ymin + ymax) / 2;
      const spanY = (ymax - ymin) * 0.55;
      return [
        Math.max(xmin, cx - spanX / 2),
        Math.min(xmax, cx + spanX / 2),
        Math.max(ymin, Math.min(0, yRef) - spanY * 0.35),
        Math.min(ymax, Math.max(0, yRef) + spanY * 0.65),
      ];
    }
    return c.bounds || escena.bounds;
  }

  function dibujarSvg(c) {
    const W = 600;
    const H = 400;
    const [xmin, xmax, ymin, ymax] = calcularBounds(c);
    const [oxmin, oxmax, oymin, oymax] = c.bounds || escena.bounds;
    const padL = 44;
    const padR = 24;
    const padT = 24;
    const padB = 34;
    let pw = W - padL - padR;
    let ph = H - padT - padB;
    const dx = xmax - xmin || 1;
    const dy = ymax - ymin || 1;
    const equal = c.equalAspect ?? escena.equalAspect ?? c.kind === "circle";
    let X;
    let Y;
    if (equal) {
      const s = Math.min(pw / dx, ph / dy);
      const uw = s * dx;
      const uh = s * dy;
      const left = padL + (pw - uw) / 2;
      const top = padT + (ph - uh) / 2;
      X = (v) => left + (v - xmin) * s;
      Y = (v) => top + (ymax - v) * s;
    } else {
      X = (v) => padL + ((v - xmin) / dx) * pw;
      Y = (v) => padT + ((ymax - v) / dy) * ph;
    }

    const svg = svgEl("svg", {
      viewBox: `0 0 ${W} ${H}`,
      role: "img",
      "aria-label": describirAccesible(c),
    });

    // Fondo ultramar y rejilla perteneciente al plano
    svg.append(svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: "#113C94" }));
    const tickPaso = (span) => {
      const p = 10 ** Math.floor(Math.log10(Math.max(1e-6, span) / 4));
      return p * [1, 2, 2.5, 5, 10].find((m) => m * p >= span / 6);
    };
    const gx = c.gridX || tickPaso(dx);
    const gy = c.gridY || tickPaso(dy);

    for (let v = Math.ceil(xmin / gx) * gx; v <= xmax + 1e-9; v += gx) {
      const px = X(v);
      svg.append(svgEl("line", { x1: px, y1: padT, x2: px, y2: H - padB, stroke: "rgba(191,234,255,0.18)", "stroke-width": 1 }));
      if (Math.abs(v) > 1e-8) {
        svg.append(svgEl("text", { x: px, y: Math.min(H - 10, Math.max(padT + 14, Y(Math.max(ymin, Math.min(0, ymax))) + 18)), fill: "#E2F1FF", "font-size": 12, "font-family": "IBM Plex Mono, monospace", "text-anchor": "middle" }, num(v)));
      }
    }
    for (let v = Math.ceil(ymin / gy) * gy; v <= ymax + 1e-9; v += gy) {
      const py = Y(v);
      svg.append(svgEl("line", { x1: padL, y1: py, x2: W - padR, y2: py, stroke: "rgba(191,234,255,0.18)", "stroke-width": 1 }));
      if (Math.abs(v) > 1e-8) {
        svg.append(svgEl("text", { x: Math.max(padL - 8, Math.min(W - padR - 4, X(Math.max(xmin, Math.min(0, xmax))) - 8)), y: py + 4, fill: "#E2F1FF", "font-size": 12, "font-family": "IBM Plex Mono, monospace", "text-anchor": "end" }, num(v)));
      }
    }

    // Ejes x e y
    const y0 = Y(Math.max(ymin, Math.min(0, ymax)));
    const x0 = X(Math.max(xmin, Math.min(0, xmax)));
    if (ymin <= 0 && ymax >= 0) {
      svg.append(svgEl("line", { x1: padL - 4, y1: y0, x2: W - padR + 8, y2: y0, stroke: "#BFEAFF", "stroke-width": 1.6 }));
      svg.append(svgEl("text", { x: W - padR + 12, y: y0 + 4, fill: "#FFFFFF", "font-size": 13, "font-family": "IBM Plex Mono, monospace", "font-style": "italic" }, probe.ejeX || "x"));
    }
    if (xmin <= 0 && xmax >= 0) {
      svg.append(svgEl("line", { x1: x0, y1: H - padB + 4, x2: x0, y2: padT - 8, stroke: "#BFEAFF", "stroke-width": 1.6 }));
      svg.append(svgEl("text", { x: x0 + 8, y: padT - 6, fill: "#FFFFFF", "font-size": 13, "font-family": "IBM Plex Mono, monospace", "font-style": "italic" }, probe.ejeY || "y"));
    }

    // Clip del área de dibujo
    const clipId = `clip-${escena.id}-${state.curvaIdx}-${state.enDetalle ? 1 : 0}`;
    const defs = svgEl("defs");
    const cp = svgEl("clipPath", { id: clipId });
    cp.append(svgEl("rect", { x: padL - 2, y: padT - 2, width: W - padL - padR + 4, height: H - padT - padB + 4 }));
    defs.append(cp);
    svg.append(defs);
    const plotG = svgEl("g", { "clip-path": `url(#${clipId})` });

    // Asíntotas y guías auxiliares
    for (const av of c.verticalAsymptotes || []) {
      const px = X(av.x);
      plotG.append(svgEl("line", { x1: px, y1: padT, x2: px, y2: H - padB, stroke: "#FFD166", "stroke-width": 1.6, "stroke-dasharray": "7 5" }));
    }
    if (c.asymptoteLine) {
      const { m = 0, b = 0 } = c.asymptoteLine;
      plotG.append(svgEl("line", { x1: X(xmin), y1: Y(m * xmin + b), x2: X(xmax), y2: Y(m * xmax + b), stroke: "#BFEAFF", "stroke-width": 1.6, "stroke-dasharray": "7 5" }));
    }
    if (c.baseCurve) {
      const pts = [];
      for (let i = 0; i <= 220; i++) {
        const vx = xmin + ((xmax - xmin) * i) / 220;
        const [vy] = evalCurva(c.baseCurve, vx);
        if (Number.isFinite(vy)) pts.push(`${X(vx).toFixed(2)},${Y(vy).toFixed(2)}`);
      }
      if (pts.length > 1) plotG.append(svgEl("polyline", { points: pts.join(" "), fill: "none", stroke: "rgba(255,255,255,0.45)", "stroke-width": 2, "stroke-dasharray": "5 5" }));
    }

    // Rectángulo auxiliar para diferencia de cuadrados (ms-s14-racionalizacion)
    if (c.kind === "diff-squares") {
      const lBase = 3;
      const lNow = Math.sqrt(Math.max(0, 9 + state.x));
      const sx = Math.min(220, Math.max(120, Math.min(W - padL - padR, H - padT - padB) * 0.62));
      const scaleSq = sx / 4;
      const sqX = 110;
      const sqY = H - 70;
      plotG.replaceChildren();
      // Sobrescribe ejes para vista geométrica de áreas
      const sqSvg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": describirAccesible(c) });
      sqSvg.append(svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: "#113C94" }));
      const bW = lBase * scaleSq;
      const nW = lNow * scaleSq;
      const zoom = state.enDetalle ? 1.85 : 1;
      const gSq = svgEl("g", {
        transform: state.enDetalle ? `translate(${W * 0.62 - (sqX + bW) * zoom} ${H * 0.5 - (sqY - bW / 2) * zoom}) scale(${zoom})` : "",
      });
      // Cuadrado 9+h
      gSq.append(svgEl("rect", { x: sqX, y: sqY - nW, width: nW, height: nW, fill: "rgba(255,209,102,0.22)", stroke: "#FFD166", "stroke-width": 2.4 / zoom }));
      // Cuadrado 9
      gSq.append(svgEl("rect", { x: sqX, y: sqY - bW, width: bW, height: bW, fill: "rgba(191,234,255,0.16)", stroke: "#FFFFFF", "stroke-width": 2.2 / zoom }));
      gSq.append(svgEl("text", { x: sqX + bW / 2, y: sqY - bW / 2, fill: "#FFFFFF", "font-size": 16 / Math.sqrt(zoom), "font-family": "IBM Plex Mono, monospace", "text-anchor": "middle" }, "Área = 9"));
      gSq.append(svgEl("text", { x: sqX + bW / 2, y: sqY + 22 / Math.sqrt(zoom), fill: "#E2F1FF", "font-size": 14 / Math.sqrt(zoom), "font-family": "IBM Plex Mono, monospace", "text-anchor": "middle" }, "lado = 3"));
      const diff = lNow - lBase;
      if (Math.abs(diff) > 0.01) {
        const edgeX = sqX + Math.max(bW, nW) + 12 / zoom;
        gSq.append(svgEl("line", { x1: sqX + bW, y1: sqY - bW * 0.5, x2: sqX + nW, y2: sqY - bW * 0.5, stroke: "#FFD166", "stroke-width": 3 / zoom }));
        gSq.append(svgEl("text", { x: edgeX, y: sqY - bW * 0.5 + 5 / Math.sqrt(zoom), fill: "#FFD166", "font-size": 13 / Math.sqrt(zoom), "font-family": "IBM Plex Mono, monospace" }, `Δlado = ${num(diff)}`));
      }
      sqSvg.append(gSq);
      sqSvg.append(svgEl("text", { x: 24, y: 34, fill: "#E2F1FF", "font-size": 14, "font-family": "IBM Plex Mono, monospace" }, `h = ${num(state.x)} · área 9+h = ${num(9 + state.x)} · √(9+h) = ${num(lNow)}`));
      return sqSvg;
    }

    // Círculo unitario con cuerda horizontal (ms-s7-inversas-trig)
    if (c.kind === "unit-chord") {
      const cx = W / 2;
      const cy = H / 2 + 6;
      const R = state.enDetalle ? 155 : 132;
      const yVal = state.x;
      const angs = [];
      if (Math.abs(yVal) <= 1) {
        const a0 = Math.asin(yVal);
        const raw = [a0, Math.PI - a0].map((a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
        raw.sort((u, v) => u - v);
        angs.push(...raw.filter((a, i) => !i || Math.abs(a - raw[i - 1]) > 1e-5));
      }
      const s = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": describirAccesible(c) });
      s.append(svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: "#113C94" }));
      s.append(svgEl("line", { x1: cx - R - 40, y1: cy, x2: cx + R + 40, y2: cy, stroke: "rgba(191,234,255,0.45)", "stroke-width": 1.4 }));
      s.append(svgEl("line", { x1: cx, y1: cy + R + 28, x2: cx, y2: cy - R - 28, stroke: "rgba(191,234,255,0.45)", "stroke-width": 1.4 }));
      s.append(svgEl("circle", { cx, cy, r: R, fill: "none", stroke: "#FFFFFF", "stroke-width": 2.4 }));
      const py = cy - yVal * R;
      s.append(svgEl("line", { x1: cx - R - 30, y1: py, x2: cx + R + 30, y2: py, stroke: "#FFD166", "stroke-width": 2, "stroke-dasharray": "6 4" }));
      for (const a of angs) {
        const px = cx + Math.cos(a) * R;
        s.append(svgEl("line", { x1: cx, y1: cy, x2: px, y2: py, stroke: "#BFEAFF", "stroke-width": 1.5 }));
        s.append(svgEl("circle", { cx: px, cy: py, r: 7, fill: "#FFD166", stroke: "#113C94", "stroke-width": 2 }));
        const deg = Math.round((a * 180) / Math.PI);
        const lx = Math.cos(a) >= 0 ? px + 12 : px - 12;
        s.append(svgEl("text", { x: lx, y: py + (yVal >= 0 ? -12 : 20), fill: "#FFD166", "font-size": 13, "font-family": "IBM Plex Mono, monospace", "text-anchor": Math.cos(a) >= 0 ? "start" : "end" }, `${deg}°`));
      }
      s.append(svgEl("text", { x: 20, y: 28, fill: "#E2F1FF", "font-size": 13, "font-family": "IBM Plex Mono, monospace" }, `sen θ = ${num(yVal)} · [0, 2π)`));
      return s;
    }

    // Curva principal
    if (c.kind === "circle") {
      plotG.append(svgEl("circle", {
        cx: X(c.cx || 0),
        cy: Y(c.cy || 0),
        r: Math.abs(X(c.r) - X(0)),
        fill: "none",
        stroke: "#FFFFFF",
        "stroke-width": 2.8,
      }));
    } else if (c.kind === "discrete") {
      for (let i = c.min; i <= c.max; i++) {
        const y = c.base + c.step * i;
        plotG.append(svgEl("circle", {
          cx: X(i),
          cy: Y(y),
          r: Math.abs(i - Math.round(state.x)) < 0.01 ? 7.5 : 4.8,
          fill: Math.abs(i - Math.round(state.x)) < 0.01 ? "#FFD166" : "#FFFFFF",
          stroke: "#113C94",
          "stroke-width": 1.6,
        }));
      }
    } else {
      const steps = 260;
      const pts = [];
      const flush = () => {
        if (pts.length > 1) plotG.append(svgEl("polyline", { points: pts.join(" "), fill: "none", stroke: "#FFFFFF", "stroke-width": 2.8, "stroke-linejoin": "round" }));
        pts.length = 0;
      };
      let prevY = null;
      for (let i = 0; i <= steps; i++) {
        const vx = xmin + ((xmax - xmin) * i) / steps;
        const ys = evalCurva(c, vx);
        const vy = ys[0];
        if (!Number.isFinite(vy) || vy < ymin - (ymax - ymin) || vy > ymax + (ymax - ymin)) {
          flush();
          prevY = null;
          continue;
        }
        if (prevY !== null && Math.abs(vy - prevY) > (ymax - ymin) * 0.9) flush();
        pts.push(`${X(vx).toFixed(2)},${Y(vy).toFixed(2)}`);
        prevY = vy;
      }
      flush();
    }

    // Extremos abiertos y cerrados
    for (const pt of c.closedPoints || []) {
      plotG.append(svgEl("circle", { cx: X(pt[0]), cy: Y(pt[1]), r: 6, fill: "#FFFFFF", stroke: "#113C94", "stroke-width": 1.8 }));
    }
    for (const pt of c.openPoints || []) {
      plotG.append(svgEl("circle", { cx: X(pt[0]), cy: Y(pt[1]), r: 6, fill: "#113C94", stroke: "#FFD166", "stroke-width": 2.4 }));
    }

    // Agujeros removibles
    for (const h of c.holes || []) {
      plotG.append(svgEl("circle", { cx: X(h.x), cy: Y(h.y), r: 6.5, fill: "#113C94", stroke: "#FFD166", "stroke-width": 2.6 }));
      plotG.append(svgEl("text", { x: X(h.x) + 10, y: Y(h.y) - 10, fill: "#FFD166", "font-size": 12, "font-family": "IBM Plex Mono, monospace" }, h.label || `hueco x=${num(h.x)}`));
    }

    // Puntos de referencia (vértice, simétricos, cruces)
    for (const rp of c.refPoints || []) {
      plotG.append(svgEl("circle", { cx: X(rp[0]), cy: Y(rp[1]), r: 4.5, fill: "#BFEAFF" }));
    }

    // Sonda vertical / horizontal y cortes
    const sx = X(state.x);
    plotG.append(svgEl("line", { x1: sx, y1: padT, x2: sx, y2: H - padB, stroke: "#FFD166", "stroke-width": 2, "stroke-dasharray": "6 4" }));
    const salidas = evalCurva(c, state.x);
    svg.append(plotG);

    salidas.forEach((yv, idx) => {
      if (yv < ymin - 0.1 || yv > ymax + 0.1) return;
      const py = Y(yv);
      svg.append(svgEl("circle", { cx: sx, cy: py, r: 7.5, fill: "#FFD166", stroke: "#113C94", "stroke-width": 2 }));
      const txt = par(state.x, yv);
      const tw = txt.length * 7.8 + 14;
      const side = sx + tw + 16 < W - padR ? 1 : -1;
      const lx = side > 0 ? sx + 12 : sx - 12 - tw;
      const ly = Math.max(padT + 2, Math.min(H - padB - 24, py + (idx ? 8 : -28)));
      svg.append(svgEl("rect", { x: lx, y: ly, width: tw, height: 22, rx: 3, fill: "#FFFFFF" }));
      svg.append(svgEl("text", { x: lx + tw / 2, y: ly + 15, fill: "#113C94", "font-size": 12, "font-family": "IBM Plex Mono, monospace", "font-weight": 700, "text-anchor": "middle" }, txt));
    });

    // Etiqueta de escala si cambió en detalle
    if (state.enDetalle) {
      const ratio = (oxmax - oxmin) / (xmax - xmin || 1);
      escalaChip.textContent = `Detalle ${ratio.toFixed(1).replace(".", ",")}×`;
      escalaChip.hidden = false;
    } else {
      escalaChip.hidden = true;
    }
    return svg;
  }

  function describirAccesible(c) {
    const ys = evalCurva(c, state.x);
    const out = ys.length ? ys.map((y) => par(state.x, y)).join(" y ") : "sin salida real";
    return `${c.nombre}. ${c.formula}. ${probe.simbolo || "x"} = ${num(state.x)}. ${out}.`;
  }

  function leerResumen(c) {
    const ys = evalCurva(c, state.x);
    if (typeof escena.resumen === "function") return escena.resumen(c, state.x, ys);
    if (c.kind === "circle") {
      const n = ys.length;
      const tag = n === 0 ? "Sin cortes" : n === 1 ? "1 corte (tangencia)" : "2 cortes";
      const det = n === 0 ? "Entrada fuera del dominio." : n === 1 ? `y = ${num(ys[0])}` : `y = ${num(ys[0])} y y = ${num(ys[1])}`;
      return [tag, det];
    }
    if (c.kind === "unit-chord") {
      const a0 = Math.asin(Math.max(-1, Math.min(1, state.x)));
      const degs = [a0, Math.PI - a0]
        .map((a) => Math.round(((((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) * 180) / Math.PI))
        .filter((d, i, arr) => arr.indexOf(d) === i)
        .sort((a, b) => a - b);
      return [`${degs.length} ángulo(s)`, degs.map((d) => `${d}°`).join(" y ")];
    }
    if (c.kind === "diff-squares") {
      const l = Math.sqrt(Math.max(0, 9 + state.x));
      return [`Δlado = ${num(l - 3)}`, Math.abs(state.x) < 1e-6 ? "h = 0: cociente indefinido" : `Cociente = ${num((l - 3) / state.x)}`];
    }
    if (!ys.length) return ["Fuera del dominio / asíntota", c.notaExcluido || `No definida en ${probe.simbolo || "x"} = ${num(state.x)}`];
    return [`${ys.length} salida(s)`, `${c.etiquetaSalida || "y"} = ${ys.map(num).join(" y ")}`];
  }

  function pintarTabla() {
    const c = curvas[state.curvaIdx];
    const filas = [];
    const base = [...new Set([probe.min, state.x, (probe.min + probe.max) / 2, probe.max, ...(escena.muestrasTabla || [])])]
      .filter((v) => v >= probe.min && v <= probe.max)
      .sort((a, b) => a - b);
    for (const vx of base) {
      const row = [num(vx)];
      for (const cur of curvas) {
        const ys = evalCurva(cur, vx);
        row.push(ys.length ? ys.map(num).join(" / ") : "Sin salida");
      }
      filas.push(row);
    }
    tablaWrap.replaceChildren(crearTablaSimple(`Valores en ${probe.simbolo || "x"} = ${num(state.x)}`, [probe.simbolo || "x", ...curvas.map((cur) => cur.nombre)], filas));
  }

  function pintar() {
    const c = curvas[state.curvaIdx];
    titulo.textContent = c.formula;
    out.textContent = num(state.x);
    range.value = String(state.x);
    const [head, body] = leerResumen(c);
    lectura.replaceChildren(el("strong", "", head), el("span", "", body));
    svgMarco.dataset.detalle = String(state.enDetalle);
    btnDetalle.setAttribute("aria-pressed", String(state.enDetalle));
    btnDetalle.textContent = state.enDetalle ? (escena.etiquetaVolver || perfil.etiquetaVolver) : (detCfg?.etiqueta || perfil.etiquetaDetalle);
    btnTabla.setAttribute("aria-pressed", String(state.verTabla));
    btnTabla.textContent = state.verTabla ? "Ver gráfica" : "Ver tabla";
    svgMarco.hidden = state.verTabla;
    tablaWrap.hidden = !state.verTabla;
    if (state.verTabla) pintarTabla();
    else {
      const svg = dibujarSvg(c);
      svgMarco.replaceChildren(svg, escalaChip);
    }
  }

  function mover(nuevo) {
    const v = Math.max(probe.min, Math.min(probe.max, Math.round(nuevo / probe.step) * probe.step));
    state.x = Number(v.toFixed(4));
    pintar();
  }

  range.oninput = () => mover(range.valueAsNumber);
  btnMenos.onclick = () => mover(state.x - probe.step);
  btnMas.onclick = () => mover(state.x + probe.step);
  btnOrigen.onclick = () => mover(escena.saltoValor ?? 0);
  btnDetalle.onclick = () => {
    state.enDetalle = !state.enDetalle;
    state.verTabla = false;
    pintar();
  };
  btnTabla.onclick = () => {
    state.verTabla = !state.verTabla;
    pintar();
  };

  slotVisual.append(barra, svgMarco, tablaWrap, sonda, lectura);
  if (grupoCurvas.childElementCount) slotControles.append(grupoCurvas);
  if (grupoSaltos.childElementCount) slotControles.append(grupoSaltos);
  pintar();
}

function montarRectasDominio(escena, slotVisual, slotControles, perfil) {
  let x = escena.entradaInicial ?? 0;
  let enDetalle = false;
  let verTabla = false;
  const funcs = escena.funciones;

  const barra = el("div", "pliego-lamina-barra");
  const titulo = el("span", "pliego-lamina-titulo", "Tres rectas de dominio");
  const acciones = el("div", "pliego-lamina-acciones");
  const btnDetalle = el("button", "pliego-btn pliego-btn-texto", "Acercar x = 0 y x = 5");
  btnDetalle.type = "button";
  btnDetalle.dataset.pliegoAccion = "detalle";
  const btnTabla = el("button", "pliego-btn pliego-btn-texto", "Ver tabla");
  btnTabla.type = "button";
  acciones.append(btnDetalle, btnTabla);
  barra.append(titulo, acciones);

  const svgMarco = el("div", "pliego-svg-marco");
  const tablaWrap = el("div");
  tablaWrap.hidden = true;

  const sonda = el("div", "pliego-sonda");
  const sLabel = el("label", "", "x = ");
  const out = el("output", "", num(x));
  sLabel.htmlFor = `dom-sonda-${escena.id}`;
  sLabel.append(out);
  const btnMenos = el("button", "pliego-btn", "−");
  btnMenos.type = "button";
  btnMenos.setAttribute("aria-label", "Disminuir x");
  const range = document.createElement("input");
  range.type = "range";
  range.id = sLabel.htmlFor;
  range.min = "-2";
  range.max = "7";
  range.step = "0.5";
  range.value = String(x);
  const btnMas = el("button", "pliego-btn", "+");
  btnMas.type = "button";
  btnMas.setAttribute("aria-label", "Aumentar x");
  sonda.append(sLabel, btnMenos, range, btnMas);

  const lectura = el("div", "pliego-lectura");
  lectura.setAttribute("aria-live", "polite");

  const saltos = el("div", "pliego-grupo");
  for (const val of [-1, 0, 1, 5]) {
    const b = el("button", "pliego-btn", `x = ${num(val)}`);
    b.type = "button";
    b.onclick = () => { x = val; pintar(); };
    saltos.append(b);
  }

  function pintar() {
    out.textContent = num(x);
    range.value = String(x);
    btnDetalle.setAttribute("aria-pressed", String(enDetalle));
    btnDetalle.textContent = enDetalle ? perfil.etiquetaVolver : "Acercar filtro";
    btnTabla.setAttribute("aria-pressed", String(verTabla));
    btnTabla.textContent = verTabla ? "Ver gráfica" : "Ver tabla";
    svgMarco.hidden = verTabla;
    tablaWrap.hidden = !verTabla;

    const estados = funcs.map((f) => {
      const raizOk = x >= f.minRadicando;
      const denOk = f.excluir == null || Math.abs(x - f.excluir) > 1e-6;
      const motivo = !raizOk ? "Radicando negativo" : !denOk ? "Denominador nulo" : "Admitida";
      return { f, raizOk, denOk, ok: raizOk && denOk, motivo };
    });
    lectura.replaceChildren(
      el("strong", "", `x = ${num(x)}`),
      el("span", "", estados.map((e) => `${e.f.nombre}: ${e.motivo}`).join(" · ")),
    );

    if (verTabla) {
      tablaWrap.replaceChildren(crearTablaSimple("Comprobación de dominio", ["Expresión", "Condición", `En x = ${num(x)}`], estados.map((e) => [e.f.formula, e.f.condicion, e.motivo])));
      return;
    }

    const W = 600, H = 310;
    const minX = enDetalle ? Math.max(-2, x - 2) : -2;
    const maxX = enDetalle ? Math.min(7, x + 2) : 7;
    const X = (v) => 160 + ((v - minX) / (maxX - minX || 1)) * (W - 190);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Tres rectas de dominio alineadas evaluadas en x = ${num(x)}.` });
    svg.append(svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: "#113C94" }));
    for (let v = Math.ceil(minX); v <= Math.floor(maxX); v++) {
      svg.append(svgEl("line", { x1: X(v), y1: 28, x2: X(v), y2: H - 40, stroke: "rgba(191,234,255,0.2)", "stroke-width": 1 }));
      svg.append(svgEl("text", { x: X(v), y: H - 16, fill: "#E2F1FF", "font-size": 12, "font-family": "IBM Plex Mono, monospace", "text-anchor": "middle" }, num(v)));
    }
    estados.forEach(({ f, ok, motivo }, idx) => {
      const y = 78 + idx * 78;
      svg.append(svgEl("text", { x: 18, y: y - 4, fill: "#FFFFFF", "font-size": 14, "font-family": "IBM Plex Mono, monospace", "font-weight": 600 }, f.formula));
      svg.append(svgEl("text", { x: 18, y: y + 16, fill: "#BFEAFF", "font-size": 11.5, "font-family": "IBM Plex Sans, sans-serif" }, motivo));
      svg.append(svgEl("line", { x1: X(minX), y1: y, x2: X(maxX), y2: y, stroke: "rgba(191,234,255,0.35)", "stroke-width": 2 }));
      const l = Math.max(minX, f.minRadicando);
      if (l <= maxX) svg.append(svgEl("line", { x1: X(l), y1: y, x2: X(maxX), y2: y, stroke: "#FFFFFF", "stroke-width": 5 }));
      if (f.minRadicando >= minX && f.minRadicando <= maxX) {
        svg.append(svgEl("circle", { cx: X(f.minRadicando), cy: y, r: 6.5, fill: f.incluyeMin ? "#FFFFFF" : "#113C94", stroke: "#FFFFFF", "stroke-width": 2.4 }));
      }
      if (f.excluir != null && f.excluir >= minX && f.excluir <= maxX) {
        svg.append(svgEl("circle", { cx: X(f.excluir), cy: y, r: 7, fill: "#113C94", stroke: "#FFD166", "stroke-width": 2.6 }));
      }
      if (x >= minX && x <= maxX) {
        svg.append(svgEl("circle", { cx: X(x), cy: y, r: 6, fill: ok ? "#FFD166" : "#FFB4A2", stroke: "#113C94", "stroke-width": 2 }));
      }
    });
    svg.append(svgEl("line", { x1: X(x), y1: 24, x2: X(x), y2: H - 36, stroke: "#FFD166", "stroke-width": 2, "stroke-dasharray": "6 4" }));
    svgMarco.replaceChildren(svg);
  }

  range.oninput = () => { x = range.valueAsNumber; pintar(); };
  btnMenos.onclick = () => { x = Math.max(-2, x - 0.5); pintar(); };
  btnMas.onclick = () => { x = Math.min(7, x + 0.5); pintar(); };
  btnDetalle.onclick = () => { enDetalle = !enDetalle; verTabla = false; pintar(); };
  btnTabla.onclick = () => { verTabla = !verTabla; pintar(); };

  slotVisual.append(barra, svgMarco, tablaWrap, sonda, lectura);
  slotControles.append(saltos);
  pintar();
}

function montarCadenaComposicion(escena, slotVisual, slotControles, perfil) {
  let x = escena.entradaInicial ?? 4;
  let foco = null;
  let verTabla = false;
  const gDom = [-6, 10];
  const fDom = [-10, 5];

  const barra = el("div", "pliego-lamina-barra");
  const titulo = el("span", "pliego-lamina-titulo", "f(g(x)) = 2(x − 2) + 3");
  const acciones = el("div", "pliego-lamina-acciones");
  const btnDet = el("button", "pliego-btn pliego-btn-texto", "Aislar salida intermedia");
  btnDet.type = "button";
  btnDet.dataset.pliegoAccion = "detalle";
  const btnTabla = el("button", "pliego-btn pliego-btn-texto", "Ver tabla");
  btnTabla.type = "button";
  acciones.append(btnDet, btnTabla);
  barra.append(titulo, acciones);

  const panel = el("div", "pliego-matriz-panel");
  const tablaWrap = el("div");
  tablaWrap.hidden = true;
  const sonda = el("div", "pliego-sonda");
  const sLabel = el("label", "", "x = ");
  const out = el("output", "", num(x));
  sLabel.htmlFor = `cad-sonda-${escena.id}`;
  sLabel.append(out);
  const btnMenos = el("button", "pliego-btn", "−");
  btnMenos.type = "button";
  const range = document.createElement("input");
  range.type = "range";
  range.id = sLabel.htmlFor;
  range.min = "-7";
  range.max = "10";
  range.step = "1";
  range.value = String(x);
  const btnMas = el("button", "pliego-btn", "+");
  btnMas.type = "button";
  sonda.append(sLabel, btnMenos, range, btnMas);

  const lectura = el("div", "pliego-lectura");
  lectura.setAttribute("aria-live", "polite");

  function pintar() {
    out.textContent = num(x);
    range.value = String(x);
    const inG = x >= gDom[0] && x < gDom[1];
    const u = inG ? x - 2 : NaN;
    const inF = inG && u >= fDom[0] && u < fDom[1];
    const y = inF ? 2 * u + 3 : NaN;

    btnDet.setAttribute("aria-pressed", String(foco === "u"));
    btnDet.textContent = foco === "u" ? perfil.etiquetaVolver : "Aislar salida intermedia";
    btnTabla.setAttribute("aria-pressed", String(verTabla));
    btnTabla.textContent = verTabla ? "Ver cadena" : "Ver tabla";
    panel.hidden = verTabla;
    tablaWrap.hidden = !verTabla;

    const nodo = (id, etq, val, sub, invalido = false) => {
      const n = el("div", "pliego-nodo-cadena");
      if (foco === id) n.dataset.activa = "true";
      if (invalido) n.dataset.estado = "invalido";
      n.append(el("span", "", etq), el("strong", "", val), el("small", "", sub));
      return n;
    };
    const cad = el("div", "pliego-cadena");
    cad.append(
      nodo("x", "Entrada x", num(x), inG ? "∈ [−6; 10⟩" : "∉ Dom(g)", !inG),
      el("span", "", "→"),
      nodo("u", "g(x) = x − 2", inG ? num(u) : "—", inF ? "∈ [−10; 5⟩" : "∉ Dom(f)", inG && !inF),
      el("span", "", "→"),
      nodo("y", "f(u) = 2u + 3", inF ? num(y) : "—", inF ? "Salida válida" : "Excluida", !inF),
    );
    panel.replaceChildren(cad);
    lectura.replaceChildren(
      el("strong", "", inF ? `f(g(${num(x)})) = ${num(y)}` : "Fuera de dominio"),
      el("span", "", !inG ? "x no entra en g." : !inF ? `u = ${num(u)} no cabe en Dom(f) = [−10; 5⟩.` : "El orden es primero g, luego f."),
    );
    if (verTabla) {
      const rows = [-6, -2, 0, 4, 6, 7, 9].map((v) => {
        const uv = v >= -6 && v < 10 ? v - 2 : NaN;
        const ok = Number.isFinite(uv) && uv >= -10 && uv < 5;
        return [num(v), Number.isFinite(uv) ? num(uv) : "∉ Dom(g)", ok ? num(2 * uv + 3) : "Excluida"];
      });
      tablaWrap.replaceChildren(crearTablaSimple("Cadena g luego f", ["x", "u = g(x)", "f(g(x))"], rows));
    }
  }

  range.oninput = () => { x = range.valueAsNumber; pintar(); };
  btnMenos.onclick = () => { x = Math.max(-7, x - 1); pintar(); };
  btnMas.onclick = () => { x = Math.min(10, x + 1); pintar(); };
  btnDet.onclick = () => { foco = foco === "u" ? null : "u"; verTabla = false; pintar(); };
  btnTabla.onclick = () => { verTabla = !verTabla; pintar(); };

  slotVisual.append(barra, panel, tablaWrap, sonda, lectura);
  pintar();
}

function montarMatrizDeterminante(escena, slotVisual, slotControles, perfil) {
  let factor = -2;
  let enDetalle = false;
  const orden = 4;

  const barra = el("div", "pliego-lamina-barra");
  const titulo = el("span", "pliego-lamina-titulo", "det(k · AᵀA⁻¹) en orden 4");
  const acciones = el("div", "pliego-lamina-acciones");
  const btnDet = el("button", "pliego-btn pliego-btn-texto", "Aislar factor escalar");
  btnDet.type = "button";
  btnDet.dataset.pliegoAccion = "detalle";
  acciones.append(btnDet);
  barra.append(titulo, acciones);

  const panel = el("div", "pliego-matriz-panel");
  const lectura = el("div", "pliego-lectura");
  lectura.setAttribute("aria-live", "polite");

  const grupo = el("div", "pliego-grupo");
  for (const k of [-2, -1, 2, 3]) {
    const b = el("button", "pliego-btn", `k = ${num(k)}`);
    b.type = "button";
    b.setAttribute("aria-pressed", String(k === factor));
    b.onclick = () => {
      factor = k;
      [...grupo.children].forEach((n, i) => n.setAttribute("aria-pressed", String([-2, -1, 2, 3][i] === k)));
      pintar();
    };
    grupo.append(b);
  }

  function pintar() {
    btnDet.setAttribute("aria-pressed", String(enDetalle));
    btnDet.textContent = enDetalle ? perfil.etiquetaVolver : "Aislar factor escalar";
    const fila = el("div", "pliego-matriz-fila");
    const mat = document.createElement("table");
    mat.className = "pliego-matriz-tabla";
    const body = mat.createTBody();
    for (let r = 0; r < orden; r++) {
      const tr = body.insertRow();
      if (enDetalle) tr.dataset.activa = "true";
      for (let c = 0; c < orden; c++) {
        const td = tr.insertCell();
        td.textContent = r === c ? `${num(factor)}·1` : "0";
      }
    }
    const mult = el("div", "", enDetalle ? `Escalar ${num(factor)} × 4 filas → (${num(factor)})⁴ = ${num(factor ** 4)}` : "Orden 4 × 4 · det(AᵀA⁻¹) = det(A)·(1/det(A)) = 1");
    fila.append(mat, mult);
    panel.replaceChildren(fila);
    lectura.replaceChildren(
      el("strong", "", `k⁴ = ${num(factor ** 4)}`),
      el("span", "", "El factor afecta a las cuatro filas (no se multiplica una sola vez)."),
    );
  }

  btnDet.onclick = () => { enDetalle = !enDetalle; pintar(); };
  slotVisual.append(barra, panel, lectura);
  slotControles.append(grupo);
  pintar();
}

function montarMatrizInversa(escena, slotVisual, slotControles, perfil) {
  const pasos = [
    { nombre: "Inicial [A | I]", desc: "Colocamos A = [[1,1],[1,2]] junto a la identidad I.", m: [[1, 1, 1, 0], [1, 2, 0, 1]], activa: null },
    { nombre: "F₂ ← F₂ − F₁", desc: "La misma resta se aplica en ambos bloques a la altura de F₂.", m: [[1, 1, 1, 0], [0, 1, -1, 1]], activa: 1 },
    { nombre: "F₁ ← F₁ − F₂", desc: "Al terminar, la izquierda es I y la derecha es A⁻¹.", m: [[1, 0, 2, -1], [0, 1, -1, 1]], activa: 0 },
  ];
  let idx = 0;

  const barra = el("div", "pliego-lamina-barra");
  const titulo = el("span", "pliego-lamina-titulo", "[A | I] → [I | A⁻¹]");
  const acciones = el("div", "pliego-lamina-acciones");
  const btnVer = el("button", "pliego-btn pliego-btn-texto", "Verificar A·A⁻¹");
  btnVer.type = "button";
  acciones.append(btnVer);
  barra.append(titulo, acciones);

  const panel = el("div", "pliego-matriz-panel");
  const lectura = el("div", "pliego-lectura");
  lectura.setAttribute("aria-live", "polite");

  const grupo = el("div", "pliego-grupo");
  pasos.forEach((p, i) => {
    const b = el("button", "pliego-btn", p.nombre);
    b.type = "button";
    b.setAttribute("aria-pressed", String(i === idx));
    b.onclick = () => {
      idx = i;
      [...grupo.children].forEach((n, j) => n.setAttribute("aria-pressed", String(j === idx)));
      pintar();
    };
    grupo.append(b);
  });

  function pintar(verificar = false) {
    const p = pasos[idx];
    const t = document.createElement("table");
    t.className = "pliego-matriz-tabla";
    const body = t.createTBody();
    p.m.forEach((row, r) => {
      const tr = body.insertRow();
      if (p.activa === r) tr.dataset.activa = "true";
      row.forEach((val, c) => {
        const td = tr.insertCell();
        td.textContent = num(val);
        if (c === 2) td.className = "pliego-matriz-div";
      });
    });
    panel.replaceChildren(el("div", "pliego-matriz-fila", null));
    panel.firstChild.append(t);
    lectura.replaceChildren(
      el("strong", "", verificar ? "A · A⁻¹ = [[1,0],[0,1]]" : p.nombre),
      el("span", "", verificar ? "Producto verificado: ambas filas recuperan la identidad." : p.desc),
    );
  }

  btnVer.onclick = () => { idx = 2; [...grupo.children].forEach((n, j) => n.setAttribute("aria-pressed", String(j === 2))); pintar(true); };
  slotVisual.append(barra, panel, lectura);
  slotControles.append(grupo);
  pintar();
}

function montarSistemaParametro(escena, slotVisual, slotControles, perfil) {
  const casos = [
    { k: 0, etiqueta: "k = 0 (regular)", det: "det = −2 ≠ 0", rango: "rg(A) = rg(A|b) = 3", tipo: "Compatible determinado", m: [[1, 1, 0, 1], [1, 0, 1, 1], [0, 1, 1, 1]], activa: null },
    { k: 1, etiqueta: "k = 1 (infinitas)", det: "det = 0", rango: "rg(A) = rg(A|b) = 1", tipo: "Compatible indeterminado", m: [[1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]], activa: 2 },
    { k: -2, etiqueta: "k = −2 (incompatible)", det: "det = 0", rango: "rg(A) = 2 < rg(A|b) = 3", tipo: "Incompatible (0 = −3)", m: [[1, 1, -2, 1], [0, -3, 3, 0], [0, 0, 0, -3]], activa: 2 },
  ];
  let idx = 2;

  const barra = el("div", "pliego-lamina-barra");
  const titulo = el("span", "pliego-lamina-titulo", "Sistema paramétrico en k");
  const panel = el("div", "pliego-matriz-panel");
  const lectura = el("div", "pliego-lectura");
  lectura.setAttribute("aria-live", "polite");

  const grupo = el("div", "pliego-grupo");
  casos.forEach((c, i) => {
    const b = el("button", "pliego-btn", c.etiqueta);
    b.type = "button";
    b.setAttribute("aria-pressed", String(i === idx));
    b.onclick = () => {
      idx = i;
      [...grupo.children].forEach((n, j) => n.setAttribute("aria-pressed", String(j === idx)));
      pintar();
    };
    grupo.append(b);
  });

  function pintar() {
    const c = casos[idx];
    const t = document.createElement("table");
    t.className = "pliego-matriz-tabla";
    const body = t.createTBody();
    c.m.forEach((row, r) => {
      const tr = body.insertRow();
      if (c.activa === r) tr.dataset.activa = "true";
      row.forEach((val, col) => {
        const td = tr.insertCell();
        td.textContent = num(val);
        if (col === 3) td.className = "pliego-matriz-div";
      });
    });
    const fila = el("div", "pliego-matriz-fila");
    fila.append(t);
    panel.replaceChildren(fila);
    lectura.replaceChildren(el("strong", "", `${c.det} · ${c.rango}`), el("span", "", c.tipo));
  }

  barra.append(titulo);
  slotVisual.append(barra, panel, lectura);
  slotControles.append(grupo);
  pintar();
}

function montarOndaCirculo(escena, slotVisual, slotControles, perfil, slotPie) {
  let input = Number.isFinite(escena.entradaInicial) ? escena.entradaInicial : 3;
  let isolated = false;
  let verTabla = false;
  const PI = Math.PI;
  const tau = 2 * PI;
  const nf = (n) => Number(n.toFixed(2)).toLocaleString("es-PE", { maximumFractionDigits: 2 }).replace("-", "−");
  const exactX = (k) => {
    const base = ["0", "1/6", "1/3", "1/2", "2/3", "5/6"];
    if (k < 6) return base[k];
    if (k % 6 === 0) return String(k / 6);
    if (k % 3 === 0) return `${k / 3}/2`;
    if (k % 2 === 0) return `${k / 2}/3`;
    return `${k}/6`;
  };
  const curvePath = (a, b, steps, pt) =>
    Array.from({ length: steps + 1 }, (_, i) => (i ? "L" : "M") + pt(a + ((b - a) * i) / steps).map((v) => v.toFixed(2)).join(" ")).join("");

  const barra = el("div", "pliego-lamina-barra");
  const titulo = el("span", "pliego-lamina-titulo", "Giro enlazado a la onda");
  const acc = el("div", "pliego-lamina-acciones");
  const btnTabla = el("button", "pliego-btn pliego-btn-texto", "Ver tabla");
  btnTabla.type = "button";
  btnTabla.setAttribute("aria-pressed", "false");
  acc.append(btnTabla);
  barra.append(titulo, acc);

  const svgMarco = el("div", "pliego-svg-marco pliego-blueprint-abierto");
  const tablaWrap = el("div");
  tablaWrap.hidden = true;

  const sonda = el("div", "pliego-sonda");
  const lbl = el("label", "", "Entrada x ");
  const out = el("output", "", "");
  lbl.htmlFor = `onda-sonda-${escena.id}`;
  lbl.append(out);
  const bMenos = el("button", "pliego-btn", "−");
  bMenos.type = "button";
  bMenos.setAttribute("aria-label", "Disminuir x");
  const range = document.createElement("input");
  range.type = "range";
  range.id = lbl.htmlFor;
  range.min = "0";
  range.max = "40";
  range.step = "1";
  range.value = String(input);
  const bMas = el("button", "pliego-btn", "+");
  bMas.type = "button";
  bMas.setAttribute("aria-label", "Aumentar x");
  sonda.append(lbl, bMenos, range, bMas);

  const lectura = el("div", "pliego-lectura");
  lectura.setAttribute("aria-live", "polite");

  const btnAislar = el("button", "pliego-btn pliego-cta", "Aislar un período");
  btnAislar.type = "button";
  btnAislar.dataset.pliegoAccion = "detalle";
  btnAislar.setAttribute("aria-pressed", "false");

  const leyenda = el("div", "pliego-leyenda-ms");
  leyenda.append(el("span", "pliego-trazo-ms"), el("p", "", escena.notaBase || ""));

  const mq = matchMedia("screen and (max-width: 680px)");

  function pintar() {
    const mobile = mq.matches;
    const W = mobile ? 380 : 800;
    const H = mobile ? 225 : 370;
    const mid = H / 2;
    const r = mobile ? 48 : 98;
    const cx = mobile ? 58 : 124;
    const l = mobile ? 160 : 308;
    const end = W - (mobile ? 22 : 42);
    const t = input / 20;
    const phase = t * tau;
    const start = isolated && t > 1 ? 1 : 0;
    const span = isolated ? 1 : 2;
    const u = (tv) => l + ((tv - start) / span) * (end - l);
    const val = (tv) => Math.sin(tv * tau);
    const yFn = (tv) => mid - r * val(tv);
    const size = mobile ? 13 : 17;
    const X = u(t);
    const Y = yFn(t);
    const px = cx + r * Math.cos(phase);
    const fVal = 1 + 4 * val(t);
    const xStr = exactX(input);
    const resStr = `x = ${xStr} · f(x) ${Math.abs(fVal - Number(fVal.toFixed(2))) > 1e-8 ? "≈" : "="} ${nf(fVal)}`;

    out.textContent = xStr;
    range.value = String(input);
    range.setAttribute("aria-valuetext", resStr);
    lectura.replaceChildren(el("strong", "", resStr), el("span", "", isolated ? "Ciclo aislado: T = 10/3" : "Dos períodos: [0, 20/3]"));
    btnAislar.dataset.pliegoAccion = isolated ? "volver" : "detalle";
    btnAislar.setAttribute("aria-pressed", String(isolated));
    btnAislar.textContent = isolated ? "Ver los dos períodos" : "Aislar un período";
    btnTabla.setAttribute("aria-pressed", String(verTabla));
    btnTabla.textContent = verTabla ? "Ver onda" : "Ver tabla";
    svgMarco.dataset.detalle = String(isolated);
    svgMarco.hidden = verTabla;
    tablaWrap.hidden = !verTabla;
    leyenda.lastChild.textContent = isolated ? (escena.notaAislada || "") : (escena.notaBase || "");

    if (verTabla) {
      const filas = [0, 5, 10, 15, 20, 25, 30, 35, 40].map((k) => {
        const vv = 1 + 4 * Math.sin((k / 20) * tau);
        return [exactX(k), nf(vv), vv === 5 ? "Máximo" : vv === -3 ? "Mínimo" : "Línea media y = 1"];
      });
      tablaWrap.replaceChildren(crearTablaSimple("Valores clave de f(x) = 4 cos(3πx/5 − π/2) + 1", ["x", "f(x)", "Referencia"], filas));
      return;
    }

    const sun = "#ffda73";
    const frost = "#c6ecff";
    const gridCol = "#8ed3ff";
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Círculo unitario y onda de ${span === 1 ? "un período" : "dos períodos"} entre −3 y 5. ${resStr}.` });
    svg.append(svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: "#113c94" }));

    for (let i = 0; i <= 8; i++) {
      const gx = l + (i * (end - l)) / 8;
      svg.append(svgEl("line", { x1: gx, y1: mid - r - 14, x2: gx, y2: mid + r + 14, stroke: gridCol, "stroke-width": 0.9, opacity: 0.36 }));
    }
    for (let j = -4; j <= 4; j++) {
      const gy = mid + (j * r) / 4;
      svg.append(svgEl("line", { x1: l, y1: gy, x2: end, y2: gy, stroke: gridCol, "stroke-width": 0.9, opacity: 0.36 }));
    }
    svg.append(svgEl("path", { d: `M${cx - r - 6} ${mid}H${cx + r + 6}M${cx} ${mid - r - 7}V${mid + r + 7}M${l} ${mid - r - 14}V${mid + r + 14}M${l - 3} ${mid + r / 4}H${end + 10}`, stroke: frost, "stroke-width": mobile ? 1 : 1.2, fill: "none" }));
    svg.append(svgEl("circle", { cx, cy: mid, r, stroke: "#ffffff", "stroke-width": 2.1, fill: "none" }));
    for (let j = 0; j < 40; j++) {
      const a = (j * PI) / 20;
      const dist = r + (j % 5 ? 3 : 7);
      svg.append(svgEl("line", { x1: cx + (r + 1) * Math.cos(a), y1: mid + (r + 1) * Math.sin(a), x2: cx + dist * Math.cos(a), y2: mid + dist * Math.sin(a), stroke: frost, "stroke-width": 1.1 }));
    }
    // Línea media y = 1 discontinua
    svg.append(svgEl("line", { x1: l, y1: mid, x2: end + 8, y2: mid, stroke: frost, "stroke-width": 1.6, "stroke-dasharray": "6 5" }));
    // Onda
    svg.append(svgEl("path", { d: curvePath(start, start + span, 280, (tv) => [u(tv), yFn(tv)]), stroke: "#ffffff", "stroke-width": mobile ? 2.5 : 3.5, fill: "none" }));
    // Enlace punto del círculo → onda
    svg.append(svgEl("path", { d: `M${cx} ${mid}L${px} ${Y}M${X} ${mid}V${Y}`, stroke: sun, "stroke-width": mobile ? 2 : 2.8, fill: "none" }));
    svg.append(svgEl("line", { x1: px, y1: Y, x2: X, y2: Y, stroke: sun, "stroke-width": 1.7, "stroke-dasharray": "4 4" }));
    svg.append(svgEl("circle", { cx, cy: mid, r: 3, fill: "#ffffff" }));
    svg.append(svgEl("circle", { cx: px, cy: Y, r: 6, fill: sun, stroke: "#113c94", "stroke-width": 2 }));
    svg.append(svgEl("circle", { cx: X, cy: Y, r: 6.5, fill: sun, stroke: "#113c94", "stroke-width": 2 }));

    for (const j of [-4, 0, 4]) {
      svg.append(svgEl("text", { x: l - 9, y: mid + (j * r) / 4 + 5, fill: frost, "font-size": size, "text-anchor": "end", "font-family": "IBM Plex Mono, monospace" }, nf(1 - j)));
    }
    for (let j = start; j <= start + span; j++) {
      svg.append(svgEl("text", { x: u(j), y: mid + r + (mobile ? 30 : 42), fill: frost, "font-size": size, "text-anchor": "middle", "font-family": "IBM Plex Mono, monospace" }, ["0", "10/3", "20/3"][j]));
    }
    svg.append(svgEl("text", { x: end + 6, y: mid + r / 4 - 6, fill: frost, "font-size": size, "text-anchor": "start", "font-family": "IBM Plex Mono, monospace" }, "x"));
    svg.append(svgEl("text", { x: cx, y: mid + r + (mobile ? 30 : 42), fill: frost, "font-size": size, "text-anchor": "middle", "font-family": "IBM Plex Mono, monospace" }, "Giro"));
    if (isolated) {
      svg.append(svgEl("text", { x: (l + end) / 2, y: mid - r - 24, fill: sun, "font-size": size + 1, "text-anchor": "middle", "font-family": "IBM Plex Mono, monospace" }, "T = 10/3"));
    }
    svgMarco.replaceChildren(svg);
  }

  range.oninput = () => { input = range.valueAsNumber; pintar(); };
  bMenos.onclick = () => { input = Math.max(0, input - 1); pintar(); };
  bMas.onclick = () => { input = Math.min(40, input + 1); pintar(); };
  btnAislar.onclick = () => { isolated = !isolated; verTabla = false; pintar(); };
  btnTabla.onclick = () => { verTabla = !verTabla; pintar(); };
  mq.addEventListener("change", pintar);

  slotVisual.append(barra, svgMarco, tablaWrap, sonda, lectura);
  slotControles.append(btnAislar);
  if (slotPie) slotPie.append(leyenda);
  else slotControles.append(leyenda);
  pintar();
}

export function montarEscenaMS(escena, slotVisual, slotControles, perfil, slotPie = null) {
  switch (escena.primitiva) {
    case "onda-circulo": return montarOndaCirculo(escena, slotVisual, slotControles, perfil, slotPie);
    case "rectas-dominio": return montarRectasDominio(escena, slotVisual, slotControles, perfil);
    case "cadena-composicion": return montarCadenaComposicion(escena, slotVisual, slotControles, perfil);
    case "matriz-determinante": return montarMatrizDeterminante(escena, slotVisual, slotControles, perfil);
    case "matriz-inversa": return montarMatrizInversa(escena, slotVisual, slotControles, perfil);
    case "sistema-parametro": return montarSistemaParametro(escena, slotVisual, slotControles, perfil);
    default: return montarCurvaSonda(escena, slotVisual, slotControles, perfil);
  }
}
