"use strict";

// El alcance del informe no sustituye al curso en el que se está practicando.
let allCourses = !new URLSearchParams(location.search).has("curso");
const reportAll = () => document.body.dataset.vista === "progreso" && allCourses;
const reportCourses = () => reportAll() ? catalog.collections : [collection];
const reportTopics = () => reportCourses().flatMap(course => course.topics);
const ownerOf = topic => catalog.collections.find(course => course.topics.includes(topic));
const reportTitle = topic => reportAll() ? courseName(ownerOf(topic)) + " · " + topic.title : topic.title;

function syncReportFilter() {
  const select = byId("collection-select");
  const show = document.body.dataset.vista === "progreso";
  const option = select.querySelector('option[value=""]');
  if (show && !option) select.prepend(new Option("Todos los cursos", ""));
  if (!show) option?.remove();
  select.value = reportAll() ? "" : collection.id;
}

function downloadProduct(name, content, type) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.download = name;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadBoard(board) {
  let scene;
  if (board.book) {
    const { cargarImagenes } = await import("/web/libros/adjuntos-pizarra.js");
    const { pizarra } = await request("/api/lectura?" + new URLSearchParams({ id: board.book }));
    scene = { type: "excalidraw", version: 2, source: "Biblioteca de repasos", appState: {},
      elements: pizarra.elements, files: await cargarImagenes(board.book, pizarra.files || {}) };
  } else {
    ({ scene } = await request("/api/pizarra?" + new URLSearchParams({ tema: board.owner, pizarra: board.id })));
  }
  if (!scene) throw new Error("No se encontró la escena.");
  downloadProduct(board.title + ".excalidraw", JSON.stringify(scene), "application/json");
}

function productRow(label, actions) {
  const row = document.createElement("li");
  const name = document.createElement("span");
  name.textContent = label;
  const group = document.createElement("div");
  group.className = "archive-actions";
  for (const item of actions) {
    if (item.href) {
      const link = document.createElement("a");
      link.className = "tool-link";
      link.href = item.href;
      link.textContent = item.text;
      link.setAttribute("aria-label", item.text + " · " + label);
      group.append(link);
    } else {
      const button = makeButton(item.text, "tool-link", async () => {
        button.disabled = true;
        try {
          await item.onClick();
          byId("archive-status").textContent = "";
        } catch {
          byId("archive-status").textContent = "No se pudo exportar. Vuelve a abrir Progreso e inténtalo otra vez.";
        } finally {
          button.disabled = false;
        }
      });
      button.setAttribute("aria-label", item.text + " · " + label);
      group.append(button);
    }
  }
  row.append(name, group);
  return row;
}

function boardOpenAction(board) {
  if (board.book) {
    return { text: "Abrir libro", href: "/web/libros/index.html?" + new URLSearchParams({ id: board.book }) };
  }
  if (board.owner?.startsWith("curso:")) {
    return { text: "Abrir mapa", href: "/?" + new URLSearchParams({ curso: board.owner.slice(6), vista: "mapa" }) };
  }
  if (board.owner?.startsWith("libro:")) {
    return { text: "Abrir libro", href: "/web/libros/index.html?" + new URLSearchParams({ id: board.owner.slice(6) }) };
  }
  if (board.course && board.owner) {
    return { text: "Abrir pizarra", href: "/?" + new URLSearchParams({ curso: board.course, tema: board.owner, estudio: 1 }) };
  }
  return null;
}

let archiveGeneration = 0;
async function renderArchive() {
  const turn = ++archiveGeneration;
  const saved = byId("archive-saved");
  const sheets = byId("archive-sheets");
  saved.replaceChildren();
  sheets.replaceChildren();
  byId("archive-status").textContent = "";
  for (const course of reportCourses()) {
    for (const topic of course.topics) {
      const state = stateFor(topic.id);
      if (state.attempts.at(-1)?.status === "solved")
        saved.append(productRow("Resuelto · " + reportTitle(topic), [
          { text: "Ver intentos", href: "/?" + new URLSearchParams({ curso: course.id, tema: topic.id, estudio: 1, seccion: "intentos" }) },
        ]));
      if (state.draft?.trim())
        saved.append(productRow("Borrador · " + reportTitle(topic), [
          { text: "Abrir práctica", href: "/?" + new URLSearchParams({ curso: course.id, tema: topic.id, estudio: 1, seccion: "practica" }) },
          { text: "Exportar texto", onClick: () => downloadProduct(topic.title + ".txt", state.draft, "text/plain;charset=utf-8") },
        ]));
    }
    for (const resource of course.resources || []) {
      if (resource.sheet) sheets.append(productRow(resource.title, [{ text: "Abrir A4", href: resource.src }]));
    }
  }
  byId("archive-catalog").hidden = !sheets.childElementCount;
  byId("archive-empty").hidden = true;
  try {
    const { boards } = await request("/api/archivo");
    if (turn !== archiveGeneration) return;
    for (const board of boards) {
      if (!reportAll() && board.course !== collection.id) continue;
      const actions = [];
      const openAction = boardOpenAction(board);
      if (openAction) actions.push(openAction);
      actions.push({ text: "Exportar Excalidraw", onClick: () => downloadBoard(board) });
      saved.append(productRow("Pizarra · " + board.title, actions));
    }
    byId("archive-empty").hidden = !!saved.childElementCount;
  } catch {
    if (turn === archiveGeneration) byId("archive-status").textContent = "No se pudieron consultar las pizarras guardadas.";
  }
}
