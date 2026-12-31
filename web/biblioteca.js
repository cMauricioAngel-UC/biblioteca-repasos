"use strict";
const widgets = new Map();
const frameData = new WeakMap();
let visibleActivity = "";
let visibleTopic = "",
  loadNumber = 0;
const pendingKey = (id) => prefijoDemo + "biblioteca-taller-pendiente-v1:" + id;
function orderIcon(direction) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  const path = document.createElementNS(ns, "path");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "20");
  svg.setAttribute("height", "20");
  path.setAttribute("d", direction < 0 ? "M12 20V4m-7 7 7-7 7 7" : "M12 4v16m-7-7 7 7 7-7");
  path.setAttribute("fill", "none");
  path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "1.5");
  svg.append(path);
  return svg;
}

function makeButton(label, cls, action) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  b.className = cls;
  b.onclick = action;
  return b;
}
function workspaceLabel(widget, message) {
  widget.message = message;
  if (visibleTopic === widget.topicId) {
    byId("work-status").textContent = message;
    byId("retry-work").hidden =
      !widget.dirty || widget.conflict || message.startsWith("Guardando");
    byId("export-work").hidden =
      !widget.dirty || message.startsWith("Guardando");
  }
}
function saveLocal(widget) {
  try {
    localStorage.setItem(
      pendingKey(widget.topicId),
      JSON.stringify({ revision: widget.revision, payload: widget.payload }),
    );
    return true;
  } catch {
    return false;
  }
}
async function getWidget(topicId) {
  if (baseDemo) return {topicId, revision: 0, payload: {}, dirty: false};
  if (widgets.has(topicId)) return widgets.get(topicId);
  const result = await request(
    "/api/taller?tema=" + encodeURIComponent(topicId),
  );
  if (widgets.has(topicId)) return widgets.get(topicId);
  const widget = {
    topicId,
    revision: result.revision,
    payload: result.payload,
    dirty: false,
    queue: null,
    timer: 0,
    conflict: false,
    message: "",
  };
  widgets.set(topicId, widget);
  try {
    const pending = JSON.parse(
      localStorage.getItem(pendingKey(topicId)) || "null",
    );
    if (
      pending &&
      JSON.stringify(pending.payload) !== JSON.stringify(result.payload)
    ) {
      widget.payload = pending.payload;
      widget.dirty = true;
      widget.conflict = pending.revision !== widget.revision;
      if (widget.conflict)
        workspaceLabel(
          widget,
          "Hay otra versión guardada. Descarga tu desarrollo pendiente antes de recargar.",
        );
      else void saveWidget(widget).catch(() => {});
    } else if (pending) localStorage.removeItem(pendingKey(topicId));
  } catch {
    /* El taller funciona con SQLite cuando el navegador restringe el almacenamiento. */
  }
  return widget;
}
async function saveWidget(widget) {
  clearTimeout(widget.timer);
  if (widget.queue) {
    await widget.queue;
    return widget.dirty ? saveWidget(widget) : undefined;
  }
  if (!widget.dirty) return;
  if (widget.conflict) throw Error("Conflicto entre pestañas");
  const body = JSON.stringify({
    topicId: widget.topicId,
    revision: widget.revision,
    payload: widget.payload,
  });
  widget.dirty = false;
  widget.queue = (async () => {
    try {
      const r = await solicitarDatos("/api/taller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      if (r.status === 409) widget.conflict = true;
      if (!r.ok) throw Error("No se pudo guardar");
      widget.revision = (await r.json()).revision;
      if (widget.dirty) saveLocal(widget);
      else {
        try {
          localStorage.removeItem(pendingKey(widget.topicId));
        } catch {}
      }
      workspaceLabel(widget, "Taller guardado en la laptop");
    } catch (e) {
      widget.dirty = true;
      saveLocal(widget);
      workspaceLabel(
        widget,
        widget.conflict
          ? "Otra pestaña guardó cambios. Descarga tu copia pendiente."
          : "Guardado pendiente. Reintenta o descarga tu copia.",
      );
      throw e;
    } finally {
      widget.queue = null;
    }
  })();
  await widget.queue;
  if (widget.dirty) await saveWidget(widget);
}
function previousWork(payload) {
  const practice = payload?.practice;
  if (!practice?.theory && !practice?.values?.part0 && !practice?.values?.part1) return null;
  const details = document.createElement("details");
  details.className = "reference legacy-work";
  const summary = document.createElement("summary");
  summary.textContent = "Desarrollo guardado anterior";
  details.append(summary);
  for (const [label, value] of [
    ["Inciso a", practice.values?.part0], ["Inciso b", practice.values?.part1],
    ["Borrador anterior", practice.theory?.previousDraft], ["Pregunta", practice.theory?.question],
  ]) {
    if (!value) continue;
    const p = document.createElement("p");
    p.textContent = label + " · " + value;
    details.append(p);
  }
  return details.childElementCount > 1 ? details : null;
}
function tallerContexto(win) {
  const ctx = frameData.get(win);
  if (!ctx) throw Error("Taller cerrado");
  return {
    topic: structuredClone(ctx.topic),
    payload: structuredClone(ctx.widget.payload),
    readonly: ctx.readonly,
    activity:ctx.activity,
  };
}
function tallerEditar(win, patch) {
  const ctx = frameData.get(win);
  if (!ctx || ctx.readonly) return;
  const widget = ctx.widget;
  if (selected?.id === ctx.topic.id && reviewAttemptId !== null &&
      (patch.board || patch.floydBoard || (patch.practice && JSON.stringify(patch.practice.values) !== JSON.stringify(widget.payload.practice?.values || {})))) {
    resetAidReview();
  }
  discardPendingAttempt(ctx.topic.id);
  Object.assign(widget.payload, structuredClone(patch));
  widget.dirty = true;
  const local = saveLocal(widget);
  workspaceLabel(
    widget,
    local ? "Guardando taller…" : "Guardando taller en SQLite…",
  );
  clearTimeout(widget.timer);
  widget.timer = setTimeout(() => void saveWidget(widget).catch(() => {}), 240);
}
function tallerAltura(win, height) {
  const ctx = frameData.get(win);
  if (ctx && Number.isFinite(height))
    ctx.frame.style.height = Math.max(160, Math.ceil(height) + 2) + "px";
}
function tallerExpansion(win, open) {
  const ctx = frameData.get(win);
  if (!ctx || ctx.readonly) return;
  const { frame } = ctx;
  if (!open) {
    ctx.finishExpansion?.();
    ctx.finishExpansion = null;
    return;
  }
  if (ctx.finishExpansion) return;
  const panel = frame.parentElement;
  const previousHeight = panel.style.minHeight;
  panel.style.minHeight = frame.getBoundingClientRect().height + "px";
  const inert = [];
  for (let element = frame; element !== document.body; element = element.parentElement) {
    for (const sibling of element.parentElement.children) {
      if (sibling === element || sibling.inert) continue;
      sibling.inert = true;
      inert.push(sibling);
    }
  }
  document.documentElement.classList.add("pizarra-taller-modal");
  frame.classList.add("work-frame-expanded");
  if (typeof frame.showPopover === "function") {
    frame.popover = "manual";
    frame.showPopover();
  }
  ctx.finishExpansion = () => {
    if (frame.hasAttribute("popover")) {
      frame.hidePopover();
      frame.removeAttribute("popover");
    }
    frame.classList.remove("work-frame-expanded");
    document.documentElement.classList.remove("pizarra-taller-modal");
    panel.style.minHeight = previousHeight;
    for (const sibling of inert) sibling.inert = false;
  };
}
function tallerAyuda(win, label) {
  const context = frameData.get(win);
  if (context && !context.readonly && selected?.id === context.topic.id) void noteAid("hint",label);
}
function tallerConsultarLamina(win) {
  const ctx = frameData.get(win);
  if (ctx && !ctx.readonly && selected?.id === ctx.topic.id) void noteAid("sheet", ctx.topic.title);
}
function tallerMostrarAyuda(win) {
  const context = frameData.get(win);
  if (context && !context.readonly && selected?.id === context.topic.id)
    showPracticePanel("ayuda", true);
}
function tallerRecorridos(win) {
  const ctx = frameData.get(win);
  if (!ctx || ctx.readonly || !ctx.topic.automaton) return;
  showPracticePanel("registro");
  byId("trace-fields").querySelector("select")?.focus();
  byId("trace-fields").scrollIntoView({ block: "center" });
}
function mountWidget(box, topic, widget, readonly, activity) {
  const frame = document.createElement("iframe");
  frame.className = "work-frame";
  frame.loading = "lazy";
  frame.title =
    (readonly ? "Intento guardado · " : "Práctica · ") + topic.title;
  box.replaceChildren(frame);
  frameData.set(frame.contentWindow, { topic, widget, frame, readonly, activity });
  const board = !readonly && new URLSearchParams(location.search).get("pizarra") === topic.id;
  frame.src = "/web/taller/index.html?v=20261228" + (board ? "#pizarra" : "");
}
function flushVisible() {
  const f = byId("work-panel").querySelector("iframe");
  if (f?.contentWindow?.persistBoard) f.contentWindow.persistBoard();
}
async function flushAllWork() {
  flushVisible();
  await Promise.all([...widgets.values()].map(saveWidget));
}
async function presentWorkshop(force = false) {
  if (baseDemo) return;
  if (!selected || document.body.dataset.vista !== "practica") return;
  const topic = selected;
  const requested = isEmbeddedSplit(topic) ? location.hash.split("/")[3] || "" : "";
  if (visibleTopic === topic.id && visibleActivity === requested && !force) return;
  const firstOpening = !visibleTopic;
  visibleActivity = requested;
  flushVisible();
  const ticket = ++loadNumber;
  visibleTopic = topic.id;
  const box = byId("work-panel");
  box.textContent = "Abriendo práctica…";
  byId("work-status").textContent = "";
  try {
    const widget = await getWidget(topic.id);
    if (ticket !== loadNumber || selected?.id !== topic.id) return;
    const paths = isEmbeddedSplit(topic);
    const activity = requested || (widget.payload.practice?.step === 3 ? "floyd" : "dijkstra");
    byId("topic-title").textContent = paths ? (activity === "floyd" ? "Floyd" : "Dijkstra") : topic.title;
    byId("topic-points").textContent = paths
      ? (activity === "floyd" ? "Inciso b · 2 puntos" : "Inciso a · 2 puntos")
      : topic.personal
        ? "Ejercicio propio"
        : topic.points != null
          ? topic.points + " puntos de práctica"
          : "";
    const previous = previousWork(widget.payload);
    byId("legacy-container").replaceChildren();
    if (previous) {
      previous.id = "legacy-work";
      byId("legacy-container").append(previous);
    }
    mountWidget(box, topic, widget, false, activity);
    workspaceLabel(widget, widget.message);
    if (document.body.dataset.vista === "practica") {
      const opening = firstOpening && !activeBatchId(topic.id);
      entrar(byId("topic-title"), { opacity: .55, transform: "translateX(-8px)" }, opening ? 240 : 160);
    }
  } catch {
    if (ticket === loadNumber)
      box.replaceChildren(
        makeButton("Volver a cargar la práctica", "small-button", () =>
          presentWorkshop(true),
        ),
      );
  }
}
async function openSavedWorkspace(topic, attempt) {
  const dialog = byId("saved-work-dialog");
  const box = byId("saved-work");
  byId("saved-title").textContent = topic.title + " · Intento registrado";
  box.textContent = "Abriendo intento…";
  dialog.showModal();
  try {
    const data = await request(
      "/api/taller?tema=" +
        encodeURIComponent(topic.id) +
        "&intento=" +
        attempt.id,
    );
    if (!dialog.open) return;
    if (!isEmbeddedSplit(topic)) {
      mountWidget(box,topic,{payload:data.payload},true);
      const previous = previousWork(data.payload);
      if (previous) box.prepend(previous);
      return;
    }
    const tabs = document.createElement("div"), panel = document.createElement("div");
    box.replaceChildren(tabs,panel);
    const display = activity => {
      for (const button of tabs.children) button.setAttribute("aria-pressed",String(button.value === activity));
      mountWidget(panel,topic,{payload:data.payload},true,activity);
    };
    for (const [key,label] of [["dijkstra","Dijkstra"],["floyd","Floyd"]]) {
      const button = makeButton(label,"small-button",() => display(key));
      button.value = key;
      tabs.append(button);
    }
    display(data.payload.practice?.step === 3 ? "floyd" : "dijkstra");
  } catch {
    box.textContent = "No se pudo leer el intento.";
  }
}
window.addEventListener("pagehide", () => {
  flushVisible();
  for (const w of widgets.values()) if (w.dirty) saveLocal(w);
});

function topicHash(course, topic) {
  return (
    "#bloque/" +
    encodeURIComponent(course.id) +
    "/" +
    encodeURIComponent(topic.id)
  );
}
let previewID = "";
function renderCards() {
  if (!collection) return;
  const box = byId("theme-shelf");
  box.replaceChildren();
  let topic = collection.topics.find(
    (t) => t.id === previewID && !topicRows.get(t.id)?.item.hidden,
  );
  const shown = collection.topics.filter(
    (t) => !topicRows.get(t.id)?.item.hidden,
  );
  topic ??= shown.find((t) => t.id === selected?.id) ?? shown[0];
  previewID = topic?.id || "";
  for (const t of shown) {
    const b = makeButton("", "shelf-item", () => {
      if (previewID === t.id) return;
      const direction = shown.indexOf(t) > shown.indexOf(topic) ? 1 : -1;
      previewID = t.id;
      renderCards();
      entrar(byId("shelf-title").parentElement, { opacity: .55, transform: `translateX(${direction * 10}px)` }, 200);
      [...box.children]
        .find((x) => x.dataset.id === t.id)
        ?.focus({ preventScroll: true });
    });
    b.dataset.id = t.id;
    const shortName = t.shortTitle || t.title;
    if (shortName !== t.title) b.setAttribute("aria-description", t.title);
    b.setAttribute("aria-pressed", String(t.id === previewID));
    b.dataset.curso = collection.course;
    const status = document.createElement("small");
    status.textContent = statusFor(t)[0];
    const title = document.createElement("strong");
    title.textContent = shortName;
    b.append(status, title);
    box.append(b);
  }
  byId("shelf-detail").hidden = !topic;
  if (topic) {
    byId("shelf-title").textContent = topic.title;
    byId("shelf-goal").textContent = topic.goal || "";
    byId("shelf-open").onclick = () => selectTopic(topic, true);
  }
}
function downloadLocal(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function downloadBackup() {
  const msg = byId("review-status");
  msg.hidden = false;
  msg.textContent = "Preparando respaldo…";
  try {
    await flushAllWork();
    const saved = await Promise.all([...drafts.keys()].map(flushDraft));
    if (saved.includes(false)) throw Error();
    await writeQueue;
    const r = await solicitarDatos("/api/respaldo", { cache: "no-store" });
    if (!r.ok) throw Error();
    downloadLocal(
      await r.blob(),
      "biblioteca-" + new Date().toISOString().replace(/:/g, "-") + ".sqlite3",
    );
    msg.textContent = "Respaldo preparado.";
  } catch {
    msg.textContent =
      "Hay cambios pendientes. Reintenta el guardado antes de descargar el respaldo.";
  }
}
async function newAttempt() {
  if (!selected || recording) return;
  const topic = selected;
  if (
    !confirm(
      "¿Empezar un intento en blanco? Se vaciará el desarrollo actual de este bloque. Los intentos registrados conservan sus respuestas y trazos.",
    )
  )
    return;
  try {
    flushVisible();
    const widget = await getWidget(topic.id);
    await saveWidget(widget);
    if (!(await flushDraft(topic.id))) throw Error();
    await send("fresh", { topicId: topic.id, revision: widget.revision });
    widgets.delete(topic.id);
    try {
      localStorage.removeItem(pendingKey(topic.id));
    } catch {}
    drafts.delete(topic.id);
    saveDraftBackup();
    sessionSolutions.delete(topic.id);
    discardPendingAttempt(topic.id);
    if (selected?.id === topic.id) {
      selected = undefined;
      selectTopic(topic, false);
      await presentWorkshop(true);
      setFeedback("Nuevo intento en blanco.");
    }
  } catch {
    setFeedback(
      "No se pudo iniciar el intento. Revisa el guardado y vuelve a probar.",
      true,
    );
  }
}

function positionFilters(library) {
  const index = byId("bloques"),
    filters = searchField.closest(".index-filters");
  if (library) {
    byId("theme-tools").append(filters, byId("new-topic"));
    byId("theme-footer").append(byId("no-results"), byId("source-link"));
  } else if (!index.contains(filters)) {
    index.insertBefore(filters, byId("topic-list"));
    index.insertBefore(byId("new-topic"), byId("topic-list"));
    index.append(byId("no-results"), byId("source-link"));
  }
}
