// Motor declarativo para ALGA (perfil "geometria" · mesa verde petróleo + Byrne).
// Primitivas: "vector-libre", "suma-resta", "norma-altura", "producto-punto",
// "proyeccion-guia", "espacio-axono", "conica-elipse", "rosa-polar".

const SVG_NS = "http://www.w3.org/2000/svg";
const fmt = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 2, useGrouping: false });
const num = (n) => (Number.isFinite(n) ? fmt.format(Math.abs(n) < 1e-9 ? 0 : n).replace("-", "−") : "—");
const par2 = (x, y) => `(${num(x)}; ${num(y)})`;
const par3 = (x, y, z) => `(${num(x)}; ${num(y)}; ${num(z)})`;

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

function crearTablaGeo(titulo, cols, rows) {
  const wrap = el("div", "pliego-tabla-wrap");
  const t = document.createElement("table");
  t.append(el("caption", "", titulo));
  const th = t.createTHead().insertRow();
  cols.forEach((c) => {
    const n = el("th", "", c);
    n.scope = "col";
    th.append(n);
  });
  const tb = t.createTBody();
  rows.forEach((r) => {
    const tr = tb.insertRow();
    r.forEach((c, i) => {
      const n = el(i === 0 ? "th" : "td", "", String(c));
      if (i === 0) n.scope = "row";
      tr.append(n);
    });
  });
  wrap.append(t);
  return wrap;
}

function flechaSvg(svg, x1, y1, x2, y2, color, dash = "", sw = 3.2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const ux = dx / len;
  const uy = dy / len;
  const ah = 10;
  const aw = 5.2;
  svg.append(svgEl("line", {
    x1, y1, x2: x2 - ux * 5, y2: y2 - uy * 5,
    stroke: color, "stroke-width": sw, "stroke-linecap": "round",
    ...(dash ? { "stroke-dasharray": dash } : {}),
  }));
  svg.append(svgEl("polygon", {
    points: `${x2},${y2} ${x2 - ux * ah - uy * aw},${y2 - uy * ah + ux * aw} ${x2 - ux * ah + uy * aw},${y2 - uy * ah - ux * aw}`,
    fill: color,
  }));
}

function mallaPuntos(svg, xmin, xmax, ymin, ymax, X, Y) {
  for (let gx = Math.ceil(xmin); gx <= Math.floor(xmax); gx++) {
    for (let gy = Math.ceil(ymin); gy <= Math.floor(ymax); gy++) {
      if (gx === 0 && gy === 0) continue;
      svg.append(svgEl("circle", { cx: X(gx), cy: Y(gy), r: 1.7, fill: "#C9F3EA", opacity: 0.3 }));
    }
  }
  svg.append(svgEl("line", { x1: X(xmin) - 10, y1: Y(0), x2: X(xmax) + 14, y2: Y(0), stroke: "#C9F3EA", "stroke-width": 1.3, opacity: 0.65 }));
  svg.append(svgEl("line", { x1: X(0), y1: Y(ymin) + 10, x2: X(0), y2: Y(ymax) - 14, stroke: "#C9F3EA", "stroke-width": 1.3, opacity: 0.65 }));
  svg.append(svgEl("text", { x: X(xmax) + 16, y: Y(0) + 4, fill: "#FFFFFF", "font-size": 13, "font-family": "Source Serif 4, serif", "font-style": "italic" }, "x"));
  svg.append(svgEl("text", { x: X(0) + 10, y: Y(ymax) - 8, fill: "#FFFFFF", "font-size": 13, "font-family": "Source Serif 4, serif", "font-style": "italic" }, "y"));
}

function etiquetaGeo(svg, px, py, txt, color, W, H, dx = 8, dy = -12) {
  const tw = txt.length * 7.6 + 10;
  const lx = Math.max(8, Math.min(W - tw - 8, px + dx));
  const ly = Math.max(18, Math.min(H - 10, py + dy));
  svg.append(svgEl("rect", { x: lx - 4, y: ly - 13, width: tw, height: 18, rx: 2, fill: "#053A33", opacity: 0.92 }));
  svg.append(svgEl("text", { x: lx, y: ly, fill: color, "font-size": 12, "font-family": "IBM Plex Mono, monospace", "font-weight": 600 }, txt));
}

function montarVectorLibre(escena, slotVisual, slotControles, perfil) {
  const s = {
    A: [...(escena.A || [1, 1])],
    B: [...(escena.B || [4, 3])],
    activo: "B",
    invertido: false,
    modo: "desplazamiento",
    errorParalelo: false,
    enDetalle: false,
    verTabla: false,
  };

  const barra = el("div", "pliego-lamina-barra");
  const titulo = el("span", "pliego-lamina-titulo", "Vector libre · AB = B − A");
  const acc = el("div", "pliego-lamina-acciones");
  const btnDet = el("button", "pliego-btn pliego-btn-texto", "Acercar Δx, Δy");
  btnDet.type = "button";
  btnDet.dataset.pliegoAccion = "detalle";
  const btnTabla = el("button", "pliego-btn pliego-btn-texto", "Ver tabla");
  btnTabla.type = "button";
  const btnReset = el("button", "pliego-btn pliego-btn-texto", "Restablecer");
  btnReset.type = "button";
  acc.append(btnDet, btnTabla, btnReset);
  barra.append(titulo, acc);

  const svgMarco = el("div", "pliego-svg-marco");
  const escalaChip = el("span", "pliego-escala-chip");
  escalaChip.hidden = true;
  const tablaWrap = el("div");
  tablaWrap.hidden = true;

  const byrne = el("div", "byrne-banda");
  byrne.setAttribute("aria-live", "polite");

  const modos = el("div", "pliego-grupo");
  const bDesp = el("button", "pliego-btn", "Desplazamiento AB");
  bDesp.type = "button";
  const bPar = el("button", "pliego-btn", "Paralelogramo ABCD");
  bPar.type = "button";
  modos.append(bDesp, bPar);

  const selPts = el("div", "pliego-grupo");
  const bPtA = el("button", "pliego-btn", "Punto A");
  bPtA.type = "button";
  const bPtB = el("button", "pliego-btn", "Punto B");
  bPtB.type = "button";
  const bInv = el("button", "pliego-btn", "Invertir BA");
  bInv.type = "button";
  selPts.append(bPtA, bPtB, bInv);

  const pad = el("div", "alga-pad");
  for (const [lbl, dx, dy] of [["x−", -1, 0], ["x+", 1, 0], ["y−", 0, -1], ["y+", 0, 1]]) {
    const b = el("button", "pliego-btn", lbl);
    b.type = "button";
    b.setAttribute("aria-label", `Mover ${lbl}`);
    b.onclick = () => {
      const p = s[s.activo];
      p[0] = Math.max(-4, Math.min(5, p[0] + dx));
      p[1] = Math.max(-3, Math.min(4, p[1] + dy));
      pintar();
    };
    pad.append(b);
  }

  const parBtns = el("div", "pliego-grupo");
  const bOk = el("button", "pliego-btn", "Orden correcto (AB = DC)");
  bOk.type = "button";
  const bErr = el("button", "pliego-btn", "Error típico (AB = CD)");
  bErr.type = "button";
  parBtns.append(bOk, bErr);

  function pintar() {
    const vx = s.invertido ? s.A[0] - s.B[0] : s.B[0] - s.A[0];
    const vy = s.invertido ? s.A[1] - s.B[1] : s.B[1] - s.A[1];
    const n2 = vx * vx + vy * vy;
    const isPar = s.modo === "paralelogramo";

    bDesp.setAttribute("aria-pressed", String(!isPar));
    bPar.setAttribute("aria-pressed", String(isPar));
    selPts.hidden = isPar;
    pad.hidden = isPar;
    parBtns.hidden = !isPar;
    bPtA.setAttribute("aria-pressed", String(s.activo === "A"));
    bPtB.setAttribute("aria-pressed", String(s.activo === "B"));
    bInv.setAttribute("aria-pressed", String(s.invertido));
    bOk.setAttribute("aria-pressed", String(!s.errorParalelo));
    bErr.setAttribute("aria-pressed", String(s.errorParalelo));
    btnDet.setAttribute("aria-pressed", String(s.enDetalle));
    btnDet.textContent = s.enDetalle ? perfil.etiquetaVolver : "Acercar Δx, Δy";
    btnTabla.setAttribute("aria-pressed", String(s.verTabla));
    btnTabla.textContent = s.verTabla ? "Ver gráfica" : "Ver tabla";
    svgMarco.hidden = s.verTabla;
    tablaWrap.hidden = !s.verTabla;
    titulo.textContent = isPar ? "Paralelogramo ABCD" : `${s.invertido ? "BA = A − B" : "AB = B − A"} = ${par2(vx, vy)}`;

    if (isPar) {
      const D = s.errorParalelo ? [6, -5] : [-2, -3];
      byrne.replaceChildren(
        el("div", "byrne-fila", `A(−1;2) · B(3;1) · C(2;−4) → ${s.errorParalelo ? "D′" : "D"} = ${par2(D[0], D[1])}`),
        el("div", "byrne-nota", s.errorParalelo ? "M_AC = (1/2; −1) ≠ M_BD′ = (9/2; −2) · Lados cruzados." : "M_AC = M_BD = (1/2; −1) · Diagonales coinciden."),
      );
    } else {
      const f1 = el("div", "byrne-fila");
      f1.append(
        el("span", "byrne-chip", s.invertido ? "BA =" : "AB ="),
        el("span", "byrne-chip byrne-b", `B${par2(s.B[0], s.B[1])}`),
        el("span", "", "−"),
        el("span", "byrne-chip byrne-a", `A${par2(s.A[0], s.A[1])}`),
      );
      const f2 = el("div", "byrne-fila");
      f2.append(el("span", "byrne-chip byrne-v", `v = ${par2(vx, vy)}`), el("span", "byrne-nota", `· ‖v‖ = √${n2} (${num(Math.sqrt(n2))})`));
      byrne.replaceChildren(f1, f2);
    }

    if (s.verTabla) {
      tablaWrap.replaceChildren(
        isPar
          ? crearTablaGeo("Vértices del paralelogramo", ["Punto", "Coordenadas", "Nota"], [
            ["A", "(−1; 2)", "Vértice fijo"], ["B", "(3; 1)", "Vértice fijo"], ["C", "(2; −4)", "Opuesto a A"],
            [s.errorParalelo ? "D′" : "D", par2(s.errorParalelo ? 6 : -2, s.errorParalelo ? -5 : -3), s.errorParalelo ? "Orden cruzado" : "Orden correcto"],
          ])
          : crearTablaGeo("Componentes del vector", ["Objeto", "Coordenadas", "Sentido"], [
            ["A (inicio)", par2(s.A[0], s.A[1]), "Rombo coral"], ["B (extremo)", par2(s.B[0], s.B[1]), "Círculo oro"],
            [s.invertido ? "BA" : "AB", par2(vx, vy), n2 === 0 ? "Vector nulo (sin dirección)" : `‖v‖ = √${n2}`],
          ]),
      );
      return;
    }

    const W = 600, H = 400;
    let xmin = -4, xmax = 5, ymin = -3, ymax = 4;
    if (isPar) { xmin = -3.5; xmax = s.errorParalelo ? 7 : 4.5; ymin = -6; ymax = 3.2; }
    else if (s.enDetalle) {
      xmin = Math.min(s.A[0], s.B[0], 0) - 1;
      xmax = Math.max(s.A[0], s.B[0], 0) + 1;
      ymin = Math.min(s.A[1], s.B[1], 0) - 1;
      ymax = Math.max(s.A[1], s.B[1], 0) + 1;
    }
    const sc = Math.min((W - 88) / (xmax - xmin || 1), (H - 72) / (ymax - ymin || 1));
    const left = (W - (xmax - xmin) * sc) / 2;
    const top = (H - (ymax - ymin) * sc) / 2;
    const X = (x) => left + (x - xmin) * sc;
    const Y = (y) => top + (ymax - y) * sc;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": isPar ? "Construcción de paralelogramo ABCD" : `Vector entre A${par2(s.A[0], s.A[1])} y B${par2(s.B[0], s.B[1])}` });
    svg.append(svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: "#053A33" }));
    mallaPuntos(svg, xmin, xmax, ymin, ymax, X, Y);

    if (isPar) {
      const A = [-1, 2], B = [3, 1], C = [2, -4];
      const D = s.errorParalelo ? [6, -5] : [-2, -3];
      svg.append(svgEl("polygon", { points: [A, B, C, D].map((p) => `${X(p[0])},${Y(p[1])}`).join(" "), fill: s.errorParalelo ? "rgba(255,180,162,0.14)" : "rgba(142,232,255,0.14)", stroke: s.errorParalelo ? "#FFB4A2" : "#FFFFFF", "stroke-width": 2.6 }));
      svg.append(svgEl("line", { x1: X(A[0]), y1: Y(A[1]), x2: X(C[0]), y2: Y(C[1]), stroke: "#FFD166", "stroke-width": 2, "stroke-dasharray": "5 4" }));
      svg.append(svgEl("line", { x1: X(B[0]), y1: Y(B[1]), x2: X(D[0]), y2: Y(D[1]), stroke: "#8EE8FF", "stroke-width": 2, "stroke-dasharray": "5 4" }));
      etiquetaGeo(svg, X(A[0]), Y(A[1]), "A(−1;2)", "#FFB4A2", W, H, -64, -12);
      etiquetaGeo(svg, X(B[0]), Y(B[1]), "B(3;1)", "#FFD166", W, H, 10, -10);
      etiquetaGeo(svg, X(C[0]), Y(C[1]), "C(2;−4)", "#FFFFFF", W, H, -10, 22);
      etiquetaGeo(svg, X(D[0]), Y(D[1]), s.errorParalelo ? "D′(6;−5)" : "D(−2;−3)", s.errorParalelo ? "#FFB4A2" : "#8EE8FF", W, H, -30, 22);
      svg.append(svgEl("circle", { cx: X(0.5), cy: Y(-1), r: 6, fill: "#FFD166" }));
      if (s.errorParalelo) svg.append(svgEl("circle", { cx: X(4.5), cy: Y(-2), r: 6, fill: "#8EE8FF" }));
    } else {
      const start = s.invertido ? s.B : s.A;
      const end = s.invertido ? s.A : s.B;
      // Triángulo auxiliar Δx, Δy en detalle
      if (s.enDetalle && n2 > 0) {
        svg.append(svgEl("polyline", { points: `${X(start[0])},${Y(start[1])} ${X(end[0])},${Y(start[1])} ${X(end[0])},${Y(end[1])}`, fill: "none", stroke: "#FFD166", "stroke-width": 2, "stroke-dasharray": "5 4" }));
        etiquetaGeo(svg, (X(start[0]) + X(end[0])) / 2, Y(start[1]), `Δx = ${vx >= 0 ? "+" : ""}${num(vx)}`, "#FFD166", W, H, -20, 22);
        etiquetaGeo(svg, X(end[0]), (Y(start[1]) + Y(end[1])) / 2, `Δy = ${vy >= 0 ? "+" : ""}${num(vy)}`, "#FFD166", W, H, 10, 4);
      }
      // Guías de traslación al origen
      if (n2 > 0) {
        svg.append(svgEl("line", { x1: X(0), y1: Y(0), x2: X(start[0]), y2: Y(start[1]), stroke: "#C9F3EA", "stroke-width": 1.2, "stroke-dasharray": "4 4", opacity: 0.5 }));
        svg.append(svgEl("line", { x1: X(vx), y1: Y(vy), x2: X(end[0]), y2: Y(end[1]), stroke: "#C9F3EA", "stroke-width": 1.2, "stroke-dasharray": "4 4", opacity: 0.5 }));
        flechaSvg(svg, X(0), Y(0), X(vx), Y(vy), "#8EE8FF", "", 3.4);
        flechaSvg(svg, X(start[0]), Y(start[1]), X(end[0]), Y(end[1]), "#FFFFFF", "", 3.6);
      }
      svg.append(svgEl("polygon", { points: `${X(s.A[0])},${Y(s.A[1]) - 8} ${X(s.A[0]) + 8},${Y(s.A[1])} ${X(s.A[0])},${Y(s.A[1]) + 8} ${X(s.A[0]) - 8},${Y(s.A[1])}`, fill: "#FFB4A2", stroke: "#053A33", "stroke-width": 2 }));
      svg.append(svgEl("circle", { cx: X(s.B[0]), cy: Y(s.B[1]), r: 7.5, fill: "#FFD166", stroke: "#053A33", "stroke-width": 2 }));
      etiquetaGeo(svg, X(s.A[0]), Y(s.A[1]), `A${par2(s.A[0], s.A[1])}`, "#FFB4A2", W, H, -68, -12);
      etiquetaGeo(svg, X(s.B[0]), Y(s.B[1]), `B${par2(s.B[0], s.B[1])}`, "#FFD166", W, H, 10, -14);
      if (n2 > 0) etiquetaGeo(svg, X(vx), Y(vy), `v${par2(vx, vy)}`, "#8EE8FF", W, H, 10, 22);
    }
    escalaChip.hidden = !s.enDetalle;
    escalaChip.textContent = "Detalle Δx, Δy";
    svgMarco.dataset.detalle = String(s.enDetalle);
    svgMarco.replaceChildren(svg, escalaChip);
  }

  bDesp.onclick = () => { s.modo = "desplazamiento"; s.verTabla = false; pintar(); };
  bPar.onclick = () => { s.modo = "paralelogramo"; s.verTabla = false; pintar(); };
  bPtA.onclick = () => { s.activo = "A"; pintar(); };
  bPtB.onclick = () => { s.activo = "B"; pintar(); };
  bInv.onclick = () => { s.invertido = !s.invertido; pintar(); };
  bOk.onclick = () => { s.errorParalelo = false; pintar(); };
  bErr.onclick = () => { s.errorParalelo = true; pintar(); };
  btnDet.onclick = () => { s.enDetalle = !s.enDetalle; s.verTabla = false; pintar(); };
  btnTabla.onclick = () => { s.verTabla = !s.verTabla; pintar(); };
  btnReset.onclick = () => {
    s.A = [...(escena.A || [1, 1])];
    s.B = [...(escena.B || [4, 3])];
    s.invertido = false;
    s.enDetalle = false;
    s.errorParalelo = false;
    pintar();
  };

  slotVisual.append(barra, svgMarco, tablaWrap);
  slotControles.append(byrne, modos, selPts, pad, parBtns);
  pintar();
}

function montarEscena2D(escena, slotVisual, slotControles, perfil) {
  let enDetalle = false;
  let verTabla = false;
  let modo = escena.modoInicial || "a";

  const barra = el("div", "pliego-lamina-barra");
  const titulo = el("span", "pliego-lamina-titulo", escena.tituloPlano || "Construcción en ℝ²");
  const acc = el("div", "pliego-lamina-acciones");
  const btnDet = el("button", "pliego-btn pliego-btn-texto", escena.etiquetaDetalle || perfil.etiquetaDetalle);
  btnDet.type = "button";
  btnDet.dataset.pliegoAccion = "detalle";
  const btnTabla = el("button", "pliego-btn pliego-btn-texto", "Ver tabla");
  btnTabla.type = "button";
  acc.append(btnDet, btnTabla);
  barra.append(titulo, acc);

  const svgMarco = el("div", "pliego-svg-marco");
  const tablaWrap = el("div");
  tablaWrap.hidden = true;
  const byrne = el("div", "byrne-banda");
  byrne.setAttribute("aria-live", "polite");

  const grupo = el("div", "pliego-grupo");
  (escena.modos || []).forEach((m) => {
    const b = el("button", "pliego-btn", m.etiqueta);
    b.type = "button";
    b.setAttribute("aria-pressed", String(m.id === modo));
    b.onclick = () => {
      modo = m.id;
      [...grupo.children].forEach((n, i) => n.setAttribute("aria-pressed", String(escena.modos[i].id === modo)));
      pintar();
    };
    grupo.append(b);
  });

  function pintar() {
    btnDet.setAttribute("aria-pressed", String(enDetalle));
    btnDet.textContent = enDetalle ? perfil.etiquetaVolver : (escena.etiquetaDetalle || perfil.etiquetaDetalle);
    btnTabla.setAttribute("aria-pressed", String(verTabla));
    btnTabla.textContent = verTabla ? "Ver gráfica" : "Ver tabla";
    svgMarco.hidden = verTabla;
    tablaWrap.hidden = !verTabla;
    svgMarco.dataset.detalle = String(enDetalle);

    const W = 600, H = 400;
    let [xmin, xmax, ymin, ymax] = enDetalle && escena.detalleBounds ? escena.detalleBounds : escena.bounds;
    const sc = Math.min((W - 88) / (xmax - xmin || 1), (H - 72) / (ymax - ymin || 1));
    const left = (W - (xmax - xmin) * sc) / 2;
    const top = (H - (ymax - ymin) * sc) / 2;
    const X = (x) => left + (x - xmin) * sc;
    const Y = (y) => top + (ymax - y) * sc;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": escena.tituloPlano || "Construcción geométrica" });
    svg.append(svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: "#053A33" }));
    mallaPuntos(svg, xmin, xmax, ymin, ymax, X, Y);

    let resumen = "";
    let nota = "";
    let tablaRows = [];

    if (escena.primitiva === "suma-resta") {
      const u = [2, 5], v = [-3, 3];
      flechaSvg(svg, X(0), Y(0), X(u[0]), Y(u[1]), "#8EE8FF");
      flechaSvg(svg, X(0), Y(0), X(v[0]), Y(v[1]), "#FFD166");
      if (modo === "suma") {
        flechaSvg(svg, X(u[0]), Y(u[1]), X(u[0] + v[0]), Y(u[1] + v[1]), "#FFD166", "5 4", 2.2);
        flechaSvg(svg, X(0), Y(0), X(u[0] + v[0]), Y(u[1] + v[1]), "#FFFFFF", "", 3.4);
        etiquetaGeo(svg, X(-1), Y(8), "u+v=(−1;8)", "#FFFFFF", W, H, 10, -6);
        resumen = "u + v = (−1; 8)";
        nota = "Encadena punta con cola sin cambiar el signo de v.";
      } else {
        flechaSvg(svg, X(v[0]), Y(v[1]), X(u[0]), Y(u[1]), "#FFB4A2", "", 3.4);
        etiquetaGeo(svg, X((v[0] + u[0]) / 2), Y((v[1] + u[1]) / 2), "u−v=(5;2)", "#FFB4A2", W, H, 8, -14);
        resumen = "u − v = (5; 2)";
        nota = "Con origen común, u − v apunta desde la punta de v hacia la de u.";
      }
      etiquetaGeo(svg, X(u[0]), Y(u[1]), "u(2;5)", "#8EE8FF", W, H, 8, -10);
      etiquetaGeo(svg, X(v[0]), Y(v[1]), "v(−3;3)", "#FFD166", W, H, -68, -10);
      tablaRows = [["u", "(2; 5)", "Vector inicial"], ["v", "(−3; 3)", "Segundo vector"], ["u + v", "(−1; 8)", "Punta con cola"], ["u − v", "(5; 2)", "De punta v a punta u"]];
    } else if (escena.primitiva === "norma-altura") {
      const Q = [3, 1], R = Math.sqrt(51);
      const m1 = 1 + Math.sqrt(50), m2 = 1 - Math.sqrt(50);
      svg.append(svgEl("circle", { cx: X(Q[0]), cy: Y(Q[1]), r: R * sc, fill: "none", stroke: "rgba(201,243,234,0.45)", "stroke-width": 1.8, "stroke-dasharray": "6 4" }));
      svg.append(svgEl("line", { x1: X(4), y1: Y(ymin), x2: X(4), y2: Y(ymax), stroke: "#FFD166", "stroke-width": 2 }));
      svg.append(svgEl("line", { x1: X(Q[0]), y1: Y(Q[1]), x2: X(4), y2: Y(m1), stroke: "#8EE8FF", "stroke-width": 2.4 }));
      svg.append(svgEl("line", { x1: X(Q[0]), y1: Y(Q[1]), x2: X(4), y2: Y(m2), stroke: "#FFB4A2", "stroke-width": 2.4 }));
      svg.append(svgEl("circle", { cx: X(Q[0]), cy: Y(Q[1]), r: 6, fill: "#FFFFFF" }));
      svg.append(svgEl("circle", { cx: X(4), cy: Y(m1), r: 6.5, fill: "#8EE8FF" }));
      svg.append(svgEl("circle", { cx: X(4), cy: Y(m2), r: 6.5, fill: "#FFB4A2" }));
      etiquetaGeo(svg, X(Q[0]), Y(Q[1]), "Q(3;1)", "#FFFFFF", W, H, -60, 4);
      etiquetaGeo(svg, X(4), Y(m1), "m₁=1+5√2≈8,07", "#8EE8FF", W, H, 10, 4);
      etiquetaGeo(svg, X(4), Y(m2), "m₂=1−5√2≈−6,07", "#FFB4A2", W, H, 10, 4);
      resumen = "m = 1 ± 5√2 (dos alturas simétricas)";
      nota = "Ambas intersecciones sobre x = 4 distan √51 de Q(3; 1).";
      tablaRows = [["P₁", "(4; 1+5√2 ≈ 8,07)", "d(P₁, Q) = √51"], ["P₂", "(4; 1−5√2 ≈ −6,07)", "d(P₂, Q) = √51"], ["Eje", "y = 1", "Simetría"]];
    } else if (escena.primitiva === "producto-punto") {
      const u = [4, 5], v = [5, 2];
      flechaSvg(svg, X(0), Y(0), X(u[0]), Y(u[1]), "#8EE8FF");
      flechaSvg(svg, X(0), Y(0), X(v[0]), Y(v[1]), "#FFD166");
      if (modo === "perp") {
        const up = [-5, 4];
        flechaSvg(svg, X(0), Y(0), X(up[0]), Y(up[1]), "#FFB4A2", "5 4", 2.4);
        etiquetaGeo(svg, X(up[0]), Y(up[1]), "u⊥(−5;4)", "#FFB4A2", W, H, 8, -10);
      }
      etiquetaGeo(svg, X(u[0]), Y(u[1]), "u(4;5)", "#8EE8FF", W, H, 8, -8);
      etiquetaGeo(svg, X(v[0]), Y(v[1]), "v(5;2)", "#FFD166", W, H, 8, 18);
      resumen = "u · v = 30 > 0 → ángulo agudo (29,54°)";
      nota = "El signo del producto punto anticipa la abertura antes de usar arccos.";
      tablaRows = [["u · v", "30", "Positivo → agudo"], ["θ", "29,54°", "Menor que 90°"], ["u⊥ (90°)", "(−5; 4)", "u · u⊥ = 0"]];
    } else if (escena.primitiva === "proyeccion-guia") {
      const u = [5, 5], v = [3, -7];
      const k = -20 / 58;
      const p = [k * 3, k * -7];
      // Recta guía extendida detrás del origen
      svg.append(svgEl("line", { x1: X(-3), y1: Y(7), x2: X(3), y2: Y(-7), stroke: "rgba(201,243,234,0.45)", "stroke-width": 1.6, "stroke-dasharray": "6 4" }));
      flechaSvg(svg, X(0), Y(0), X(v[0]), Y(v[1]), "#FFD166");
      flechaSvg(svg, X(0), Y(0), X(u[0]), Y(u[1]), "#FFFFFF");
      svg.append(svgEl("line", { x1: X(u[0]), y1: Y(u[1]), x2: X(p[0]), y2: Y(p[1]), stroke: "#FFB4A2", "stroke-width": 2, "stroke-dasharray": "4 4" }));
      flechaSvg(svg, X(0), Y(0), X(p[0]), Y(p[1]), "#8EE8FF", "", 3.6);
      svg.append(svgEl("circle", { cx: X(p[0]), cy: Y(p[1]), r: 5.5, fill: "#8EE8FF" }));
      etiquetaGeo(svg, X(u[0]), Y(u[1]), "u(5;5)", "#FFFFFF", W, H, 8, -10);
      etiquetaGeo(svg, X(v[0]), Y(v[1]), "v(3;−7)", "#FFD166", W, H, 8, 6);
      etiquetaGeo(svg, X(p[0]), Y(p[1]), "proy(−1,03;2,41)", "#8EE8FF", W, H, -130, -14);
      resumen = "Comp_v(u) = −10√58/29 ≈ −2,63";
      nota = "El signo negativo ubica el pie de la perpendicular detrás del origen.";
      tablaRows = [["u · v", "−20", "Obtuso"], ["Comp_v(u)", "−2,63", "Con signo"], ["proy_v(u)", "(−30/29; 70/29)", "Sobre la guía"]];
    }

    byrne.replaceChildren(el("div", "byrne-fila", resumen), el("div", "byrne-nota", nota));
    if (verTabla) {
      tablaWrap.replaceChildren(crearTablaGeo(escena.tituloPlano || "Datos", ["Magnitud", "Valor", "Lectura"], tablaRows));
      return;
    }
    svgMarco.replaceChildren(svg);
  }

  btnDet.onclick = () => { enDetalle = !enDetalle; verTabla = false; pintar(); };
  btnTabla.onclick = () => { verTabla = !verTabla; pintar(); };
  slotVisual.append(barra, svgMarco, tablaWrap);
  slotControles.append(byrne);
  if (grupo.childElementCount) slotControles.append(grupo);
  pintar();
}

function montarEspacioAxono(escena, slotVisual, slotControles, perfil) {
  let modo = escena.modoInicial || escena.modos?.[0]?.id || "base";
  let enDetalle = false;
  let verTabla = false;

  const barra = el("div", "pliego-lamina-barra");
  const titulo = el("span", "pliego-lamina-titulo", escena.tituloPlano || "Construcción en ℝ³");
  const acc = el("div", "pliego-lamina-acciones");
  const btnDet = el("button", "pliego-btn pliego-btn-texto", escena.etiquetaDetalle || perfil.etiquetaDetalle);
  btnDet.type = "button";
  btnDet.dataset.pliegoAccion = "detalle";
  const btnTabla = el("button", "pliego-btn pliego-btn-texto", "Ver tabla");
  btnTabla.type = "button";
  acc.append(btnDet, btnTabla);
  barra.append(titulo, acc);

  const svgMarco = el("div", "pliego-svg-marco");
  const tablaWrap = el("div");
  tablaWrap.hidden = true;
  const byrne = el("div", "byrne-banda");
  byrne.setAttribute("aria-live", "polite");

  const grupo = el("div", "pliego-grupo");
  (escena.modos || []).forEach((m) => {
    const b = el("button", "pliego-btn", m.etiqueta);
    b.type = "button";
    b.setAttribute("aria-pressed", String(m.id === modo));
    b.onclick = () => {
      modo = m.id;
      [...grupo.children].forEach((n, i) => n.setAttribute("aria-pressed", String(escena.modos[i].id === modo)));
      pintar();
    };
    grupo.append(b);
  });

  function proj(x, y, z, W, H, s, vista = "iso") {
    if (vista === "planta") return [W / 2 + y * s, H / 2 - x * s];
    return [W / 2 + (y - x * 0.72) * s, H / 2 + 12 + (x * 0.42 - z * 0.92) * s];
  }

  function pintar() {
    btnDet.setAttribute("aria-pressed", String(enDetalle));
    btnDet.textContent = enDetalle ? perfil.etiquetaVolver : (escena.etiquetaDetalle || perfil.etiquetaDetalle);
    btnTabla.setAttribute("aria-pressed", String(verTabla));
    btnTabla.textContent = verTabla ? "Ver gráfica" : "Ver tabla";
    svgMarco.hidden = verTabla;
    tablaWrap.hidden = !verTabla;

    const W = 600, H = 400;
    const sc = enDetalle ? 42 : 28;
    const vista = modo === "planta" ? "planta" : "iso";
    const P = (pt) => proj(pt[0], pt[1], pt[2], W, H, sc, vista);
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": escena.tituloPlano || "Geometría espacial" });
    svg.append(svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: "#053A33" }));

    // Ejes x, y, z orientados
    const o = P([0, 0, 0]);
    const ex = P([5, 0, 0]), ey = P([0, 5, 0]), ez = P([0, 0, 4.5]);
    flechaSvg(svg, o[0], o[1], ex[0], ex[1], "rgba(201,243,234,0.55)", "", 1.5);
    flechaSvg(svg, o[0], o[1], ey[0], ey[1], "rgba(201,243,234,0.55)", "", 1.5);
    if (vista !== "planta") flechaSvg(svg, o[0], o[1], ez[0], ez[1], "rgba(201,243,234,0.55)", "", 1.5);
    svg.append(svgEl("text", { x: ex[0] - 10, y: ex[1] + 14, fill: "#C9F3EA", "font-size": 12, "font-family": "IBM Plex Mono, monospace" }, "+x"));
    svg.append(svgEl("text", { x: ey[0] + 6, y: ey[1] + 4, fill: "#C9F3EA", "font-size": 12, "font-family": "IBM Plex Mono, monospace" }, "+y"));
    if (vista !== "planta") svg.append(svgEl("text", { x: ez[0] + 6, y: ez[1] + 4, fill: "#C9F3EA", "font-size": 12, "font-family": "IBM Plex Mono, monospace" }, "+z"));

    let resumen = "";
    let nota = "";
    let rows = [];

    if (escena.caso === "octantes") {
      // Láminas translúcidas yz (x=0) y xz (y=0)
      const q = (pts) => pts.map((pt) => P(pt).join(",")).join(" ");
      svg.append(svgEl("polygon", { points: q([[0, -4, -4], [0, 4, -4], [0, 4, 4], [0, -4, 4]]), fill: "#8EE8FF", "fill-opacity": modo === "C" ? 0.24 : 0.08, stroke: "#8EE8FF", "stroke-width": 1.4 }));
      svg.append(svgEl("polygon", { points: q([[-4, 0, -4], [4, 0, -4], [4, 0, 4], [-4, 0, 4]]), fill: "#FFD166", "fill-opacity": modo === "F" ? 0.24 : 0.08, stroke: "#FFD166", "stroke-width": 1.4 }));
      const pts = [
        ["A(1,3,4)", [1, 3, 4], "#FFFFFF"], ["B(−3,2,−2)", [-3, 2, -2], "#C9F3EA"],
        ["C(0,−3,2)", [0, -3, 2], "#8EE8FF"], ["F(1,0,−4)", [1, 0, -4], "#FFD166"],
      ];
      pts.forEach(([lbl, pt, col]) => {
        const xy = P(pt);
        svg.append(svgEl("circle", { cx: xy[0], cy: xy[1], r: 6.5, fill: col }));
        etiquetaGeo(svg, xy[0], xy[1], lbl, col, W, H, 10, -8);
      });
      resumen = modo === "F" ? "F(1; 0; −4) ∈ plano xz (y = 0)" : "C(0; −3; 2) ∈ plano yz (x = 0)";
      nota = "Cuando una coordenada vale 0, el punto pertenece al plano frontera (no a un octante).";
      rows = [["A", "(1; 3; 4)", "Octante I"], ["B", "(−3; 2; −2)", "Octante VI"], ["C", "(0; −3; 2)", "Plano yz"], ["F", "(1; 0; −4)", "Plano xz"]];
    } else if (escena.caso === "cosenos") {
      const V = [-6, -3, 2];
      const o2 = P([0, 0, 0]), v2 = P([V[0] * 0.65, V[1] * 0.65, V[2] * 0.65]);
      flechaSvg(svg, o2[0], o2[1], v2[0], v2[1], "#FFFFFF", "", 3.2);
      const axis = modo === "y" ? [0, -3 * 0.65, 0] : modo === "z" ? [0, 0, 2 * 0.65] : [-6 * 0.65, 0, 0];
      const ap = P(axis);
      svg.append(svgEl("line", { x1: v2[0], y1: v2[1], x2: ap[0], y2: ap[1], stroke: "#FFD166", "stroke-width": 1.8, "stroke-dasharray": "4 4" }));
      flechaSvg(svg, o2[0], o2[1], ap[0], ap[1], "#FFD166", "", 3);
      resumen = modo === "y" ? "cos β = −3/7 · β ≈ 115,38°" : modo === "z" ? "cos γ = 2/7 · γ ≈ 73,40°" : "cos α = −6/7 · α ≈ 149,00°";
      nota = "V = B − A = (−6; −3; 2), ‖V‖ = 7. Suma: (36+9+4)/49 = 1.";
      rows = [["+x", "−6/7", "149,00°"], ["+y", "−3/7", "115,38°"], ["+z", "2/7", "73,40°"]];
    } else if (escena.caso === "cruz") {
      const A = [2, -1, 3], B = [3, 1, -1];
      const q = (pts) => pts.map((pt) => P(pt).join(",")).join(" ");
      svg.append(svgEl("polygon", { points: q([[0, 0, 0], A, [5, 0, 2], B]), fill: "#8EE8FF", "fill-opacity": 0.16, stroke: "#C9F3EA", "stroke-width": 1.5 }));
      flechaSvg(svg, o[0], o[1], P(A)[0], P(A)[1], "#8EE8FF");
      flechaSvg(svg, o[0], o[1], P(B)[0], P(B)[1], "#FFD166");
      if (modo === "ab") {
        flechaSvg(svg, o[0], o[1], P([-0.5, 2.75, 1.25])[0], P([-0.5, 2.75, 1.25])[1], "#FFFFFF", "", 3.4);
        resumen = "A × B = (−2; 11; 5)";
        nota = "Normal perpendicular hacia un lado de la base.";
      } else if (modo === "ba") {
        flechaSvg(svg, o[0], o[1], P([0.5, -2.75, -1.25])[0], P([0.5, -2.75, -1.25])[1], "#FFB4A2", "", 3.4);
        resumen = "B × A = (2; −11; −5) = −(A × B)";
        nota = "Cámara fija: invertir el orden invierte la normal.";
      } else {
        resumen = "A × A = (0; 0; 0)";
        nota = "Vectores colineales: desaparece la flecha perpendicular.";
      }
      rows = [["A × B", "(−2; 11; 5)", "Sentido directo"], ["B × A", "(2; −11; −5)", "Sentido opuesto"], ["A × A", "(0; 0; 0)", "Vector nulo"]];
    } else if (escena.caso === "volumen") {
      const u = [2, 1, 0], v = [1, 0, 0], w = modo === "coplanar" ? [1, 1, 0] : [0, 0, 3];
      const q = (pts) => pts.map((pt) => P(pt).join(",")).join(" ");
      svg.append(svgEl("polygon", { points: q([[0, 0, 0], u, [3, 1, 0], v]), fill: "#8EE8FF", "fill-opacity": 0.2, stroke: "#8EE8FF", "stroke-width": 1.8 }));
      flechaSvg(svg, o[0], o[1], P(u)[0], P(u)[1], "#8EE8FF");
      flechaSvg(svg, o[0], o[1], P(v)[0], P(v)[1], "#FFD166");
      flechaSvg(svg, o[0], o[1], P(w)[0], P(w)[1], "#FFFFFF");
      resumen = modo === "coplanar" ? "Volumen = 0 (coplanares)" : "Volumen = |(u × v) · w| = 3";
      nota = "Con w = (0; 0; 3), la altura coincide con la arista vertical.";
      rows = [["u", "(2; 1; 0)", "En base"], ["v", "(1; 0; 0)", "En base"], ["w", par3(w[0], w[1], w[2]), modo === "coplanar" ? "Sin altura" : "h = 3"]];
    } else if (escena.caso === "rectas") {
      const l1a = P([-3, -3, 4]), l1b = P([5, 1, 0]);
      const l2a = P([0, -5, -5]), l2b = P([4, 3, 7]);
      svg.append(svgEl("line", { x1: l1a[0], y1: l1a[1], x2: l1b[0], y2: l1b[1], stroke: "#8EE8FF", "stroke-width": 2.8 }));
      svg.append(svgEl("line", { x1: l2a[0], y1: l2a[1], x2: l2b[0], y2: l2b[1], stroke: "#FFD166", "stroke-width": 2.8, "stroke-dasharray": "6 4" }));
      const q1 = P([171 / 83, -39 / 83, 122 / 83]);
      const q2 = P([181 / 83, -53 / 83, 128 / 83]);
      svg.append(svgEl("line", { x1: q1[0], y1: q1[1], x2: q2[0], y2: q2[1], stroke: "#FFFFFF", "stroke-width": 3.5 }));
      svg.append(svgEl("circle", { cx: q1[0], cy: q1[1], r: 5.5, fill: "#8EE8FF" }));
      svg.append(svgEl("circle", { cx: q2[0], cy: q2[1], r: 5.5, fill: "#FFD166" }));
      resumen = vista === "planta" ? "Cruce aparente en planta" : "Rectas alabeadas · d = 2√83/83 ≈ 0,22";
      nota = "En planta parecen cortarse; en vista oblicua se separa la normal común.";
      rows = [["L₁", "(1,−1,2) + s(2,1,−1)", "Azul"], ["L₂", "(2,−1,1) + t(1,2,3)", "Oro"], ["d(L₁, L₂)", "2√83/83 ≈ 0,22", "No se cortan"]];
    } else if (escena.caso === "plano") {
      const A = [1, 2, -1], B = [2, 3, 1], C = [0, -1, 2], Pp = [4, 1, 3];
      const pie = [112 / 55, 23 / 11, 189 / 55];
      const q = (pts) => pts.map((pt) => P(pt).join(",")).join(" ");
      svg.append(svgEl("polygon", { points: q([A, B, C]), fill: "#8EE8FF", "fill-opacity": 0.2, stroke: "#8EE8FF", "stroke-width": 2 }));
      svg.append(svgEl("line", { x1: P(Pp)[0], y1: P(Pp)[1], x2: P(pie)[0], y2: P(pie)[1], stroke: "#FFD166", "stroke-width": 3 }));
      svg.append(svgEl("line", { x1: P(Pp)[0], y1: P(Pp)[1], x2: P(A)[0], y2: P(A)[1], stroke: "rgba(255,255,255,0.45)", "stroke-width": 1.6, "stroke-dasharray": "4 4" }));
      svg.append(svgEl("circle", { cx: P(Pp)[0], cy: P(Pp)[1], r: 6.5, fill: "#FFD166" }));
      svg.append(svgEl("circle", { cx: P(pie)[0], cy: P(pie)[1], r: 5.5, fill: "#FFFFFF" }));
      etiquetaGeo(svg, P(Pp)[0], P(Pp)[1], "P(4,1,3)", "#FFD166", W, H, 8, -10);
      etiquetaGeo(svg, P(pie)[0], P(pie)[1], "Pie normal", "#FFFFFF", W, H, 8, 16);
      resumen = "d(P, π) = 12√110/55 ≈ 2,29";
      nota = "La menor distancia es perpendicular al plano (9x − 5y − 2z = 1).";
      rows = [["Normal n", "(9; −5; −2)", "(B−A)×(C−A)"], ["d(P, π)", "2,29", "Perpendicular"], ["d(P, A)", "√26 ≈ 5,10", "Oblicua (mayor)"]];
    }

    byrne.replaceChildren(el("div", "byrne-fila", resumen), el("div", "byrne-nota", nota));
    if (verTabla) {
      tablaWrap.replaceChildren(crearTablaGeo(escena.tituloPlano || "Datos ℝ³", ["Elemento", "Valor", "Nota"], rows));
      return;
    }
    svgMarco.replaceChildren(svg);
  }

  btnDet.onclick = () => { enDetalle = !enDetalle; verTabla = false; pintar(); };
  btnTabla.onclick = () => { verTabla = !verTabla; pintar(); };
  slotVisual.append(barra, svgMarco, tablaWrap);
  slotControles.append(byrne);
  if (grupo.childElementCount) slotControles.append(grupo);
  pintar();
}

function montarConicaElipse(escena, slotVisual, slotControles, perfil) {
  let sel = "P";
  let enDetalle = false;
  let verTabla = false;
  const a = Math.sqrt(5), b = Math.sqrt(2.5);
  const P = [Math.sqrt(3), 1], Q = [1, Math.sqrt(2)];

  const barra = el("div", "pliego-lamina-barra");
  const titulo = el("span", "pliego-lamina-titulo", "x²/5 + y²/(5/2) = 1");
  const acc = el("div", "pliego-lamina-acciones");
  const btnDet = el("button", "pliego-btn pliego-btn-texto", "Acercar arco P–Q");
  btnDet.type = "button";
  btnDet.dataset.pliegoAccion = "detalle";
  const btnTabla = el("button", "pliego-btn pliego-btn-texto", "Ver tabla");
  btnTabla.type = "button";
  acc.append(btnDet, btnTabla);
  barra.append(titulo, acc);

  const svgMarco = el("div", "pliego-svg-marco");
  const tablaWrap = el("div");
  tablaWrap.hidden = true;
  const byrne = el("div", "byrne-banda");
  byrne.setAttribute("aria-live", "polite");

  const grupo = el("div", "pliego-grupo");
  const bP = el("button", "pliego-btn", "Punto P(√3; 1)");
  bP.type = "button";
  const bQ = el("button", "pliego-btn", "Punto Q(1; √2)");
  bQ.type = "button";
  bP.onclick = () => { sel = "P"; pintar(); };
  bQ.onclick = () => { sel = "Q"; pintar(); };
  grupo.append(bP, bQ);

  function pintar() {
    bP.setAttribute("aria-pressed", String(sel === "P"));
    bQ.setAttribute("aria-pressed", String(sel === "Q"));
    btnDet.setAttribute("aria-pressed", String(enDetalle));
    btnDet.textContent = enDetalle ? perfil.etiquetaVolver : "Acercar arco P–Q";
    btnTabla.setAttribute("aria-pressed", String(verTabla));
    btnTabla.textContent = verTabla ? "Ver gráfica" : "Ver tabla";
    svgMarco.hidden = verTabla;
    tablaWrap.hidden = !verTabla;

    byrne.replaceChildren(
      el("div", "byrne-fila", sel === "P" ? "3/a² + 1/b² = 1 → punto del contorno" : "1/a² + 2/b² = 1 → punto del contorno"),
      el("div", "byrne-nota", "Ambos puntos están en la curva (no son focos). Solución: a² = 5, b² = 5/2."),
    );
    if (verTabla) {
      tablaWrap.replaceChildren(crearTablaGeo("Condiciones de la elipse", ["Punto", "Ecuación lineal en 1/a², 1/b²", "Comprobación"], [
        ["P(√3; 1)", "3/a² + 1/b² = 1", "3/5 + 2/5 = 1"],
        ["Q(1; √2)", "1/a² + 2/b² = 1", "1/5 + 4/5 = 1"],
      ]));
      return;
    }

    const W = 600, H = 400;
    const xmin = enDetalle ? -0.2 : -3, xmax = enDetalle ? 2.6 : 3;
    const ymin = enDetalle ? -0.2 : -2.2, ymax = enDetalle ? 2 : 2.2;
    const sc = Math.min((W - 88) / (xmax - xmin), (H - 72) / (ymax - ymin));
    const left = (W - (xmax - xmin) * sc) / 2;
    const top = (H - (ymax - ymin) * sc) / 2;
    const X = (x) => left + (x - xmin) * sc;
    const Y = (y) => top + (ymax - y) * sc;
    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Elipse centrada pasando por P(raíz de 3, 1) y Q(1, raíz de 2)." });
    svg.append(svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: "#053A33" }));
    mallaPuntos(svg, xmin, xmax, ymin, ymax, X, Y);
    svg.append(svgEl("ellipse", { cx: X(0), cy: Y(0), rx: a * sc, ry: b * sc, fill: "rgba(142,232,255,0.1)", stroke: "#FFFFFF", "stroke-width": 2.6 }));
    svg.append(svgEl("circle", { cx: X(P[0]), cy: Y(P[1]), r: sel === "P" ? 8 : 6, fill: "#FFD166" }));
    svg.append(svgEl("circle", { cx: X(Q[0]), cy: Y(Q[1]), r: sel === "Q" ? 8 : 6, fill: "#FFB4A2" }));
    etiquetaGeo(svg, X(P[0]), Y(P[1]), "P(√3;1)", "#FFD166", W, H, 10, 6);
    etiquetaGeo(svg, X(Q[0]), Y(Q[1]), "Q(1;√2)", "#FFB4A2", W, H, -68, -12);
    svgMarco.replaceChildren(svg);
  }

  btnDet.onclick = () => { enDetalle = !enDetalle; verTabla = false; pintar(); };
  btnTabla.onclick = () => { verTabla = !verTabla; pintar(); };
  slotVisual.append(barra, svgMarco, tablaWrap);
  slotControles.append(byrne, grupo);
  pintar();
}

function montarRosaPolar(escena, slotVisual, slotControles, perfil) {
  let thDeg = 30;
  let petaloIdx = -1;
  let verTabla = false;
  const PI = Math.PI;
  const petalInfo = [
    ["De 0 a π/3", "El radio crece hasta 2 y vuelve a cero. En π/6 (30°), la punta queda arriba y a la derecha."],
    ["De π/3 a 2π/3", "El radio es negativo entre los dos ceros. En π/2 (90°) vale −2: el ángulo apunta hacia arriba y el punto se dibuja en la dirección opuesta."],
    ["De 2π/3 a π", "El radio vuelve a ser positivo. En 5π/6 (150°), la punta se sitúa arriba y a la izquierda. En π, el trazo regresa al polo."],
  ];
  const baseTitulo = "Entre dos ceros";
  const baseNota = "Selecciona un pétalo o desliza θ para localizar el intervalo que lo dibuja. Observa en qué dirección queda su punta.";
  const curve = (a, b, steps, pt) =>
    Array.from({ length: steps + 1 }, (_, i) => (i ? "L" : "M") + pt(a + ((b - a) * i) / steps).map((v) => v.toFixed(2)).join(" ")).join("");

  const barra = el("div", "pliego-lamina-barra");
  const titulo = el("span", "pliego-lamina-titulo", "r = 2 sen(3θ) · [0, π]");
  const acc = el("div", "pliego-lamina-acciones");
  const btnTabla = el("button", "pliego-btn pliego-btn-texto", "Ver tabla");
  btnTabla.type = "button";
  btnTabla.setAttribute("aria-pressed", "false");
  acc.append(btnTabla);
  barra.append(titulo, acc);

  const svgMarco = el("div", "pliego-svg-marco pliego-mesa-abierta");
  const tablaWrap = el("div");
  tablaWrap.hidden = true;

  const petalBtnsWrap = el("div", "pliego-grupo");
  petalBtnsWrap.setAttribute("role", "group");
  petalBtnsWrap.setAttribute("aria-label", "Elegir intervalo angular");
  const petalBtns = ["Pétalo 1", "Pétalo 2", "Pétalo 3"].map((lbl, i) => {
    const b = el("button", "pliego-btn", lbl);
    b.type = "button";
    b.dataset.pliegoAccion = "detalle";
    b.setAttribute("aria-pressed", "false");
    b.onclick = () => {
      if (petaloIdx === i) {
        petaloIdx = -1;
      } else {
        petaloIdx = i;
        thDeg = i === 0 ? 30 : i === 1 ? 90 : 150;
      }
      verTabla = false;
      pintar();
    };
    petalBtnsWrap.append(b);
    return b;
  });

  const btnCta = el("button", "pliego-btn pliego-cta", "Explorar el radio negativo");
  btnCta.type = "button";
  btnCta.dataset.pliegoAccion = "detalle";
  btnCta.onclick = () => {
    const previo = petaloIdx;
    if (petaloIdx < 0) {
      petaloIdx = 1;
      thDeg = 90;
    } else {
      petaloIdx = -1;
    }
    verTabla = false;
    pintar();
    if (previo >= 0) petalBtns[previo]?.focus({ preventScroll: true });
  };

  const sonda = el("div", "pliego-sonda");
  const lbl = el("label", "", "θ = ");
  const out = el("output", "", `${thDeg}°`);
  lbl.htmlFor = `rosa-sonda-${escena.id}`;
  lbl.append(out);
  const bMenos = el("button", "pliego-btn", "−");
  bMenos.type = "button";
  bMenos.setAttribute("aria-label", "Disminuir ángulo θ");
  const range = document.createElement("input");
  range.type = "range";
  range.id = lbl.htmlFor;
  range.min = "0";
  range.max = "180";
  range.step = "5";
  range.value = String(thDeg);
  const bMas = el("button", "pliego-btn", "+");
  bMas.type = "button";
  bMas.setAttribute("aria-label", "Aumentar ángulo θ");
  sonda.append(lbl, bMenos, range, bMas);

  const byrne = el("div", "byrne-banda");
  byrne.setAttribute("aria-live", "polite");

  function pintar() {
    out.textContent = `${thDeg}°`;
    range.value = String(thDeg);
    const th = (thDeg * PI) / 180;
    const rVal = 2 * Math.sin(3 * th);
    petalBtns.forEach((b, i) => b.setAttribute("aria-pressed", String(i === petaloIdx)));
    btnCta.textContent = petaloIdx < 0 ? "Explorar el radio negativo" : "Ver la rosa completa";
    btnCta.dataset.pliegoAccion = petaloIdx < 0 ? "detalle" : "volver";
    btnCta.setAttribute("aria-pressed", String(petaloIdx >= 0));
    btnTabla.setAttribute("aria-pressed", String(verTabla));
    btnTabla.textContent = verTabla ? "Ver rosa" : "Ver tabla";
    svgMarco.dataset.detalle = String(petaloIdx >= 0);
    svgMarco.hidden = verTabla;
    tablaWrap.hidden = !verTabla;

    const info = petaloIdx >= 0 ? petalInfo[petaloIdx] : [baseTitulo, baseNota];
    byrne.replaceChildren(
      el("div", "byrne-fila", `${info[0]} · r(${thDeg}°) = ${num(rVal)}`),
      el("div", "byrne-nota", info[1]),
    );

    if (verTabla) {
      tablaWrap.replaceChildren(crearTablaGeo("Pasos por el polo", ["θ", "3θ", "r = 2 sen(3θ)"], [
        ["0°", "0°", "0 (polo)"], ["30°", "90°", "+2 (punta P1)"], ["60°", "180°", "0 (regreso al polo)"],
        ["90°", "270°", "−2 (punta P2 opuesta)"], ["120°", "360°", "0 (polo)"], ["150°", "450°", "+2 (punta P3)"], ["180°", "540°", "0 (polo)"],
      ]));
      return;
    }

    const W = 600, H = 520;
    const cx = 300, cy = 242, R = 214;
    const pos = (a, d) => [cx + d * Math.cos(a), cy - d * Math.sin(a)];
    const mint = "#c9f3ea";
    const sun = "#ffda73";
    const patId = `dot-rosa-${escena.id}`;

    const svg = svgEl("svg", {
      viewBox: `0 0 ${W} ${H}`,
      role: "img",
      "aria-label": `Rosa polar de tres pétalos r = 2 sen(3θ). Ángulo actual ${thDeg} grados, radio ${num(rVal)}.`,
    });
    const defs = svgEl("defs");
    const pat = svgEl("pattern", { id: patId, x: 298, y: 240, width: 16, height: 16, patternUnits: "userSpaceOnUse" });
    pat.append(svgEl("circle", { cx: 2, cy: 2, r: 1, fill: "#79b2a6", "fill-opacity": 0.44 }));
    defs.append(pat);
    svg.append(defs);
    svg.append(svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: "#053a33" }));
    svg.append(svgEl("rect", { x: 0, y: 0, width: W, height: H, fill: `url(#${patId})` }));

    for (let i = 1; i <= 4; i++) {
      svg.append(svgEl("circle", { cx, cy, r: (i * R) / 4, fill: "none", stroke: "#8dbeb4", "stroke-width": 1, opacity: 0.5 }));
    }
    for (let j = 0; j < 120; j++) {
      const a = (PI * j) / 60;
      if (j % 5 === 0) {
        const [x2, y2] = pos(a, R + 7);
        svg.append(svgEl("line", { x1: cx, y1: cy, x2, y2, stroke: "#8dbeb4", "stroke-width": j % 30 === 0 ? 1.4 : 0.65, opacity: 0.62 }));
      }
      const [tx1, ty1] = pos(a, R + 2);
      const [tx2, ty2] = pos(a, R + (j % 5 ? 5 : 11));
      svg.append(svgEl("line", { x1: tx1, y1: ty1, x2: tx2, y2: ty2, stroke: mint, "stroke-width": 1.2 }));
    }
    for (const [k, s] of [[0, "0"], [1, "π/3"], [2, "2π/3"], [3, "π"]]) {
      const [lx, ly] = pos((k * PI) / 3, R + 32);
      svg.append(svgEl("text", { x: lx, y: ly + 6, fill: mint, "font-size": 19, "text-anchor": "middle", "font-family": "IBM Plex Mono, monospace" }, s));
    }

    for (let i = 0; i < 3; i++) {
      const from = (PI * i) / 3;
      const to = (PI * (i + 1)) / 3;
      const chosen = i === petaloIdx;
      const other = petaloIdx >= 0 && !chosen;
      const col = chosen ? sun : mint;
      const dStr = curve(from, to, 120, (a) => pos(a, R * Math.sin(3 * a))) + "Z";
      const pNode = svgEl("path", {
        d: dStr,
        stroke: col,
        "stroke-width": chosen ? 3.8 : 2.8,
        fill: col,
        "fill-opacity": chosen ? 0.2 : 0.08,
        opacity: other ? 0.56 : 1,
        "data-part": String(i),
      });
      pNode.style.cursor = "pointer";
      pNode.onclick = () => {
        petalBtns[i].focus({ preventScroll: true });
        petalBtns[i].click();
      };
      svg.append(pNode);
      if (!other) {
        for (let j = 1; j < 9; j++) {
          svg.append(svgEl("path", {
            d: curve(from, to, 64, (a) => pos(a, R * Math.sin(3 * a) * (j / 9))),
            fill: "none",
            stroke: col,
            "stroke-width": 1,
            opacity: 0.42,
            "pointer-events": "none",
          }));
        }
      }
      if (chosen) {
        const peak = pos((from + to) / 2, i === 1 ? -R : R);
        svg.append(svgEl("line", { x1: cx, y1: cy, x2: peak[0], y2: peak[1], stroke: sun, "stroke-width": 2.4, "stroke-dasharray": "6 4", "pointer-events": "none" }));
        svg.append(svgEl("circle", { cx: peak[0], cy: peak[1], r: 6, fill: sun, stroke: "#053a33", "stroke-width": 2, "pointer-events": "none" }));
      }
      const lp = [[522, 114], [300, 496], [78, 114]][i];
      svg.append(svgEl("text", { x: lp[0], y: lp[1] + 5, fill: chosen ? sun : mint, "font-size": 19, "text-anchor": "middle", "font-family": "IBM Plex Mono, monospace", "pointer-events": "none" }, `P${i + 1}`));
    }

    if (petaloIdx === 1) {
      svg.append(svgEl("path", { d: `M${cx} ${cy}V32M${cx - 8} 45L${cx} 32L${cx + 8} 45`, stroke: sun, "stroke-width": 2.4, fill: "none", "stroke-dasharray": "6 4", "pointer-events": "none" }));
      svg.append(svgEl("text", { x: cx + 12, y: 50, fill: sun, "font-size": 17, "font-family": "IBM Plex Mono, monospace", "pointer-events": "none" }, "θ = π/2"));
    }

    // Punto vivo de la sonda θ
    const [px, py] = pos(th, (R / 2) * rVal);
    svg.append(svgEl("line", { x1: cx, y1: cy, x2: px, y2: py, stroke: "#8ee8ff", "stroke-width": 2, "stroke-dasharray": "4 4", "pointer-events": "none" }));
    svg.append(svgEl("circle", { cx: px, cy: py, r: 7, fill: "#8ee8ff", stroke: "#053a33", "stroke-width": 2, "pointer-events": "none" }));
    svg.append(svgEl("circle", { cx, cy, r: 5.5, fill: "#053a33", stroke: sun, "stroke-width": 2, "pointer-events": "none" }));
    svg.append(svgEl("text", { x: cx + 22, y: cy + 28, fill: sun, "font-size": 17, "font-family": "IBM Plex Mono, monospace", "pointer-events": "none" }, "Polo"));
    svgMarco.replaceChildren(svg);
  }

  range.oninput = () => { thDeg = range.valueAsNumber; petaloIdx = thDeg <= 60 ? 0 : thDeg <= 120 ? 1 : 2; pintar(); };
  bMenos.onclick = () => { thDeg = Math.max(0, thDeg - 5); pintar(); };
  bMas.onclick = () => { thDeg = Math.min(180, thDeg + 5); pintar(); };
  btnTabla.onclick = () => { verTabla = !verTabla; pintar(); };

  slotVisual.append(barra, svgMarco, tablaWrap);
  slotControles.append(petalBtnsWrap, byrne, btnCta, sonda);
  pintar();
}

export function montarEscenaALGA(escena, slotVisual, slotControles, perfil) {
  switch (escena.primitiva) {
    case "vector-libre": return montarVectorLibre(escena, slotVisual, slotControles, perfil);
    case "espacio-axono": return montarEspacioAxono(escena, slotVisual, slotControles, perfil);
    case "conica-elipse": return montarConicaElipse(escena, slotVisual, slotControles, perfil);
    case "rosa-polar": return montarRosaPolar(escena, slotVisual, slotControles, perfil);
    default: return montarEscena2D(escena, slotVisual, slotControles, perfil);
  }
}
