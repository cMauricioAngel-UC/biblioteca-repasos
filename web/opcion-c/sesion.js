"use strict";

const sessionNode = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
};
function sessionButton(text) {
  const button = sessionNode("button", text, "sesion-control");
  button.type = "button";
  return button;
}

function sessionResource(src, kind) {
  let url;
  try {
    url = new URL(src, location.origin);
  } catch {
    return null;
  }
  if (url.origin !== location.origin || url.username || url.password) return null;
  if (baseDemo && !url.pathname.startsWith(baseDemo)) return null;
  const path = baseDemo ? url.pathname.slice(baseDemo.length - 1) : url.pathname;
  if (kind === "board") return /^\/pizarras\/.+\.excalidraw$/.test(path) ? url : null;
  if (/^\/recursos\/.+\.(svg|png|jpe?g|webp)$/i.test(path)) return url;
  if (kind === "embed" && (/^\/(recursos|libros)\/.+\.pdf$/i.test(path)
    || ["/", "/web/index.html", "/web/opcion-c/index.html"].includes(path))) return url;
  return null;
}

function studyBoards(course, topic) {
  const boards = new Map();
  for (const owner of [course, topic]) {
    if (!Array.isArray(owner.boards)) continue;
    for (const board of owner.boards) {
      if (board?.id && board.title && sessionResource(board.src, "board")) boards.set(board.id, board);
    }
  }
  return boards;
}

function studyBlockError() {
  return sessionNode("p", "El recurso de este bloque no está disponible.", "sesion-estado");
}

function renderCheckpointActions(box, topic, checkpointId, checkpointStates, practiceUrl) {
  const current = checkpointStates[checkpointId] || "";
  let pending = false;
  const actions = sessionNode("div", "", "sesion-checkpoint-acciones");
  actions.setAttribute("role", "group");
  actions.setAttribute("aria-label", "Tu respuesta al control");
  const feedback = sessionNode("p", "", "sesion-checkpoint-feedback");
  feedback.setAttribute("role", "status");
  if (practiceUrl && current) {
    feedback.textContent = current === "remembered" ? "Recordaste este paso." : "Elegiste pasar a práctica.";
  }
  const buttons = [
    ["remembered", "Lo recordé"],
    ["review", practiceUrl ? "Pasar a práctica" : "Repasar"],
  ].map(([value, label]) => {
    const button = sessionButton(label);
    button.setAttribute("aria-pressed", String(current === value));
    button.addEventListener("click", async () => {
      if (pending) return;
      pending = true;
      buttons.forEach((item) => item.setAttribute("aria-disabled", "true"));
      feedback.textContent = "Guardando…";
      try {
        const response = await solicitarDatos("/api/progreso", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event: "checkpoint",
            topicId: topic.id,
            checkpointId,
            value,
          }),
          keepalive: true,
        });
        if (!response.ok) throw new Error("No se pudo guardar el control.");
        await response.arrayBuffer();
        checkpointStates[checkpointId] = value;
        buttons.forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
        if (value === "review" && practiceUrl && box.isConnected) location.assign(practiceUrl);
        feedback.textContent = value === "remembered" ? "Avance guardado." : "Marcado para repasar.";
      } catch {
        feedback.textContent = "No se guardó. Vuelve a intentarlo.";
      } finally {
        pending = false;
        buttons.forEach((item) => item.removeAttribute("aria-disabled"));
      }
    });
    actions.append(button);
    return button;
  });
  box.append(actions, feedback);
}

function renderSession(panel, blocks, boards, topic, practiceHref, checkpointStates = {}) {
  const reading = sessionNode("div", "", "sesion");
  const shown = new Set();
  const render = {
    text(box, block) {
      for (const paragraph of block.paragraphs || []) box.append(sessionNode("p", paragraph));
      if (block.list?.length) {
        const list = sessionNode("ul");
        for (const item of block.list) list.append(sessionNode("li", item));
        box.append(list);
      }
      if (block.code) {
        const pre = sessionNode("pre");
        pre.append(sessionNode("code", block.code));
        box.append(pre);
      }
    },
    callout(box, block) {
      box.append(sessionNode("p", block.body));
    },
    image(box, block) {
      box.append(renderSessionMedia(block));
    },
    table(box, block) {
      const table = sessionNode("table");
      if (block.caption) table.append(sessionNode("caption", block.caption));
      const header = table.createTHead().insertRow();
      for (const label of block.columns || []) {
        const cell = sessionNode("th", label);
        cell.scope = "col";
        header.append(cell);
      }
      const body = table.createTBody();
      for (const values of block.rows || []) {
        const row = body.insertRow();
        for (const value of values) row.append(sessionNode("td", String(value)));
      }
      box.append(table);
    },
    embed(box, block) {
      box.append(renderSessionMedia(block));
    },
    board(box, block) {
      const board = boards.get(block.boardId);
      if (!board) box.append(studyBlockError());
      else if (!shown.has(board.id)) {
        shown.add(board.id);
        renderSessionBoard(box, board, topic);
      } else {
        box.remove();
      }
    },
    checkpoint(box, block, checkpointId) {
      if (block.question) box.append(sessionNode("p", block.question));
      if (block.answer) {
        const details = sessionNode("details");
        details.append(sessionNode("summary", "Ver respuesta"), sessionNode("p", block.answer));
        box.append(details);
      }
      renderCheckpointActions(box, topic, checkpointId, checkpointStates);
      const link = sessionNode("a", "Ir a práctica", "cta sesion-practica");
      link.href = practiceHref(block.activity);
      box.append(link);
    },
  };
  for (const [index, block] of blocks.entries()) {
    if (!block || !Object.hasOwn(render, block.type)) continue;
    const box = sessionNode("div", "", "sesion-bloque sesion-" + block.type);
    if (typeof block.id === "string" && /^[a-z0-9][a-z0-9-]*$/.test(block.id)) {
      box.id = "sesion-" + block.id;
      box.tabIndex = -1;
    }
    if (block.title && block.type !== "board") box.append(sessionNode("h2", block.title));
    reading.append(box);
    const checkpointId = block.type === "checkpoint"
      ? typeof block.id === "string" && /^[a-z0-9][a-z0-9-]*$/.test(block.id)
        ? block.id
        : "@" + index
      : null;
    render[block.type](box, block, checkpointId);
  }
  panel.append(reading);
}

function renderSessionMedia(block) {
  const url = sessionResource(block.src, block.type);
  if (!url) return studyBlockError();
  const image = /\.(svg|png|jpe?g|webp)$/i.test(url.pathname);
  const name = block.title || block.alt || "Recurso de la sesión";
  const media = () => {
    const node = sessionNode(image ? "img" : "iframe");
    node.src = url.href;
    if (image) node.alt = block.alt || "";
    else node.title = name;
    return node;
  };
  const figure = sessionNode("figure", "", "sesion-medio");
  const preview = media();
  preview.loading = "lazy";
  figure.append(preview);
  if (block.caption) figure.append(sessionNode("figcaption", block.caption));
  const expand = sessionButton(image ? "Ampliar imagen" : "Expandir recurso");
  expand.setAttribute("aria-haspopup", "dialog");
  const original = sessionNode("a", "Abrir archivo", "sesion-enlace");
  original.href = url.href;
  original.target = "_blank";
  original.rel = "noopener";
  const actions = sessionNode("div", "", "sesion-acciones");
  actions.append(expand, original);
  figure.append(actions);
  expand.addEventListener("click", () => {
    const dialog = sessionNode("dialog", "", "sesion-media-dialogo");
    dialog.setAttribute("aria-label", name);
    const close = sessionButton("Cerrar recurso");
    const bar = sessionNode("div", "", "sesion-media-barra");
    bar.append(close, original.cloneNode(true));
    const content = media();
    dialog.append(bar);
    if (image) {
      const zoomIn = sessionButton("Acercar imagen");
      const zoomOut = sessionButton("Alejar imagen");
      zoomOut.disabled = true;
      const viewport = sessionNode("div", "", "sesion-imagen-ampliada");
      viewport.tabIndex = 0;
      viewport.setAttribute("role", "region");
      viewport.setAttribute("aria-label", "Imagen ampliada");
      let zoom = 100;
      const resize = (change) => {
        zoom = Math.min(300, Math.max(100, zoom + change));
        content.style.width = zoom + "%";
        zoomIn.disabled = zoom === 300;
        zoomOut.disabled = zoom === 100;
      };
      zoomIn.addEventListener("click", () => resize(50));
      zoomOut.addEventListener("click", () => resize(-50));
      bar.append(zoomIn, zoomOut);
      viewport.append(content);
      dialog.append(viewport);
    } else {
      dialog.append(content);
    }
    document.body.append(dialog);
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      dialog.remove();
      expand.focus({ preventScroll: true });
    }, { once: true });
    dialog.showModal();
    close.focus();
  });
  return figure;
}

function renderSessionBoard(box, board, topic) {
  const heading = sessionNode("h2", board.title);
  const state = sessionNode("span", "", "sesion-estado");
  state.setAttribute("role", "status");
  const expand = sessionButton("Expandir");
  const duplicate = sessionButton("Anotar copia");
  const retrySave = sessionButton("Reintentar guardado");
  retrySave.hidden = true;
  expand.disabled = duplicate.disabled = true;
  const actions = sessionNode("div", "", "sesion-acciones");
  actions.append(retrySave, state);
  const surface = sessionNode("div", "", "sesion-lienzo");
  surface.setAttribute("role", "group");
  surface.setAttribute("aria-label", "Lienzo de " + board.title);
  const toggle = sessionButton("Explorar lienzo");
  const nav = sessionNode("details", "", "sesion-marcos");
  const summary = sessionNode("summary", "Zonas");
  const zones = sessionNode("div", "", "sesion-zonas");
  nav.append(summary, zones);
  nav.hidden = true;
  const frame = sessionNode("div", "", "sesion-pizarra-zona");
  const bar = sessionNode("div", "", "sesion-capsula");
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Acciones de la biblioteca");
  bar.append(toggle, nav, expand);
  if (!baseDemo) bar.append(duplicate);
  frame.append(bar, surface);
  function label(button, text, path) {
    button.replaceChildren(sessionNode("span", text));
    button.title = text;
    button.setAttribute("aria-label", text);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const icon = document.createElementNS(svg.namespaceURI, "path");
    icon.setAttribute("d", path);
    svg.append(icon);
    button.prepend(svg);
  }
  label(expand, "Expandir", "M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5");
  function updateZones(elements) {
    const frames = elements.filter(el => el.type === "frame" && !el.isDeleted && el.name?.trim());
    const value = JSON.stringify(frames.map(el => [el.id, el.name]));
    if (nav.dataset.frames === value) return;
    nav.dataset.frames = value;
    nav.hidden = !frames.length;
    zones.replaceChildren();
    for (const el of frames) {
      const button = sessionButton(el.name.trim());
      button.onclick = () => {
        nav.open = false;
        controller.encuadrar(el.id);
        surface.focus({ preventScroll: true });
      };
      zones.append(button);
    }
  }
  let expanded = false;
  function interact(active) {
    surface.dataset.active = String(active);
    if (toggle.getAttribute("aria-pressed") === String(active)) return;
    toggle.setAttribute("aria-pressed", String(active));
    label(toggle, active ? "Volver a leer" : "Explorar lienzo", active
      ? "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"
      : "M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3");
    if (active) controller?.refrescar();
  }
  toggle.onclick = () => {
    const active = surface.dataset.active !== "true";
    interact(active);
    if (active) surface.focus({ preventScroll: true });
  };
  // Interceptar antes de los listeners React sin cancelar el desplazamiento por defecto.
  surface.addEventListener("wheel", event => {
    if (!expanded && surface.dataset.active !== "true") event.stopPropagation();
  }, {capture:true, passive:true});
  surface.addEventListener("focusin", () => interact(true));
  surface.addEventListener("click", () => interact(true));
  document.addEventListener("pointerdown", e => {
    if (!nav.contains(e.target)) nav.open = false;
    if (!expanded && !frame.contains(e.target)) interact(false);
  }, true);
  frame.addEventListener("focusout", e => {
    if (!expanded && e.relatedTarget && !frame.contains(e.relatedTarget)) interact(false);
  });
  frame.addEventListener("keydown", e => {
    if (nav.open && e.key === "Escape") {
      e.stopPropagation();
      e.preventDefault();
      nav.open = false;
      summary.focus();
    } else if (!viewingCopy && e.shiftKey && (e.code === "Digit1" || e.key === "!")) {
      e.preventDefault();
      e.stopPropagation();
      controller?.encuadrar();
    } else if (!expanded && e.key === "Escape" && surface.dataset.active === "true"
      && !surface.querySelector('[role="dialog"], textarea, .dropdown-menu')) {
      e.preventDefault();
      e.stopPropagation();
      toggle.focus({ preventScroll: true });
      interact(false);
    }
  }, true);
  box.append(heading);
  if (board.description) box.append(sessionNode("p", board.description, "sesion-mapa-descripcion"));
  box.append(actions, frame);
  const ready = sessionButton("Volver a intentar abrir la pizarra");
  ready.hidden = true;
  actions.append(ready);

  const params = new URLSearchParams({ tema: topic.id, pizarra: board.id });
  let engine, controller, base, personal, viewingCopy = false, pending, saving;
  const json = async (response) => {
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "El servidor no pudo completar la operación.");
    return data;
  };
  const write = (action, data) => {
    const body = JSON.stringify({ action, topicId: topic.id, boardId: board.id, ...data });
    return solicitarDatos("/api/pizarra", {
      method: "POST", headers: { "Content-Type": "application/json" }, body,
      keepalive: body.length < 16_000,
    }).then(json);
  };

  function save() {
    if (saving || !pending) return saving;
    saving = (async () => {
      try {
        retrySave.hidden = true;
        state.textContent = "Guardando…";
        while (pending) {
          const scene = pending;
          const { revision } = await write("save", { revision: personal.revision, scene });
          personal = { revision, scene };
          if (pending === scene) pending = null;
        }
        state.textContent = "Copia guardada en la biblioteca.";
        return true;
      } catch (error) {
        state.textContent = "Cambios pendientes. " + error.message;
        retrySave.hidden = false;
        return false;
      }
    })().finally(() => { saving = null; });
    return saving;
  }

  async function showScene(copy) {
    controller?.cerrar();
    controller = await engine.montarPizarra(surface, {
      escena: copy ? personal.scene : base,
      nombre: board.title,
      modo: copy ? "editable" : "explore",
      encuadrarAlAbrir: true,
      sesion: true,
      onChange(scene) {
        updateZones(scene.elements);
        pending = { type: "excalidraw", version: 2, source: location.origin, ...scene };
        save();
      },
    });
    viewingCopy = copy;
    surface.dataset.mode = copy ? "editable" : "explore";
    updateZones((copy ? personal.scene : base).elements);
    interact(expanded);
    surface.tabIndex = copy ? -1 : 0;
    if (copy) surface.removeAttribute("aria-description");
    else surface.setAttribute("aria-description", "Usa las flechas para mover el mapa.");
    label(duplicate, copy ? "Ver original" : personal.revision ? "Abrir mi pizarra" : "Anotar copia",
      copy ? "M2 12Q12-3 22 12 12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0" :
        "M4 16 16 4q2-2 4 0t0 4L8 20l-5 1zM14 6l4 4");
    state.textContent = copy ? "Copia personal editable." : "Solo lectura.";
  }

  async function init() {
    ready.hidden = true;
    state.textContent = "Cargando pizarra…";
    try {
      [engine, base, personal] = await Promise.all([
        import("/web/compartido/pizarra.js"),
        fetch(sessionResource(board.src, "board")).then(json),
        baseDemo ? {revision: 0} : solicitarDatos("/api/pizarra?" + params).then(json),
      ]);
      await showScene(board.mode === "editable" && personal.revision > 0);
      engine.conectarExpansion(frame, { refrescar: () => controller?.refrescar() }, expand, board.title, open => {
        expanded = open;
        toggle.hidden = expand.hidden = open;
        interact(open);
      });
      expand.disabled = duplicate.disabled = false;
    } catch (error) {
      state.textContent = "No se pudo abrir la pizarra. " + error.message;
      ready.hidden = false;
    }
  }

  ready.addEventListener("click", init);
  retrySave.addEventListener("click", save);
  duplicate.addEventListener("click", async () => {
    duplicate.disabled = expand.disabled = true;
    try {
      if (viewingCopy) {
        controller.guardar();
        if (await save() === false) return;
      } else if (!personal.revision) {
        personal = await write("duplicate", {});
      } else {
        personal = await solicitarDatos("/api/pizarra?" + params).then(json);
      }
      await showScene(!viewingCopy);
      if (viewingCopy) interact(true);
    } catch (error) {
      state.textContent = "No se pudo cambiar de pizarra. " + error.message;
    } finally {
      duplicate.disabled = expand.disabled = false;
      duplicate.focus({ preventScroll: true });
    }
  });

  surface.addEventListener("keydown", (event) => {
    if (event.target !== surface || viewingCopy) return;
    const delta = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[event.key];
    if (!delta) return;
    event.preventDefault();
    controller?.navegar(...delta);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) controller?.guardar();
  });
  window.addEventListener("beforeunload", (event) => {
    controller?.guardar();
    if (!pending) return;
    event.preventDefault();
    event.returnValue = true;
  });

  const observer = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    observer.disconnect();
    init();
  }, { rootMargin: "220px 0px" });
  observer.observe(frame);
}
