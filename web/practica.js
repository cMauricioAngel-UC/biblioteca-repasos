"use strict";

let pendingSession = false;
let comparisonKey = "";
let historyComparisonKey = "";
let activeWorkMode = "board";
const selectionStorageKey = prefijoDemo + "biblioteca-repasos-seleccion-v1";
const rememberedSelection = loadPracticeSelection();
let activePartKey = null;
let activeRubric = null;
let rubricValues = [];

function loadPracticeSelection() {
  try {
    const raw = JSON.parse(localStorage.getItem(selectionStorageKey) || "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return new Map();
    const map = new Map();
    for (const [topicId, value] of Object.entries(raw)) {
      if (!value || typeof value !== "object") continue;
      const entry = {};
      if (typeof value.variantId === "string" && value.variantId) entry.variantId = value.variantId;
      if (typeof value.part === "string" && value.part) entry.part = value.part;
      if (entry.variantId || entry.part) map.set(topicId, entry);
    }
    return map;
  } catch {
    return new Map();
  }
}

function getPracticeSelection(topicId) {
  return rememberedSelection.get(topicId) || null;
}

function savePracticeSelection(topicId, patch) {
  if (!topicId) return;
  const current = { ...(rememberedSelection.get(topicId) || {}) };
  if ("variantId" in patch) {
    if (patch.variantId) current.variantId = patch.variantId;
    else delete current.variantId;
  }
  if ("part" in patch) {
    if (patch.part) current.part = patch.part;
    else delete current.part;
  }
  if (current.variantId || current.part) rememberedSelection.set(topicId, current);
  else rememberedSelection.delete(topicId);
  try {
    if (rememberedSelection.size) {
      localStorage.setItem(selectionStorageKey, JSON.stringify(Object.fromEntries(rememberedSelection)));
    } else {
      localStorage.removeItem(selectionStorageKey);
    }
  } catch {
    // Degradación en memoria cuando el navegador restringe el almacenamiento local.
  }
}

function validTopicRubric(topic) {
  const rubric = topic?.practice?.rubric;
  if (!Array.isArray(rubric) || rubric.length < 3 || rubric.length > 5) return null;
  if (!rubric.every(item => typeof item === "string" && item.trim().length > 0)) return null;
  return rubric;
}

function updateRubricUI() {
  const section = byId("rubric-section");
  if (!activeRubric) {
    section.hidden = true;
    return;
  }
  const answered = rubricValues.filter(value => value !== null).length;
  const total = activeRubric.length;
  const summary = byId("rubric-summary");
  if (answered === 0) summary.textContent = "Sin evaluar";
  else if (answered < total) summary.textContent = `${answered}/${total} criterios · completa todos o descarta`;
  else if (selected.practice.rubricMax === 3) summary.textContent = "Revisión completa";
  else summary.textContent = `${rubricScoreTotal(rubricValues)}/${total * 2} pts (${total}/${total})`;
  const next = byId("rubric-next");
  next.hidden = answered !== total || selected.practice.rubricMax !== 3;
  if (!next.hidden) {
    const k = rubricValues.indexOf(Math.min(...rubricValues));
    next.textContent = rubricValues[k] < 3
      ? `Para tu siguiente versión, revisa el criterio ${k+1}. ${activeRubric[k]} Cita la frase que lo demuestra.`
      : "Contrasta la versión final con el esquema y conserva una cita por criterio.";
  }
  byId("rubric-clear").hidden = answered === 0;
  const rows = byId("rubric-list").children;
  for (let i = 0; i < total; i++) {
    const value = rubricValues[i];
    const row = rows[i];
    if (!row) continue;
    if (value !== null || answered === 0) row.removeAttribute("data-incomplete");
    const buttons = row.querySelectorAll('[role="radio"]');
    buttons.forEach((button, optionIndex) => {
      const checked = value === optionIndex;
      button.setAttribute("aria-checked", String(checked));
      button.tabIndex = value === null ? (optionIndex === 0 ? 0 : -1) : (checked ? 0 : -1);
    });
  }
}

function setRubricScore(index, score, { fromUser = true, focus = false } = {}) {
  if (!activeRubric || index < 0 || index >= activeRubric.length) return;
  rubricValues[index] = score;
  if (fromUser && selected) {
    discardPendingAttempt(selected.id);
    if (byId("attempt-message").dataset.rubricError === "true") {
      delete byId("attempt-message").dataset.rubricError;
      setFeedback("");
    }
  }
  updateRubricUI();
  if (focus) {
    byId("rubric-list").children[index]?.querySelectorAll('[role="radio"]')[score]?.focus();
  }
}

function clearRubric(fromUser = false) {
  if (!activeRubric) return;
  rubricValues = activeRubric.map(() => null);
  for (const row of byId("rubric-list").children) row.removeAttribute("data-incomplete");
  if (fromUser && selected) {
    discardPendingAttempt(selected.id);
    if (byId("attempt-message").dataset.rubricError === "true") {
      delete byId("attempt-message").dataset.rubricError;
      setFeedback("");
    }
  }
  updateRubricUI();
}

function renderRubric(topic) {
  const section = byId("rubric-section");
  const list = byId("rubric-list");
  list.replaceChildren();
  activeRubric = validTopicRubric(topic);
  rubricValues = activeRubric ? activeRubric.map(() => null) : [];
  section.hidden = !activeRubric;
  if (!activeRubric) return;
  const formative = topic.practice.rubricMax === 3;
  const labels = formative ? writingLabels : rubricScoreLabels;
  byId("rubric-anchors").textContent = formative
    ? "0 si falta, 1 si se menciona, 2 si se desarrolla y 3 si puedes justificarlo con una cita precisa del texto."
    : "0 si falta, 1 si se propone sin justificar y 2 si se demuestra con evidencia del caso.";
  activeRubric.forEach((criterion, index) => {
    const item = document.createElement("li");
    item.className = "rubric-item";
    const text = document.createElement("p");
    text.className = "rubric-criterion";
    text.id = "rubric-criterion-" + index;
    if (typeof renderMathInto === "function") renderMathInto(text, criterion);
    else text.textContent = criterion;
    const group = document.createElement("div");
    group.className = "rubric-scale";
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-labelledby", text.id);
    labels.forEach((label, score) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "rubric-choice";
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-checked", "false");
      btn.dataset.score = String(score);
      btn.tabIndex = score === 0 ? 0 : -1;
      const num = document.createElement("span");
      num.className = "rubric-num";
      num.textContent = String(score);
      btn.append(num, " ", label);
      btn.addEventListener("click", () => setRubricScore(index, score, { fromUser: true }));
      btn.addEventListener("keydown", event => {
        const count = labels.length;
        let next = null;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (score + 1) % count;
        else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (score + count - 1) % count;
        else if (event.key === "Home") next = 0;
        else if (event.key === "End") next = count - 1;
        else if (event.key === " " || event.key === "Enter") next = score;
        if (next === null) return;
        event.preventDefault();
        setRubricScore(index, next, { fromUser: true, focus: true });
      });
      group.append(btn);
    });
    item.append(text, group);
    list.append(item);
  });
  updateRubricUI();
}

function restoreRubricScores(scores) {
  if (!activeRubric || !Array.isArray(scores) || scores.length !== activeRubric.length) return;
  if (!scores.every(value => Number.isInteger(value) && value >= 0 && value <= (selected.practice.rubricMax ?? 2))) return;
  rubricValues = [...scores];
  updateRubricUI();
}

function readRubricSubmission() {
  if (!activeRubric) return { state: "none", scores: null };
  const answered = rubricValues.filter(value => value !== null).length;
  if (answered === 0) return { state: "omitted", scores: null };
  if (answered < activeRubric.length) {
    const firstMissing = rubricValues.indexOf(null);
    const rows = byId("rubric-list").children;
    rubricValues.forEach((value, index) => {
      if (value === null) rows[index]?.setAttribute("data-incomplete", "true");
      else rows[index]?.removeAttribute("data-incomplete");
    });
    rows[firstMissing]?.querySelector('[role="radio"]')?.focus();
    return { state: "incomplete", scores: null };
  }
  return { state: "complete", scores: [...rubricValues] };
}

function isEmbeddedSplit(topic) {
  return topic?.practice?.mode === "guided-graph";
}

function setRailCollapsed(collapsed) {
  const rail = byId("work-record");
  const toggle = byId("toggle-rail");
  if (!rail || !toggle) return;
  rail.dataset.collapsed = String(collapsed);
  toggle.setAttribute("aria-expanded", String(!collapsed));
  const state = toggle.querySelector(".rail-toggle-state");
  if (state) state.textContent = collapsed ? "Mostrar" : "Plegar";
}

function setWorkMode(mode) {
  const embedded = isEmbeddedSplit(selected);
  activeWorkMode = embedded ? "board" : mode;
  byId("work-panel").hidden = activeWorkMode !== "board";
  byId("text-workspace").hidden = activeWorkMode !== "text";
  byId("paper-workspace").hidden = activeWorkMode !== "paper";
  for (const btn of document.querySelectorAll("[data-work-mode]")) {
    btn.setAttribute("aria-pressed", String(btn.dataset.workMode === activeWorkMode));
  }
  if (activeWorkMode === "text") {
    byId("draft-mirror").value = draftField.value;
  } else if (activeWorkMode === "paper") {
    if (byId("attempt-medium").value !== "paper") {
      byId("attempt-medium").value = "paper";
      updateMediumControls();
    }
    byId("paper-page-mirror").value = byId("paper-page").value;
  } else if (activeWorkMode === "board") {
    requestAnimationFrame(() => byId("work-panel").querySelector("iframe")?.contentWindow?.refreshDrawing?.());
  }
}

function showRoute() {
  let target = location.hash.slice(1);
  if (baseDemo && target === "tanda") target = "progreso";
  if (target.startsWith("bloque/") && (collections.length || archivedCollections.length)) {
    const all = [...collections, ...archivedCollections];
    const parts = target.split("/");
    const c = all.find(item => encodeURIComponent(item.id) === parts[1]);
    const t = c?.topics.find(item => encodeURIComponent(item.id) === parts[2]);
    if (t && (selected?.id !== t.id || collection?.id !== c.id)) {
      if (collection?.id !== c.id) selectCollection(c);
      selectTopic(t, false);
    }
  }
  if (!collection) return;
  const qs = new URLSearchParams(location.search);
  for (const key of [...qs.keys()]) if (!["q", "area", "orden"].includes(key)) qs.delete(key);
  const home = "/" + (qs.size ? "?" + qs : "");
  qs.set("curso", collection.id);
  const topics = "/?" + qs;
  for (const link of document.querySelectorAll('[data-return="courses"],.brand,[data-nav="cursos"]')) link.href = home;
  for (const link of document.querySelectorAll('[data-return="course"],[data-nav="biblioteca"],#change-topic')) link.href = topics;
  const courseCrumb = document.querySelector('.practice-crumb [data-return="course"]');
  const courseLabel = String(collection.course || collection.title || "").trim();
  courseCrumb.textContent = courseLabel;
  const crumbSeparators = document.querySelectorAll(".practice-crumb > span");
  crumbSeparators[0].hidden = !courseLabel;
  courseCrumb.hidden = !courseLabel;
  crumbSeparators[1].hidden = !courseLabel;
  const crumb = byId("crumb-block");
  const blockTitle = selected?.shortTitle || selected?.title || "Práctica";
  let blockLabel = blockTitle.split(/[,：:]/, 1)[0].trim();
  if (blockLabel.length > 32) {
    const cut = blockLabel.slice(0, 31).lastIndexOf(" ");
    blockLabel = blockLabel.slice(0, cut > 16 ? cut : 31).trimEnd() + "…";
  }
  crumb.textContent = blockLabel;
  if (blockLabel === blockTitle) crumb.removeAttribute("title");
  else crumb.title = blockTitle;
  if (!target || target === "cursos" || target === "biblioteca") {
    location.replace(target === "biblioteca" ? topics : home);
    return;
  }
  if (!selected && (target === "ejercicio" || target.startsWith("bloque/"))) {
    target = "herramientas";
    history.replaceState(null, "", "#" + target);
  }
  const library = ["herramientas", "bloques", "recursos-visuales"].includes(target) || target.startsWith("lamina/");
  const nav = (target === "progreso" || target === "tarjetas") ? "progreso" : target === "tanda" ? "tanda" : library ? "biblioteca" : "ejercicio";
  document.body.dataset.vista = nav === "ejercicio" ? "practica" : nav;
  for (const link of document.querySelectorAll("[data-nav]")) {
    if (link.dataset.nav === nav) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  syncReportFilter();
  positionFilters(nav === "biblioteca");
  renderBatch();
  if (nav === "progreso") {
    updateOverview();
    for (const counter of document.querySelectorAll(".study-totals [data-changed]")) {
      entrar(counter, { opacity: .6, transform: "translateY(4px)" }, 180);
      counter.removeAttribute("data-changed");
    }
  }
  if (nav === "ejercicio") {
    if (progress.lastTopic !== selected.id && recentTopics.get(collection.id) !== selected.id)
      void rememberTopic(selected.id);
    void presentWorkshop();
  }
  if (target.startsWith("lamina/")) {
    const index = currentResources().findIndex(r => encodeURIComponent(r.id) === target.split("/")[2]);
    if (index >= 0) {
      showResource(index);
      if (!resourceModal.open) openResourceModal(byId("resource-library").querySelectorAll("button")[index], true);
    }
  }
  if (target === "bloques") byId("topic-catalog").scrollIntoView({ block: "start" });
  else if (target === "recursos-visuales") resourcesSection.scrollIntoView();
  else window.scrollTo(0, 0);
}

function setupPractice() {
  setupHelpPanels();
  byId("toggle-rail").addEventListener("click", () => {
    setRailCollapsed(byId("work-record").dataset.collapsed !== "true");
  });
  byId("toggle-desk-rail")?.addEventListener("click", () => {
    const split = byId("practice-split");
    const wide = split.classList.toggle("practice-split--wide-canvas");
    const btn = byId("toggle-desk-rail");
    btn.setAttribute("aria-pressed", String(wide));
    btn.textContent = wide ? "Mostrar enunciado" : "Ampliar pizarra";
    requestAnimationFrame(() => byId("work-panel").querySelector("iframe")?.contentWindow?.refreshDrawing?.());
  });
  for (const button of document.querySelectorAll("[data-work-mode]")) {
    button.addEventListener("click", () => setWorkMode(button.dataset.workMode));
  }
  byId("return-to-board").addEventListener("click", () => setWorkMode("board"));
  byId("draft-mirror").addEventListener("input", () => {
    draftField.value = byId("draft-mirror").value;
    handleDraft();
  });
  byId("paper-page-mirror").addEventListener("input", () => {
    byId("paper-page").value = byId("paper-page-mirror").value;
    discardPendingAttempt(selected.id);
  });
  byId("paper-page").addEventListener("input", () => {
    byId("paper-page-mirror").value = byId("paper-page").value;
  });

  byId("solution-section").querySelector("summary").addEventListener("click", event => {
    if (solutionSection.open) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (reviewAttemptId !== null) {
      byId("topic-solution").hidden = false;
      solutionSection.open = true;
      void noteAid("solution");
      return;
    }
    const topic = selected;
    const scope = aidScope;
    void hasPracticeWork(topic).then(hasWork => {
      if (selected !== topic || aidScope !== scope) return;
      if (!hasWork) {
        solutionSection.open = true;
        byId("topic-solution").hidden = true;
        byId("solution-check").hidden = false;
        byId("reveal-solution").focus();
        return;
      }
      byId("topic-solution").hidden = false;
      solutionSection.open = true;
      void noteAid("solution");
    });
  }, true);

  const actions = document.querySelector(".practice-actions");
  const copyLink = byId("copy-link");
  let copyLinkTimer;
  function resetCopyLink() {
    clearTimeout(copyLinkTimer);
    copyLink.removeAttribute("data-copied");
  }
  function closeActions() {
    actions.open = false;
    actions.querySelector("summary").focus({ preventScroll: true });
  }
  actions.addEventListener("toggle", () => {
    if (!actions.open) resetCopyLink();
  });
  actions.addEventListener("keydown", event => {
    if (event.key === "Escape" && actions.open) closeActions();
  });
  actions.addEventListener("click", event => {
    const control = event.target.closest("a,button");
    if (control && control.id !== "copy-link") closeActions();
  });
  document.addEventListener("click", event => {
    if (actions.open && !actions.contains(event.target)) actions.open = false;
  });

  const expand = byId("expand-work"), workshop = byId("ejercicio");
  expand.hidden = !document.fullscreenEnabled;
  expand.onclick = async () => {
    try {
      if (document.fullscreenElement === workshop) await document.exitFullscreen();
      else await workshop.requestFullscreen();
    } catch {
      byId("work-status").textContent = "El navegador no pudo cambiar a pantalla completa.";
    }
  };
  document.addEventListener("fullscreenchange", () => {
    const on = document.fullscreenElement === workshop;
    expand.textContent = on ? "Salir de pantalla completa" : "Ampliar taller";
    expand.setAttribute("aria-pressed", String(on));
    requestAnimationFrame(() => byId("work-panel").querySelector("iframe")?.contentWindow?.refreshDrawing?.());
    if (!on) expand.focus({ preventScroll: true });
  });

  byId("attempt-medium").onchange = () => {
    updateMediumControls();
    if (byId("attempt-medium").value === "paper" && !isEmbeddedSplit(selected)) {
      byId("paper-page-mirror").value = byId("paper-page").value;
    }
  };
  byId("self-assess").addEventListener("change", () => {
    if (assessment.value !== "reinforce") clearErrorFields();
    updateErrorCauseControls();
  });
  copyLink.onclick = async () => {
    const link = location.origin + "/web/index.html" + (location.hash.startsWith(topicHash(collection, selected)) ? location.hash : topicHash(collection, selected));
    try {
      await navigator.clipboard.writeText(link);
      byId("work-status").textContent = "Enlace local copiado.";
      clearTimeout(copyLinkTimer);
      copyLink.setAttribute("data-copied", "true");
      copyLinkTimer = setTimeout(() => copyLink.removeAttribute("data-copied"), 1700);
    } catch {
      window.prompt("Copia el enlace del bloque", link);
    }
  };
  byId("help-create-card")?.addEventListener("click", () => openCardFromPractice("practice"));
  byId("attempt-create-card")?.addEventListener("click", () => openCardFromPractice("attempt"));
  byId("options-create-card")?.addEventListener("click", () => openCardFromPractice("practice"));
  byId("backup").onclick = downloadBackup;
  byId("fresh-attempt").onclick = newAttempt;
  byId("retry-work").onclick = () => { const w = widgets.get(visibleTopic); if (w) void saveWidget(w).catch(() => {}); };
  byId("export-work").onclick = () => { const w = widgets.get(visibleTopic); if (w) downloadLocal(new Blob([JSON.stringify(w.payload)], { type: "application/json" }), "desarrollo-" + w.topicId + ".json"); };
  byId("close-saved").onclick = () => byId("saved-work-dialog").close();
  byId("saved-work-dialog").onclose = () => byId("saved-work").replaceChildren();

  const focusButton = byId("focus-toggle");
  const preference = prefijoDemo + "biblioteca-repasos-concentracion";
  try {
    document.body.dataset.concentracion = String(localStorage.getItem(preference) !== "false");
  } catch { /* La práctica también funciona con almacenamiento de navegador restringido. */ }
  focusButton.setAttribute("aria-pressed", document.body.dataset.concentracion);
  focusButton.addEventListener("click", () => {
    const enabled = String(document.body.dataset.concentracion !== "true");
    document.body.dataset.concentracion = enabled;
    focusButton.setAttribute("aria-pressed", enabled);
    try { localStorage.setItem(preference, enabled); } catch { /* Solo para esta sesión. */ }
  });
  byId("practice-resource").addEventListener("click", event => {
    syncResourceToTopic(selected.id);
    openResourceModal(event.currentTarget);
  });
  byId("practice-pending").addEventListener("click", () => {
    const target = reportTopics().find(t => t.id === byId("practice-pending").dataset.topic);
    if (target && ownerOf(target) !== collection) selectCollection(ownerOf(target));
    pendingSession = reviewQueue(collection.topics).length ? "due" : "reinforce";
    const first = pendingTopics()[0];
    if (first) {
      selectTopic(first, true);
      setFeedback(pendingSession === "due" ? "Repasos de hoy, por orden de vencimiento."
        : "Practicando los bloques por reforzar de este curso.");
    } else {
      pendingSession = false;
      selectTopic(resumeTopic(), true);
    }
  });
  byId("next-pending").addEventListener("click", () => {
    const next = nextPending();
    if (next) selectTopic(next, true);
  });
  for (const id of ["compare-left", "compare-right"]) byId(id).addEventListener("change", drawComparison);
  byId("history-compare-topic").addEventListener("change", () => syncHistoryCompareAttempts());
  for (const id of ["history-compare-left", "history-compare-right"]) {
    byId(id).addEventListener("change", drawHistoryComparison);
  }
  byId("rubric-clear").addEventListener("click", () => clearRubric(true));
  byId("next-variant").addEventListener("click", () => {
    if (!selected?.variants || selected.variants.length < 2 || recording) return;
    const variants = selected.variants;
    const current = Math.max(0, variants.indexOf(activeVariant));
    const nextIndex = (current + 1) % variants.length;
    const next = variants[nextIndex];
    discardPendingAttempt(selected.id);
    resetAidReview();
    chooseVariant(next.id, { remember: true, initialPart: null });
    byId("variant-status").textContent =
      `Variante cambiada a ${next.label} (${nextIndex + 1} de ${variants.length}).`;
  });
  byId("review-solution").addEventListener("click", () => {
    const last = stateFor(selected.id).attempts.at(-1);
    if (!last) return;
    if (last.variantId) chooseVariant(last.variantId, { remember: false });
    setAidReview(last);
    showPracticePanel("ayuda");
    solutionSection.open = true;
    void noteAid("solution");
    solutionSection.querySelector("summary").focus();
  });
  byId("reveal-solution").addEventListener("click", () => {
    byId("solution-check").hidden = true;
    byId("topic-solution").hidden = false;
    solutionSection.open = true;
    void noteAid("solution");
    solutionSection.querySelector("summary").focus();
  });
  byId("return-to-practice").addEventListener("click", () => {
    byId("solution-check").hidden = true;
    byId("topic-solution").hidden = false;
    solutionSection.open = false;
    showPracticePanel("enunciado", true);
  });
  byId("trace-fields").addEventListener("change", changeTrace);
  for (const link of document.querySelectorAll("[data-nav]")) {
    link.addEventListener("click", event => {
      if (link.pathname === location.pathname && link.hash === location.hash) {
        event.preventDefault();
        showRoute();
      }
    });
  }
  document.addEventListener("click", async event => {
    const link = event.target.closest("a[href]");
    if (!link || link.origin !== location.origin || !["/", "/web/libros/index.html"].includes(link.pathname) || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    try {
      await flushAllWork();
      if ((await Promise.all([...drafts.keys()].map(flushDraft))).includes(false)) throw Error();
      await writeQueue;
      location.assign(link.href);
    } catch {
      const status = byId("work-status");
      status.textContent = "Hay un guardado pendiente. Reintenta antes de salir o descarga tu copia.";
      status.scrollIntoView({ block: "center" });
    }
  });
  window.addEventListener("hashchange", showRoute);
}

function updateMediumControls() {
  const paper = byId("attempt-medium").value === "paper";
  byId("page-label").hidden = !paper;
  byId("draft-help").hidden = !paper;
  byId("draft").setAttribute("aria-describedby", paper ? "draft-help save-message" : "save-message");
}

function updateErrorCauseControls() {
  const show = assessment.value === "reinforce";
  byId("error-cause-field").hidden = !show;
  const previous = stateFor(selected.id).attempts.at(-1);
  const reminder = byId("error-cause-reminder");
  const cause = previous?.status === "reinforce" ? previous.errorCause : "";
  reminder.hidden = !cause;
  reminder.textContent = cause ? `La última vez señalaste: ${errorLabels[cause] || "otra causa"}.` : "";
}

const templateSceneCache = new Map();
const templateCompareFields = ["type", "x", "y", "width", "height", "angle", "text", "points",
  "strokeColor", "backgroundColor", "fillStyle", "strokeWidth", "strokeStyle", "roughness",
  "opacity", "locked", "fileId", "scale"];

async function hasPracticeWork(topic) {
  if (!topic || selected?.id !== topic.id) return false;
  if (currentAnswer().trim()) return true;
  const payload = widgets.get(topic.id)?.payload || {};
  const practice = payload.practice;
  const containsText = value => {
    if (typeof value === "string") return Boolean(value.trim());
    if (Array.isArray(value)) return value.some(containsText);
    if (value && typeof value === "object") return Object.values(value).some(containsText);
    return false;
  };
  if (containsText(practice?.values) || containsText(practice?.questions) || practice?.done?.some(Boolean)) return true;

  const boardKeys = ["board", "floydBoard"];
  for (const key of boardKeys) {
    const scene = payload[key];
    const elements = (scene?.elements || []).filter(element => !element.isDeleted);
    if (!elements.length) continue;
    const template = await templateScene(topic, key);
    if (topic.practiceBoard && key === "board" && !template) continue;
    const baseline = new Map((template?.elements || []).map(element => [element.id,
      JSON.stringify(templateCompareFields.map(field => element[field] ?? null))]));
    if (elements.some(element => baseline.get(element.id) !== JSON.stringify(
      templateCompareFields.map(field => element[field] ?? null)))) return true;
  }
  return false;
}

async function templateScene(topic, boardKey) {
  if (boardKey !== "board" || !topic.practiceBoard) return null;
  const source = typeof topic.practiceBoard === "string" ? topic.practiceBoard : topic.practiceBoard.src;
  if (!source) return null;
  if (!templateSceneCache.has(source)) {
    templateSceneCache.set(source, fetch(source).then(response => response.ok ? response.json() : null).catch(() => null));
  }
  return templateSceneCache.get(source);
}

function pendingTopics() {
  if (pendingSession === "due") return reviewQueue(collection.topics).map(({ topic }) => topic);
  return collection.topics.filter(topic => stateFor(topic.id).attempts.at(-1)?.status === "reinforce");
}

function nextPending() {
  if (pendingSession === "due") return pendingTopics()[0];
  const idx = collection.topics.indexOf(selected);
  const order = [...collection.topics.slice(idx + 1), ...collection.topics.slice(0, idx)];
  return order.find(topic => stateFor(topic.id).attempts.at(-1)?.status === "reinforce");
}

function renderWritingStages(box, stages) {
  const labels = { calentamiento: "Calentamiento", borrador: "Borrador", taller: "Pauta de taller", revision: "Revisión" };
  const step = document.createElement("select");
  step.id = "writing-stage";
  step.setAttribute("aria-label", "Etapa de escritura");
  stages.forEach((stage, i) => step.add(new Option((i + 1) + " · " + labels[stage.id], stage.id)));
  const initial = stages.find(stage => stage.part === activePartKey);
  if (initial) step.value = initial.id;
  const instruction = document.createElement("p");
  instruction.setAttribute("role", "status");
  const action = makeButton("", "tool-link", () => {
    if (step.value === "taller") {
      const rubric = byId("rubric-heading");
      rubric.tabIndex = -1;
      rubric.focus();
    } else {
      setWorkMode("text");
      byId("draft-mirror").focus();
    }
  });
  const next = makeButton("Siguiente etapa", "tool-link", () => {
    step.selectedIndex++;
    displayStage();
    step.focus();
  });
  const actions = document.createElement("div");
  actions.className = "writing-actions";
  actions.append(action, next);
  box.append(step, instruction, actions);
  function displayStage(syncPart = true) {
    const stage = stages[step.selectedIndex];
    instruction.textContent = stage.instruction;
    action.textContent = stage.id === "taller" ? "Ver rúbrica" : "Ir al borrador";
    next.hidden = step.selectedIndex === stages.length - 1;
    // Usar el mismo control del enunciado conserva el seguimiento de ayudas por inciso.
    if (syncPart && stage.part && activePartKey !== stage.part) {
      byId("part-tabs").querySelector('[data-letter="' + stage.part + '"]')?.click();
    }
  }
  function returnToStages() {
    setRailCollapsed(false);
    if (byId("practice-split").classList.contains("practice-split--wide-canvas")) {
      byId("toggle-desk-rail").click();
    }
    byId("practice-protocol").open = true;
    step.focus();
  }
  byId("writing-return").onclick = returnToStages;
  byId("writing-revise").onclick = () => {
    step.value = "revision";
    displayStage();
    returnToStages();
  };
  step.onchange = () => displayStage();
  displayStage(false);
  return part => {
    const current = stages[step.selectedIndex];
    if (!current.part || current.part === part) return;
    const match = stages.find(stage => stage.part === part);
    if (match) {
      step.value = match.id;
      displayStage(false);
    }
  };
}

function renderCaseModule(box, data) {
  const decision = document.createElement("p");
  decision.textContent = data.decision;
  box.append(decision);
  const exhibits = new Map(collection.caseExhibits.map(item => [item.id, item]));
  for (const id of data.exhibitIds) {
    const exhibit = exhibits.get(id);
    const table = document.createElement("table");
    table.createCaption().textContent = exhibit.title;
    const head = table.createTHead().insertRow();
    for (const label of exhibit.columns) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = label;
      head.append(th);
    }
    const body = table.createTBody();
    for (const [label, ...values] of exhibit.rows) {
      const row = body.insertRow();
      const th = document.createElement("th");
      th.scope = "row";
      th.textContent = label;
      row.append(th);
      for (const value of values) row.insertCell().textContent = value;
    }
    box.append(table);
  }
  const deliverable = document.createElement("p");
  deliverable.textContent = data.deliverable;
  box.append(deliverable);
}

function renderProtocol(topic) {
  const { writingStages, caseModule } = topic.practice || {};
  const panel = byId("practice-protocol");
  const box = byId("protocol-content");
  panel.open = false;
  panel.hidden = !writingStages && !caseModule;
  box.replaceChildren();
  for (const id of ["writing-return", "writing-revise"]) {
    byId(id).hidden = !writingStages;
    byId(id).onclick = null;
  }
  if (panel.hidden) return;
  panel.querySelector("summary").textContent = writingStages
    ? "Taller de escritura · " + writingStages.length + " etapas"
    : caseModule.title + " · " + caseModule.exhibitIds.length + (caseModule.exhibitIds.length === 1 ? " anexo" : " anexos");
  if (writingStages) return renderWritingStages(box, writingStages);
  renderCaseModule(box, caseModule);
}

function renderPrompt(topic, initialPart = null) {
  const embedded = isEmbeddedSplit(topic);
  const splitEl = byId("practice-split");
  splitEl.classList.toggle("practice-split--embedded", embedded);
  if (embedded) splitEl.classList.remove("practice-split--wide-canvas");
  const deskRailBtn = byId("toggle-desk-rail");
  if (deskRailBtn) {
    deskRailBtn.hidden = embedded;
    if (embedded) {
      deskRailBtn.setAttribute("aria-pressed", "false");
      deskRailBtn.textContent = "Ampliar pizarra";
    }
  }
  byId("canvas-mode-bar").hidden = embedded;
  byId("panel-enunciado").hidden = embedded;


  byId("draft-help").textContent = "Puedes dejar la respuesta vacía si trabajaste en papel.";

  const container = byId("topic-prompt");
  const parts = byId("prompt-parts");
  const tabs = byId("part-tabs");
  parts.replaceChildren();
  tabs.replaceChildren();
  tabs.hidden = true;
  activePartKey = null;
  byId("recall-help").replaceChildren();
  byId("recall-help").hidden = true;

  if (embedded) {
    renderProtocol(topic);
    container.replaceChildren();
    byId("diagram-frame").hidden = true;
    parts.hidden = true;
    return;
  }

  fillParagraphs("topic-prompt", topic.prompt || []);
  const incisoNodes = [];
  let syncWritingStage;

  for (const paragraph of [...container.children]) {
    const raw = paragraph.dataset.raw || paragraph.textContent;
    const part = raw.match(/^([a-z])\)\s+([\s\S]*)$/);
    if (part) {
      paragraph.className = "prompt-part";
      const marker = document.createElement("strong");
      marker.textContent = part[1] + ")";
      const instruction = document.createElement("span");
      const score = part[2].match(/\s+\(([^()]+ pts?)\)\.?$/);
      const text = score ? part[2].slice(0, score.index) : part[2];
      if (typeof renderMathInto === "function") renderMathInto(instruction, text);
      else instruction.textContent = text;
      if (score) {
        const points = document.createElement("small");
        points.className = "part-points";
        points.textContent = score[1];
        instruction.append(" ", points);
      }
      paragraph.replaceChildren(marker, instruction);
      incisoNodes.push({ letter: part[1], node: paragraph });
      if (topic.diagram) parts.append(paragraph);
    }
  }

  if (topic.practice?.format === "symmetric-lines" && topic.prompt?.[0]) {
    const [intro, ...rows] = topic.prompt[0].split("\n");
    const equations = rows.map(row => row.match(/^(L[₁₂]): (.+)$/));
    if (equations.length && equations.every(Boolean)) {
      const group = document.createElement("div");
      group.className = "equations";
      for (const [, name, equation] of equations) {
        group.append(renderSymmetricLine(name, equation));
      }
      const lead = document.createElement("p");
      lead.textContent = intro;
      container.firstElementChild.replaceWith(lead, group);
    }
  }

  // Pestañas de incisos (01, 02…) cuando el bloque tiene múltiples incisos.
  if (incisoNodes.length >= 2) {
    const tabItems = [
      ...incisoNodes.map((item, i) => {
        const label = String(i + 1).padStart(2, "0");
        return { key: String(i), label, title: `${label} · Inciso ${item.letter}` };
      }),
      { key: "all", label: "Todos", title: "Todos los incisos" },
    ];
    let initialKey = "0";
    if (initialPart === "all") initialKey = "all";
    else if (typeof initialPart === "string" && initialPart) {
      const matched = incisoNodes.findIndex(item => item.letter === initialPart);
      if (matched >= 0) initialKey = String(matched);
    }
    const applyInciso = (key, focus = false, remember = true) => {
      const partValue = key === "all" ? "all" : incisoNodes[Number(key)].letter;
      activePartKey = partValue;
      syncWritingStage?.(partValue);
      if (activeVariant) renderPartAids(key);
      renderRecall(key === "all" ? null : partValue, true);
      for (const btn of tabs.querySelectorAll('[role="tab"]')) {
        const active = btn.dataset.part === key;
        btn.setAttribute("aria-selected", String(active));
        btn.tabIndex = active ? 0 : -1;
        if (active && focus) btn.focus();
      }
      incisoNodes.forEach(({ node }, i) => {
        node.hidden = key !== "all" && key !== String(i);
      });
      if (remember && selected) {
        savePracticeSelection(selected.id, { variantId: activeVariant?.id || null, part: partValue });
      }
    };
    tabItems.forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.role = "tab";
      btn.dataset.part = item.key;
      if (item.key !== "all") btn.dataset.letter = incisoNodes[Number(item.key)].letter;
      const face = document.createElement("span");
      face.className = "part-tab-face";
      face.textContent = item.label;
      btn.append(face);
      btn.setAttribute("aria-label", item.title);
      btn.onclick = () => applyInciso(item.key, false, true);
      btn.onkeydown = event => {
        const keys = { ArrowLeft: (idx + tabItems.length - 1) % tabItems.length, ArrowRight: (idx + 1) % tabItems.length, Home: 0, End: tabItems.length - 1 };
        if (!Object.hasOwn(keys, event.key)) return;
        event.preventDefault();
        applyInciso(tabItems[keys[event.key]].key, true, true);
      };
      tabs.append(btn);
    });
    tabs.hidden = false;
    applyInciso(initialKey, false, false);
  } else if (!activeVariant) {
    activePartKey = incisoNodes[0]?.letter || null;
    renderRecall(incisoNodes[0]?.letter || null, incisoNodes.length > 0);
  }

  syncWritingStage = renderProtocol(topic);
  renderAutomaton(topic, container);
  parts.hidden = !parts.children.length;
  const diagram = byId("diagram-frame");
  const src = topic.diagram || topic.theory?.diagram;
  const imagen = byId("topic-diagram");
  diagram.hidden = !src;
  imagen.alt = topic.diagramAlt || topic.theory?.diagramAlt || topic.title;
  if (src) imagen.src = src;
  else imagen.removeAttribute("src");
  byId("prompt-layout").classList.toggle("with-diagram", Boolean(src));
}

function formatAttemptOption(attempt, index) {
  const rubric = rubricSummaryTag(attempt);
  return "Intento " + (index + 1) + (rubric ? " · " + rubric : "");
}

function updateComparison() {
  if (!selected) return;
  const attempts = stateFor(selected.id).attempts;
  byId("compare").hidden = !attempts.length;
  const key = selected.id + ":" + attempts.length + ":" + (attempts.at(-1)?.id || 0);
  if (key === comparisonKey) return;
  comparisonKey = key;
  if (!attempts.length) return;
  for (const side of ["left", "right"]) {
    const select = byId("compare-" + side);
    const options = attempts.map((attempt, index) => new Option(formatAttemptOption(attempt, index), String(index)));
    select.replaceChildren(...options, new Option("Borrador actual", "draft"));
    select.value = side === "left" ? String(Math.max(0, attempts.length - 2))
      : attempts.length === 1 ? "draft" : String(attempts.length - 1);
  }
  drawComparison();
}

function drawComparison() {
  if (!selected) return;
  const attempts = stateFor(selected.id).attempts;
  const pick = (id) => {
    const value = byId(id).value;
    return value === "draft" ? null : attempts[Number(value)] || null;
  };
  renderComparisonPair({
    key: "practice",
    topic: selected,
    leftAttempt: pick("compare-left"),
    rightAttempt: pick("compare-right"),
    leftBox: byId("compare-left-body"),
    rightBox: byId("compare-right-body"),
    onlyChanges: byId("compare-changes").checked,
    draftText: currentAnswer(),
  });
}

function updateHistoryComparison(topics) {
  const box = byId("history-compare");
  const topicSelect = byId("history-compare-topic");
  const topicLabel = byId("history-compare-topic-label");
  const single = byId("history-compare-single");
  const comparable = (topics || []).filter(topic => stateFor(topic.id).attempts.length >= 2);
  box.hidden = !comparable.length;
  if (!comparable.length) {
    historyComparisonKey = "";
    return;
  }
  const key = comparable.map(t => t.id + ":" + stateFor(t.id).attempts.length + ":" + (stateFor(t.id).attempts.at(-1)?.id || 0)).join("|");
  if (key === historyComparisonKey) return;
  historyComparisonKey = key;
  const prevTopic = topicSelect.value;
  topicSelect.replaceChildren(...comparable.map(t => new Option(t.shortTitle || t.title, t.id)));
  topicSelect.value = comparable.some(t => t.id === prevTopic) ? prevTopic : comparable[0].id;
  topicLabel.hidden = comparable.length < 2;
  single.hidden = comparable.length >= 2;
  single.textContent = comparable[0].title;
  syncHistoryCompareAttempts();
}

function syncHistoryCompareAttempts(leftIndex, rightIndex) {
  const topicId = byId("history-compare-topic").value;
  const topic = reportTopics().find(t => t.id === topicId);
  if (!topic) return;
  const attempts = stateFor(topic.id).attempts;
  if (attempts.length < 2) return;
  const leftDefault = leftIndex ?? Math.max(0, attempts.length - 2);
  const rightDefault = rightIndex ?? (attempts.length - 1);
  for (const [side, selectedIndex] of [["left", leftDefault], ["right", rightDefault]]) {
    const select = byId("history-compare-" + side);
    select.replaceChildren(...attempts.map((attempt, index) => new Option(formatAttemptOption(attempt, index), String(index))));
    select.value = String(selectedIndex);
  }
  drawHistoryComparison();
}

function drawHistoryComparison() {
  const topicId = byId("history-compare-topic").value;
  const topic = reportTopics().find(t => t.id === topicId);
  if (!topic) return;
  const attempts = stateFor(topic.id).attempts;
  if (attempts.length < 2) return;
  renderComparisonPair({
    key: "history",
    topic,
    leftAttempt: attempts[Number(byId("history-compare-left").value)] || attempts[0],
    rightAttempt: attempts[Number(byId("history-compare-right").value)] || attempts.at(-1),
    leftBox: byId("history-compare-left-body"),
    rightBox: byId("history-compare-right-body"),
    onlyChanges: byId("history-compare-changes").checked,
  });
}

function openHistoryComparison(topic, attempt) {
  const attempts = stateFor(topic.id).attempts;
  if (attempts.length < 2) return;
  const box = byId("history-compare");
  box.hidden = false;
  box.open = true;
  byId("history-compare-topic").value = topic.id;
  const idx = attempts.findIndex(item => item.id === attempt.id);
  const left = idx > 0 ? idx - 1 : 0;
  const right = idx > 0 ? idx : attempts.length - 1;
  syncHistoryCompareAttempts(left, right);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  box.scrollIntoView({ block: "nearest", behavior: reduced ? "instant" : "smooth" });
  byId("history-compare-left").focus({ preventScroll: true });
}

let activeVariant = null;
let aidScope = "";

function openCardFromPractice(triggerKind) {
  if (!selected || !collection || !window.TarjetasContexto) return;
  const state = stateFor(selected.id);
  const lastAttempt = state.attempts.at(-1) || null;
  const hasPendingHelp = Boolean(
    sessionSolutions.has(selected.id) ||
    byId("external-aid")?.checked ||
    (Array.isArray(state.draftHelpEvents) && state.draftHelpEvents.length) ||
    (Array.isArray(state.helps) && state.helps.length)
  );
  const isError = triggerKind === "attempt" && lastAttempt?.status === "reinforce";
  const lastWasAssisted = triggerKind === "attempt" && lastAttempt &&
    (lastAttempt.status === "reinforce" || lastAttempt.solutionSeen || lastAttempt.helpExternal ||
      (Array.isArray(lastAttempt.helpEvents) && lastAttempt.helpEvents.some(e => e.phase === "before")));
  const createdWithHelp = Boolean(hasPendingHelp || lastWasAssisted || (!lastAttempt && byId("hint-section")?.open) || (!lastAttempt && byId("guide-section")?.open) || (!lastAttempt && solutionSection?.open));

  let front = "";
  if (activeVariant && Array.isArray(activeVariant.parts) && activeVariant.parts.length) {
    const part = activeVariant.parts.find(p => p.letter === activePartKey) || activeVariant.parts[0];
    front = part?.prompt || "";
  } else if (Array.isArray(selected.prompt) && selected.prompt.length) {
    front = selected.prompt[0];
  } else {
    front = selected.goal || selected.title;
  }
  if (isError && lastAttempt?.errorDetail?.failedStep) {
    front = `${lastAttempt.errorDetail.failedStep} — ${front}`;
  }
  let back = "";
  if (isError && lastAttempt?.errorDetail?.preventionRule) {
    back = lastAttempt.errorDetail.preventionRule;
  } else if (activeVariant && Array.isArray(activeVariant.parts) && activeVariant.parts.length) {
    const part = activeVariant.parts.find(p => p.letter === activePartKey) || activeVariant.parts[0];
    back = [].concat(part?.aids?.solution || part?.aids?.hint || selected.keyFact || []).join(" ");
  } else {
    back = selected.keyFact || [].concat(selected.solution || []).join(" ") || selected.hint || "";
  }
  TarjetasContexto.abrirCompositor({
    courseId: collection.id,
    courseLabel: collection.course || collection.title,
    topicId: selected.id,
    topicTitle: selected.title,
    variantId: activeVariant?.id || "",
    variantLabel: activeVariant?.label || "",
    partKey: activePartKey && activePartKey !== "all" ? activePartKey : "",
    sourceKind: isError ? "error" : "practice",
    errorCause: isError ? (lastAttempt?.errorCause || "") : "",
    errorAttemptId: isError ? (lastAttempt?.id ?? null) : null,
    createdWithHelp,
    suggestedFront: front,
    suggestedBack: back,
  });
}

function clearErrorFields() {
  for (const id of ["error-cause", "failed-step", "prevention-rule"]) byId(id).value = "";
}

function setupVariants(topic) {
  setWorkMode(baseDemo ? "text" : "board");
  setRailCollapsed(false);
  const tabs = byId("variant-tabs");
  const meta = byId("variant-meta");
  const nextButton = byId("next-variant");
  tabs.replaceChildren();
  const variants = topic.variants || [];
  const hasVariants = variants.length > 0;
  tabs.hidden = !hasVariants;
  meta.hidden = !hasVariants;
  byId("variant-source").hidden = !hasVariants;
  nextButton.hidden = variants.length < 2;
  byId("variant-status").textContent = "";
  activeVariant = null;
  aidScope = "";
  const pendingData = typeof pendingAttemptDataForTopic === "function" ? pendingAttemptDataForTopic(topic.id) : null;
  const saved = getPracticeSelection(topic.id);
  if (!hasVariants) return renderPrompt(topic, saved?.part ?? null);
  variants.forEach((variant, i) => {
    const select = () => {
      if (activeVariant === variant || recording) return;
      discardPendingAttempt(topic.id);
      resetAidReview();
      byId("variant-status").textContent = "";
      chooseVariant(variant.id, { remember: true, initialPart: null });
    };
    const button = makeButton("", "variant-tab", select);
    const [name, level] = variant.label.split(" · ");
    const label = document.createElement("span");
    label.textContent = name;
    button.append(label, level ? " · " + level : "");
    button.setAttribute("aria-label", variant.label);
    button.setAttribute("role", "tab");
    button.dataset.variant = variant.id;
    button.onkeydown = event => {
      const n = variants.length;
      const index = {Home:0, End:n-1, ArrowLeft:(i+n-1)%n, ArrowRight:(i+1)%n}[event.key];
      if (index == null || recording) return;
      event.preventDefault();
      tabs.children[index].click();
      tabs.children[index].focus();
    };
    tabs.append(button);
  });
  const urlVariant = new URLSearchParams(location.search).get("variante");
  const urlVariantId = urlVariant && variants.some(v => v.id === urlVariant) ? urlVariant : null;
  const pendingVariantId = pendingData?.data?.variantId && variants.some(v => v.id === pendingData.data.variantId)
    ? pendingData.data.variantId : null;
  const savedVariantId = saved?.variantId && variants.some(v => v.id === saved.variantId)
    ? saved.variantId : null;
  const initialVariantId = pendingVariantId || urlVariantId || savedVariantId || variants[0].id;
  const initialPart = (!pendingVariantId || pendingVariantId === savedVariantId) && (!urlVariantId || urlVariantId === savedVariantId) ? (saved?.part ?? null) : null;
  chooseVariant(initialVariantId, { remember: Boolean(urlVariantId), initialPart });
}

function chooseVariant(id, { remember = false, initialPart = null } = {}) {
  const variant = selected?.variants?.find(v => v.id === id);
  if (!variant || variant === activeVariant) return;
  closeRecall();
  activeVariant = variant;
  for (const btn of byId("variant-tabs").children) {
    const current = btn.dataset.variant === id;
    btn.setAttribute("aria-selected", String(current));
    btn.tabIndex = current ? 0 : -1;
  }
  const ref = variant.sourceRef;
  const source = ref?.sourceId === "guia-ms" ? "Guía" : ref?.sourceId?.replace(/^ppt-s/, "PPT S");
  const sourceText = [source, ref?.rango].filter(Boolean).join(" · ");
  byId("variant-source").textContent = sourceText;
  byId("variant-source").hidden = !sourceText;
  byId("variant-meta").hidden = !sourceText && selected.variants.length < 2;
  const prompt = variant.parts.map(part => {
    const score = part.points == null ? "" : " (" + String(part.points).replace(".", ",") + " pts)";
    return part.letter + ") " + part.prompt + score;
  });
  if (variant.intro) prompt.unshift(variant.intro);
  renderPrompt({ ...selected, prompt }, initialPart);
  if (variant.parts.length === 1) {
    activePartKey = variant.parts[0].letter;
    renderPartAids("0");
    renderRecall(variant.parts[0].letter, true);
  }
  if (remember && selected) {
    savePracticeSelection(selected.id, { variantId: variant.id, part: activePartKey || (variant.parts[0]?.letter ?? null) });
  }
}

// Al cambiar de inciso, se descarta el contenido anterior incluso si la ayuda estaba abierta.
function renderPartAids(key) {
  const {parts} = activeVariant;
  const visible = key === "all" ? parts : [parts[Number(key)]];
  const number = selected.variants.indexOf(activeVariant) + 1;
  aidScope = "V" + number + " · " + (key === "all" ? "Todos" : "Inciso " + visible[0].letter);
  byId("solution-check").hidden = true;
  byId("topic-fact").hidden = true;
  byId("topic-fact").replaceChildren();
  for (const kind of ["hint", "guide", "solution"]) {
    const section = byId(kind + "-section");
    section.open = false;
    const content = byId("topic-" + kind);
    content.replaceChildren();
    for (const part of visible) {
      const texts = [part.aids?.[kind] || []].flat();
      if (!texts.length) continue;
      if (visible.length > 1) {
        const label = document.createElement("strong");
        label.textContent = "Inciso " + part.letter;
        content.append(label);
      }
      for (const line of texts) content.append(renderMathInto(document.createElement("p"), line));
    }
    section.hidden = content.hidden = !content.childElementCount;
  }
  byId("help-empty").hidden = !!byId("practice-help").querySelector("details:not([hidden])");
}

function renderParsons(spec) {
  const panel = byId("parsons");
  panel.replaceChildren();
  panel.hidden = !spec;
  if (!spec) return;
  const title = document.createElement("h2");
  title.id = "parsons-title";
  title.className = "rail-heading";
  title.textContent = spec.title;
  const list = document.createElement("ol");
  const actions = document.createElement("div");
  actions.className = "order-actions";
  const feedback = document.createElement("p");
  feedback.setAttribute("role", "status");
  const hints = document.createElement("div");
  hints.className = "prose";
  const steps = new Map(spec.steps.map(s => [s.id, s.text]));
  let order;
  const hint = makeButton("Pista", "tool-link", () => {
    const index = hints.childElementCount;
    if (!spec.hints?.[index]) return;
    hints.append(renderMathInto(document.createElement("p"), spec.hints[index]));
    feedback.textContent = "Pista " + (index + 1) + " de " + spec.hints.length;
    hint.disabled = hints.childElementCount === spec.hints.length;
    void noteAid("hint", "Orden de pasos · Pista " + (index + 1));
  });
  hint.hidden = !spec.hints?.length;
  function draw() {
    list.replaceChildren();
    order.forEach((id, index) => {
      const row = document.createElement("li");
      row.dataset.step = id;
      const number = document.createElement("span");
      number.textContent = String(index + 1).padStart(2, "0");
      row.append(number, renderMathInto(document.createElement("p"), steps.get(id)));
      for (const delta of [-1,1]) {
        const next = index + delta;
        const btn = makeButton("", "move-step", () => {
          if (next < 0 || next >= order.length) return;
          [order[index], order[next]] = [order[next], order[index]];
          draw();
          list.children[next].querySelector('[data-move="' + delta + '"]').focus();
          feedback.textContent = "Paso " + (index+1) + " movido a la posición " + (next+1) + " de " + order.length + ".";
        });
        btn.append(orderIcon(delta));
        btn.dataset.move = delta;
        btn.setAttribute("aria-label", (delta < 0 ? "Subir" : "Bajar") + " paso " + (index+1));
        btn.setAttribute("aria-disabled", String(next < 0 || next >= order.length));
        row.append(btn);
      }
      list.append(row);
    });
  }
  function reset() {
    order = [...spec.initialOrder];
    hints.replaceChildren();
    hint.disabled = false;
    draw();
  }
  actions.append(makeButton("Comprobar", "tool-link check-steps", () => {
    const index = order.findIndex((id, i) => id !== spec.correctOrder[i]);
    feedback.textContent = index < 0 ? "Orden correcto." : "Revisa el paso " + (index+1) + " y los siguientes.";
  }), makeButton("Reiniciar", "tool-link", () => {
    reset();
    feedback.textContent = "Orden inicial restablecido.";
  }), hint);
  reset();
  panel.append(title, renderMathInto(document.createElement("p"), spec.instruction), list, actions, feedback, hints);
}
