"use strict";

let batchDraft = [];
let batchBusy = false;
let editingBatch = false;

function batchTopics() {
  return [...collections, ...archivedCollections].flatMap(course =>
    course.topics.map(topic => ({ course, topic })),
  );
}

function interleavedTopics(entries) {
  const due = reviewQueue([...entries.values()].map(({ topic }) => topic));
  const result = [];
  // Empezar por el más vencido y alternar estados sin repetir bloques.
  while (due.length && result.length < 5) {
    const previous = result.at(-1);
    const other = due.findIndex(item => item.last.status !== previous?.last.status);
    result.push(due.splice(Math.max(0, other), 1)[0]);
  }
  return result.map(item => item.topic.id);
}

function batchDescription(topic) {
  const title = batchElement("span", topic.title);
  const last = stateFor(topic.id).attempts.at(-1);
  const days = last && studyDay() - studyDay(new Date(last.at));
  const date = !last ? "Sin intentos" : days <= 0 ? "Hoy" : days === 1 ? "Ayer" : `Hace ${days} días`;
  title.append(batchElement("small", [statusFor(topic)[0], date].join(" · "), "batch-history"));
  return title;
}

function visibleBatch() {
  const batch = progress.batch;
  if (!batch) return null;
  const available = new Set(batchTopics().map(({ topic }) => topic.id));
  const topics = batch.topics.filter(id => available.has(id));
  if (!topics.length) return null;
  const position = topics.indexOf(batch.topics[batch.position]);
  const completed = Object.fromEntries(topics.filter(id => batch.completed[id]).map(id => [id, batch.completed[id]]));
  return { ...batch, topics, position, completed };
}

function activeBatchId(topicId) {
  const id = new URLSearchParams(location.search).get("tanda");
  const batch = visibleBatch();
  return id && batch && String(batch.id) === id && batch.topics.includes(topicId) ? batch.id : null;
}

function batchElement(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function saveBatch(action, status) {
  if (batchBusy) return;
  batchBusy = true;
  status.textContent = "Guardando tanda…";
  try {
    await flushAllWork();
    if ((await Promise.all([...drafts.keys()].map(flushDraft))).includes(false))
      throw Error("Hay un borrador pendiente de guardar. Reintenta antes de cambiar de bloque.");
    await writeQueue;
    const result = await request("/api/tanda", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(action),
    });
    progress.batch = result.batch;
    return result.batch;
  } catch (error) {
    status.textContent = error.message || "No se pudo guardar la tanda.";
  } finally {
    batchBusy = false;
  }
}

function goToBatchBlock(entry, batch) {
  const { course, topic } = entry;
  const params = new URLSearchParams({ curso: course.id, tanda: batch.id });
  location.assign("/web/index.html?" + params + topicHash(course, topic));
}

async function resumeBatchBlock(entry, status) {
  const batch = await saveBatch({ action: "position", id: progress.batch.id, topicId: entry.topic.id }, status);
  if (batch) goToBatchBlock(entry, batch);
}

function renderBatch(generated = false) {
  const view = byId("batch-view"), strip = byId("batch-strip");
  const batch = visibleBatch();
  const isBatch = document.body.dataset.vista === "tanda";
  view.hidden = !isBatch;
  strip.hidden = document.body.dataset.vista !== "practica" || !activeBatchId(selected?.id);
  if (!strip.hidden) {
    strip.replaceChildren(
      batchElement("p", Object.keys(batch.completed).length + " de " + batch.topics.length + " bloques terminados"),
      batchElement("a", "Ver tanda", "tool-link"),
    );
    strip.querySelector("a").href = "/web/index.html#tanda";
    if (batch.topics.every(id => batch.completed[id])) strip.querySelector("p").classList.add("confirmed");
    const nextId = batch.completed[selected.id] && batch.topics.find(id => !batch.completed[id]);
    if (nextId) {
      const status = batchElement("span");
      status.setAttribute("role", "status");
      const entry = batchTopics().find(item => item.topic.id === nextId);
      if (entry) strip.append(makeButton("Siguiente bloque", "small-button", () => resumeBatchBlock(entry, status)), status);
    }
  }
  if (!isBatch || batchBusy || (!generated && editingBatch && view.children.length && !view.querySelector(".batch-summary"))) return;
  const entries = new Map(batchTopics().map(entry => [entry.topic.id, entry]));
  const heading = batchElement("h1", "Tanda de práctica");
  const status = batchElement("p", null, "batch-status");
  status.setAttribute("role", "status");
  view.replaceChildren(heading);
  const suggestion = interleavedTopics(entries);
  const generate = makeButton("Generar tanda intercalada", "primary", () => {
    if (batchBusy) return;
    batchDraft = [...suggestion];
    editingBatch = true;
    renderBatch(true);
  });
  generate.disabled = !suggestion.length;
  const generator = batchElement("div", null, "batch-generator");
  generator.append(generate, batchElement("span", suggestion.length
    ? "Usa hasta cinco bloques vencidos de tus cursos." : "Hoy no tienes repasos vencidos."));
  generator.lastElementChild.id = "batch-why";
  generate.setAttribute("aria-describedby", "batch-why");
  view.append(generator);
  if (batch && !editingBatch) showSavedBatch(view, batch, entries, status);
  else showBatchEditor(view, entries, status);
  view.append(status);
  if (generated) {
    status.textContent = batchDraft.length === 1 ? "Un bloque para repasar." : batchDraft.length + " bloques para repasar.";
    view.querySelector(".batch-ordering .primary")?.focus();
  }
}

function showSavedBatch(view, batch, entries, status) {
  const section = batchElement("section", null, "batch-summary");
  const pending = batch.topics.filter(id => !batch.completed[id]);
  const resume = pending.includes(batch.topics[batch.position]) ? batch.topics[batch.position] : pending[0];
  const label = pending.length
    ? Object.keys(batch.completed).length + " de " + batch.topics.length + " bloques terminados"
    : "Tanda completada";
  section.append(batchElement("p", label, pending.length ? "" : "confirmed"));
  if (resume && entries.has(resume))
    section.append(makeButton("Continuar tanda", "primary", () => resumeBatchBlock(entries.get(resume), status)));
  const list = batchElement("ol", null, "batch-list");
  for (const id of batch.topics) {
    const entry = entries.get(id);
    const item = batchElement("li");
    const stateLabel = batch.completed[id] ? "Terminado" : id === resume ? "Siguiente" : "Pendiente";
    const copy = entry ? batchDescription(entry.topic) : batchElement("span", "Bloque no disponible");
    const controls = batchElement("div", null, "batch-order-controls");
    controls.append(batchElement("small", stateLabel, "measure"));
    if (entry) controls.append(makeButton("Abrir bloque", "small-button", () => resumeBatchBlock(entry, status)));
    item.append(copy, controls);
    if (id === resume) item.setAttribute("aria-current", "step");
    list.append(item);
  }
  const actions = batchElement("div", null, "batch-summary-actions");
  actions.append(makeButton("Preparar otra tanda", "small-button", () => {
    editingBatch = true;
    renderBatch();
  }));
  section.append(list, actions);
  view.append(section);
}

function showBatchEditor(view, entries, status) {
  const layout = batchElement("div", null, "batch-editor");
  const ordering = batchElement("section", null, "batch-ordering");
  ordering.setAttribute("aria-labelledby", "batch-order-heading");
  const choices = batchElement("section", null, "batch-choices");
  choices.setAttribute("aria-labelledby", "batch-catalog-heading");

  const ordered = batchElement("ol", null, "batch-list");
  const empty = batchElement("p", "Elige al menos un bloque para iniciar la tanda.", "muted");
  const start = makeButton("Iniciar tanda", "primary", async () => {
    const previous = visibleBatch();
    if (previous && previous.topics.some(id => !previous.completed[id]) &&
        !confirm("¿Reemplazar la tanda en curso? Tus borradores e intentos quedan guardados.")) return;
    const batch = await saveBatch({ action: "start", topics: [...batchDraft] }, status);
    if (!batch) return;
    batchDraft = [];
    editingBatch = false;
    goToBatchBlock(entries.get(batch.topics[0]), batch);
  });

  function drawOrder() {
    ordered.replaceChildren();
    empty.hidden = Boolean(batchDraft.length);
    start.disabled = !batchDraft.length;
    empty.id = "batch-empty";
    if (start.disabled) start.setAttribute("aria-describedby", empty.id);
    else start.removeAttribute("aria-describedby");
    batchDraft.forEach((id, index) => {
      const entry = entries.get(id);
      if (!entry) return;
      const item = batchElement("li");
      item.append(batchDescription(entry.topic));
      const controls = batchElement("div", null, "batch-order-controls");
      function change(offset) {
        const target = index + offset;
        [batchDraft[index], batchDraft[target]] = [batchDraft[target], batchDraft[index]];
        drawOrder();
        const buttons = [...ordered.children[target].querySelectorAll("button")];
        const dir = offset < 0 ? "up" : "down";
        (buttons.find(button => button.dataset.dir === dir && !button.disabled)
          || buttons.find(button => !button.disabled))?.focus();
      }
      for (const [dir, label, offset] of [
        ["up", "Subir " + entry.topic.title, -1],
        ["down", "Bajar " + entry.topic.title, 1],
      ]) {
        const button = makeButton("", "small-button", () => change(offset));
        button.append(orderIcon(offset));
        button.dataset.dir = dir;
        button.setAttribute("aria-label", label);
        button.title = offset < 0 ? "Subir" : "Bajar";
        button.disabled = index + offset < 0 || index + offset >= batchDraft.length;
        controls.append(button);
      }
      item.append(controls);
      ordered.append(item);
    });
  }

  function appendCourseChoices(target, course) {
    target.append(batchElement("h3", courseNames[course.course] || course.course || course.title, "batch-course-heading"));
    for (const topic of course.topics) {
      const label = batchElement("label", null, "batch-choice");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.value = topic.id;
      checkbox.checked = batchDraft.includes(topic.id);
      checkbox.onchange = () => {
        if (checkbox.checked) batchDraft.push(topic.id);
        else batchDraft = batchDraft.filter(id => id !== topic.id);
        drawOrder();
      };
      label.append(checkbox, batchDescription(topic));
      target.append(label);
    }
  }

  const orderHeading = batchElement("h2", "Orden de práctica");
  orderHeading.id = "batch-order-heading";
  const orderActions = batchElement("div", null, "batch-ordering-actions");
  orderActions.append(start);
  if (visibleBatch()) {
    orderActions.append(makeButton("Volver a la tanda", "small-button", () => {
      editingBatch = false;
      renderBatch();
    }));
  }
  ordering.append(orderHeading, empty, ordered, orderActions);

  const catalogHeading = batchElement("h2", "Catálogo activo");
  catalogHeading.id = "batch-catalog-heading";
  choices.append(catalogHeading);
  for (const course of collections.filter(item => item.topics.length)) {
    appendCourseChoices(choices, course);
  }

  const archived = archivedCollections.filter(item => item.topics.length);
  if (archived.length) {
    const details = batchElement("details", null, "batch-archived");
    const codes = archived.map(c => c.course || c.title).join(", ");
    details.append(batchElement("summary", `Cursos archivados (${codes})`));
    for (const course of archived) appendCourseChoices(details, course);
    choices.append(details);
  }

  // Orden de práctica a la izquierda; Catálogo activo a la derecha, separados por 1 filete vertical.
  layout.append(ordering, choices);
  view.append(layout);
  drawOrder();
}
