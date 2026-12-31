import { texto, titulo, figura, apertura } from "./comun.js";

const el = id => document.getElementById(id);

function tabla({ columns, rows }, nombre) {
  const marco = document.createElement("div");
  marco.className = "tabla-marco";
  const table = document.createElement("table");
  table.setAttribute("aria-label", nombre);
  const head = table.createTHead().insertRow();
  for (const label of columns) {
    const th = texto("th", label);
    th.scope = "col";
    head.append(th);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    for (const cell of row) tr.append(texto("td", cell));
  }
  marco.append(table);
  return marco;
}

openLibrary(courses => {
  const id = routeParams.get("id");
  const course = courses.find(c => c.resources.some(r => r.id === id && r.sheet));
  if (!course) {
    el("contenido").replaceChildren(texto("h1", "Hoja de consulta no disponible"));
    return;
  }
  const { sheet, scopeLabel } = course.resources.find(r => r.id === id);
  document.title = sheet.title + " · " + course.name;
  el("topics").setAttribute("aria-current", "page");
  el("practice").href = appUrl(course, "ejercicio");
  el("progress").href = appUrl(course, "progreso");
  el("curso").href = "/?curso=" + encodeURIComponent(course.id);
  el("curso").textContent = course.name;
  el("semana").textContent = scopeLabel;
  el("titulo").textContent = sheet.title;
  el("secciones").before(apertura(sheet.openingPhoto));
  if (id === "alga-a4-reverso") {
    const notas = texto("aside", "Mi comprobación", "notas-calculo");
    notas.setAttribute("aria-label", "Espacio para el desarrollo a mano");
    el("secciones").after(notas);
  }
  el("imprimir").onclick = async () => {
    await document.fonts.ready;
    window.print();
  };
  for (const [index, item] of sheet.sections.entries()) {
    const section = document.createElement("section");
    const heading = titulo(index + 1, item.title);
    const topic = course.topics.find(t => t.id === item.topicId);
    if (topic) {
      const link = document.createElement("a");
      link.href = "/?" + new URLSearchParams({ curso: course.id, tema: topic.id, estudio: "1" });
      link.append(...heading.childNodes);
      heading.append(link);
    }
    section.append(heading, texto("p", item.lead));
    if (item.caption && (topic?.theory?.diagram || topic?.theory?.graph))
      section.append(figura(topic.theory, item.caption, null, true));
    for (const bloque of item.blocks) {
      section.append(bloque.columns ? tabla(bloque, item.title) : texto("p", bloque));
    }
    el("secciones").append(section);
  }
});

// Las rutas del servidor local solo tienen sentido mientras la biblioteca está abierta.
const enlaces = new Map();
window.addEventListener("beforeprint", () => {
  for (const a of document.querySelectorAll("#contenido a[href]")) {
    enlaces.set(a, a.getAttribute("href"));
    a.removeAttribute("href");
  }
});
window.addEventListener("afterprint", () => {
  for (const [a, href] of enlaces) a.setAttribute("href", href);
  enlaces.clear();
});
