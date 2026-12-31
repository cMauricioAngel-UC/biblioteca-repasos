"use strict";

let mounted = false,
  opening,
  sceneAPI;
const originalID = "grafo-base-dijkstra";
const imageID = "fb17332c89a04dcb9962b1488fe61bbc63821f41";
let motorCompartido;
let controlPizarra;
let expansionPizarra;
const expandir = document.createElement("button");
expandir.id = "expand-board";
expandir.type = "button";
expandir.textContent = "Expandir pizarra";
expandir.addEventListener("click", async () => {
  await boardMode(true);
  expansionPizarra?.abrir();
});
document.querySelector(".graph-head").append(expandir);
function readScene() {
  return context.payload[boardKey] || { elements: [], files: {} };
}
function initialScene(lib) {
  const old = readScene();
  if (!diagramMode)
    return {
      elements: old.elements,
      files: old.files,
      appState: {
        currentItemStrokeColor: "#1E3A5F",
        ...old.appState,
      },
      scrollToContent: true,
    };
  const svg = graphMarkup(false).replace(
    'viewBox="0 0 520 240"',
    'width="520" height="240" viewBox="0 0 520 240"',
  );
  const dataURL =
    "data:image/svg+xml;base64," +
    btoa(
      Array.from(new TextEncoder().encode(svg), (b) =>
        String.fromCharCode(b),
      ).join(""),
    );
  const base = {
    id: originalID,
    type: "image",
    x: 0,
    y: 0,
    width: 430,
    height: 198,
    angle: 0,
    strokeColor: "transparent",
    backgroundColor: "transparent",
    fillStyle: "solid",
    strokeWidth: 1,
    strokeStyle: "solid",
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: 1,
    version: 1,
    versionNonce: 1,
    isDeleted: false,
    boundElements: null,
    updated: 1,
    link: null,
    locked: true,
    fileId: imageID,
    status: "saved",
    scale: [1, 1],
  };
  return {
    elements: lib.restoreElements([base, ...(old.elements || [])], null),
    appState: {
      currentItemStrokeColor: "#1E3A5F",
      currentItemStrokeWidth: 2,
      ...old.appState,
    },
    files: {
      ...(old.files || {}),
      [imageID]: {
        id: imageID,
        mimeType: "image/svg+xml",
        dataURL,
        created: 1,
      },
    },
    scrollToContent: true,
  };
}
function persistBoard() { controlPizarra?.guardar(); }
async function mountBoard() {
  motorCompartido ??= await import("/web/compartido/pizarra.js");
  const lib = await motorCompartido.cargarBiblioteca();
  let initial = initialScene(lib);
  // Una plantilla solo inicializa un taller nuevo, incluso un borrador vacío es intencional.
  if (!readonly && !diagramMode && !context.payload[boardKey] && example.practiceBoard) {
    const template = example.practiceBoard;
    const src = typeof template === "string" ? template : template.src;
    if (!/^\/pizarras\/[^?#\\]+\.excalidraw$/.test(src)) throw Error("Plantilla inválida");
    const response = await fetch(src);
    if (!response.ok) throw Error("Plantilla no disponible");
    const scene = await response.json();
    initial = { ...scene, appState: { ...initial.appState, ...scene.appState } };
  }
  controlPizarra = await motorCompartido.montarPizarra(el("board"), {
    nombre: example.title || "Pizarra de práctica",
    escena: initial,
    encuadrarAlAbrir: Boolean(example.practiceBoard),
    modo: readonly ? "explore" : "editable",
    filtrarEscena: ({ elements, files, appState }) => {
      const copia = { ...files };
      delete copia[imageID];
      return { elements: elements.filter((e) => e.id !== originalID), files: copia, appState };
    },
    onChange: (escena) => {
      context.payload[boardKey] = escena;
      parent.tallerEditar(window, { [boardKey]: escena });
    },
  });
  sceneAPI = controlPizarra.api;
  expansionPizarra = motorCompartido.conectarExpansion(el("board"), controlPizarra, expandir,
    example.title || "Pizarra de práctica", (open) => parent.tallerExpansion?.(window, open));
  mounted = true;
}
async function boardMode(drawing) {
  el("diagram").hidden = drawing;
  el("board").hidden = !drawing;
  el("explore").setAttribute("aria-pressed", String(!drawing));
  el("draw").setAttribute("aria-pressed", String(drawing));
  graphInfo();
  if (!drawing) {
    persistBoard();
    return;
  }
  if (mounted) {
    controlPizarra?.refrescar();
    return;
  }
  if (!opening) {
    el("board").innerHTML =
      '<p class="board-load" role="status">Abriendo Excalidraw…</p>';
    opening = mountBoard().catch(() => {
      opening = null;
      const p = document.createElement("p");
      p.className = "board-load";
      p.textContent = "No se pudo abrir la pizarra. ";
      p.append(btn("Reintentar", "secondary", () => boardMode(true)));
      el("board").replaceChildren(p);
    });
  }
  await opening;
}
el("explore").onclick = () => boardMode(false);
el("draw").onclick = () => boardMode(true);
if (!readonly && location.hash === "#pizarra") {
  void boardMode(true);
} else if (!diagramMode) {
  void boardMode(true);
}
window.addEventListener("pagehide", () => {
  persistBoard();
  document.querySelector("dialog.pizarra-compartida-dialogo[open]")?.close();
  parent.tallerExpansion?.(window, false);
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) persistBoard();
});

function refreshDrawing() { controlPizarra?.refrescar(); }
