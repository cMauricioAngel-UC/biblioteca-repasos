// Motor declarativo para Modelado de Negocios (perfil "procesos" · escena panorámica + tablero).
import { crearGrabadoFocal } from "./grabado-focal.js";

const SVG_NS = "http://www.w3.org/2000/svg";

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

function crearTablaMn(titulo, columnas, filas) {
  const wrap = el("div", "pliego-tabla-wrap");
  const t = document.createElement("table");
  t.append(el("caption", "", titulo));
  const head = t.createTHead().insertRow();
  columnas.forEach((c) => {
    const th = el("th", "", c);
    th.scope = "col";
    head.append(th);
  });
  const body = t.createTBody();
  filas.forEach((r) => {
    const tr = body.insertRow();
    r.forEach((c, i) => {
      const td = el(i === 0 ? "th" : "td", "", String(c));
      if (i === 0) td.scope = "row";
      tr.append(td);
    });
  });
  wrap.append(t);
  return wrap;
}

function renderBpmnCompuertas(escena, monto, unionModo) {
  const W = 680, H = 200;
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Flujo BPMN para monto S/ ${monto} con unión ${unionModo.toUpperCase()}.` });
  const esComite = monto > 15000;
  const esParalelo = unionModo === "paralelo";

  const drawBox = (x, y, w, h, lbl, active, color = "#881D3D", bg = "#F7E2E7") => {
    svg.append(svgEl("rect", { x, y, width: w, height: h, rx: 4, fill: active ? bg : "#FFFFFF", stroke: active ? color : "#6C565E", "stroke-width": active ? 2.6 : 1.4 }));
    svg.append(svgEl("text", { x: x + w / 2, y: y + h / 2 + 5, fill: active ? "#161614" : "#5A474D", "font-size": 12.5, "font-family": "IBM Plex Sans, sans-serif", "font-weight": active ? 650 : 400, "text-anchor": "middle" }, lbl));
  };
  const drawDiamond = (cx, cy, sym, col = "#161614") => {
    svg.append(svgEl("polygon", { points: `${cx},${cy - 22} ${cx + 22},${cy} ${cx},${cy + 22} ${cx - 22},${cy}`, fill: "#FBF3F1", stroke: col, "stroke-width": 2.2 }));
    svg.append(svgEl("text", { x: cx, y: cy + 6, fill: col, "font-size": 18, "font-family": "IBM Plex Mono, monospace", "font-weight": 700, "text-anchor": "middle" }, sym));
  };
  const drawToken = (cx, cy, color = "#881D3D") => {
    svg.append(svgEl("circle", { cx, cy, r: 7.5, fill: color, stroke: "#FFFFFF", "stroke-width": 2 }));
  };

  // Inicio
  svg.append(svgEl("circle", { cx: 38, cy: 100, r: 14, fill: "#FFFFFF", stroke: "#161614", "stroke-width": 2 }));
  // Compuerta apertura
  drawDiamond(115, 100, esParalelo ? "+" : "×", esParalelo ? "#0D5C51" : "#881D3D");
  svg.append(svgEl("line", { x1: 52, y1: 100, x2: 93, y2: 100, stroke: "#161614", "stroke-width": 1.8 }));

  // Rutas superior e inferior
  svg.append(svgEl("polyline", { points: "115,78 115,44 210,44", fill: "none", stroke: esParalelo || esComite ? "#881D3D" : "#9E9094", "stroke-width": esParalelo || esComite ? 2.4 : 1.4 }));
  svg.append(svgEl("polyline", { points: "115,122 115,156 210,156", fill: "none", stroke: esParalelo || !esComite ? "#0D5C51" : "#9E9094", "stroke-width": esParalelo || !esComite ? 2.4 : 1.4 }));

  drawBox(210, 20, 165, 48, esParalelo ? "Preparar contrato" : "Revisar Comité (>15k)", esParalelo || esComite, esParalelo ? "#0D5C51" : "#881D3D", esParalelo ? "#E6F4F1" : "#F7E2E7");
  drawBox(210, 132, 165, 48, esParalelo ? "Habilitar acceso" : "Revisar Analista (≤15k)", esParalelo || !esComite, "#0D5C51", "#E6F4F1");

  // Líneas hacia unión
  svg.append(svgEl("polyline", { points: "375,44 470,44 470,78", fill: "none", stroke: esParalelo || esComite ? "#881D3D" : "#9E9094", "stroke-width": 2 }));
  svg.append(svgEl("polyline", { points: "375,156 470,156 470,122", fill: "none", stroke: esParalelo || !esComite ? "#0D5C51" : "#9E9094", "stroke-width": 2 }));

  const symUnion = unionModo === "xor" ? "×" : "+";
  const bloqueo = unionModo === "and-error";
  drawDiamond(470, 100, symUnion, bloqueo ? "#881D3D" : "#0D5C51");

  // Salida a cierre
  svg.append(svgEl("line", { x1: 492, y1: 100, x2: 530, y2: 100, stroke: bloqueo ? "#9E9094" : "#0D5C51", "stroke-width": 2.2 }));
  drawBox(530, 76, 128, 48, bloqueo ? "Espera infinita" : (esParalelo ? "Iniciar inducción" : "Registrar decisión"), !bloqueo, bloqueo ? "#881D3D" : "#0D5C51", bloqueo ? "#F7E2E7" : "#E6F4F1");

  // Marcas vivas (tokens)
  if (esParalelo) {
    drawToken(385, 44, "#0D5C51");
    drawToken(385, 156, "#0D5C51");
    drawToken(512, 100, "#0D5C51");
  } else if (esComite) {
    drawToken(385, 44, "#881D3D");
    if (!bloqueo) drawToken(512, 100, "#881D3D");
  } else {
    drawToken(385, 156, "#0D5C51");
    if (!bloqueo) drawToken(512, 100, "#0D5C51");
  }
  return svg;
}

export function montarEscenaMN(escena, slotVisual, slotControles, perfil) {
  const vistas = escena.vistas || [];
  let vistaIdx = 0;
  let subModoIdx = 0;
  let etapaIdx = escena.guias ? -1 : (escena.etapaInicial ?? 0);
  let verTabla = false;
  let monto = 15000;
  let unionModo = "and-error";

  const visualWrap = el("div", "mn-maqueta-wrap");
  let grabadoCtrl = null;
  let guiasSvg = null;
  let indicesEl = null;
  let ctaEl = null;
  const origGuias = escena.guias
    ? `<path d="${escena.guias.puntos.map((x, i) => `M${x} 0V${i === 1 ? 44 : 34}L${escena.guias.destinos[i]} 62V85`).join(" ")}"/>` +
      escena.guias.puntos.map((x) => `<circle cx="${x}" cy="4" r="4"/>`).join("")
    : "";

  const tablero = el("div", "mn-tablero");
  const cab = el("div", "mn-cabecera");
  const tabsWrap = el("div", "pliego-grupo");
  tabsWrap.style.marginTop = "0";
  const btnTabla = el("button", "pliego-btn pliego-btn-texto", "Ver tabla");
  btnTabla.type = "button";
  cab.append(tabsWrap, btnTabla);

  const cuerpo = el("div");
  const navMovil = el("div", "mn-nav-movil");
  const btnPrev = el("button", "pliego-btn");
  btnPrev.type = "button";
  const btnNext = el("button", "pliego-btn");
  btnNext.type = "button";
  navMovil.append(btnPrev, btnNext);

  function actualizarVisual(vista) {
    const arte = vista.arte || escena.arte;
    if (!arte?.src) {
      visualWrap.replaceChildren();
      grabadoCtrl = null;
      return;
    }
    grabadoCtrl = crearGrabadoFocal(arte, {
      priority: true,
      blend: true,
      mostrarVolver: !escena.guias,
      ocultarControles: Boolean(escena.guias),
      onSelect: (recId) => {
        if (!recId) {
          if (escena.guias) etapaIdx = -1;
          pintarCuerpo(false);
          return;
        }
        const idx = vista.etapas?.findIndex((e) => e.recorteId === recId);
        if (idx >= 0) {
          etapaIdx = idx;
          pintarCuerpo(false);
        }
      },
    });
    const elems = [grabadoCtrl.element];
    if (escena.guias && vistaIdx === 0) {
      guiasSvg = svgEl("svg", { class: "mn-guias", viewBox: "0 0 1000 85", "aria-hidden": "true" });
      guiasSvg.innerHTML = origGuias;
      indicesEl = el("div", "mn-indices");
      indicesEl.setAttribute("role", "group");
      indicesEl.setAttribute("aria-label", "Estaciones del recorrido");
      escena.guias.etiquetas.forEach((lbl, i) => {
        const b = el("button", "mn-indice-btn");
        b.type = "button";
        b.dataset.pliegoAccion = "detalle";
        b.setAttribute("aria-pressed", "false");
        b.append(el("b", "", String(i + 1).padStart(2, "0")), document.createTextNode(lbl));
        b.onclick = () => {
          const targetIdx = escena.guias.etapaIndices[i];
          const yaActiva = etapaIdx === targetIdx && Boolean(grabadoCtrl.activo());
          etapaIdx = yaActiva ? -1 : targetIdx;
          if (yaActiva) grabadoCtrl.volver(false);
          else grabadoCtrl.enfocar(escena.guias.recortes[i], b);
          pintarCuerpo(false);
        };
        indicesEl.append(b);
      });
      ctaEl = el("button", "pliego-btn pliego-cta", escena.guias.ctaAbrir || "Examinar el estante");
      ctaEl.type = "button";
      ctaEl.dataset.pliegoAccion = "detalle";
      ctaEl.onclick = () => {
        const chosen = etapaIdx;
        if (grabadoCtrl.activo()) {
          etapaIdx = -1;
          grabadoCtrl.volver(false);
          pintarCuerpo(false);
          const pos = escena.guias.etapaIndices.indexOf(chosen);
          if (pos >= 0) indicesEl.children[pos]?.focus({ preventScroll: true });
        } else {
          const ret = escena.guias.retornoIdx ?? 2;
          etapaIdx = escena.guias.etapaIndices[ret] ?? 0;
          grabadoCtrl.enfocar(escena.guias.recortes[ret], ctaEl);
          pintarCuerpo(false);
        }
      };
      elems.push(guiasSvg, indicesEl, ctaEl);
    } else {
      guiasSvg = null;
      indicesEl = null;
      ctaEl = null;
    }
    visualWrap.replaceChildren(...elems);
  }

  function pintarTabs() {
    tabsWrap.replaceChildren();
    if (vistas.length <= 1) return;
    vistas.forEach((v, i) => {
      const b = el("button", "pliego-btn", v.nombre);
      b.type = "button";
      b.setAttribute("aria-pressed", String(i === vistaIdx));
      b.onclick = () => {
        vistaIdx = i;
        subModoIdx = 0;
        etapaIdx = vistas[i].etapaInicial ?? 0;
        verTabla = false;
        actualizarVisual(vistas[i]);
        pintarTabs();
        pintarCuerpo(true);
      };
      tabsWrap.append(b);
    });
  }

  function pintarCuerpo(syncArte = true) {
    const v = vistas[vistaIdx];
    btnTabla.setAttribute("aria-pressed", String(verTabla));
    btnTabla.textContent = verTabla ? "Ver tablero" : "Ver tabla";
    cuerpo.replaceChildren();

    if (v.tipo === "bpmn-compuertas") {
      navMovil.hidden = true;
      const gMonto = el("div", "pliego-grupo");
      gMonto.style.marginTop = "0";
      [[15000, "S/ 15 000 (Analista)"], [15001, "S/ 15 001 (Comité)"]].forEach(([m, lbl]) => {
        const b = el("button", "pliego-btn", lbl);
        b.type = "button";
        b.setAttribute("aria-pressed", String(monto === m && unionModo !== "paralelo"));
        b.onclick = () => { monto = m; if (unionModo === "paralelo") unionModo = "and-error"; pintarCuerpo(false); };
        gMonto.append(b);
      });
      const gUnion = el("div", "pliego-grupo");
      [["and-error", "Unión AND (bloqueada)"], ["xor", "Unión XOR (corregida)"], ["paralelo", "Caso paralelo AND"]].forEach(([id, lbl]) => {
        const b = el("button", "pliego-btn", lbl);
        b.type = "button";
        b.setAttribute("aria-pressed", String(unionModo === id));
        b.onclick = () => { unionModo = id; pintarCuerpo(false); };
        gUnion.append(b);
      });
      cuerpo.append(gMonto, gUnion);

      if (verTabla) {
        cuerpo.append(crearTablaMn("Ejecución de marcas BPMN", ["Condición", "Rama con marca", "Estado en la unión"], [
          ["S/ 15 000 · AND errónea", "Analista (Comité sin marca)", "Espera infinita"],
          ["S/ 15 001 · AND errónea", "Comité (Analista sin marca)", "Espera infinita"],
          ["Cualquier monto · XOR", "Una sola rama", "Avanza a Registrar decisión"],
          ["Incorporación · AND real", "Contrato y Acceso", "Avanza al terminar ambas"],
        ]));
      } else {
        const svgWrap = el("div", "mn-bpmn-wrap");
        svgWrap.style.marginTop = "10px";
        svgWrap.append(renderBpmnCompuertas(escena, monto, unionModo));
        cuerpo.append(svgWrap);
        const insp = el("div", "mn-inspector");
        insp.setAttribute("aria-live", "polite");
        insp.append(
          el("h2", "", unionModo === "and-error" ? "Espera imposible en la unión +" : unionModo === "xor" ? "Flujo corregido con unión ×" : "Paralelismo real con apertura y unión +"),
          el("p", "", unionModo === "and-error"
            ? `La salida exclusiva envió 1 sola marca (${monto > 15000 ? "Comité" : "Analista"}). La unión AND espera una segunda marca que jamás se solicitó.`
            : unionModo === "xor"
              ? `La unión XOR deja pasar la única marca recibida (${monto > 15000 ? "Comité" : "Analista"}) hacia Registrar decisión.`
              : "La apertura AND envió dos marcas obligatorias (contrato y acceso). La unión AND sí espera a que ambas concluyan."),
        );
        cuerpo.append(insp);
      }
      if (syncArte && grabbedRecorte(v)) grabadoCtrl?.enfocar(grabbedRecorte(v));
      return;
    }

    const subModos = v.subModos || [];
    const modo = subModos[subModoIdx] || { id: "base", nombre: v.nombre };
    const etapas = (modo.etapas || v.etapas || []);
    const sel = etapas[Math.min(etapaIdx, Math.max(0, etapas.length - 1))];

    if (subModos.length > 1) {
      const gMod = el("div", "pliego-grupo");
      gMod.style.marginTop = "0";
      subModos.forEach((m, i) => {
        const b = el("button", "pliego-btn", m.nombre);
        b.type = "button";
        b.setAttribute("aria-pressed", String(i === subModoIdx));
        b.onclick = () => {
          subModoIdx = i;
          etapaIdx = m.etapaInicial ?? 0;
          pintarCuerpo(true);
        };
        gMod.append(b);
      });
      cuerpo.append(gMod);
    }

    if (modo.franja || v.franja) {
      const fr = el("div", "mn-franja-reloj");
      const data = modo.franja || v.franja;
      fr.append(el("span", "", data.izq), el("span", data.alerta ? "mn-alerta-txt" : "mn-ok-txt", data.der));
      cuerpo.append(fr);
    }

    if (verTabla) {
      cuerpo.append(crearTablaMn(
        `${v.nombre} · ${modo.nombre}`,
        ["Etapa", "Detalle", "Indicador / estado"],
        etapas.map((e) => [e.area + " · " + e.accion, e.detalle, e.metrica || e.estadoLabel || ""]),
      ));
      navMovil.hidden = true;
      return;
    }

    const pista = el("div", "mn-pista");
    etapas.forEach((e, i) => {
      const b = el("button", "mn-estacion");
      b.type = "button";
      b.dataset.tipo = e.tipo || "estacion";
      b.dataset.modo = modo.id || "base";
      if (e.estado) b.dataset.estado = e.estado;
      b.setAttribute("aria-pressed", String(i === etapaIdx));
      b.append(
        el("span", "mn-etq", e.etiqueta || `${i + 1} · ${e.area}`),
        el("span", "mn-nom", e.accion),
        el("span", "mn-met", e.metrica || e.estadoLabel || ""),
      );
      b.onclick = () => {
        etapaIdx = i;
        pintarCuerpo(true);
      };
      pista.append(b);
    });
    cuerpo.append(pista);

    if (modo.retorno) {
      const ret = el("div", "mn-retorno-franja");
      ret.dataset.tipo = modo.retorno.tipo || "alerta";
      ret.textContent = modo.retorno.texto;
      cuerpo.append(ret);
    }

    if (guiasSvg && escena.guias) {
      const activoRec = grabadoCtrl?.activo();
      const pos = activoRec ? escena.guias.recortes.indexOf(activoRec) : -1;
      guiasSvg.innerHTML = pos >= 0
        ? `<path d="M${escena.guias.anclas[pos]} 0V25L${escena.guias.destinos[pos]} 65V85"/><circle cx="${escena.guias.anclas[pos]}" cy="4" r="4"/>`
        : origGuias;
      [...indicesEl.children].forEach((b, i) => b.setAttribute("aria-pressed", String(i === pos)));
      if (ctaEl) {
        ctaEl.textContent = pos >= 0 ? (escena.guias.ctaVolver || "Ver todo el recorrido") : (escena.guias.ctaAbrir || "Examinar el estante");
        ctaEl.dataset.pliegoAccion = pos >= 0 ? "volver" : "detalle";
        if (pos >= 0) ctaEl.dataset.retorno = "true";
        else delete ctaEl.dataset.retorno;
      }
    }

    if (sel) {
      const insp = el("div", "mn-inspector");
      insp.setAttribute("aria-live", "polite");
      insp.append(
        el("h2", "", `${sel.area} · ${sel.accion}`),
        el("span", "mn-inspector-meta", sel.metrica || sel.estadoLabel || ""),
        el("p", "", sel.detalle),
      );
      cuerpo.append(insp);
      if (syncArte && sel.recorteId) grabadoCtrl?.enfocar(sel.recorteId);
      else if (syncArte) grabadoCtrl?.volver(false);
    }

    // Navegación localizador móvil / teclado
    navMovil.hidden = etapas.length < 2;
    if (etapas.length >= 2) {
      const prev = etapas[etapaIdx - 1];
      const next = etapas[etapaIdx + 1];
      btnPrev.disabled = !prev;
      btnNext.disabled = !next;
      btnPrev.textContent = prev ? `← ${prev.area}` : "Inicio";
      btnNext.textContent = next ? `${next.area} →` : "Fin";
    }
  }

  function grabbedRecorte(v) {
    return v.etapas?.[0]?.recorteId || null;
  }

  btnPrev.onclick = () => { if (etapaIdx > 0) { etapaIdx--; pintarCuerpo(true); } };
  btnNext.onclick = () => {
    const v = vistas[vistaIdx];
    const etapas = v.subModos?.[subModoIdx]?.etapas || v.etapas || [];
    if (etapaIdx < etapas.length - 1) { etapaIdx++; pintarCuerpo(true); }
  };
  btnTabla.onclick = () => { verTabla = !verTabla; pintarCuerpo(false); };

  tablero.append(cab, cuerpo, navMovil);
  slotVisual.append(visualWrap);
  slotControles.append(tablero);

  actualizarVisual(vistas[0]);
  pintarTabs();
  pintarCuerpo(false);
}
