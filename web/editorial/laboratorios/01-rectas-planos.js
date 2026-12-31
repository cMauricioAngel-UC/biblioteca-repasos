(() => {
  const EPS = 1e-9;
  const $ = id => document.getElementById(id);
  const svgNS = "http://www.w3.org/2000/svg";
  let mode = "r3-lines";

  const add = (a,b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]];
  const sub = (a,b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
  const mul = (s,a) => [s*a[0], s*a[1], s*a[2]];
  const dot = (a,b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const norm = a => Math.hypot(a[0], a[1], a[2]);
  const fmt = n => Math.abs(n) < EPS ? "0" : Number(n.toFixed(4)).toLocaleString("es-PE");
  const fmtVec = (v, is2d=false) => is2d ? `(${fmt(v[0])}, ${fmt(v[1])})` : `(${fmt(v[0])}, ${fmt(v[1])}, ${fmt(v[2])})`;

  function gcd(a, b) {
    a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b));
    while (b) { const t = a % b; a = b; b = t; }
    return a || 1;
  }
  function exactDist(num, sqDen) {
    if (Math.abs(num) < EPS) return "0";
    if (Math.abs(sqDen) < EPS) return "Indefinida";
    const isInt = Math.abs(num - Math.round(num)) < 1e-6 && Math.abs(sqDen - Math.round(sqDen)) < 1e-6;
    const dec = Math.abs(num) / Math.sqrt(sqDen);
    if (!isInt) return `≈ ${fmt(dec)}`;
    const N = Math.abs(Math.round(num));
    const D = Math.round(sqDen);
    const root = Math.round(Math.sqrt(D));
    if (root * root === D) {
      const g = gcd(N, root);
      return `${N/g}${root/g === 1 ? "" : "/" + (root/g)} ≈ ${fmt(dec)}`;
    }
    return `${N}/√${D} ≈ ${fmt(dec)}`;
  }

  function readState() {
    const num = id => {
      const v = Number($(id).value);
      return Number.isFinite(v) ? v : 0;
    };
    return {
      P1: [num("p1x"), num("p1y"), mode === "r2-lines" ? 0 : num("p1z")],
      v1: [num("v1x"), num("v1y"), mode === "r2-lines" ? 0 : num("v1z")],
      P2: [num("p2x"), num("p2y"), mode === "r2-lines" ? 0 : num("p2z")],
      v2: [num("v2x"), num("v2y"), mode === "r2-lines" ? 0 : num("v2z")],
      n: [num("nx"), num("ny"), num("nz")],
      Q: [num("qx"), num("qy"), num("qz")],
      az: Number($("azimut").value) * Math.PI / 180,
      el: Number($("elev").value) * Math.PI / 180
    };
  }

  function el(tag, attrs = {}, text = null) {
    const node = document.createElementNS(svgNS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    if (text !== null) node.textContent = text;
    return node;
  }

  function project3D(p, az, elAng) {
    const cx = Math.cos(az), sx = Math.sin(az);
    const ce = Math.cos(elAng), se = Math.sin(elAng);
    const rx = p[0] * cx - p[1] * sx;
    const ry = p[0] * sx + p[1] * cx;
    const rz = p[2];
    const screenX = rx;
    const screenY = -ry * se + rz * ce;
    return [320 + screenX * 42, 210 - screenY * 42];
  }

  function project2D(p) {
    return [320 + p[0] * 38, 200 - p[1] * 38];
  }

  function render() {
    const s = readState();
    const is2d = mode === "r2-lines";
    $("azimut-val").textContent = `${$("azimut").value}°`;
    $("elev-val").textContent = `${$("elev").value}°`;
    $("cam-bar").hidden = is2d;
    $("group-l2").hidden = (mode === "r3-lp");
    $("group-plane").hidden = (mode !== "r3-lp");
    document.querySelectorAll(".z-only").forEach(n => n.hidden = is2d);
    ["l1-p-row","l1-v-row","l2-p-row","l2-v-row"].forEach(id => $(id).classList.toggle("two", is2d));

    const svg = $("scene");
    while (svg.children.length > 2) svg.removeChild(svg.lastChild);

    const rows = [];
    let relText = "";
    let distText = "";
    const proj = p => is2d ? project2D(p) : project3D(p, s.az, s.el);

    // Draw axes
    if (is2d) {
      for (let i = -8; i <= 8; i++) {
        const [gx1, gy1] = proj([i, -5, 0]), [gx2, gy2] = proj([i, 5, 0]);
        svg.appendChild(el("line", { x1: gx1, y1: gy1, x2: gx2, y2: gy2, stroke: "#ECE7DD", "stroke-width": 1 }));
      }
      for (let j = -5; j <= 5; j++) {
        const [gx1, gy1] = proj([-8, j, 0]), [gx2, gy2] = proj([8, j, 0]);
        svg.appendChild(el("line", { x1: gx1, y1: gy1, x2: gx2, y2: gy2, stroke: "#ECE7DD", "stroke-width": 1 }));
      }
      svg.appendChild(el("line", { x1: 16, y1: 200, x2: 624, y2: 200, stroke: "#626E79", "stroke-width": 1.4 }));
      svg.appendChild(el("line", { x1: 320, y1: 12, x2: 320, y2: 388, stroke: "#626E79", "stroke-width": 1.4 }));
      svg.appendChild(el("text", { x: 612, y: 192, fill: "#57534E", "font-size": 12, "font-family": "monospace" }, "x"));
      svg.appendChild(el("text", { x: 328, y: 24, fill: "#57534E", "font-size": 12, "font-family": "monospace" }, "y"));
    } else {
      const origin = proj([0,0,0]);
      [["X", [4,0,0]], ["Y", [0,4,0]], ["Z", [0,0,4]]].forEach(([lbl, end]) => {
        const [ex, ey] = proj(end);
        svg.appendChild(el("line", { x1: origin[0], y1: origin[1], x2: ex, y2: ey, stroke: "#626E79", "stroke-width": 1.3, "stroke-dasharray": "4 3" }));
        svg.appendChild(el("text", { x: ex + 5, y: ey - 4, fill: "#57534E", "font-size": 12, "font-family": "monospace" }, lbl));
      });
    }

    const drawLine = (P, v, color, label, dash="") => {
      const len = norm(v);
      if (len < EPS) return;
      const u = mul(1/len, v);
      const a = proj(add(P, mul(-4.5, u)));
      const b = proj(add(P, mul(4.5, u)));
      const attrs = { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: color, "stroke-width": 2.4 };
      if (dash) attrs["stroke-dasharray"] = dash;
      svg.appendChild(el("line", attrs));
      const p0 = proj(P);
      svg.appendChild(el("circle", { cx: p0[0], cy: p0[1], r: 4.5, fill: color }));
      svg.appendChild(el("text", { x: b[0] + 5, y: b[1] + 4, fill: color, "font-size": 12, "font-weight": 600, "font-family": "monospace" }, label));
    };

    if (mode === "r3-lp") {
      const nNorm = norm(s.n), vNorm = norm(s.v1);
      if (nNorm < EPS) {
        relText = "Vector normal nulo (plano indefinido)";
        distText = "Ingresa un vector normal n ≠ (0, 0, 0).";
      } else {
        // Draw representative plane quad around Q
        const ref = Math.abs(s.n[0]) < 0.8 * nNorm ? [1,0,0] : [0,1,0];
        const e1raw = cross(s.n, ref);
        const e1 = mul(2.8 / norm(e1raw), e1raw);
        const e2raw = cross(s.n, e1);
        const e2 = mul(2.8 / norm(e2raw), e2raw);
        const corners = [
          add(add(s.Q, e1), e2), add(sub(s.Q, e1), e2),
          sub(sub(s.Q, e1), e2), sub(add(s.Q, e1), e2)
        ].map(proj);
        svg.appendChild(el("polygon", {
          points: corners.map(p => p.join(",")).join(" "),
          fill: "#1E3A5F", "fill-opacity": 0.12, stroke: "#1E3A5F", "stroke-width": 1.4
        }));
        const q2 = proj(s.Q);
        const nTip = proj(add(s.Q, mul(1.8 / nNorm, s.n)));
        svg.appendChild(el("line", { x1: q2[0], y1: q2[1], x2: nTip[0], y2: nTip[1], stroke: "#1E3A5F", "stroke-width": 1.8, "stroke-dasharray": "5 3" }));
        svg.appendChild(el("text", { x: nTip[0]+5, y: nTip[1]-3, fill: "#1E3A5F", "font-size": 12, "font-family": "monospace" }, "n"));
        drawLine(s.P1, s.v1, "#A83B0B", "L₁");

        const D = -dot(s.n, s.Q);
        const num = dot(s.n, s.P1) + D;
        const distPt = Math.abs(num) / nNorm;
        const nv = dot(s.n, s.v1);
        if (vNorm < EPS) {
          const pie = proj(sub(s.P1, mul(num / dot(s.n, s.n), s.n)));
          const [px, py] = proj(s.P1);
          svg.appendChild(el("line", {x1:px, y1:py, x2:pie[0], y2:pie[1], stroke:"#A83B0B", "stroke-width":3, "stroke-dasharray":"6 4"}));
          svg.appendChild(el("circle", {cx:px, cy:py, r:6, fill:"#A83B0B"}));
          svg.appendChild(el("text", {x:px+10, y:py-4, fill:"#A83B0B", "font-size":22}, "P₁"));
          relText = "Punto P₁ frente al plano π";
          distText = `d(P₁, π) = ${exactDist(num, dot(s.n, s.n))}`;
        } else if (Math.abs(nv) < EPS) {
          if (Math.abs(num) < EPS) {
            relText = "Recta contenida en el plano (L₁ ⊂ π)";
            distText = "Distancia mínima d = 0";
          } else {
            relText = "Recta paralela al plano (L₁ ∥ π)";
            distText = `Distancia mínima d = ${exactDist(num, dot(s.n, s.n))}`;
          }
        } else {
          const tHit = -num / nv;
          const hit = add(s.P1, mul(tHit, s.v1));
          const h2 = proj(hit);
          svg.appendChild(el("circle", { cx: h2[0], cy: h2[1], r: 5.5, fill: "#161614", stroke: "#FAF9F6", "stroke-width": 1.5 }));
          svg.appendChild(el("text", { x: h2[0]+7, y: h2[1]-5, fill: "#161614", "font-size": 12, "font-family": "monospace" }, "X*"));
          relText = "Recta secante al plano (L₁ ∩ π)";
          distText = `Intersección en ${fmtVec(hit)} · d = 0`;
          rows.push(["Parámetro de corte t", fmt(tHit), "Evaluación de L₁(t) dentro de π"]);
        }
        rows.unshift(
          ["Ecuación general del plano π", `${fmt(s.n[0])}x ${s.n[1]>=0?"+":"−"} ${fmt(Math.abs(s.n[1]))}y ${s.n[2]>=0?"+":"−"} ${fmt(Math.abs(s.n[2]))}z ${D>=0?"+":"−"} ${fmt(Math.abs(D))} = 0`, "Forma Ax + By + Cz + D = 0"],
          ["Producto escalar n · v₁", fmt(nv), Math.abs(nv) < EPS ? "v₁ es perpendicular a la normal" : "v₁ atraviesa el plano"],
          ["d(P₁, π)", exactDist(num, dot(s.n, s.n)), `|n·(P₁−Q)| / ‖n‖ = ${fmt(distPt)}`]
        );
      }
    } else {
      drawLine(s.P1, s.v1, "#1E3A5F", "L₁");
      drawLine(s.P2, s.v2, "#A83B0B", "L₂", "7 4");
      const v1n = norm(s.v1), v2n = norm(s.v2);
      if (v1n < EPS || v2n < EPS) {
        relText = "Vector director nulo";
        distText = "Ambas rectas requieren dirección no nula.";
      } else {
        const cx = cross(s.v1, s.v2);
        const cxn = norm(cx);
        const diff = sub(s.P2, s.P1);
        const mix = dot(diff, cx);
        if (cxn < EPS) {
          const dNum = norm(cross(diff, s.v1));
          if (dNum < EPS) {
            relText = "Rectas coincidentes (L₁ = L₂)";
            distText = "Distancia mínima d = 0";
          } else {
            relText = "Rectas paralelas distintas (L₁ ∥ L₂)";
            distText = `Distancia mínima d = ${exactDist(dNum, dot(s.v1, s.v1))}`;
          }
          rows.push(["v₁ × v₂", fmtVec(cx, is2d), "Directores colineales (paralelas o coincidentes)"]);
        } else if (is2d || Math.abs(mix) < EPS) {
          relText = "Rectas secantes (se cortan en 1 punto)";
          distText = "Distancia mínima d = 0";
          // Find t from cross(P2-P1, v2) = t * cross(v1, v2)
          const c2 = cross(diff, s.v2);
          let idx = 2;
          if (Math.abs(cx[0]) >= Math.abs(cx[1]) && Math.abs(cx[0]) >= Math.abs(cx[2])) idx = 0;
          else if (Math.abs(cx[1]) >= Math.abs(cx[2])) idx = 1;
          const tHit = c2[idx] / cx[idx];
          const hit = add(s.P1, mul(tHit, s.v1));
          const h2 = proj(hit);
          svg.appendChild(el("circle", { cx: h2[0], cy: h2[1], r: 5.5, fill: "#161614", stroke: "#FAF9F6", "stroke-width": 1.5 }));
          svg.appendChild(el("text", { x: h2[0]+7, y: h2[1]-5, fill: "#161614", "font-size": 12, "font-family": "monospace" }, "I"));
          rows.push(
            ["Punto de intersección I", fmtVec(hit, is2d), `Parámetro t = ${fmt(tHit)} en L₁`],
            ["v₁ × v₂", fmtVec(cx, is2d), "No paralelas"],
            ["Producto mixto [P₁P₂, v₁, v₂]", "0", "Coplanares → se cortan"]
          );
        } else {
          relText = "Rectas alabeadas (no coplanares)";
          distText = `Distancia mínima d = ${exactDist(mix, dot(cx, cx))}`;
          rows.push(
            ["P₁P₂ = P₂ − P₁", fmtVec(diff), "Vector puente entre puntos base"],
            ["v₁ × v₂", fmtVec(cx), `‖v₁ × v₂‖² = ${fmt(dot(cx, cx))}`],
            ["Producto mixto [P₁P₂, v₁, v₂]", fmt(mix), "Distinto de 0 → no coplanares (alabeadas)"]
          );
        }
      }
    }

    $("rel-label").textContent = relText;
    $("dist-label").textContent = distText;
    const tb = $("results-body");
    tb.innerHTML = "";
    for (const [k, v, desc] of rows) {
      const tr = document.createElement("tr");
      tr.innerHTML = `<td>${k}</td><td class="mono">${v}</td><td>${desc}</td>`;
      tb.appendChild(tr);
    }
  }

  function setMode(next) {
    mode = next;
    $("mode-r3-lines").setAttribute("aria-pressed", String(next === "r3-lines"));
    $("mode-r3-lp").setAttribute("aria-pressed", String(next === "r3-lp"));
    $("mode-r2-lines").setAttribute("aria-pressed", String(next === "r2-lines"));
    render();
  }

  function setValues(map) {
    for (const [id, val] of Object.entries(map)) $(id).value = String(val);
    render();
  }

  $("mode-r3-lines").addEventListener("click", () => setMode("r3-lines"));
  $("mode-r3-lp").addEventListener("click", () => setMode("r3-lp"));
  $("mode-r2-lines").addEventListener("click", () => setMode("r2-lines"));
  $("preset-alabeadas").addEventListener("click", () => {
    setMode("r3-lines");
    setValues({ p1x:1, p1y:0, p1z:2, v1x:1, v1y:1, v1z:0, p2x:0, p2y:1, p2z:0, v2x:1, v2y:-1, v2z:1 });
  });
  $("preset-secantes").addEventListener("click", () => {
    setMode("r3-lines");
    setValues({ p1x:1, p1y:2, p1z:0, v1x:2, v1y:-1, v1z:1, p2x:3, p2y:1, p2z:1, v2x:1, v2y:2, v2z:-1 });
  });
  $("preset-plano").addEventListener("click", () => {
    setMode("r3-lp");
    setValues({ p1x:3, p1y:1, p1z:2, v1x:0, v1y:0, v1z:0, nx:5, ny:-1, nz:3, qx:1, qy:0, qz:1 });
  });
  $("btn-reset").addEventListener("click", () => {
    setMode("r3-lines");
    setValues({ p1x:1, p1y:0, p1z:2, v1x:1, v1y:1, v1z:0, p2x:0, p2y:1, p2z:0, v2x:1, v2y:-1, v2z:1, nx:5, ny:-1, nz:3, qx:1, qy:0, qz:1, azimut:35, elev:24 });
  });
  document.querySelectorAll("input").forEach(inp => inp.addEventListener("input", render));
  render();
})();
