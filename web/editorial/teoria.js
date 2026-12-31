import { margen, ilustrarPaso } from "./atlas.js";
import { texto, titulo, parrafos, lista, tabla, ejemplo, figura, diagramaEtapas, apertura, iconoEditorial } from "./comun.js";

let printBound = false;
function bindPrintDetails() {
  if (printBound) return;
  printBound = true;
  let closedBeforePrint = [];
  window.addEventListener("beforeprint", () => {
    closedBeforePrint = [...document.querySelectorAll("details.ejemplo-desarrollo:not([open])")];
    for (const d of closedBeforePrint) d.open = true;
  });
  window.addEventListener("afterprint", () => {
    for (const d of closedBeforePrint) d.open = false;
    closedBeforePrint = [];
  });
}

// Síntesis editorial: extrae reglas clave marcadas sin duplicar .marca-regla ni selectores de prueba.
function insertarCuadroSintesis(panel) {
  const marcas = [...panel.querySelectorAll(".pista-prosa > p .marca-regla, .lista-paso > li .marca-regla")];
  if (marcas.length < 2) return;
  const vistos = new Set();
  const items = [];
  for (const m of marcas) {
    const clave = m.textContent.replace(/\s+/g, " ").trim().toLowerCase();
    if (!clave || vistos.has(clave)) continue;
    vistos.add(clave);
    const li = document.createElement("li");
    for (const child of m.childNodes) li.append(child.cloneNode(true));
    items.push(li);
  }
  if (items.length < 2) return;
  const cuadro = document.createElement("aside");
  cuadro.className = "cuadro-sintesis";
  cuadro.setAttribute("aria-label", "Fórmulas y reglas clave");
  cuadro.append(texto("h2", "Fórmulas y reglas clave", "cuadro-sintesis-titulo"));
  const ul = document.createElement("ul");
  ul.className = "cuadro-sintesis-lista";
  ul.append(...items);
  cuadro.append(ul);
  const primerPaso = panel.querySelector(".paso");
  if (primerPaso) primerPaso.before(cuadro);
  else panel.prepend(cuadro);
}

function mapaPosicion(course, topic) {
  if (!course?.topics?.length) return;
  const grupos = new Map();
  for (const tema of course.topics) {
    const unidad = tema.unit ?? null;
    if (!grupos.has(unidad)) grupos.set(unidad, []);
    grupos.get(unidad).push(tema);
  }
  if (grupos.size < 2) return;

  const unidades = Array.isArray(course.units)
    ? new Map(course.units.map(u => [u.number, u]))
    : course.units;
  const mapa = document.createElement("nav");
  mapa.className = "mapa-posicion";
  mapa.setAttribute("aria-label", "Ubicación en el curso");
  const lista = document.createElement("ol");
  lista.className = "mapa-posicion-lista";
  for (const [unidad, temas] of grupos) {
    const definicion = unidades instanceof Map ? unidades.get(unidad) : unidades?.[unidad];
    const nombre = (typeof definicion === "string" ? definicion : definicion?.shortTitle || definicion?.title)
      || temas.find(t => t.unitTitle)?.unitTitle;
    const item = document.createElement("li");
    const etiqueta = texto("span", unidad == null ? "General" : `U${unidad}`);
    etiqueta.title = nombre || (unidad == null ? "General" : `Unidad ${unidad}`);
    if (nombre) etiqueta.append(" · ", texto("span", nombre, "mapa-unidad-titulo"));
    item.append(etiqueta);
    if (unidad === (topic.unit ?? null)) {
      item.setAttribute("aria-current", "step");
      const indice = temas.findIndex(t => t === topic || (topic.id != null && t.id === topic.id));
      if (indice >= 0) item.append(texto("span", `Tema ${indice + 1}/${temas.length}`, "mapa-contador"));
    }
    lista.append(item);
  }
  mapa.append(lista);
  return mapa;
}

// Atlas editorial: lectura continua unificada con resaltado editorial permanente.
export function pliego(panel, topic, _checkpoints, practiceUrl, paso, labs, course) {
  bindPrintDetails();
  const { steps = [], errors, openingPhoto } = topic.theory;
  const mapa = mapaPosicion(course, topic);
  if (mapa) panel.append(mapa);
  panel.append(apertura(openingPhoto));

  const { theory } = topic;
  const conEtapas = theory.diagramPlacement === "header" && theory.diagram && theory.stages?.length;
  if (theory.diagramPlacement === "header" && theory.diagram && topic.id !== "alga-plano") {
    const marco = document.createElement("div");
    marco.className = "pista-ancha";
    marco.id = "figura-tema";
    marco.tabIndex = -1;
    marco.append(conEtapas ? diagramaEtapas(theory) : figura(theory, theory.caption));
    panel.append(marco);
  }

  for (const [i, step] of steps.entries()) {
    const section = document.createElement("section");
    section.id = "paso-" + (i + 1);
    section.className = "paso";

    const prosa = document.createElement("div");
    prosa.className = "pista-prosa";
    const marker = Number.isInteger(step.marker) ? step.marker : null;
    prosa.append(titulo(marker, step.title), ...parrafos(step.body));
    if (step.list) prosa.append(lista(step.list));
    if (step.example) prosa.append(ejemplo(step.example));
    if (conEtapas) {
      const enlace = texto("a", "Ver en diagrama ↑", "ver-etapa");
      enlace.href = "#figura-tema";
      enlace.onclick = () => panel.querySelector('[data-marker="' + marker + '"]')?.click();
      prosa.append(enlace);
    }
    section.append(prosa);

    section.append(margen(topic, step, i, labs));

    if (step.table) {
      const ancha = document.createElement("div");
      ancha.className = "pista-ancha";
      ancha.append(tabla(step.table, step.title));
      section.append(ancha);
    }

    if (step.graph || (step.caption && topic.id !== "mn-u1-funcional-vs-procesos")) {
      const fig = figura(topic.theory, step.caption || "", step.graph);
      if (step.wide === false) {
        prosa.append(fig);
      } else {
        const ancha = document.createElement("div");
        ancha.className = "pista-ancha";
        ancha.append(fig);
        section.append(ancha);
      }
    }

    ilustrarPaso(topic, i, section);
    panel.append(section);
  }

  insertarCuadroSintesis(panel);
  const cierre = document.createElement("footer");
  const hasErrors =
    (typeof errors === "string" && errors.trim().length > 0) ||
    (Array.isArray(errors) && errors.length > 0);
  if (hasErrors) {
    const bloque = document.createElement("div");
    bloque.className = "bloque-errores";
    const encabezado = texto("h2", "Errores frecuentes");
    encabezado.prepend(iconoEditorial("icono-errores", "M12 3 1.5 21h21ZM12 9v5.5M12 17v1.5"));
    bloque.append(encabezado);
    if (Array.isArray(errors)) {
      const ul = document.createElement("ul");
      ul.className = "lista-errores";
      for (const err of errors) ul.append(texto("li", err));
      bloque.append(ul);
    } else {
      bloque.append(texto("p", errors));
    }
    cierre.append(bloque);
  }
  const practica = texto("a", "Ir a práctica", "accion");
  practica.href = practiceUrl;
  cierre.append(practica);

  const refs = Array.isArray(theory.sourceRef) ? theory.sourceRef.filter(r => r && (r.etiqueta || r.sourceId || r.cita)) : [];
  if (refs.length) {
    const bloqueRefs = document.createElement("section");
    bloqueRefs.className = "referencias-tema";
    bloqueRefs.setAttribute("aria-label", "Referencias del tema");
    bloqueRefs.append(texto("h2", "Referencias del tema"));
    const ul = document.createElement("ul");
    ul.className = "lista-referencias";
    for (const ref of refs) {
      const partes = [ref.etiqueta || ref.sourceId, ref.rango].filter(Boolean).join(" · ");
      const linea = partes && ref.cita ? `${partes}: ${ref.cita}` : partes || ref.cita;
      ul.append(texto("li", linea));
    }
    bloqueRefs.append(ul);
    cierre.append(bloqueRefs);
  }
  panel.append(cierre);

  // Los enlaces guardados del visor por pasos siguen llevando al mismo apartado.
  if (paso > 0) requestAnimationFrame(() => panel.querySelectorAll(".paso")[paso]?.scrollIntoView());
}
