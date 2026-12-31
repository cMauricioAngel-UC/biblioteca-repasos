(() => {
  const $ = id => document.getElementById(id);
  const svgNS = "http://www.w3.org/2000/svg";
  const MODELS = {
    asis: {
      name: "As-Is (dos áreas sin estado compartido)",
      steps: [
        { id:"s0", lane:0, label:"Inicio", kind:"start", work:0, wait:0, note:"Solicitud recibida en mesa de partes física." },
        { id:"s1", lane:0, label:"Revisar expediente", kind:"task", work:15, wait:20, note:"Verificación inicial de documentos en Bienestar." },
        { id:"s2", lane:0, label:"Evaluar DMN", kind:"xor", work:5, wait:0, note:"Compuerta XOR con regla DMN: exige decisión explícita." },
        { id:"s3", lane:1, label:"Transcribir datos", kind:"task", work:12, wait:2880, bottleneck:true, note:"Cuello de botella: 2 días de espera en bandeja de Tesorería + doble digitación." },
        { id:"s4", lane:1, label:"Notificar fallo", kind:"task", work:8, wait:1440, note:"Espera de 1 día adicional antes de emitir correo manual." },
        { id:"s5", lane:1, label:"Fin", kind:"end", work:0, wait:0, note:"Estudiante recibe decisión tras múltiples traspasos." }
      ]
    },
    tobe: {
      name: "To-Be (estado único validado + notificación automática)",
      steps: [
        { id:"t0", lane:0, label:"Inicio", kind:"start", work:0, wait:0, note:"Solicitud digital registrada con clave única." },
        { id:"t1", lane:0, label:"Validar expediente", kind:"task", work:12, wait:15, note:"Un solo registro validado en sistema compartido." },
        { id:"t2", lane:0, label:"Evaluar DMN", kind:"xor", work:2, wait:0, note:"Regla DMN automática evalúa fronteras sin ambigüedad." },
        { id:"t3", lane:1, label:"Aprobar abono", kind:"task", work:6, wait:180, bottleneck:true, note:"Espera reducida a 3 h por cola compartida sin transcripción." },
        { id:"t4", lane:1, label:"Notificar automático", kind:"task", work:1, wait:5, note:"Aviso inmediato disparado al cambiar el estado." },
        { id:"t5", lane:1, label:"Fin", kind:"end", work:0, wait:0, note:"Decisión comunicada con trazabilidad completa." }
      ]
    }
  };
  let sc = "asis", stepIdx = 0;

  function el(tag, attrs = {}, text = null) {
    const n = document.createElementNS(svgNS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    if (text !== null) n.textContent = text;
    return n;
  }
  const fmtTime = min => min >= 60 ? `${(min/60).toFixed(min%60===0?0:1)} h` : `${Math.round(min)} min`;

  function render() {
    const cap = Number($("cap").value) / 100;
    $("cap-val").textContent = `${Math.round(cap * 100)} %`;
    const m = MODELS[sc];
    $("btn-asis").setAttribute("aria-pressed", String(sc === "asis"));
    $("btn-tobe").setAttribute("aria-pressed", String(sc === "tobe"));

    const scaled = m.steps.map(st => ({
      ...st,
      effWork: st.work / cap,
      effWait: st.wait / cap
    }));
    const totWork = scaled.reduce((a,s) => a + s.effWork, 0);
    const totWait = scaled.reduce((a,s) => a + s.effWait, 0);
    const total = totWork + totWait;
    $("k-work").textContent = fmtTime(totWork);
    $("k-wait").textContent = fmtTime(totWait);
    $("k-total").textContent = fmtTime(total);
    $("k-eff").textContent = total > 0 ? `${(totWork / total * 100).toFixed(1)} %` : "0 %";

    const svg = $("bpmn");
    while (svg.children.length > 2) svg.removeChild(svg.lastChild);
    // Pool & Lanes
    svg.appendChild(el("rect", { x: 10, y: 15, width: 800, height: 230, fill: "#FAF9F6", stroke: "#142C3C", "stroke-width": 1.6 }));
    svg.appendChild(el("rect", { x: 10, y: 15, width: 32, height: 230, fill: "#142C3C" }));
    svg.appendChild(el("text", { x: 26, y: 130, fill: "#FAF9F6", "font-size": 11, "font-family": "monospace", "text-anchor": "middle", transform: "rotate(-90 26 130)" }, "UNIVERSIDAD · BECA"));
    svg.appendChild(el("line", { x1: 42, y1: 130, x2: 810, y2: 130, stroke: "#DDD8CE", "stroke-width": 1.4 }));
    svg.appendChild(el("text", { x: 54, y: 34, fill: "#57534E", "font-size": 11, "font-family": "monospace" }, "LANE 1: BIENESTAR"));
    svg.appendChild(el("text", { x: 54, y: 149, fill: "#57534E", "font-size": 11, "font-family": "monospace" }, "LANE 2: TESORERÍA"));

    const xs = [95, 220, 365, 505, 650, 765];
    const laneY = lane => lane === 0 ? 78 : 192;

    // Sequence flows
    for (let i = 0; i < scaled.length - 1; i++) {
      const a = scaled[i], b = scaled[i+1];
      const x1 = xs[i] + (a.kind==="task"?52:20);
      const y1 = laneY(a.lane);
      const x2 = xs[i+1] - (b.kind==="task"?52:20);
      const y2 = laneY(b.lane);
      const pathD = y1 === y2 ? `M${x1},${y1} L${x2},${y2}` : `M${x1},${y1} L${(x1+x2)/2},${y1} L${(x1+x2)/2},${y2} L${x2},${y2}`;
      svg.appendChild(el("path", { d: pathD, fill: "none", stroke: b.bottleneck ? "#A83B0B" : "#626E79", "stroke-width": b.bottleneck ? 2.2 : 1.5 }));
      svg.appendChild(el("polygon", { points: `${x2},${y2} ${x2-7},${y2-4} ${x2-7},${y2+4}`, fill: b.bottleneck ? "#A83B0B" : "#626E79" }));
    }

    // Nodes
    scaled.forEach((st, i) => {
      const cx = xs[i], cy = laneY(st.lane);
      const isCur = i === stepIdx;
      if (st.kind === "start" || st.kind === "end") {
        svg.appendChild(el("circle", { cx, cy, r: 16, fill: "#FAF9F6", stroke: "#1E3A5F", "stroke-width": st.kind==="end"?3.5:2 }));
        svg.appendChild(el("text", { x: cx, y: cy + 32, "text-anchor": "middle", fill: "#161614", "font-size": 11, "font-family": "sans-serif" }, st.label));
      } else if (st.kind === "xor") {
        svg.appendChild(el("polygon", { points: `${cx},${cy-22} ${cx+22},${cy} ${cx},${cy+22} ${cx-22},${cy}`, fill: "#F1E8CA", stroke: "#8F6412", "stroke-width": 1.8 }));
        svg.appendChild(el("text", { x: cx, y: cy + 5, "text-anchor": "middle", fill: "#161614", "font-size": 15, "font-weight": 700 }, "×"));
        svg.appendChild(el("text", { x: cx, y: cy + 36, "text-anchor": "middle", fill: "#161614", "font-size": 11 }, st.label));
      } else {
        svg.appendChild(el("rect", {
          x: cx - 50, y: cy - 26, width: 100, height: 52, rx: 4,
          fill: st.bottleneck ? "#FDF1EB" : "#F2F0E8",
          stroke: st.bottleneck ? "#A83B0B" : "#1E3A5F",
          "stroke-width": isCur ? 3 : 1.5
        }));
        const words = st.label.split(" ");
        svg.appendChild(el("text", { x: cx, y: cy - 3, "text-anchor": "middle", fill: "#161614", "font-size": 11, "font-weight": 600 }, words[0]));
        svg.appendChild(el("text", { x: cx, y: cy + 12, "text-anchor": "middle", fill: "#161614", "font-size": 11 }, words.slice(1).join(" ")));
      }
      if (isCur) {
        svg.appendChild(el("circle", { cx: cx + (st.kind==="task"?42:14), cy: cy - (st.kind==="task"?20:14), r: 8, fill: "#A83B0B", stroke: "#FAF9F6", "stroke-width": 2 }));
      }
    });

    const cur = scaled[stepIdx];
    $("btn-prev").disabled = stepIdx === 0;
    $("btn-next").disabled = stepIdx === scaled.length - 1;
    $("step-banner").textContent = `Paso ${stepIdx+1}/${scaled.length} (${m.name}) · ${cur.label}: ${cur.note} [Proceso: ${fmtTime(cur.effWork)}, Espera: ${fmtTime(cur.effWait)}]`;

    const tb = $("events-body");
    tb.innerHTML = "";
    scaled.forEach((st, i) => {
      const tr = document.createElement("tr");
      if (i === stepIdx) tr.className = "active-row";
      tr.innerHTML = `<td class="mono">${i+1}</td><td>${st.lane===0?"Bienestar":"Tesorería"} · ${st.label}</td><td class="mono">${fmtTime(st.effWork)}</td><td class="mono">${fmtTime(st.effWait)}</td><td>${st.bottleneck?"Cuello de botella":(i===stepIdx?"Token aquí":"OK")}</td>`;
      tb.appendChild(tr);
    });
  }

  $("btn-asis").addEventListener("click", () => { sc = "asis"; stepIdx = 0; render(); });
  $("btn-tobe").addEventListener("click", () => { sc = "tobe"; stepIdx = 0; render(); });
  $("btn-prev").addEventListener("click", () => { stepIdx = Math.max(0, stepIdx - 1); render(); });
  $("btn-next").addEventListener("click", () => { stepIdx = Math.min(MODELS[sc].steps.length - 1, stepIdx + 1); render(); });
  $("btn-reset").addEventListener("click", () => { stepIdx = 0; $("cap").value = 100; render(); });
  $("cap").addEventListener("input", render);
  render();
})();
