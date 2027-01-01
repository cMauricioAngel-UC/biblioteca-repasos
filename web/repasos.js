"use strict";

const byId = (id) => document.getElementById(id);
const draftField = byId("draft");
const saveMessage = byId("save-message");
const retryButton = byId("retry-save");
const searchField = byId("topic-search");
const stateFilter = byId("topic-state");
const assessment = byId("self-assess");
const registerButton = byId("register-attempt");
const solutionSection = byId("solution-section");
const resourcesSection = byId("recursos-visuales");
const resourceModal = byId("resource-modal");
const modalStage = byId("modal-stage");
const backupKey = prefijoDemo + "biblioteca-repasos-borradores-v1";
const zoomLevels = [100, 135, 175, 225];

let catalog;
let collections = [];
let archivedCollections = [];
let collection;
let selected;
let progress = { lastTopic: null, topics: {}, lastByCollection: {} };
const recentTopics = new Map();
let writeQueue = Promise.resolve();
let draftTimer;
let recording = false;
const pendingAttempts = new Map();
const attemptKey = id => prefijoDemo + "biblioteca-intento-pendiente-v1:" + id;
let reviewAttemptId=null;
let activeResourceIndex = 0;
let modalZoomIndex = 0;
let lastFocusedBeforeModal = null;
let modalSwipeStart = null;
let sheetRequest = 0;

const topicRows = new Map();
const drafts = loadDraftBackup();
const draftRequests = new Map();
const saveErrors = new Set();
const sessionSolutions = new Map();
const confirmedDrafts = new Set();

let dateTime;
function loadDraftBackup() {
  try {
    const values = JSON.parse(localStorage.getItem(backupKey) || "{}");
    return new Map(Object.entries(values).filter(([, value]) => typeof value === "string"));
  } catch {
    return new Map();
  }
}

function saveDraftBackup() {
  try {
    if (drafts.size) localStorage.setItem(backupKey, JSON.stringify(Object.fromEntries(drafts)));
    else localStorage.removeItem(backupKey);
  } catch {
    // The server remains the persistent record when the browser denies recovery storage.
  }
}

async function request(url, options) {
  const response = await solicitarDatos(url, { cache: "no-store", ...options });
  if (!response.ok) throw new Error("No se pudo completar la operación.");
  return response.json();
}

function send(event, details) {
  const operation = writeQueue.then(async () => {
    const next = await request("/api/progreso", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, ...details }),
    });
    progress = next;
    updateOverview(event === "attempt" && selected?.id === details.topicId);
    updateRows();
    renderBatch();
    return next;
  });
  writeQueue = operation.catch(() => {});
  return operation;
}

function stateFor(id) {
  return progress.topics[id] ?? { draft: "", solutionSeen: false, attempts: [] };
}

function attemptLabel(attempt) {
  return attempt.status === "solved" ? "Resuelto" : "Por reforzar";
}

function activeErrorEntries(topic) {
  const causes = new Map();
  for (const attempt of stateFor(topic.id).attempts) {
    const detail = attempt.errorDetail;
    if (!detail) continue;
    causes.set(detail.cause, detail);
  }
  return [...causes.values()].filter(detail => detail.status === "active");
}

function topicPendingDeferredCheck(topic) {
  return activeErrorEntries(topic).some(detail => detail.resolvedStreak >= 1);
}

function errorStreakText(topic, detail) {
  const hasVariants = (topic.variants?.length || 0) > 1;
  const streak = `Racha ${detail.resolvedStreak}/2`;
  if (detail.status === "active") {
    if (detail.resolvedStreak >= 1) {
      return `${streak} · Comprobación diferida pendiente (${hasVariants ? "otro día y otra variante sin ayuda" : "otro día sin ayuda"})`;
    }
    return `${streak} · Requiere ${hasVariants ? "2 días distintos y variantes distintas sin ayuda" : "2 días distintos sin ayuda"}`;
  }
  if (detail.resolvedStreak >= 2) {
    return `${streak} · Comprobado en 2 días distintos${hasVariants ? " y variantes distintas" : ""}`;
  }
  return `${streak} · Archivado manualmente`;
}

function statusFor(topic) {
  const saved = stateFor(topic.id);
  const latest = saved.attempts.at(-1);
  if (latest) {
    if (latest.status === "solved") {
      const aid = classifyAttemptAid(latest);
      if (aid.assisted) return ["Resuelto con ayuda", "solved"];
      if (topicPendingDeferredCheck(topic)) return ["Resuelto · Comprobación pendiente", "solved"];
      if (aid.incomplete) return ["Resuelto · Registro incompleto", "solved"];
    }
    return [attemptLabel(latest), latest.status];
  }
  if (saved.draft || drafts.get(topic.id)) return ["Borrador", "draft"];
  if (saved.solutionSeen) return ["Solución consultada", "viewed"];
  return ["Por empezar", "new"];
}

function resumeTopic() {
  const last = recentTopics.get(collection.id) ?? progress.lastByCollection?.[collection.id] ?? progress.lastTopic;
  return collection.topics.find((topic) => topic.id === last)
    ?? collection.topics.find((topic) => stateFor(topic.id).draft)
    ?? collection.topics.reduce((priority, topic) => !priority || (topic.points ?? 0) > (priority.points ?? 0) ? topic : priority, undefined);
}

// Días de calendario en Lima: una sesión nocturna puede vencer al día siguiente.
function studyDay(date = new Date()) {
  return Date.parse(date.toLocaleDateString("sv-SE", {timeZone: zonaEstudio})) / 86400000;
}

function reviewInterval(attempts) {
  if (attempts.at(-1).status === "reinforce") return 1;
  let streak = 0;
  while (streak < 3 && streak < attempts.length && classifyAttemptAid(attempts.at(-1 - streak)).autonomousSolved) streak++;
  return [2, 4, 10, 21][streak];
}

function reviewQueue(topics, today = studyDay()) {
  const queue = [];
  for (const topic of topics) {
    const { attempts } = stateFor(topic.id);
    const last = attempts.at(-1);
    if (!last) continue;
    const due = studyDay(new Date(last.at)) + reviewInterval(attempts);
    if (due <= today) queue.push({ topic, last, due, overdue: today - due });
  }
  return queue.sort((a, b) => a.due - b.due || a.last.at.localeCompare(b.last.at) || a.last.id - b.last.id);
}

function updateOverview(registered = false) {
  const resume = resumeTopic();
  const started = resume && (resume.id === progress.lastByCollection?.[collection.id] ||
    resume.id === progress.lastTopic || Boolean(stateFor(resume.id).draft));
  const button = byId("resume-button");
  button.closest(".resume").hidden = !resume;
  button.firstChild.textContent = started ? "Continuar repaso " : "Empezar repaso ";
  byId("resume-label").textContent = started ? "Último bloque abierto" : "Bloque sugerido";
  byId("resume-topic").textContent = resume?.title || "";
  const topics = reportTopics();
  const attempted = topics.filter((topic) => stateFor(topic.id).attempts.length);
  const solved = attempted.filter((topic) => stateFor(topic.id).attempts.at(-1).status === "solved");
  const reinforce = attempted.filter((topic) => stateFor(topic.id).attempts.at(-1).status === "reinforce");
  const totals = {
    attempted: `${attempted.length}/${topics.length}`,
    solved: String(solved.length),
    reinforce: String(reinforce.length),
  };
  for (const [name, value] of Object.entries(totals)) {
    const counter = byId("stat-" + name);
    if (counter.textContent !== value) {
      counter.textContent = value;
      counter.toggleAttribute("data-changed", registered);
    }
  }
  const queue = reviewQueue(topics);
  const next = queue[0]?.topic ?? reinforce[0] ?? resume ?? topics[0];
  byId("practice-pending").dataset.topic = next?.id || "";
  byId("next-study-title").textContent = queue.length ? "Por repasar hoy"
    : !next ? "Contenido pendiente" : reinforce.length ? "Siguiente bloque por reforzar"
    : attempted.length ? "Continuar el repaso" : "Primer bloque sugerido";
  byId("progress-recommendation").textContent = next ? reportTitle(next) : "Añade un ejercicio desde las herramientas del curso.";
  const schedule = byId("review-schedule");
  schedule.replaceChildren();
  schedule.hidden = queue.length < 2;
  const timing = byId("review-timing");
  timing.hidden = !attempted.length;
  timing.textContent = reportAll() ? "No tienes repasos vencidos." : "No tienes repasos vencidos en este curso.";
  delete timing.dataset.urgency;
  for (const [index, { topic, last, overdue }] of queue.entries()) {
    const when = overdue ? `Venció hace ${overdue} ${overdue === 1 ? "día" : "días"}` : "Vence hoy";
    const aid = classifyAttemptAid(last);
    const parts = [
      last.status === "solved" && aid.assisted ? "Resuelto con ayuda" : attemptLabel(last),
    ];
    if (last.status === "solved" && !aid.assisted) {
      parts.push(aid.incomplete ? "Registro anterior incompleto" : "Sin ayuda previa");
    } else if (last.status === "reinforce" && aid.assisted) {
      parts.push("Con ayuda previa");
    }
    if (last.status === "solved" && topicPendingDeferredCheck(topic)) {
      parts.push("Comprobación diferida pendiente");
    }
    parts.push(when);
    const detail = parts.join(" · ");
    const urgency = overdue ? "overdue" : "today";
    if (index === 0) {
      timing.textContent = detail;
      timing.dataset.urgency = urgency;
      continue;
    }
    const row = document.createElement("li");
    const name = document.createElement("span");
    name.className = "queue-topic";
    name.textContent = reportTitle(topic);
    const meta = document.createElement("span");
    meta.className = "queue-detail";
    meta.dataset.urgency = urgency;
    meta.textContent = detail;
    row.append(name, meta);
    schedule.append(row);
  }
  byId("practice-pending").hidden = !next;
  byId("practice-pending").textContent = queue.length ? "Repasar ahora" : reinforce.length ? "Practicar pendientes"
    : started ? "Retomar bloque" : "Practicar este bloque";
  renderErrors(topics);
  renderHistory(topics);
  if (document.body.dataset.vista === "progreso") {
    void renderArchive();
    void window.TarjetasContexto?.refrescarRepaso?.({
      catalog,
      collection,
      allCourses: reportAll(),
      focusCards: location.hash === "#tarjetas",
    });
  }
  updateComparison();
}

function renderHistory(topics) {
  const container = byId("history-list");
  const entries = topics.flatMap((topic) => stateFor(topic.id).attempts.map((attempt) => ({ topic, attempt })));
  if (!entries.length) {
    byId("last-attempt").textContent = "Tu primer intento aparecerá aquí cuando lo registres.";
    byId("history").hidden = true;
    container.replaceChildren();
    updateHistoryComparison([]);
    return;
  }
  const history = document.createElement("ol");
  history.className = "history-items";
  entries.sort((a, b) => b.attempt.at.localeCompare(a.attempt.at) || b.attempt.id - a.attempt.id);
  const latest = entries[0];
  byId("last-attempt").textContent = [
    reportTitle(latest.topic),
    attemptLabel(latest.attempt),
    attemptAidSummary(latest.attempt),
    rubricSummaryTag(latest.attempt),
    dateTime.format(new Date(latest.attempt.at)),
  ].filter(Boolean).join(" · ");
  byId("history").hidden = false;
  const filter = byId("aid-filter").value;
  const filtered = entries.filter(({ attempt }) => matchesAidFilter(attempt, filter));
  for (const { topic, attempt } of filtered) {
    const item = document.createElement("li");
    const title = document.createElement("strong");
    const date = document.createElement("time");
    const aid = classifyAttemptAid(attempt);
    title.textContent = `${reportTitle(topic)} · ${attemptLabel(attempt)}`;
    date.dateTime = attempt.at;
    date.textContent = dateTime.format(new Date(attempt.at));
    item.append(title, " · ", date, " · ", attemptAidSummary(attempt));
    if (attempt.medium === "paper") item.append(" · En mi cuaderno" + (attempt.page ? " · pág. " + attempt.page : ""));
    const detail = attempt.errorDetail;
    const rubricTag = rubricSummaryTag(attempt);
    const deferredNote = attempt.status === "solved" && !aid.assisted &&
      stateFor(topic.id).attempts.at(-1)?.id === attempt.id && topicPendingDeferredCheck(topic)
      ? "Comprobación diferida pendiente" : "";
    for (const value of [attempt.variantLabel, rubricTag, deferredNote, errorLabels[attempt.errorCause], detail?.failedStep, detail?.preventionRule])
      if (value) item.append(" · ", value);
    item.append(attemptAidDetails(attempt));
    const rubricBox = renderRubricBreakdown(attempt);
    if (rubricBox) item.append(rubricBox);
    const actions = document.createElement("div");
    actions.className = "history-actions";
    if (attempt.status === "solved" && aid.assisted) {
      const retry = document.createElement("a");
      retry.className = "tool-link";
      retry.href = "/" + topicHash(ownerOf(topic), topic);
      retry.textContent = "Volver a practicar este bloque";
      actions.append(retry);
    }
    if (stateFor(topic.id).attempts.length >= 2) {
      actions.append(makeButton("Comparar versiones", "tool-link", () => openHistoryComparison(topic, attempt)));
    }
    if (attempt.hasWorkspace) actions.append(makeButton("Ver pasos y pizarra", "tool-link", () => openSavedWorkspace(topic, attempt)));
    if (actions.childElementCount) item.append(actions);
    if (attempt.answer) {
      const response = document.createElement("p");
      response.textContent = attempt.answer;
      item.append(response);
    }
    history.append(item);
  }
  container.replaceChildren(filtered.length ? history : "No hay intentos resueltos con este filtro.");
  updateHistoryComparison(topics);
}

function normalize(text) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es");
}

function renderIndex() {
  const list = byId("topic-list");
  const rows = document.createDocumentFragment();
  topicRows.clear();
  collection.topics.forEach((topic, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.className = "topic-row";
    button.type = "button";
    button.addEventListener("click", () => {
      pendingSession = false;
      selectTopic(topic, true);
    });
    const number = document.createElement("span");
    number.className = "measure";
    number.textContent = String(index + 1).padStart(2, "0");
    number.setAttribute("aria-hidden", "true");
    const title = document.createElement("span");
    title.className = "row-title";
    title.textContent = topic.title;
    const points = document.createElement("span");
    points.className = "measure";
    points.textContent = topic.personal ? "Propio" : topic.points != null ? `${topic.points} pts` : "";
    const status = document.createElement("span");
    status.className = "row-state";
    button.append(number, title, points, status);
    item.append(button);
    rows.append(item);
    const searchText = normalize([topic.title,topic.goal,...topic.prompt].join(" "));
    topicRows.set(topic.id, { item, button, status, searchText });
  });
  list.replaceChildren(rows);
  updateRows();
}

function updateRows() {
  const query = normalize(searchField.value.trim());
  const filter = stateFilter.value;
  let visible = 0;
  for (const topic of collection.topics) {
    const elements = topicRows.get(topic.id);
    if (!elements) continue;
    const [label, status] = statusFor(topic);
    const category = status === "draft" || status === "viewed" ? "in-progress" : status;
    const matches = elements.searchText.includes(query) && (!filter || category === filter);
    elements.item.hidden = !matches;
    if (matches) visible += 1;
    elements.status.textContent = label;
    elements.status.dataset.status = status;
    if (selected?.id === topic.id) elements.button.setAttribute("aria-current", "true");
    else elements.button.removeAttribute("aria-current");
  }
  byId("no-results").hidden = visible !== 0;
  byId("no-results").textContent = collection.topics.length
    ? "Ningún bloque coincide con los filtros."
    : "Todavía no hay ejercicios en este curso.";
  searchField.closest(".index-filters").hidden = !collection.topics.length;
  byId("library-count").textContent = query || filter
    ? `${visible} de ${collection.topics.length}`
    : `${collection.topics.length} bloques`;
  renderCards();
}

function fillParagraphs(id, paragraphs) {
  const content = (paragraphs || []).map((text) => {
    const isPre = text.split("\n").length > 2;
    const paragraph = document.createElement(isPre ? "pre" : "p");
    paragraph.dataset.raw = text;
    if (!isPre && typeof renderMathInto === "function") renderMathInto(paragraph, text);
    else paragraph.textContent = text;
    return paragraph;
  });
  byId(id).replaceChildren(...content);
}

function setSaveLabel(text, isError = false) {
  saveMessage.textContent = text;
  saveMessage.dataset.error = String(isError);
  retryButton.hidden = !isError;
}

function refreshSaveLabel(id) {
  if (selected?.id !== id) return;
  if (saveErrors.has(id)) setSaveLabel("Pendiente de guardar", true);
  else if (drafts.has(id)) setSaveLabel("Guardando…");
  else if (confirmedDrafts.has(id) || stateFor(id).draft) setSaveLabel("Borrador guardado");
  else setSaveLabel("");
}

function setFeedback(text, isError = false) {
  const feedback = byId("attempt-message");
  delete feedback.resumen;
  feedback.classList.remove("confirmed");
  feedback.textContent = text;
  feedback.dataset.error = String(isError);
  feedback.hidden = !text;
}

/* Biblioteca de recursos y visor */
function currentResources() {
  return Array.isArray(collection?.resources) ? collection.resources : [];
}

function setResourceView(view) {
  const library = byId("resource-library");
  if (view === library.dataset.view) return;
  library.dataset.view = view;
  for (const cover of library.querySelectorAll(".resource-cover")) {
    entrar(cover, { opacity: .45 }, 160);
  }
  for (const button of document.querySelectorAll("[data-resource-view]")) {
    button.setAttribute("aria-pressed", String(button.dataset.resourceView === view));
  }
}

function setupResourceLibrary() {
  const key = prefijoDemo + "biblioteca-repasos-vista-recursos";
  try {
    setResourceView(localStorage.getItem(key) === "list" ? "list" : "grid");
  } catch {
    setResourceView("grid");
  }
  for (const button of document.querySelectorAll("[data-resource-view]")) {
    button.addEventListener("click", () => {
      const view = button.dataset.resourceView;
      setResourceView(view);
      try { localStorage.setItem(key, view); } catch { /* Preferencia de esta sesión. */ }
    });
  }
}

function renderResourceLibrary() {
  const resources = currentResources();
  const entries = resources.map((resource, index) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "resource-entry";

    const image = document.createElement("img");
    image.className = "resource-cover";
    if (resource.thumbnail || !resource.sheet) image.src = resource.thumbnail || resource.src;
    image.alt = "";
    image.width = 640;
    image.height = 360;
    image.loading = "lazy";
    image.decoding = "async";

    const text = document.createElement("span");
    text.className = "resource-copy";
    const kind = document.createElement("span");
    kind.className = "resource-type";
    kind.textContent = resource.previewKind || resource.kindLabel || "Lámina";
    const title = document.createElement("strong");
    title.textContent = resource.previewTitle || resource.title;
    const scope = document.createElement("span");
    scope.className = "resource-scope";
    scope.textContent = resource.previewScope || resource.scopeLabel || "";
    const match = document.createElement("span");
    match.className = "resource-match";
    match.textContent = "Para tu bloque";
    match.hidden = !resource.topicIds?.includes(selected?.id);
    text.append(kind, title, scope, match);

    const arrow = document.createElement("span");
    arrow.className = "resource-open";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "Abrir";
    if (image.hasAttribute("src")) button.append(image);
    button.append(text, arrow);
    button.addEventListener("click", () => {
      showResource(index);
      openResourceModal(button);
    });
    item.append(button);
    return item;
  });
  byId("resource-library").replaceChildren(...entries);
  byId("resource-count").textContent = resources.length === 1 ? "1 lámina" : `${resources.length} láminas`;
  byId("resources-empty").hidden = resources.length !== 0;
  byId("practice-resource").hidden = resources.length === 0;
  renderCourseLabs();
  resourcesSection.hidden = false;
}

function renderCourseLabs() {
  const section = byId("course-labs");
  const list = byId("course-labs-list");
  if (!section || !list) return;
  const items = collection?.labs || [];
  section.hidden = !items.length;
  list.replaceChildren(...items.map(({ title: label, src: href }) => {
    const li = document.createElement("li");
    const link = document.createElement("a");
    link.className = "tool-link";
    link.href = href;
    link.textContent = label;
    li.append(link);
    return li;
  }));
}

function showResource(index, direction = 0) {
  const resources = currentResources();
  if (!resources.length) return;
  activeResourceIndex = ((index % resources.length) + resources.length) % resources.length;
  if (resourceModal.open) {
    if (resources[activeResourceIndex].sheet) {
      closeResourceModal();
      openResourceModal(lastFocusedBeforeModal);
      return;
    }
    syncModalView(direction);
    recordOpenedSheet();
  }
}

function stepResource(delta) {
  const resources = currentResources();
  if (resources.length <= 1) return;
  showResource(activeResourceIndex + delta, delta);
}

function syncResourceToTopic(topicId) {
  const resources = currentResources();
  const candidates = resources
    .map((res, index) => ({ res, index }))
    .filter(({ res }) => Array.isArray(res.topicIds) && res.topicIds.includes(topicId));
  if (candidates.length) {
    // Prefer the most focused resource covering the selected topic.
    candidates.sort((a, b) => (a.res.topicIds?.length ?? 99) - (b.res.topicIds?.length ?? 99));
    showResource(candidates[0].index);
  } else {
    showResource(activeResourceIndex);
  }
}

function applyModalZoom(nextIndex) {
  modalZoomIndex = Math.max(0, Math.min(zoomLevels.length - 1, nextIndex));
  const zoom = zoomLevels[modalZoomIndex];
  byId("modal-zoom-level").textContent = `${zoom} %`;
  modalStage.style.setProperty("--zoom", zoom / 100);
  modalStage.dataset.fit = String(modalZoomIndex === 0);
  byId("modal-zoom-out").disabled = modalZoomIndex === 0;
  byId("modal-zoom-in").disabled = modalZoomIndex === zoomLevels.length - 1;
}

async function loadSheet(resource, direction) {
  const requestId = ++sheetRequest;
  const status = byId("modal-status");
  // Firefox puede resolver decode() con el SVG anterior si se reutiliza la imagen.
  const modalImage = new Image();
  modalImage.id = "modal-image";
  byId("modal-image")?.remove();
  status.textContent = "Cargando lámina…";
  modalImage.hidden = true;
  modalImage.alt = resource.alt || resource.title;
  modalImage.src = resource.src;
  modalStage.append(modalImage);
  try {
    await modalImage.decode();
  } catch {
    if (requestId === sheetRequest && resourceModal.open) {
      status.textContent = "No se pudo cargar la lámina. Puedes abrir el archivo original.";
    }
    return;
  }
  // Otra flecha, otro curso o el cierre del visor pueden adelantarse a la imagen.
  if (requestId !== sheetRequest || !resourceModal.open) return;
  status.textContent = "";
  modalImage.style.setProperty("--sheet-ratio", modalImage.naturalWidth / modalImage.naturalHeight || 1);
  modalImage.hidden = false;
  if (direction && !modalZoomIndex) {
    const side = collection.course === "ALGA" ? direction * 12 : 0;
    entrar(modalImage, { opacity: .55, transform: `translateX(${side}px)` }, 160);
  }
}

function syncModalView(direction = 0) {
  const resources = currentResources();
  const resource = resources[activeResourceIndex];
  if (!resource) return;
  const multiple = resources.length > 1;
  byId("modal-kind").textContent = `[ ${(resource.kindLabel || resource.kind || "RECURSO").toUpperCase()} ]`;
  byId("modal-title").textContent = resource.title;
  byId("modal-counter").hidden = !multiple;
  byId("modal-counter").textContent = `${String(activeResourceIndex + 1).padStart(2, "0")} / ${String(resources.length).padStart(2, "0")}`;
  byId("modal-prev").hidden = !multiple;
  byId("modal-next").hidden = !multiple;
  byId("modal-raw-link").href = resource.src;
  void loadSheet(resource, direction);
  byId("modal-scope").textContent = [resource.scopeLabel, resource.format].filter(Boolean).join(" · ");
  byId("modal-summary").textContent = resource.summary || "";
  const highlights = (resource.highlights || []).map(note => {
    const item = document.createElement("li");
    item.textContent = note;
    return item;
  });
  byId("modal-highlights").replaceChildren(...highlights);
  byId("modal-notes").hidden = ![resource.scopeLabel, resource.format, resource.summary, highlights.length].some(Boolean);
  modalStage.scrollTop = 0;
  modalStage.scrollLeft = 0;
}

function openResourceModal(trigger, direct = false) {
  if (!currentResources().length) return;
  const resource = currentResources()[activeResourceIndex];
  if (resource.sheet) {
    if (direct) location.replace(resource.src);
    else if (document.body.dataset.vista === "practica") {
      recordOpenedSheet();
      window.open(resource.src, "_blank", "noopener");
    } else location.assign(resource.src);
    return;
  }
  lastFocusedBeforeModal = trigger || document.activeElement;
  const cover = !direct && trigger?.querySelector(".resource-cover")?.getBoundingClientRect();
  const visible = cover && cover.bottom > 0 && cover.top < innerHeight && cover.width > 0;
  resourceModal.classList.toggle("from-cover", Boolean(visible));
  if (visible) {
    resourceModal.style.transformOrigin = `${(cover.left + cover.width / 2) / innerWidth * 100}% ${(cover.top + cover.height / 2) / innerHeight * 100}%`;
  }
  applyModalZoom(0);
  byId("modal-notes").open = false;
  syncModalView();
  resourceModal.showModal();
  recordOpenedSheet();
  byId("modal-close").focus();
}

function recordOpenedSheet() {
  if (document.body.dataset.vista === "practica")
    void noteAid("sheet",currentResources()[activeResourceIndex]?.title);
}

function closeResourceModal() {
  if (!resourceModal.open) return;
  resourceModal.close();
}

/* Topic & Collection Selection */
function selectTopic(topic, navigate) {
  if (selected?.id !== topic.id) {
    if (selected) void flushDraft(selected.id);
    selected = topic;
    byId("topic-title").textContent = topic.title;
    byId("topic-points").textContent = topic.personal ? "Ejercicio propio" : topic.points != null ? topic.points + " puntos de práctica" : "";
    byId("topic-goal").textContent = topic.goal;
    byId("legacy-container").replaceChildren();
    if (!topic.variants?.length) {
      fillParagraphs("topic-guide", topic.guide);
      fillParagraphs("topic-solution", topic.solution);
      byId("topic-solution").hidden = false;
      byId("solution-check").hidden = true;
      if (topic.hint) {
        if (typeof renderMathInto === "function") renderMathInto(byId("topic-hint"), topic.hint);
        else byId("topic-hint").textContent = topic.hint;
      } else byId("topic-hint").replaceChildren();
      const hasResources = currentResources().length > 0;
      byId("guide-section").hidden = !(topic.guide?.length || (topic.keyFact && topic.keyFact !== topic.hint) || hasResources);
      byId("topic-hint").hidden = !topic.hint;
      if (topic.keyFact && topic.keyFact !== topic.hint) {
        if (typeof renderMathInto === "function") renderMathInto(byId("topic-fact"), topic.keyFact);
        else byId("topic-fact").textContent = topic.keyFact;
      } else byId("topic-fact").replaceChildren();
      byId("topic-fact").hidden = !topic.keyFact || topic.keyFact === topic.hint;
      byId("hint-section").hidden = !topic.hint;
      solutionSection.hidden = !topic.solution?.length;
      byId("help-empty").hidden = Boolean(topic.guide?.length || topic.hint || topic.keyFact || topic.solution?.length || hasResources);
    }
    document.querySelector(".practice-actions").open = false;
    byId("aid-message").textContent = "";
    resetAidReview();
    byId("external-aid").checked = false;
    byId("compare").open = false;
    byId("next-pending").hidden = true;
    byId("guide-section").open = false;
    byId("hint-section").open = false;
    solutionSection.open = false;
    byId("recorded-answer").hidden = true;
    restoreAnswer(drafts.get(topic.id) ?? stateFor(topic.id).draft);
    if (byId("draft-mirror")) byId("draft-mirror").value = draftField.value;
    byId("review-solution").hidden = true;
    if (byId("attempt-create-card")) byId("attempt-create-card").hidden = !stateFor(topic.id).attempts.length;
    assessment.value = "";
    clearErrorFields();
    updateErrorCauseControls();
    byId("attempt-medium").value = "digital";
    byId("paper-page").value = "";
    updateMediumControls();
    delete byId("attempt-message").dataset.rubricError;
    setFeedback("");
    renderRubric(topic);
    setupVariants(topic);
    renderParsons(topic.practice?.parsons);
    restorePendingAttempt(topic.id);
    refreshSaveLabel(topic.id);
    updateRows();
    syncResourceToTopic(topic.id);
    renderResourceLibrary();
    updateComparison();
  }
  if(!navigate && document.body.dataset.vista==="practica") void presentWorkshop();
  if (navigate) {
    const addr=topicHash(collection,topic);if(location.hash!==addr)history.pushState(null,"",addr);
    showRoute();
    byId("topic-title").focus({ preventScroll: true });
  }
}

function rememberTopic(id) {
  recentTopics.set(collection.id, id);
  return send("open", { topicId: id }).catch(() => {
    if (selected?.id === id) setFeedback("No se pudo guardar el último bloque. Vuelve a seleccionarlo para reintentar.", true);
  });
}

function obsidianLink(source) {
  if (!source?.path) return null;
  const [, relative] = source.path.split("/Documentos/Universidad/");
  if (!relative) return null;
  return "obsidian://open?" + new URLSearchParams({
    vault: "Universidad", file: relative.replace(/\.md$/, ""),
  });
}

function selectCollection(item, remember = false) {
  if (selected) void flushDraft(selected.id);
  pendingSession = false;
  collection = item;
  for (const counter of document.querySelectorAll(".study-totals [data-changed]")) counter.removeAttribute("data-changed");
  selected = undefined;
  activeResourceIndex = 0;
  byId("collection-title").textContent = courseNames[item.course] || item.title;
  const meta = [];
  if (item.date) {
    const date = new Intl.DateTimeFormat(idiomaUI.region(), { day: "numeric", month: "long", timeZone: "UTC" });
    meta.push("Simulacro del " + date.format(new Date(item.date + "T12:00:00Z")));
  }
  if (item.duration) meta.push(item.duration + " min");
  if (item.points) meta.push(item.points + " puntos");
  byId("collection-meta").textContent = meta.join(" · ");
  byId("collection-description").textContent = item.description ?? "";
  const notes = item.ticker ?? [];
  byId("course-notices").hidden = !notes.length;
  byId("course-notices").open = false;
  byId("course-notice-list").replaceChildren(...notes.map(note => {
    const li = document.createElement("li");
    li.textContent = note;
    return li;
  }));
  byId("history").open = false;
  byId("history-compare").open = false;
  const source = byId("source-link");
  const link = obsidianLink(item.source);
  source.hidden = !link;
  if (link) {
    source.href = link;
    source.title = item.source.title;
  } else source.removeAttribute("href");

  previewID="";
  searchField.value = "";
  stateFilter.value = "";
  // El editor puede haber añadido el primer bloque a un curso vacío.
  renderCollectionSwitchers(item.id);
  renderIndex();
  updateOverview();
  const topic = resumeTopic();
  if (topic) {
    selectTopic(topic, false);
    if (remember) void rememberTopic(topic.id);
  } else {
    renderResourceLibrary();
  }
}

function renderCollectionSwitchers(initialId) {
  const switcher = byId("collection-select");
  switcher.replaceChildren();
  const list = [...collections];
  const currentArchived = archivedCollections.find((item) => item.id === initialId);
  if (currentArchived) list.push(currentArchived);
  for (const item of list) {
    const label = item.course || item.title;
    const suffix = item.archived ? " · Archivado" : item.topics.length ? "" : " · Sin bloques aún";
    switcher.add(new Option(label + suffix, item.id));
  }
  switcher.value = initialId;
}

/* Persistence & Attempts */
function flushDraft(id) {
  if (!drafts.has(id)) return Promise.resolve(true);
  const value = drafts.get(id);
  const outstanding = draftRequests.get(id);
  if (outstanding?.value === value) return outstanding.operation;
  saveErrors.delete(id);
  refreshSaveLabel(id);
  const operation = send("draft", { topicId: id, draft: value })
    .then(() => {
      confirmedDrafts.add(id);
      if (drafts.get(id) === value) drafts.delete(id);
      saveDraftBackup();
      return true;
    })
    .catch(() => {
      saveErrors.add(id);
      return false;
    })
    .finally(() => {
      if (draftRequests.get(id)?.operation === operation) draftRequests.delete(id);
      refreshSaveLabel(id);
      updateRows();
    });
  draftRequests.set(id, { value, operation });
  return operation;
}

function handleDraft() {
  if (reviewAttemptId !== null) {
    resetAidReview();
    solutionSection.open = false;
  }
  const id = selected.id;
  if (!drafts.has(id) && progress.lastTopic !== id) void rememberTopic(id);
  discardPendingAttempt(id);
  drafts.set(id, currentAnswer());
  const mirror = byId("draft-mirror");
  if (mirror && mirror !== document.activeElement) mirror.value = draftField.value;
  saveErrors.delete(id);
  saveDraftBackup();
  refreshSaveLabel(id);
  if (byId("compare").open) drawComparison();
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => void flushDraft(id), 280);
}

// La firma es el JSON exacto que se va a enviar, sin el UUID. También
// permite recuperar la autoevaluación si se perdió la respuesta al POST.
function readPendingAttempt(id) {
  try {
    return JSON.parse(localStorage.getItem(attemptKey(id))) ?? pendingAttempts.get(id);
  } catch {
    return pendingAttempts.get(id);
  }
}

function discardPendingAttempt(id, confirmedId) {
  const pending = pendingAttempts.get(id);
  if (!pending || (confirmedId && pending.attemptId !== confirmedId)) return;
  pendingAttempts.delete(id);
  try {
    if (JSON.parse(localStorage.getItem(attemptKey(id)))?.attemptId === pending.attemptId)
      localStorage.removeItem(attemptKey(id));
  } catch { /* El navegador puede restringir el almacenamiento. */ }
  if (!confirmedId && selected?.id === id) setFeedback("");
}

function pendingAttemptDataForTopic(id) {
  const pending = readPendingAttempt(id);
  if (!pending) return null;
  let data;
  try { data = JSON.parse(pending.signature); } catch { return null; }
  if (data?.topicId !== id || data.draft !== currentAnswer() ||
      (data.batchId ?? null) !== activeBatchId(id) || !["solved", "reinforce"].includes(data.status)) {
    return null;
  }
  if ("rubricScores" in data) {
    const rubric = validTopicRubric(selected?.id === id ? selected : null);
    const validScores = Array.isArray(data.rubricScores) && rubric &&
      data.rubricScores.length === rubric.length &&
      data.rubricScores.every(value => Number.isInteger(value) && value >= 0 && value <= (selected.practice.rubricMax ?? 2));
    if (!validScores) return null;
  }
  return { pending, data };
}

function restorePendingAttempt(id) {
  const pending = readPendingAttempt(id);
  if (!pending) return;
  pendingAttempts.set(id, pending);
  const valid = pendingAttemptDataForTopic(id);
  if (!valid) {
    discardPendingAttempt(id);
    return;
  }
  const { data } = valid;
  assessment.value = data.status;
  byId("error-cause").value = data.errorCause || "";
  byId("failed-step").value = data.failedStep || "";
  byId("prevention-rule").value = data.preventionRule || "";
  if (data.variantId) chooseVariant(data.variantId, { remember: false });
  if (Array.isArray(data.rubricScores)) restoreRubricScores(data.rubricScores);
  byId("external-aid").checked = data.helpExternal;
  byId("attempt-medium").value = data.medium;
  byId("paper-page").value = data.page;
  if (byId("paper-page-mirror")) byId("paper-page-mirror").value = data.page;
  if (data.solutionSeen) sessionSolutions.set(id, Symbol());
  updateErrorCauseControls();
  updateMediumControls();
  setFeedback("Falta confirmar este intento. Pulsa «Registrar intento» para reintentar.", true);
}

function prepareAttempt(payload) {
  const id = payload.topicId;
  const signature = JSON.stringify(payload);
  const previous = readPendingAttempt(id);
  const attemptId = previous?.attemptId && previous.signature === signature ? previous.attemptId : crypto.randomUUID();
  const pending = {attemptId, signature};
  pendingAttempts.set(id, pending);
  try {
    localStorage.setItem(attemptKey(id), JSON.stringify(pending));
  } catch {
    // En modo restringido solo es posible reintentar desde esta pestaña.
    pending.volatile = true;
  }
  return attemptId;
}

async function registerAttempt(event) {
  event.preventDefault();
  if (recording || !assessment.value || !selected) return;
  const rubricCheck = readRubricSubmission();
  if (rubricCheck.state === "incomplete") {
    byId("attempt-message").dataset.rubricError = "true";
    setFeedback("Completa todos los criterios de la rúbrica o pulsa «Descartar rúbrica» antes de registrar.", true);
    return;
  }
  delete byId("attempt-message").dataset.rubricError;
  const topic = selected;
  const answer = currentAnswer();
  const status = assessment.value;
  const medium = byId("attempt-medium").value;
  const page = medium === "paper" ? byId("paper-page").value : "";
  const solutionConsulted = sessionSolutions.get(topic.id);
  const helpExternal = byId("external-aid").checked;
  const batchId = activeBatchId(topic.id);
  const solutionSeen = Boolean(solutionConsulted);
  const errorCause = status === "reinforce" ? byId("error-cause").value : "";
  const failedStep = status === "reinforce" && byId("failed-step").value.trim();
  const preventionRule = status === "reinforce" && byId("prevention-rule").value.trim();
  const payload = { topicId: topic.id, draft: answer, status, solutionSeen, medium, page,
    ...(activeVariant ? { variantId: activeVariant.id, variantLabel: activeVariant.label } : {}),
    ...(failedStep ? { failedStep } : {}), ...(preventionRule ? { preventionRule } : {}),
    ...(rubricCheck.scores ? { rubricScores: rubricCheck.scores } : {}),
    helpExternal, helpTracking: true, ...(errorCause ? { errorCause } : {}), ...(batchId ? { batchId } : {}) };
  recording = true;
  registerButton.disabled = true;
  registerButton.textContent = "Registrando…";
  setFeedback("");
  clearTimeout(draftTimer);
  void flushDraft(topic.id);
  try {
    flushVisible();
    const widget = await getWidget(topic.id);
    await saveWidget(widget);
    payload.revision = widget.revision;
    const attemptId = prepareAttempt(payload);
    await send("attempt", { ...payload, attemptId });
    discardPendingAttempt(topic.id, attemptId);
    confirmedDrafts.add(topic.id);
    saveErrors.delete(topic.id);
    if (drafts.get(topic.id) === answer) drafts.delete(topic.id);
    saveDraftBackup();
    if (sessionSolutions.get(topic.id) === solutionConsulted) sessionSolutions.delete(topic.id);
    if (selected?.id === topic.id) {
      assessment.value = "";
      clearErrorFields();
      clearRubric(false);
      solutionSection.open = false;
      byId("external-aid").checked = false;
      const savedAttempt = stateFor(topic.id).attempts.at(-1);
      setAidReview(savedAttempt);
      const following = nextPending();
      byId("next-pending").hidden = !pendingSession || !following;
      const finished = pendingSession && !following && !pendingTopics().length;
      const outcome = status === "solved" ? "Resuelto" : "Por reforzar";
      const aid = classifyAttemptAid(savedAttempt);
      const notes = [];
      if (status === "solved") {
        if (aid.assisted) notes.push("Con ayuda previa · volverá a repaso en 2 días.");
        else if (topicPendingDeferredCheck(topic)) {
          const hasVariants = (topic.variants?.length || 0) > 1;
          notes.push("Sin ayuda previa · comprobación diferida pendiente (1/2): repite otro día" +
            (hasVariants ? " y en otra variante" : "") + " sin ayuda para archivar el error activo.");
        } else {
          notes.push("Sin ayuda previa.");
        }
      } else {
        notes.push("Volverá a repaso en 1 día.");
      }
      if (finished) notes.push("Completaste los pendientes.");
      const resumen = () => idiomaUI.texto("Guardaste «{titulo}» como «{estado}».",
        {titulo: topic.title, estado: idiomaUI.texto(outcome)}) + " " + notes.map(n => idiomaUI.texto(n)).join(" ");
      setFeedback(resumen());
      byId("attempt-message").resumen = resumen;
      updateErrorCauseControls();
      byId("attempt-message").classList.add("confirmed");
      byId("review-solution").hidden = !topic.solution?.length;
      if (byId("attempt-create-card")) byId("attempt-create-card").hidden = false;
      if (finished) pendingSession = false;
    }
  } catch {
    if (selected?.id === topic.id) {
      const warning = pendingAttempts.get(topic.id)?.volatile ? " No recargues la página porque el navegador bloqueó el guardado local." : "";
      setFeedback("El intento sigue pendiente. Pulsa «Registrar intento» para reintentar." + warning, true);
    }
  } finally {
    recording = false;
    registerButton.disabled = false;
    registerButton.textContent = "Registrar intento";
    refreshSaveLabel(topic.id);
  }
}

async function init() {
  const loadStatus = byId("load-status");
  try {
    const initialData = await datosIniciales;
    if (initialData.error) throw initialData.error;
    [catalog, progress] = initialData;
    configurarZona(progress.timeZone);
    function formatoFecha() {
      dateTime = new Intl.DateTimeFormat(idiomaUI.region(), {dateStyle:"medium", timeStyle:"short", timeZone:zonaEstudio});
    }
    formatoFecha();
    window.addEventListener("idioma", () => {
      formatoFecha();
      const aviso = byId("attempt-message");
      if (aviso.resumen) aviso.textContent = aviso.resumen();
      renderHistory(reportTopics());
    });
    // Compatibilidad declarativa sin modificar los materiales de las colecciones archivadas.
    for (const course of catalog.collections)
      for (const topic of course.topics) topic.practice ??= catalog.legacyPractice?.[topic.id];
    collections = catalog.collections.filter((item) => !item.archived);
    archivedCollections = catalog.collections.filter((item) => item.archived);
    if (!collections.length) throw new Error("No hay repasos disponibles.");
    let initial = collections.find((item) => item.topics.some((topic) => topic.id === progress.lastTopic));
    const courseParam = new URLSearchParams(location.search).get("curso");
    initial = collections.find(c => c.id === courseParam)
      || archivedCollections.find(c => c.id === courseParam)
      || initial || collections[0];
    byId("collection-select").addEventListener("change", (event) => {
      const reporting = document.body.dataset.vista === "progreso";
      if (reporting) {
        allCourses = event.target.value === "";
        if (allCourses) {
          const url = new URL(location.href);
          url.searchParams.delete("curso");
          history.replaceState(null, "", url);
          updateOverview();
          return;
        }
      }
      const target = catalog.collections.find((item) => item.id === event.target.value);
      if(target) {
        selectCollection(target, !reporting);
        const url = new URL(location.href);
        url.searchParams.set("curso",target.id);
        if(document.body.dataset.vista==="practica") url.hash=selected ? topicHash(target,selected) : "herramientas";
        else if (url.hash.startsWith("#lamina/")) url.hash="herramientas";
        history.replaceState(null,"",url);
        showRoute();
      }
    });
    setupPractice();
    setupErrors();
    setupResourceLibrary();
    setupEditor();
    if (location.hash && location.hash !== "#ejercicio") document.body.dataset.vista="biblioteca";
    selectCollection(initial);
    byId("workspace").hidden = false;
    loadStatus.hidden = true;
    showRoute();
    const validIds = new Set(catalog.collections.flatMap((item) => item.topics.map((topic) => topic.id)));
    for (const id of drafts.keys()) {
      if (validIds.has(id)) void flushDraft(id);
      else drafts.delete(id);
    }
    saveDraftBackup();
  } catch {
    loadStatus.textContent = "No se pudo cargar el repaso. ";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "small-button";
    retry.textContent = "Volver a cargar";
    retry.addEventListener("click", () => location.reload());
    loadStatus.append(retry);
  }
}

async function exportReview(event) {
  const status = byId("review-status");
  const link = event.currentTarget;
  status.hidden = true;
  const pendingWork = [...widgets.values()].filter(w => w.dirty || w.queue);
  if (!drafts.size && !pendingWork.length) return;
  event.preventDefault();
  clearTimeout(draftTimer);
  const saved = await Promise.all([
    ...[...drafts.keys()].map(flushDraft),
    ...pendingWork.map(widget => saveWidget(widget).then(() => true, () => false)),
  ]);
  if (saved.every(Boolean) && !drafts.size) {
    link.click();
  } else {
    status.textContent = "Hay borradores pendientes. Reintenta el guardado y vuelve a exportar.";
    status.dataset.error = "true";
    status.hidden = false;
  }
}

/* Events */
searchField.addEventListener("input", updateRows);
stateFilter.addEventListener("change", updateRows);
byId("resume-button").addEventListener("click", () => selectTopic(resumeTopic(), true));
draftField.addEventListener("input", handleDraft);
draftField.addEventListener("blur", () => {
  if (selected) void flushDraft(selected.id);
});
retryButton.addEventListener("click", () => void flushDraft(selected.id));
byId("attempt-form").addEventListener("input", () => discardPendingAttempt(selected.id));
byId("attempt-form").addEventListener("submit", registerAttempt);
byId("export-review").addEventListener("click", exportReview);

modalStage.addEventListener("pointerdown", event => {
  modalSwipeStart = event.pointerType === "touch" && modalZoomIndex === 0 ? event.clientX : null;
});
modalStage.addEventListener("pointerup", event => {
  if (modalSwipeStart === null) return;
  const distance = event.clientX - modalSwipeStart;
  modalSwipeStart = null;
  if (Math.abs(distance) > 45) stepResource(distance < 0 ? 1 : -1);
});
modalStage.addEventListener("pointercancel", () => { modalSwipeStart = null; });
byId("modal-prev").addEventListener("click", () => stepResource(-1));
byId("modal-next").addEventListener("click", () => stepResource(1));
byId("modal-zoom-out").addEventListener("click", () => applyModalZoom(modalZoomIndex - 1));
byId("modal-zoom-in").addEventListener("click", () => applyModalZoom(modalZoomIndex + 1));
byId("modal-zoom-reset").addEventListener("click", () => applyModalZoom(0));
byId("modal-close").addEventListener("click", closeResourceModal);
resourceModal.addEventListener("click", (event) => {
  if (event.target === resourceModal) closeResourceModal();
});
resourceModal.addEventListener("close", () => {
  if (resourceModal.open) return;
  ++sheetRequest;
  modalSwipeStart = null;
  const trigger = lastFocusedBeforeModal;
  lastFocusedBeforeModal = null;
  if (!trigger?.isConnected) return;
  trigger.focus({ preventScroll: true });
  const rect = trigger.getBoundingClientRect();
  if (rect.bottom < 0 || rect.top >= innerHeight) trigger.scrollIntoView({ block: "center" });
  const cover = trigger.querySelector(".resource-cover");
  if (cover) entrar(cover, { opacity: .6 }, 180);
});
resourceModal.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    stepResource(-1);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    stepResource(1);
  }
});

window.addEventListener("pagehide", saveDraftBackup);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && selected) void flushDraft(selected.id);
});

const errorLabels = { concepto:"Concepto", calculo:"Cálculo / signo", planteamiento:"Planteamiento", formula:"Fórmula" };
let errorStatus = "active";

function setupErrors() {
  const filter = byId("error-filter");
  for (const [value, label] of Object.entries(errorLabels)) filter.add(new Option(label, value));
  filter.onchange = () => renderErrors(reportTopics());
  for (const btn of byId("error-state").children) btn.onclick = () => {
    errorStatus = btn.dataset.status;
    byId("error-feedback").textContent = "";
    renderErrors(reportTopics());
  };
}

function renderErrors(topics) {
  const list = byId("error-list");
  const active = errorStatus === "active";
  byId("errors-title").textContent = active ? "Errores activos" : "Errores archivados";
  for (const btn of byId("error-state").children)
    btn.setAttribute("aria-pressed", String(btn.dataset.status === errorStatus));
  const entries = [];
  const filter = byId("error-filter").value;
  for (const topic of topics) {
    const causes = new Map();
    for (const attempt of stateFor(topic.id).attempts) {
      const detail = attempt.errorDetail;
      if (!detail || (filter && detail.cause !== filter)) continue;
      const previous = causes.get(detail.cause);
      causes.set(detail.cause, {topic,attempt,count:(previous?.count || 0)+1});
    }
    for (const item of causes.values()) if (item.attempt.errorDetail.status === errorStatus) entries.push(item);
  }
  list.replaceChildren();
  for (const {topic,attempt,count} of entries.sort((a,b) => b.attempt.id-a.attempt.id)) {
    const detail = attempt.errorDetail;
    const row = document.createElement("li");
    const text = document.createElement("div");
    const link = document.createElement("a");
    link.href = topicHash(ownerOf(topic),topic);
    link.textContent = reportAll() ? reportTitle(topic) : topic.shortTitle || topic.title;
    const meta = document.createElement("p");
    meta.className = "error-meta";
    meta.textContent = [errorLabels[detail.cause] || "Sin etiqueta", count + (count === 1 ? " vez" : " veces"),
      errorStreakText(topic, detail)].join(" · ");
    text.append(link, meta);
    for (const [label, value] of [["Paso", detail.failedStep], ["Regla", detail.preventionRule]]) {
      if (!value) continue;
      const line = document.createElement("p");
      line.textContent = label + " · " + value;
      text.append(line);
    }
    const toggle = makeButton(active ? "Archivar error" : "Reactivar", "tool-link", async () => {
      toggle.disabled = true;
      try {
        await send("error_status", { topicId: topic.id, attemptId: attempt.id, status: active ? "archived" : "active" });
        byId("error-feedback").textContent = link.textContent + (active ? " · Error archivado." : " · Error reactivado.");
        byId("error-state").querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
      } catch {
        toggle.disabled = false;
        byId("error-feedback").textContent = "No se guardó el cambio. Vuelve a intentarlo.";
      }
    });
    const actionsWrap = document.createElement("div");
    actionsWrap.className = "error-row-actions";
    if (window.TarjetasContexto) {
      const cardBtn = makeButton("Crear tarjeta", "tool-link", () => {
        const owner = ownerOf(topic);
        TarjetasContexto.abrirCompositor({
          courseId: owner.id,
          courseLabel: owner.course || owner.title,
          topicId: topic.id,
          topicTitle: topic.title,
          variantId: attempt.variantId || "",
          variantLabel: attempt.variantLabel || "",
          sourceKind: "error",
          errorCause: detail.cause || "",
          errorAttemptId: attempt.id,
          createdWithHelp: true,
          suggestedFront: detail.failedStep
            ? `${detail.failedStep} (${topic.shortTitle || topic.title})`
            : `¿Qué debes verificar en ${topic.shortTitle || topic.title}?`,
          suggestedBack: detail.preventionRule || topic.keyFact || "",
        });
      });
      actionsWrap.append(cardBtn);
    }
    actionsWrap.append(toggle);
    row.append(text, actionsWrap);
    list.append(row);
  }
  if (!entries.length) {
    const empty = document.createElement("li");
    empty.textContent = filter ? "Sin errores para esta causa." : active
      ? "Al marcar Por reforzar, anota la causa o el paso que quieras repasar."
      : "Aquí aparecen los errores archivados o comprobados sin ayuda en 2 días distintos (y en variantes distintas cuando el bloque tiene variantes).";
    list.append(empty);
  }
}

void init();
