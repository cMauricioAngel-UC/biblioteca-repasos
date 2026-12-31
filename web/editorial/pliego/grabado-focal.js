// Componente reutilizable: una sola imagen → recorte de detalle → regreso al conjunto.
// No usa coordenadas globales fijas; recibe rectángulos normalizados [0..1] desde la escena.

function dom(tag, clase, contenido) {
  const el = document.createElement(tag);
  if (clase) el.className = clase;
  if (contenido != null) el.textContent = contenido;
  return el;
}

function clampRect(rect) {
  const x = Math.max(0, Math.min(0.9, Number(rect?.x) || 0));
  const y = Math.max(0, Math.min(0.9, Number(rect?.y) || 0));
  const w = Math.max(0.18, Math.min(1 - x, Number(rect?.w) || 0.5));
  const h = Math.max(0.18, Math.min(1 - y, Number(rect?.h) || 0.5));
  return { x, y, w, h };
}

/**
 * Crea una figura con soporte Conjunto ↔ Detalle sobre una sola ilustración local.
 * Si la imagen falta o falla al cargar, se oculta sin romper la lectura ni los controles.
 */
export function crearGrabadoFocal(arte, opciones = {}) {
  const {
    priority = false,
    blend = false,
    onSelect = null,
    initialId = null,
    className = "",
    mostrarVolver = true,
    ocultarControles = false,
  } = opciones;

  const figure = dom("figure", "pliego-grabado" + (className ? " " + className : ""));
  if (!arte?.src) {
    figure.hidden = true;
    return { element: figure, enfocar: () => {}, volver: () => {}, activo: () => null };
  }

  const marco = dom("div", "pliego-grabado-marco");
  if (blend) marco.dataset.blend = "multiply";
  const lienzo = dom("div", "pliego-grabado-lienzo");
  const img = document.createElement("img");
  img.alt = arte.alt || "";
  if (Number.isFinite(arte.width) && arte.width > 0) img.width = arte.width;
  if (Number.isFinite(arte.height) && arte.height > 0) img.height = arte.height;
  if (priority) img.fetchPriority = "high";
  else img.loading = "lazy";
  img.draggable = false;
  img.src = arte.src;

  const guia = dom("div", "pliego-grabado-guia");
  guia.hidden = true;
  guia.setAttribute("aria-hidden", "true");

  const escalaChip = dom("span", "pliego-escala-chip");
  escalaChip.hidden = true;

  lienzo.append(img, guia);
  marco.append(lienzo, escalaChip);

  const recortes = Array.isArray(arte.recortes) ? arte.recortes : [];
  const controles = dom("div", "pliego-grabado-controles");
  const caption = dom("figcaption");
  const captionTexto = dom("span", arte.leyenda || arte.alt || "");
  if (arte.esRecreacion) {
    caption.append(dom("span", "pliego-recreacion-etiqueta", "Ilustración didáctica (recreación)"), document.createElement("br"));
  }
  caption.append(captionTexto);

  let activoId = null;
  let disparador = null;
  const botones = new Map();

  const btnVolver = dom("button", "pliego-btn pliego-btn-texto", arte.etiquetaVolver || "Ver escena completa");
  btnVolver.type = "button";
  btnVolver.dataset.pliegoAccion = "volver";
  btnVolver.hidden = true;

  function aplicarEstado(id, { devolverFoco = false, origen = null } = {}) {
    if (!id) {
      const prevBtn = disparador;
      activoId = null;
      lienzo.style.transform = "";
      guia.hidden = true;
      escalaChip.hidden = true;
      delete marco.dataset.acercada;
      btnVolver.hidden = true;
      for (const b of botones.values()) b.setAttribute("aria-pressed", "false");
      captionTexto.textContent = arte.leyenda || arte.alt || "";
      if (devolverFoco && prevBtn?.isConnected) prevBtn.focus({ preventScroll: true });
      disparador = null;
      return;
    }
    const rec = recortes.find((r) => r.id === id);
    if (!rec) return;
    activoId = id;
    if (origen) disparador = origen;
    else if (botones.has(id)) disparador = botones.get(id);

    const { x, y, w, h } = clampRect(rec.rect);
    const scale = Math.min(2.6, Math.max(1.25, Math.min(1 / w, 1 / h)));
    const cx = x + w / 2;
    const cy = y + h / 2;
    const maxTx = Math.max(0, scale - 1);
    const tx = Math.max(-maxTx, Math.min(0, 0.5 - cx * scale));
    const ty = Math.max(-maxTx, Math.min(0, 0.5 - cy * scale));

    lienzo.style.transform = `translate(${(tx * 100).toFixed(2)}%, ${(ty * 100).toFixed(2)}%) scale(${scale.toFixed(3)})`;
    marco.dataset.acercada = "true";
    guia.style.left = `${(x * 100).toFixed(2)}%`;
    guia.style.top = `${(y * 100).toFixed(2)}%`;
    guia.style.width = `${(w * 100).toFixed(2)}%`;
    guia.style.height = `${(h * 100).toFixed(2)}%`;
    guia.hidden = false;
    escalaChip.textContent = `Detalle ${scale.toFixed(1).replace(".", ",")}×`;
    escalaChip.hidden = false;
    btnVolver.hidden = !mostrarVolver;
    for (const [key, b] of botones) b.setAttribute("aria-pressed", String(key === id));
    captionTexto.textContent = rec.descripcion || arte.leyenda || "";
  }

  for (const rec of recortes) {
    const b = dom("button", "pliego-btn", rec.etiqueta);
    b.type = "button";
    b.dataset.pliegoAccion = "detalle";
    b.setAttribute("aria-pressed", "false");
    b.onclick = () => {
      if (activoId === rec.id) {
        aplicarEstado(null, { devolverFoco: false });
        onSelect?.(null);
      } else {
        aplicarEstado(rec.id, { origen: b });
        onSelect?.(rec.id);
      }
    };
    botones.set(rec.id, b);
    controles.append(b);
  }
  btnVolver.onclick = () => {
    aplicarEstado(null, { devolverFoco: true });
    onSelect?.(null);
  };
  if (recortes.length && mostrarVolver) controles.append(btnVolver);

  // Clic directo sobre la ilustración para acercar la región más próxima o volver al conjunto
  if (recortes.length) {
    marco.dataset.interactivo = "true";
    marco.addEventListener("click", (e) => {
      if (recortes.length === 1) {
        const nextId = activoId ? null : recortes[0].id;
        aplicarEstado(nextId, { devolverFoco: false });
        onSelect?.(nextId);
        return;
      }
      if (activoId) {
        aplicarEstado(null, { devolverFoco: true });
        onSelect?.(null);
        return;
      }
      const box = marco.getBoundingClientRect();
      if (!box.width) return;
      const rx = (e.clientX - box.left) / box.width;
      let mejor = recortes[0];
      let minDist = Infinity;
      for (const r of recortes) {
        const cx = (Number(r.rect?.x) || 0) + (Number(r.rect?.w) || 0.5) / 2;
        const d = Math.abs(cx - rx);
        if (d < minDist) {
          minDist = d;
          mejor = r;
        }
      }
      const btn = botones.get(mejor.id);
      if (btn && !ocultarControles) btn.focus({ preventScroll: true });
      aplicarEstado(mejor.id, { origen: btn || null });
      onSelect?.(mejor.id);
    });
  }

  // Degradación limpia ante recurso ausente o roto
  const marcarRoto = () => {
    figure.hidden = true;
    figure.dataset.arteEstado = "ausente";
  };
  img.addEventListener("error", marcarRoto);
  if (img.complete && !img.naturalWidth) marcarRoto();

  figure.append(marco);
  if (recortes.length && !ocultarControles) figure.append(controles);
  if (!ocultarControles) figure.append(caption);

  if (initialId) aplicarEstado(initialId);

  return {
    element: figure,
    enfocar: (id, origen = null) => aplicarEstado(id, { origen }),
    volver: (devolverFoco = false) => aplicarEstado(null, { devolverFoco }),
    activo: () => activoId,
  };
}
