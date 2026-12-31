(() => {
  const EPS = 1e-8;
  const $ = id => document.getElementById(id);
  const svgNS = "http://www.w3.org/2000/svg";
  const fmt = n => Math.abs(n) < EPS ? "0" : Number(n.toFixed(4)).toLocaleString("es-PE");

  const PRESETS = {
    "p-rotada": { A:3, B:2, C:3, D:0, E:0, F:-16 },
    "p-elipse": { A:4, B:0, C:9, D:-16, E:18, F:-11 },
    "p-circ": { A:1, B:0, C:1, D:0, E:0, F:-9 },
    "p-parabola": { A:1, B:0, C:0, D:0, E:-4, F:0 },
    "p-hiperbola": { A:1, B:0, C:-1, D:0, E:0, F:-4 }
  };

  function el(tag, attrs = {}, text = null) {
    const n = document.createElementNS(svgNS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    if (text !== null) n.textContent = text;
    return n;
  }

  function formatEq(A, B, C, D, E, F) {
    const parts = [];
    const push = (v, term) => {
      if (Math.abs(v) < EPS) return;
      const sign = parts.length === 0 ? (v < 0 ? "−" : "") : (v < 0 ? " − " : " + ");
      const mag = Math.abs(v);
      const numStr = (Math.abs(mag - 1) < EPS && term !== "") ? "" : fmt(mag);
      parts.push(sign + numStr + term);
    };
    push(A, "x²"); push(B, "xy"); push(C, "y²"); push(D, "x"); push(E, "y"); push(F, "");
    return (parts.join("") || "0") + " = 0";
  }

  function evalF(x, y, c) {
    return c.A*x*x + c.B*x*y + c.C*y*y + c.D*x + c.E*y + c.F;
  }

  function render() {
    const c = {
      A: Number($("cA").value) || 0, B: Number($("cB").value) || 0, C: Number($("cC").value) || 0,
      D: Number($("cD").value) || 0, E: Number($("cE").value) || 0, F: Number($("cF").value) || 0
    };
    $("eq-display").textContent = formatEq(c.A, c.B, c.C, c.D, c.E, c.F);

    const delta = c.B*c.B - 4*c.A*c.C;
    let type = "Ecuación degenerada / lineal";
    if (Math.abs(c.A) + Math.abs(c.B) + Math.abs(c.C) > EPS) {
      if (Math.abs(delta) < EPS) type = "Parábola (o degenerada)";
      else if (delta < 0) type = (Math.abs(c.A - c.C) < EPS && Math.abs(c.B) < EPS) ? "Circunferencia" : "Elipse";
      else type = "Hipérbola";
    }

    // Rotation angle phi eliminating Bxy: tan(2phi) = B / (A - C)
    let phi = 0;
    if (Math.abs(c.B) > EPS) {
      phi = Math.abs(c.A - c.C) < EPS ? Math.PI / 4 : 0.5 * Math.atan2(c.B, c.A - c.C);
    }
    const phiDeg = phi * 180 / Math.PI;
    const cosP = Math.cos(phi), sinP = Math.sin(phi);
    const Ap = c.A*cosP*cosP + c.B*cosP*sinP + c.C*sinP*sinP;
    const Cp = c.A*sinP*sinP - c.B*cosP*sinP + c.C*cosP*cosP;
    const Dp = c.D*cosP + c.E*sinP;
    const Ep = -c.D*sinP + c.E*cosP;

    let eccStr = "—";
    let centerStr = "—";
    if (Math.abs(delta) > EPS && Math.abs(Ap) > EPS && Math.abs(Cp) > EPS) {
      const x0p = -Dp / (2 * Ap), y0p = -Ep / (2 * Cp);
      const cx = x0p * cosP - y0p * sinP, cy = x0p * sinP + y0p * cosP;
      centerStr = `(${fmt(cx)}, ${fmt(cy)})`;
      const rhs = -c.F + Ap*x0p*x0p + Cp*y0p*y0p;
      if (Math.abs(rhs) > EPS) {
        const s1 = rhs / Ap, s2 = rhs / Cp;
        if (delta < 0 && s1 > 0 && s2 > 0) {
          const a2 = Math.max(s1, s2), b2 = Math.min(s1, s2);
          eccStr = fmt(Math.sqrt(1 - b2 / a2));
        } else if (delta > 0 && s1 * s2 < 0) {
          const a2 = Math.max(s1, s2), b2 = Math.abs(Math.min(s1, s2));
          eccStr = fmt(Math.sqrt(1 + b2 / a2));
        } else {
          type = "Sin puntos reales";
        }
      } else {
        type = delta < 0 ? "Un punto" : "Dos rectas secantes";
      }
    } else if (Math.abs(delta) < EPS && (Math.abs(Ap) > EPS || Math.abs(Cp) > EPS)) {
      const horizontal = Math.abs(Ap) > EPS;
      const [cuadrado, lineal, transversal] = horizontal ? [Ap, Dp, Ep] : [Cp, Ep, Dp];
      if (Math.abs(transversal) > EPS) {
        type = "Parábola";
        eccStr = "1";
      } else {
        const discriminante = lineal ** 2 - 4 * cuadrado * c.F;
        type = discriminante > EPS ? "Dos rectas paralelas" : discriminante < -EPS ? "Sin puntos reales" : "Recta doble";
      }
    } else {
      type = Math.abs(c.D) + Math.abs(c.E) > EPS ? "Recta" : Math.abs(c.F) < EPS ? "Todo el plano" : "Sin puntos reales";
    }

    $("conic-type").textContent = Math.abs(c.B) > EPS ? `${type} · rotación φ = ${fmt(phiDeg)}°` : type;
    $("conic-delta").textContent = `Δ = B² − 4AC = ${fmt(delta)} ${delta < -EPS ? "< 0" : delta > EPS ? "> 0" : "= 0"}`;

    // Render SVG grid + implicit curve (marching squares segments)
    const svg = $("plot");
    while (svg.children.length > 2) svg.removeChild(svg.lastChild);
    const W = 600, H = 400, minX = -7.5, maxX = 7.5, minY = -5, maxY = 5;
    const sx = x => (x - minX) / (maxX - minX) * W;
    const sy = y => H - (y - minY) / (maxY - minY) * H;

    for (let gx = -7; gx <= 7; gx++) {
      svg.appendChild(el("line", { x1: sx(gx), y1: 0, x2: sx(gx), y2: H, stroke: "#ECE7DD", "stroke-width": 1 }));
    }
    for (let gy = -4; gy <= 4; gy++) {
      svg.appendChild(el("line", { x1: 0, y1: sy(gy), x2: W, y2: sy(gy), stroke: "#ECE7DD", "stroke-width": 1 }));
    }
    svg.appendChild(el("line", { x1: 0, y1: sy(0), x2: W, y2: sy(0), stroke: "#626E79", "stroke-width": 1.4 }));
    svg.appendChild(el("line", { x1: sx(0), y1: 0, x2: sx(0), y2: H, stroke: "#626E79", "stroke-width": 1.4 }));

    if (Math.abs(c.B) > EPS) {
      svg.appendChild(el("line", { x1: sx(-6*cosP), y1: sy(-6*sinP), x2: sx(6*cosP), y2: sy(6*sinP), stroke: "#1E3A5F", "stroke-width": 1.2, "stroke-dasharray": "5 4" }));
      svg.appendChild(el("line", { x1: sx(6*sinP), y1: sy(-6*cosP), x2: sx(-6*sinP), y2: sy(6*cosP), stroke: "#1E3A5F", "stroke-width": 1.2, "stroke-dasharray": "5 4" }));
      svg.appendChild(el("text", { x: sx(4.2*cosP)+4, y: sy(4.2*sinP)-4, fill: "#1E3A5F", "font-size": 12, "font-family": "monospace" }, "x'"));
      svg.appendChild(el("text", { x: sx(-3.6*sinP)+4, y: sy(3.6*cosP)-4, fill: "#1E3A5F", "font-size": 12, "font-family": "monospace" }, "y'"));
    }

    const NX = 96, NY = 64, dx = (maxX - minX) / NX, dy = (maxY - minY) / NY;
    const interp = (x1, y1, v1, x2, y2, v2) => {
      const denom = v2 - v1;
      const t = Math.abs(denom) < 1e-12 ? 0.5 : -v1 / denom;
      return [sx(x1 + t*(x2-x1)), sy(y1 + t*(y2-y1))];
    };
    const segs = [];
    for (let i = 0; i < NX; i++) {
      const x0 = minX + i*dx, x1 = x0 + dx;
      for (let j = 0; j < NY; j++) {
        const y0 = minY + j*dy, y1 = y0 + dy;
        const v00 = evalF(x0, y0, c), v10 = evalF(x1, y0, c), v11 = evalF(x1, y1, c), v01 = evalF(x0, y1, c);
        const pts = [];
        if ((v00 <= 0) !== (v10 <= 0)) pts.push(interp(x0,y0,v00,x1,y0,v10));
        if ((v10 <= 0) !== (v11 <= 0)) pts.push(interp(x1,y0,v10,x1,y1,v11));
        if ((v11 <= 0) !== (v01 <= 0)) pts.push(interp(x1,y1,v11,x0,y1,v01));
        if ((v01 <= 0) !== (v00 <= 0)) pts.push(interp(x0,y1,v01,x0,y0,v00));
        if (pts.length === 2) {
          segs.push(`M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}L${pts[1][0].toFixed(1)},${pts[1][1].toFixed(1)}`);
        } else if (pts.length === 4) {
          segs.push(`M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}L${pts[1][0].toFixed(1)},${pts[1][1].toFixed(1)}`);
          segs.push(`M${pts[2][0].toFixed(1)},${pts[2][1].toFixed(1)}L${pts[3][0].toFixed(1)},${pts[3][1].toFixed(1)}`);
        }
      }
    }
    if (segs.length > 0) {
      svg.appendChild(el("path", { d: segs.join(""), fill: "none", stroke: "#A83B0B", "stroke-width": 2.4, "stroke-linecap": "round" }));
    }

    const tb = $("metrics-body");
    tb.innerHTML = "";
    const rows = [
      ["Discriminante Δ = B² − 4AC", fmt(delta), type],
      ["Ángulo de rotación φ", `${fmt(phiDeg)}°`, Math.abs(c.B) > EPS ? "Elimina término mixto xy" : "Sin rotación necesaria"],
      ["Coeficientes rotados A', C'", `${fmt(Ap)}, ${fmt(Cp)}`, "A' + C' conserva A + C"],
      ["Centro (x, y)", centerStr, "Desde derivadas parciales / traslación"],
      ["Excentricidad e", eccStr, "e = 0 circ. · < 1 elipse · = 1 paráb. · > 1 hipérb."]
    ];
    for (const [k, v, desc] of rows) {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${k}</td><td class="mono">${v}</td><td>${desc}</td>`;
      tb.appendChild(tr);
    }
  }

  function applyPreset(id) {
    const p = PRESETS[id];
    Object.keys(PRESETS).forEach(k => $(k).setAttribute("aria-pressed", String(k === id)));
    $("cA").value = p.A; $("cB").value = p.B; $("cC").value = p.C;
    $("cD").value = p.D; $("cE").value = p.E; $("cF").value = p.F;
    render();
  }
  Object.keys(PRESETS).forEach(k => $(k).addEventListener("click", () => applyPreset(k)));
  $("p-reset").addEventListener("click", () => applyPreset("p-rotada"));
  document.querySelectorAll("input").forEach(i => i.addEventListener("input", () => {
    Object.keys(PRESETS).forEach(k => $(k).setAttribute("aria-pressed", "false"));
    render();
  }));
  render();
})();
