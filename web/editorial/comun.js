import "/web/vendor/katex/katex.min.js";
import { explorar, vincularParametro } from "./graficas.js";

const CURRENCY_INNER_RE = /^\d+(?:[.,]\d+)?(?:\s+\p{L}|[.,;:]\s)/u;
const DOLLAR_PAIR_RE = /\$([^$\n]+?)\$/g;

// Separa segmentos matemáticos $...$ sin confundir precios ($15, $100, $90;).
function separarMatematica(contenido) {
  const str = String(contenido ?? "");
  if (!str.includes("$")) return [{ tipo: "texto", valor: str }];
  const partes = [];
  DOLLAR_PAIR_RE.lastIndex = 0;
  let ultimo = 0;
  let m;
  while ((m = DOLLAR_PAIR_RE.exec(str)) !== null) {
    if (CURRENCY_INNER_RE.test(m[1])) {
      DOLLAR_PAIR_RE.lastIndex = m.index + 1;
      continue;
    }
    if (m.index > ultimo) partes.push({ tipo: "texto", valor: str.slice(ultimo, m.index) });
    partes.push({ tipo: "latex", valor: m[1] });
    ultimo = m.index + m[0].length;
  }
  if (ultimo < str.length) partes.push({ tipo: "texto", valor: str.slice(ultimo) });
  return partes;
}

// Mismo marcado plano que el compilador. Los delimitadores dentro de una
// fórmula no abren marcas. Conservar offsets permite rodear fórmulas completas.
function* segmentosEditoriales(contenido) {
  const str = String(contenido ?? "");
  const base = separarMatematica(str)
    .map(p => p.tipo === "texto" ? p.valor : "x".repeat(p.valor.length + 2)).join("");
  const marcas = /\[\[(t|v|r(?:#[a-z][a-z0-9-]*)?):([^\[\]*\n]+)\]\]|\[\[([abhk])\|([^\]\n]+)\]\]|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*/gd;
  let pos = 0;
  for (const m of base.matchAll(marcas)) {
    if (m.index > pos) yield { valor: str.slice(pos, m.index) };
    const rango = m.indices[2] || m.indices[4] || m.indices[5] || m.indices[6];
    const tag = m[1] === "v" || m[3] ? "span" : m[1] === "t" ? "dfn" : m[1] ? "mark" : m[5] ? "strong" : "em";
    yield { tag, parametro: m[3], valor: str.slice(...rango) };
    pos = m.index + m[0].length;
  }
  if (pos < str.length) yield { valor: str.slice(pos) };
}

export function textoPlano(contenido) {
  return Array.from(segmentosEditoriales(contenido), s => s.valor).join("");
}

export function texto(tag, contenido, clase) {
  const node = document.createElement(tag);
  if (clase) node.className = clase;
  for (const segmento of segmentosEditoriales(contenido)) {
    const destino = segmento.tag ? document.createElement(segmento.tag) : node;
    if (destino !== node) node.append(destino);
    if (segmento.tag === "mark") destino.className = "marca-regla";
    if (segmento.tag === "dfn") destino.className = "marca-termino";
    if (segmento.tag === "span" && !segmento.parametro) destino.className = "marca-variable";
    if (segmento.parametro) {
      destino.className = "param-chip";
      destino.tabIndex = 0;
      vincularParametro(destino, segmento.parametro);
      destino.append(segmento.valor, " ", texto("b", segmento.parametro));
      continue;
    }
    for (const parte of separarMatematica(segmento.valor)) {
      if (parte.tipo === "latex") {
        const formula = document.createElement("span");
        katex.render(parte.valor, formula, { trust: false, output: "htmlAndMathml" });
        destino.append(formula);
      } else destino.append(parte.valor);
    }
  }
  return node;
}

function esParrafoFormula(item) {
  const s = String(item ?? "").trim();
  if (!s.includes("$")) return false;
  if (/^\$[^$\n]+\$\.?$/.test(s)) return true;
  if (/^\[\[r(?:#[a-z][a-z0-9-]*)?:\$[^$\n]+\$\.?\]\]$/.test(s)) return true;
  if (s.length <= 160 && (/\\displaystyle/.test(s) || /\\begin\{cases\}/.test(s))) return true;
  return false;
}

export function parrafos(contenido, clase) {
  const items = Array.isArray(contenido) ? contenido : contenido ? [contenido] : [];
  return items.map(item => {
    const extra = !clase && esParrafoFormula(item) ? "encuadre-formula" : clase;
    return texto("p", item, extra);
  });
}

export function lista(spec) {
  const items = Array.isArray(spec?.items) ? spec.items : [];
  const node = document.createElement(spec?.numbered ? "ol" : "ul");
  node.className = "lista-paso";
  for (const item of items) node.append(texto("li", item));
  return node;
}

export function iconoEditorial(clase, trazo) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  const atributos = {
    class: clase, width: "16", height: "16", viewBox: "0 0 24 24",
    fill: "none", stroke: "currentColor", "stroke-width": "1.5", "aria-hidden": "true",
  };
  for (const [nombre, valor] of Object.entries(atributos)) svg.setAttribute(nombre, valor);
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", trazo);
  svg.append(path);
  return svg;
}

function grupoTabla(row, columnas) {
  if (!Array.isArray(row)) return row.group;
  if (columnas > 1 && typeof row[0] === "string" && row[0].startsWith("== ") &&
      row.slice(1).every(cell => !String(cell ?? "").trim())) return row[0].slice(3).trim();
  return null;
}

export function tabla(spec, fallbackLabel) {
  const marco = document.createElement("div");
  marco.className = "tabla-marco";
  marco.tabIndex = 0;
  marco.setAttribute("role", "region");
  marco.setAttribute("aria-label", spec.caption || fallbackLabel || "Tabla comparativa");
  const table = document.createElement("table");
  if (spec.caption) table.append(texto("caption", spec.caption));
  else if (fallbackLabel) table.setAttribute("aria-label", fallbackLabel);
  const columns = spec.columns || [];
  const rows = (spec.rows || []).map(row => ({ row, grupo: grupoTabla(row, columns.length) }));
  const datos = rows.filter(({ grupo }) => grupo == null);
  const ficha = columns.length === 2 && (spec.rowHeaders === true || (datos.length > 0 &&
    datos.every(({ row: [clave, valor] }) => typeof clave === "string" && clave.length <= 38 &&
      !/[\r\n]/.test(clave) && clave.trim() && String(valor ?? "").trim())));
  if (ficha) table.className = "tabla-ficha";
  const head = table.createTHead().insertRow();
  for (const label of columns) {
    const th = texto("th", label);
    th.scope = "col";
    head.append(th);
  }
  const body = table.createTBody();
  for (const { row, grupo } of rows) {
    const tr = body.insertRow();
    if (grupo != null) {
      tr.className = "grupo-tabla";
      const th = texto("th", grupo);
      th.scope = "colgroup";
      th.colSpan = columns.length;
      tr.append(th);
      continue;
    }
    for (const [i, cell] of row.entries()) {
      const encabezado = ficha && i === 0;
      const celda = texto(encabezado ? "th" : "td", cell);
      if (encabezado) celda.scope = "row";
      tr.append(celda);
    }
  }
  marco.append(table);
  return marco;
}

export function notaMargen(contenido) {
  const aside = texto("aside", contenido, "nota-margen");
  aside.setAttribute("role", "note");
  return aside;
}

export function ejemplo(spec) {
  if (!spec || (typeof spec !== "object" && typeof spec !== "string")) return document.createDocumentFragment();
  const bloque = document.createElement("div");
  bloque.className = "ejemplo-bloque";
  bloque.append(texto("span", /^caso\b/i.test(spec.title) ? "Caso" : "Ejemplo", "ejemplo-rol"));
  if (typeof spec === "string") {
    bloque.append(texto("p", spec, "ejemplo-texto"));
    return bloque;
  }
  if (spec.title) bloque.append(texto("p", spec.title, "ejemplo-titulo"));
  if (spec.prompt) bloque.append(...parrafos(spec.prompt, "ejemplo-enunciado"));
  const solucion = Array.isArray(spec.solution)
    ? spec.solution
    : spec.solution
      ? [spec.solution]
      : [];
  if (solucion.length) {
    if (spec.collapsible) {
      const details = document.createElement("details");
      details.className = "ejemplo-desarrollo";
      const summary = document.createElement("summary");
      const label = document.createElement("span");
      label.className = "ejemplo-toggle-texto";
      label.textContent = "Ver desarrollo";
      summary.append(label);
      details.addEventListener("toggle", () => {
        label.textContent = details.open ? "Ocultar desarrollo" : "Ver desarrollo";
      });
      const cuerpo = document.createElement("div");
      cuerpo.className = "ejemplo-cuerpo";
      cuerpo.append(...parrafos(solucion));
      details.append(summary, cuerpo);
      bloque.append(details);
    } else {
      const cuerpo = document.createElement("div");
      cuerpo.className = "ejemplo-cuerpo";
      cuerpo.append(...parrafos(solucion));
      bloque.append(cuerpo);
    }
  }
  return bloque;
}

export function titulo(numero, nombre) {
  const heading = texto("h2", nombre);
  if (Number.isInteger(numero)) {
    heading.classList.add("tiene-marcador");
    heading.prepend(texto("span", String(numero), "numero"));
  }
  return heading;
}

export function apertura(datos, aplazar) {
  // La apertura es opcional. Solo se aceptan fotos y créditos completos del catálogo local.
  const { src, alt, caption, credit } = datos || {};
  if (!/^\/recursos\/[a-z0-9_/-]+\.(webp|png|jpe?g)$/i.test(src) || !alt || !caption || !credit)
    return document.createDocumentFragment();
  const foto = document.createElement("figure");
  foto.className = "apertura";
  const img = document.createElement("img");
  img.alt = alt;
  if (Number.isFinite(datos.focusY)) img.style.setProperty("--encuadre", datos.focusY + "%");
  const cargar = () => {
    img.src = src;
    const pie = texto("figcaption", caption);
    pie.append(texto("small", credit));
    foto.append(pie);
  };
  foto.append(img);
  if (aplazar) aplazar(foto, cargar);
  else {
    img.fetchPriority = "high";
    cargar();
  }
  return foto;
}

export function figura(teoria, pie, specOverride, compact = false) {
  const ns = "http://www.w3.org/2000/svg";
  const figure = document.createElement("figure");
  const spec = specOverride || teoria.graph;
  const alt = teoria.diagramAlt || pie || spec?.caption;
  const grafica = explorar(spec, alt, { compact, tabla });
  if (grafica) {
    figure.append(grafica);
    if (pie) figure.append(texto("figcaption", pie));
    return figure;
  }
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("class", "ilustracion");
  svg.setAttribute("viewBox", teoria.viewBox);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", alt);
  // El mismo grupo vectorial admite tinta de imprenta y la tipografía de la página.
  const use = document.createElementNS(ns, "use");
  use.setAttribute("href", teoria.diagram + "#figura");
  svg.append(use);
  figure.append(svg);
  if (pie) figure.append(texto("figcaption", pie));
  return figure;
}

const geometria = {
  rect: ["x", "y", "width", "height", "rx", "ry"],
  line: ["x1", "y1", "x2", "y2"],
  circle: ["cx", "cy", "r"],
  path: ["d"],
};

// No se copian atributos del catálogo. Solo se admiten coordenadas y comandos de trazado.
export function resaltar(svg, formas) {
  svg.replaceChildren();
  for (const forma of formas) {
    if (!Object.hasOwn(geometria, forma.kind)) continue;
    const nodo = document.createElementNS(svg.namespaceURI, forma.kind);
    for (const clave of geometria[forma.kind]) {
      const valor = forma[clave];
      if (clave === "d" ? typeof valor === "string" && /^[Mm][MmLlHhVvCcSsQqTtAaZz0-9., +\s-]+$/.test(valor)
        : Number.isFinite(valor)) nodo.setAttribute(clave, valor);
    }
    svg.append(nodo);
  }
}

export function diagramaEtapas(theory) {
  const { stages, viewBox, diagramAlt } = theory;
  const bloque = figura(theory);
  const dibujo = bloque.querySelector("svg");
  const marco = document.createElement("div");
  marco.className = "diagrama-maestro";
  const capa = document.createElementNS(dibujo.namespaceURI, "svg");
  capa.setAttribute("class", "overlay-etapas");
  capa.setAttribute("aria-hidden", "true");
  capa.setAttribute("viewBox", viewBox);
  marco.append(dibujo, capa);
  const barra = texto("div", "", "control-etapas");
  barra.setAttribute("role", "group");
  barra.setAttribute("aria-label", "Etapas del diagrama");
  const pie = document.createElement("figcaption");
  pie.setAttribute("role", "status");
  const boton = (label, accion) => {
    const b = texto("button", label);
    b.type = "button";
    b.onclick = accion;
    return b;
  };
  let actual = 0;
  const opciones = stages.map(({ label, marker }, i) => {
    const b = boton(String.fromCodePoint(0x2460 + i), () => mostrar(i));
    b.setAttribute("aria-label", "Etapa " + marker + " · " + label);
    b.dataset.marker = marker;
    return b;
  });
  opciones.push(boton("Ver todo", () => mostrar(stages.length)));
  const previo = boton("Anterior", () => mostrar(actual - 1));
  const siguiente = boton("Siguiente", () => mostrar(actual + 1));
  const pasos = texto("div", "", "selector-etapas");
  pasos.append(...opciones);
  barra.append(previo, pasos, siguiente);
  bloque.append(marco, barra, pie);
  function mostrar(i) {
    if (!opciones[i]) return;
    actual = i;
    opciones.forEach(b => b.removeAttribute("aria-current"));
    opciones[i].setAttribute("aria-current", "step");
    previo.setAttribute("aria-disabled", String(i === 0));
    siguiente.setAttribute("aria-disabled", String(i === stages.length));
    resaltar(capa, stages[i]?.highlight || []);
    pie.replaceChildren(texto("span", stages[i] ? "**" + stages[i].label + ".** " + stages[i].caption : diagramAlt));
  }
  barra.onkeydown = e => {
    const i = { ArrowLeft: actual - 1, ArrowRight: actual + 1, Home: 0, End: stages.length }[e.key];
    if (i === undefined) return;
    e.preventDefault();
    mostrar(i);
    opciones[actual].focus();
  };
  mostrar(0);
  return bloque;
}
