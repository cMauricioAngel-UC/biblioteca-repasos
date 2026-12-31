// Orquestador unificado "Del conjunto al detalle" para los 5 cursos activos.
// Cero ramas por topic.id: resuelve perfil de curso + escena declarativa (con respaldo automático).

import { resolverPerfilCurso } from "./escenas/perfiles.js";
import { obtenerEscena } from "./escenas/index.js";
import { crearGrabadoFocal } from "./pliego/grabado-focal.js";
import { montarEscenaMS } from "./pliego/motor-ms.js";
import { montarEscenaALGA } from "./pliego/motor-alga.js";
import { montarEscenaCPT2 } from "./pliego/motor-cpt2.js";
import { montarEscenaMN } from "./pliego/motor-mn.js";
import { montarEscenaGIA } from "./pliego/motor-gia.js";
import { iconoEditorial } from "./comun.js";

function hojaCargada(link) {
  if (!link?.sheet) return false;
  try { return link.sheet.cssRules.length > 0; } catch { return false; }
}

let cssPromesa = null;
function asegurarEstilos() {
  if (cssPromesa) return cssPromesa;
  const existente = document.querySelector('link[rel="stylesheet"][href*="/web/editorial/pliego.css"]');
  if (existente?.dataset.estado === "error") {
    cssPromesa = Promise.resolve(false);
    return cssPromesa;
  }
  if (hojaCargada(existente)) {
    cssPromesa = Promise.resolve(true);
    return cssPromesa;
  }
  // En Chromium, un <link rel="stylesheet"> abortado crea una CSSStyleSheet inaccesible.
  if (existente?.sheet) {
    cssPromesa = Promise.resolve(false);
    return cssPromesa;
  }
  const link = existente || document.createElement("link");
  if (!existente) {
    link.rel = "stylesheet";
    link.href = "/web/editorial/pliego.css?v=20261231";
    document.head.append(link);
  }
  cssPromesa = new Promise((resolve) => {
    link.addEventListener("load", () => resolve(hojaCargada(link)), { once: true });
    link.addEventListener("error", () => resolve(false), { once: true });
    setTimeout(() => resolve(hojaCargada(link)), 2000);
  });
  return cssPromesa;
}

function el(tag, clase, txt) {
  const n = document.createElement(tag);
  if (clase) n.className = clase;
  if (txt != null) n.textContent = txt;
  return n;
}

function tituloConCursiva(tituloEl, texto, conCursiva) {
  if (!conCursiva) {
    tituloEl.textContent = texto;
    return;
  }
  const partes = String(texto || "").trim().split(/\s+/);
  if (partes.length < 2) {
    tituloEl.textContent = texto;
    return;
  }
  const ultima = partes.pop();
  tituloEl.replaceChildren(partes.join(" ") + " ", el("em", "", ultima));
}

function aplicarResaltadoTiempos(panel, frases) {
  if (!Array.isArray(frases) || !frases.length) return;
  const primero = panel.querySelector(".pista-prosa > p");
  if (!primero) return;
  for (const nodo of [...primero.childNodes]) {
    if (nodo.nodeType !== Node.TEXT_NODE) continue;
    let partes = [nodo.data];
    for (const f of frases) {
      partes = partes.flatMap((seg) => {
        if (typeof seg !== "string" || !seg.includes(f)) return [seg];
        const split = seg.split(f);
        const out = [];
        split.forEach((s, i) => {
          if (i) out.push(el("strong", "dato-tiempo", f));
          if (s) out.push(s);
        });
        return out;
      });
    }
    if (partes.some((p) => typeof p !== "string")) nodo.replaceWith(...partes);
  }
}

function aplicarAnclaCaso(panel, ancla, accionesWrap) {
  if (!ancla?.textoBuscar || !ancla?.idDestino) return;
  const bloque = [...panel.querySelectorAll(".ejemplo-bloque")].find((b) =>
    b.querySelector(".ejemplo-titulo")?.textContent.includes(ancla.textoBuscar),
  );
  if (!bloque) return;
  bloque.id = ancla.idDestino;
  bloque.tabIndex = -1;
  bloque.classList.add("pliego-caso-destacado");

  // Separar párrafos marcados en negrita + dos puntos dentro del desarrollo plegable
  const cuerpo = bloque.querySelector(".ejemplo-cuerpo");
  const pUnico = cuerpo?.querySelector(":scope > p:only-child");
  if (pUnico) {
    let destino = pUnico;
    for (const parte of [...pUnico.childNodes]) {
      if (parte.matches?.("strong") && parte.textContent.trim().endsWith(":") && parte !== pUnico.firstChild) {
        destino = document.createElement("p");
        cuerpo.append(destino);
      }
      if (destino !== pUnico) destino.append(parte);
    }
  }

  const link = el("a", "pliego-ancla-caso", ancla.etiquetaEnlace || "Seguir el caso");
  link.href = "#" + ancla.idDestino;
  link.append(iconoEditorial("pliego-ancla-icono", "M12 5v14m-6-6 6 6 6-6"));
  accionesWrap.append(link);
}

function insertarArteEnPaso(panel, escena) {
  if (!escena?.arte?.src || !Number.isInteger(escena.paso)) return;
  const seccion = panel.querySelector(`#paso-${escena.paso}`);
  if (!seccion) return;
  const ctrl = crearGrabadoFocal(escena.arte, { priority: false });
  const wrap = el("div", "pliego-apoyo-paso");
  wrap.append(ctrl.element);
  const ejemplo = seccion.querySelector(".ejemplo-bloque");
  if (ejemplo) ejemplo.after(wrap);
  else seccion.append(wrap);
}

function montarRespaldoAutomatico(topic, slotVisual, slotControles, perfil) {
  const primerPaso = topic.theory?.steps?.[0];
  let detallado = false;
  const card = el("div", "pliego-matriz-panel");
  const titulo = el("p", "", primerPaso?.title || topic.title);
  titulo.style.fontWeight = "600";
  const texto = el("p", "", topic.goal || primerPaso?.title || "");
  const btn = el("button", "pliego-btn", detallado ? perfil.etiquetaVolver : perfil.etiquetaDetalle);
  btn.type = "button";
  btn.setAttribute("aria-pressed", "false");
  btn.onclick = () => {
    detallado = !detallado;
    btn.setAttribute("aria-pressed", String(detallado));
    btn.textContent = detallado ? perfil.etiquetaVolver : perfil.etiquetaDetalle;
    texto.textContent = detallado
      ? (Array.isArray(primerPaso?.body) ? primerPaso.body[0] : primerPaso?.body) || topic.goal || ""
      : topic.goal || primerPaso?.title || "";
  };
  card.append(titulo, texto);
  slotVisual.append(card);
  slotControles.append(btn);
}

function crearNavCierre(course, topic) {
  if (!course?.topics?.length) return null;
  const idx = course.topics.findIndex((t) => t.id === topic.id);
  if (idx < 0) return null;
  const prev = course.topics[idx - 1];
  const next = course.topics[idx + 1];
  if (!prev && !next) return null;

  const nav = el("nav", "pliego-cierre-nav");
  nav.setAttribute("aria-label", "Temas vecinos del curso");
  const hrefDe = (t) => `/?curso=${encodeURIComponent(course.id)}&tema=${encodeURIComponent(t.id)}&estudio=1`;

  if (prev) {
    const a = el("a", "pliego-cierre-link");
    a.href = hrefDe(prev);
    a.append(el("span", "", "← Tema anterior"), el("strong", "", prev.shortTitle || prev.title));
    nav.append(a);
  } else {
    nav.append(el("div"));
  }
  if (next) {
    const a = el("a", "pliego-cierre-link");
    a.href = hrefDe(next);
    a.append(el("span", "", "Siguiente tema →"), el("strong", "", next.shortTitle || next.title));
    nav.append(a);
  }
  return nav;
}

export async function montarPliego(panel, topic, course) {
  const ficha = panel?.closest(".ficha");
  if (!ficha) return false;

  const cssOk = await asegurarEstilos();
  if (!cssOk) return false;

  const perfil = resolverPerfilCurso(course);
  const escena = obtenerEscena(topic);
  ficha.dataset.pliegoPerfil = perfil.id;
  ficha.dataset.lecturaLineal = "false";

  const presentacion = ficha.querySelector(".presentacion");
  const h1 = presentacion?.querySelector("h1");
  const accion = presentacion?.querySelector(".accion");
  const pizarra = presentacion?.querySelector(".pizarra");
  if (!presentacion || !h1) return false;

  // Mostrar unidad en migas si está disponible
  const migasSpan = ficha.querySelector(".migas > span");
  if (migasSpan && topic.unit != null && !migasSpan.querySelector(".pliego-unidad-prefijo")) {
    migasSpan.prepend(el("span", "pliego-unidad-prefijo", `U${topic.unit} · `));
  }

  // Aplicar cursiva editorial a última palabra en los 5 perfiles (cada perfil define su propia voz visual)
  const tituloOriginal = h1.textContent.trim();
  tituloConCursiva(h1, tituloOriginal, true);

  // Reorganizar interior de .presentacion para ubicar la escena según perfil
  const interior = el("div", "presentacion-interior");
  const escenaWrap = el("div", "pliego-escena");
  const grid = el("div", `pliego-grid pliego-grid-${perfil.id}`);
  const conArte = Boolean(escena?.arte?.src || escena?.vistas?.[0]?.arte?.src || escena?.comparador);
  grid.dataset.conArte = String(conArte);

  const colEncabezado = el("div", "pliego-col-encabezado");
  const colVisual = el("div", "pliego-col-visual");
  const colControles = el("div", "pliego-col-controles");
  const colDerecha = el("div", "pliego-col-derecha");
  const colPie = el("div", "pliego-col-pie");

  const accionesTitulo = el("div", "pliego-acciones-titulo");
  if (accion) accionesTitulo.append(accion);
  if (pizarra) accionesTitulo.append(pizarra);

  // Fórmula KaTeX declarativa opcional bajo el título (MS y ALGA)
  const formulaEl = escena?.formulaLatex ? el("p", "pliego-formula") : null;
  if (formulaEl) {
    if (window.katex?.render) {
      window.katex.render(escena.formulaLatex, formulaEl, { throwOnError: false });
    } else {
      formulaEl.textContent = escena.formulaLatex;
    }
  }

  // Evitar duplicar la pregunta si ya está visible como goal
  const preguntaTexto = escena?.pregunta || "";
  const preguntaEl = preguntaTexto ? el("p", "pliego-pregunta", preguntaTexto) : null;
  const instrEl = escena?.instruccion ? el("p", "pliego-instruccion", escena.instruccion) : null;

  colEncabezado.append(h1);
  if (formulaEl) colEncabezado.append(formulaEl);
  if (perfil.id !== "manuscrito" && preguntaEl) colEncabezado.append(preguntaEl);
  if (perfil.id === "manuscrito" && preguntaEl) colDerecha.append(preguntaEl);
  if (instrEl && (perfil.id === "procesos" || perfil.id === "archivo")) colEncabezado.append(instrEl);
  colEncabezado.append(accionesTitulo);

  if (instrEl && (perfil.id === "plano" || perfil.id === "geometria")) colControles.append(instrEl);

  if (perfil.id === "manuscrito" || perfil.id === "archivo") {
    grid.append(colEncabezado, colVisual, colDerecha);
  } else {
    grid.append(colEncabezado, colVisual, colControles, colPie);
  }

  // Barra discreta entre la escena y la lectura continua: Lectura lineal | Imprimir
  const barraLectura = el("div", "pliego-barra-lectura");
  const infoPerfil = el("span", "pliego-barra-info", perfil.etiqueta);
  const grupoBarra = el("div", "pliego-barra-grupo");

  const btnLineal = el("button", "pliego-barra-btn", "Lectura lineal");
  btnLineal.type = "button";
  btnLineal.setAttribute("aria-pressed", "false");
  btnLineal.prepend(iconoEditorial("icono-lineal", "M4 6h16M4 12h16M4 18h10"));
  btnLineal.onclick = () => {
    const activo = ficha.dataset.lecturaLineal === "true";
    ficha.dataset.lecturaLineal = String(!activo);
    btnLineal.setAttribute("aria-pressed", String(!activo));
    btnLineal.lastChild.textContent = !activo ? "Vista interactiva" : "Lectura lineal";
    if (!activo) {
      interior.prepend(colEncabezado);
    } else {
      grid.prepend(colEncabezado);
    }
  };

  const btnImprimir = el("button", "pliego-barra-btn", "Imprimir");
  btnImprimir.type = "button";
  btnImprimir.prepend(iconoEditorial("icono-print", "M6 8V3h12v5M6 17H2V8h20v9h-4M6 14h12v7H6z"));
  btnImprimir.onclick = () => window.print();

  grupoBarra.append(btnLineal, btnImprimir);
  barraLectura.append(infoPerfil, grupoBarra);

  escenaWrap.append(grid);
  interior.append(escenaWrap);
  presentacion.replaceChildren(interior);
  presentacion.after(barraLectura);

  // Montar la familia interactiva correspondiente
  try {
    if (!escena) {
      montarRespaldoAutomatico(topic, colVisual, colControles, perfil);
    } else if (perfil.id === "plano") {
      montarEscenaMS(escena, colVisual, colControles, perfil, colPie);
      insertarArteEnPaso(panel, escena);
    } else if (perfil.id === "geometria") {
      montarEscenaALGA(escena, colVisual, colControles, perfil);
      insertarArteEnPaso(panel, escena);
    } else if (perfil.id === "manuscrito") {
      montarEscenaCPT2(escena, colVisual, colDerecha, perfil);
    } else if (perfil.id === "procesos") {
      montarEscenaMN(escena, colVisual, colControles, perfil);
      if (escena.resaltarTiempos) aplicarResaltadoTiempos(panel, escena.resaltarTiempos);
      if (escena.anclaCaso) aplicarAnclaCaso(panel, escena.anclaCaso, accionesTitulo);
    } else if (perfil.id === "archivo") {
      montarEscenaGIA(escena, colVisual, colDerecha, perfil);
    }
  } catch (err) {
    console.error("Error montando escena de pliego:", err);
    montarRespaldoAutomatico(topic, colVisual, colControles, perfil);
  }

  // Navegación entre temas vecinos al final del pliego de teoría
  const navCierre = crearNavCierre(course, topic);
  if (navCierre) {
    const footer = panel.querySelector("footer");
    if (footer) footer.append(navCierre);
    else panel.append(navCierre);
  }

  return true;
}
