// Motor declarativo para GIA (perfil "archivo" · expediente con lámina inclinada + registro tipográfico).
import { crearGrabadoFocal } from "./grabado-focal.js";

function el(tag, clase, txt) {
  const n = document.createElement(tag);
  if (clase) n.className = clase;
  if (txt != null) n.textContent = txt;
  return n;
}

export function montarEscenaGIA(escena, slotVisual, slotDerecha, perfil) {
  const piezas = escena.piezas || [];
  let activaId = escena.piezaInicial !== undefined ? escena.piezaInicial : null;
  let enRecorteCta = false;
  let disparador = null;

  const tieneRecorteCta = Boolean(escena.recorteCta || escena.arte?.recortes?.length);
  const recortePrincipal = escena.recorteCta || escena.arte?.recortes?.[0]?.id || null;

  const papel = el("div", "gia-papel");
  const piePapel = el("div", "gia-papel-pie");
  const pieIzq = el("span", "", escena.etiquetaPie ? escena.etiquetaPie.split("·")[0].trim() : "Recreación ilustrativa");
  const pieDer = el("span", "", escena.etiquetaPie?.includes("·") ? escena.etiquetaPie.split("·")[1].trim() : "Sin escala");
  piePapel.append(pieIzq, pieDer);

  const grabadoCtrl = crearGrabadoFocal(escena.arte, {
    priority: true,
    mostrarVolver: false,
    ocultarControles: true,
    onSelect: (recId) => {
      if (!recId) {
        enRecorteCta = false;
        activaId = null;
        pintar(false);
        return;
      }
      const p = piezas.find((item) => item.recorteId === recId);
      if (p) {
        activaId = p.id;
        enRecorteCta = false;
      } else if (recId === recortePrincipal) {
        activaId = null;
        enRecorteCta = true;
      }
      pintar(false);
    },
  });

  if (escena.arte?.src) {
    papel.append(grabadoCtrl.element, piePapel);
  } else {
    papel.hidden = true;
  }

  const legajo = el("div", "gia-legajo");
  if (escena.tituloConjunto) legajo.append(el("p", "gia-contexto", escena.tituloConjunto));

  const fichas = el("div", "gia-fichas");
  fichas.setAttribute("role", "group");
  fichas.setAttribute("aria-label", "Examinar las fuentes del expediente");

  const cardBtns = new Map();
  const hallazgo = el("div", "gia-hallazgo");
  hallazgo.setAttribute("aria-live", "polite");
  hallazgo.setAttribute("aria-atomic", "true");

  const cta = el("button", "pliego-btn pliego-cta", escena.ctaAbrir || "Examinar evidencia");
  cta.type = "button";

  function seleccionar(id, origen = null) {
    const mismo = activaId === id && !enRecorteCta;
    activaId = mismo ? null : id;
    enRecorteCta = false;
    if (origen) disparador = origen;
    const p = piezas.find((item) => item.id === activaId);
    if (p?.recorteId) grabadoCtrl.enfocar(p.recorteId, origen);
    else grabadoCtrl.volver(false);
    pintar(true);
  }

  piezas.forEach((p, idx) => {
    const b = el("button", "gia-ficha-btn");
    b.type = "button";
    b.dataset.pliegoAccion = "detalle";
    b.setAttribute("aria-pressed", String(p.id === activaId));
    const cod = el("b", "", p.codigo || String(idx + 1).padStart(2, "0"));
    const nom = el("span", "gia-ficha-titulo", p.pestana || p.titulo);
    b.append(cod, nom);
    b.onclick = () => seleccionar(p.id, b);
    cardBtns.set(p.id, b);
    fichas.append(b);
  });

  cta.onclick = () => {
    if (activaId || enRecorteCta) {
      const prev = disparador || (activaId ? cardBtns.get(activaId) : null);
      activaId = null;
      enRecorteCta = false;
      grabadoCtrl.volver(false);
      pintar(false);
      prev?.focus({ preventScroll: true });
      return;
    }
    if (tieneRecorteCta && recortePrincipal) {
      enRecorteCta = true;
      disparador = cta;
      grabadoCtrl.enfocar(recortePrincipal, cta);
      pintar(false);
    } else if (piezas.length) {
      seleccionar(piezas[0].id, cardBtns.get(piezas[0].id));
    }
  };

  function pintar(desdeFicha) {
    for (const [id, b] of cardBtns) b.setAttribute("aria-pressed", String(id === activaId && !enRecorteCta));
    hallazgo.replaceChildren();

    const p = piezas.find((item) => item.id === activaId);
    const recCta = enRecorteCta && escena.arte?.recortes?.find((r) => r.id === recortePrincipal);

    if (recCta) {
      hallazgo.append(el("h2", "", recCta.etiqueta), el("p", "", recCta.descripcion || escena.notaConjunto || ""));
      cta.textContent = escena.ctaVolver || escena.arte?.etiquetaVolver || perfil.etiquetaVolver;
      cta.dataset.pliegoAccion = "volver";
      cta.dataset.retorno = "true";
    } else if (p) {
      hallazgo.append(el("h2", "", p.titulo), el("p", "", p.comprobacion));
      if (Array.isArray(p.evidencias) && p.evidencias.length) {
        const grid = el("div", "gia-respaldo-grid");
        for (const ev of p.evidencias) {
          const row = el("div", "gia-respaldo-item");
          const badge = el("span", "gia-badge", ev.estado);
          badge.dataset.estado = ev.tipo || "ok";
          row.append(badge, el("span", "", ev.texto));
          grid.append(row);
        }
        hallazgo.append(grid);
      }
      if (p.nota) hallazgo.append(el("p", "gia-detalle-nota", p.nota));
      cta.textContent = escena.ctaVolver || "Ver expediente completo";
      cta.dataset.pliegoAccion = "volver";
      cta.dataset.retorno = "true";
    } else {
      hallazgo.append(
        el("h2", "", "¿Qué falta comprobar?"),
        el("p", "", escena.notaConjunto || "Selecciona una fuente del registro o examina la ilustración para comprobar qué respalda cada pieza."),
      );
      cta.textContent = escena.ctaAbrir || "Examinar evidencia";
      cta.dataset.pliegoAccion = "detalle";
      delete cta.dataset.retorno;
    }

    if (desdeFicha && p?.recorteId) grabadoCtrl.enfocar(p.recorteId);
  }

  legajo.append(fichas, hallazgo, cta);
  if (!papel.hidden) slotVisual.append(papel);
  slotDerecha.append(legajo);
  pintar(false);
}
