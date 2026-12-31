// Motor declarativo para CPT2 (perfil "manuscrito" · página marfil + llaves marginales + comparador JPEG).
import { crearGrabadoFocal } from "./grabado-focal.js";

function el(tag, clase, txt) {
  const n = document.createElement(tag);
  if (clase) n.className = clase;
  if (txt != null) n.textContent = txt;
  return n;
}

function crearComparadorJpeg(comparador, arte) {
  const figure = el("figure", "pliego-grabado");
  const { width, height, alt, leyenda, variantes, recorteDetalle } = comparador;
  let corte = comparador.inicio ?? 57;
  let enDetalle = false;

  const muestra = el("div", "cpt2-muestra");
  muestra.style.setProperty("--corte", corte + "%");
  const inner = el("div", "cpt2-muestra-inner");
  const par = el("div", "cpt2-grabado-par");

  const imgs = variantes.map((v, i) => {
    const img = document.createElement("img");
    img.src = v.src;
    img.alt = i ? "" : alt;
    img.width = width;
    img.height = height;
    img.draggable = false;
    img.fetchPriority = "high";
    img.onerror = () => { figure.hidden = true; };
    return img;
  });
  par.append(...imgs);
  inner.append(par);

  const div = el("div", "cpt2-division");
  div.setAttribute("aria-hidden", "true");
  div.innerHTML = `<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2">
    <circle cx="20" cy="20" r="19" fill="currentColor" stroke="#fff"/>
    <path d="m15 15-5 5 5 5m10-10 5 5-5 5" stroke="#fff" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;

  const slider = document.createElement("input");
  slider.type = "range";
  slider.className = "cpt2-reparto";
  slider.min = "0";
  slider.max = "100";
  slider.step = "1";
  slider.value = String(corte);
  slider.setAttribute("aria-label", "Parte visible del JPEG con más detalle");

  muestra.append(inner, div, slider);

  const versiones = el("div", "cpt2-versiones");
  const btnsVer = variantes.map((v, i) => {
    const kb = (v.bytes / 1000).toLocaleString("es-ES", { maximumFractionDigits: 1 });
    const b = el("button", "pliego-btn", `${v.titulo} · ${kb} kB`);
    b.type = "button";
    b.dataset.limite = String(i ? 0 : 100);
    b.setAttribute("aria-pressed", "false");
    b.onclick = () => {
      slider.value = b.getAttribute("aria-pressed") === "true" ? "57" : b.dataset.limite;
      actualizar();
    };
    return b;
  });

  const btnDetalle = el("button", "pliego-btn", recorteDetalle?.etiqueta || "Acercar plumas");
  btnDetalle.type = "button";
  btnDetalle.dataset.pliegoAccion = "detalle";
  btnDetalle.setAttribute("aria-pressed", "false");
  btnDetalle.onclick = () => {
    enDetalle = !enDetalle;
    actualizar();
  };
  versiones.append(...btnsVer, btnDetalle);

  const caption = el("figcaption", "", leyenda);

  function actualizar() {
    corte = slider.valueAsNumber;
    muestra.style.setProperty("--corte", corte + "%");
    div.hidden = corte === 0 || corte === 100;
    slider.setAttribute(
      "aria-valuetext",
      corte === 0
        ? "Imagen completa con más compresión"
        : corte === 100
          ? "Imagen completa con más detalle"
          : `${corte} % con más detalle a la izquierda y ${100 - corte} % con más compresión a la derecha`,
    );
    btnsVer.forEach((b) => b.setAttribute("aria-pressed", String(corte === Number(b.dataset.limite))));
    btnDetalle.setAttribute("aria-pressed", String(enDetalle));
    btnDetalle.dataset.pliegoAccion = enDetalle ? "volver" : "detalle";
    btnDetalle.textContent = enDetalle ? (arte?.etiquetaVolver || "Ver colibrí completo") : (recorteDetalle?.etiqueta || "Acercar plumas");

    if (enDetalle && recorteDetalle?.rect) {
      const { x, y, w, h } = recorteDetalle.rect;
      const sc = Math.min(2.4, Math.max(1.4, Math.min(1 / w, 1 / h)));
      const cx = x + w / 2;
      const cy = y + h / 2;
      const maxTx = Math.max(0, sc - 1);
      const tx = Math.max(-maxTx, Math.min(0, 0.5 - cx * sc));
      const ty = Math.max(-maxTx, Math.min(0, 0.5 - cy * sc));
      inner.style.transform = `translate(${(tx * 100).toFixed(2)}%, ${(ty * 100).toFixed(2)}%) scale(${sc.toFixed(3)})`;
    } else {
      inner.style.transform = "";
    }
  }

  slider.oninput = actualizar;
  actualizar();
  figure.append(muestra, versiones, caption);
  return { element: figure };
}

export function montarEscenaCPT2(escena, slotVisual, slotDerecha, perfil) {
  let notasVisibles = true;
  let activo = escena.activoInicial ?? -1;

  let visualCtrl = null;
  if (escena.comparador) {
    visualCtrl = crearComparadorJpeg(escena.comparador, escena.arte);
  } else if (escena.arte?.src) {
    visualCtrl = crearGrabadoFocal(escena.arte, {
      priority: true,
      blend: true,
      mostrarVolver: false,
      onSelect: (recId) => {
        const idx = escena.fragmentos?.findIndex((f) => f.recorteId === recId);
        if (idx >= 0) {
          activo = idx;
          pintar();
        }
      },
    });
  }

  const leyenda = el("div", "cpt2-leyenda");
  leyenda.append(el("span", "", escena.etiquetaPasaje || "Texto de ejemplo"));
  const btnNotas = el("button", "pliego-btn pliego-btn-texto", "Ocultar notas");
  btnNotas.type = "button";
  btnNotas.setAttribute("aria-pressed", "true");
  leyenda.append(btnNotas);

  const frases = el("div", "cpt2-frases");
  frases.dataset.notas = "true";

  const renglones = (escena.fragmentos || []).map((f, i) => {
    const renglon = el("div", "cpt2-renglon");
    renglon.dataset.foco = String(activo === i);
    const p = el("p", "cpt2-oracion", f.texto);
    p.onclick = () => {
      if (!notasVisibles || window.getSelection()?.toString()) return;
      activo = activo === i ? -1 : i;
      if (activo >= 0 && f.recorteId && visualCtrl?.enfocar) visualCtrl.enfocar(f.recorteId);
      else if (visualCtrl?.volver) visualCtrl.volver(false);
      pintar();
    };

    const glosa = el("div", "cpt2-glosa");
    glosa.innerHTML = `<svg class="cpt2-llave" aria-hidden="true" viewBox="0 0 36 96" preserveAspectRatio="none"><path d="M1 1 C22 1 4 48 33 48 C4 48 22 95 1 95"/></svg>`;
    const btn = el("button", "", `${f.rol} +`);
    btn.type = "button";
    btn.setAttribute("aria-expanded", String(activo === i && notasVisibles));
    const nota = el("p", "", f.nota);
    nota.hidden = !(activo === i && notasVisibles);
    btn.onclick = () => {
      activo = activo === i ? -1 : i;
      if (activo >= 0 && f.recorteId && visualCtrl?.enfocar) visualCtrl.enfocar(f.recorteId, btn);
      else if (visualCtrl?.volver) visualCtrl.volver(false);
      pintar();
    };
    glosa.append(btn, nota);
    renglon.append(p, glosa);
    return { renglon, btn, nota, rol: f.rol };
  });

  frases.append(...renglones.map((r) => r.renglon));

  const etiquetaCierre = escena.comparador || !escena.arte?.src
    ? "Cerrar nota"
    : (escena.arte.etiquetaVolver || perfil.etiquetaVolver);
  const btnVolver = el("button", "pliego-btn pliego-btn-texto", etiquetaCierre);
  btnVolver.type = "button";
  btnVolver.dataset.pliegoAccion = "volver";
  btnVolver.hidden = true;
  btnVolver.onclick = () => {
    const prev = renglones[activo]?.btn;
    activo = -1;
    visualCtrl?.volver?.(false);
    pintar();
    prev?.focus({ preventScroll: true });
  };

  function pintar() {
    frases.dataset.notas = String(notasVisibles);
    btnNotas.setAttribute("aria-pressed", String(notasVisibles));
    btnNotas.textContent = notasVisibles ? "Ocultar notas" : "Mostrar notas";
    renglones.forEach((r, i) => {
      const open = notasVisibles && activo === i;
      r.renglon.dataset.foco = String(activo === i);
      r.btn.setAttribute("aria-expanded", String(open));
      r.btn.textContent = `${r.rol} ${open ? "−" : "+"}`;
      r.nota.hidden = !open;
    });
    btnVolver.hidden = !(activo >= 0 && notasVisibles);
  }

  btnNotas.onclick = () => {
    notasVisibles = !notasVisibles;
    pintar();
  };

  if (visualCtrl?.element) slotVisual.append(visualCtrl.element);
  slotDerecha.append(leyenda, frases, btnVolver);

  // En móvil (<= 850px), insertar la figura justo después de la primera oración
  if (visualCtrl?.element && renglones.length) {
    const mq = matchMedia("screen and (max-width: 920px)");
    const ubicar = () => {
      if (mq.matches) renglones[0].renglon.after(visualCtrl.element);
      else slotVisual.append(visualCtrl.element);
    };
    mq.addEventListener("change", ubicar);
    ubicar();
  }

  pintar();
}
