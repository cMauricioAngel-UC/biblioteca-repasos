"use strict";

const aidLabels = { hint: "Pista", guide: "Guía", sheet: "Lámina", solution: "Solución" };
const writingLabels = ["Ausente", "Mencionado", "Desarrollado", "Sustentado"];
const rubricScoreLabels = ["Pendiente", "Parcial", "Logrado"];
const compareRenderIds = new Map();

function classifyAttemptAid(attempt) {
  const events = Array.isArray(attempt?.helpEvents) ? attempt.helpEvents : [];
  const before = events.filter(event => event.phase === "before");
  const after = events.filter(event => event.phase === "after");
  const local = Boolean(attempt?.solutionSeen || before.length);
  const external = Boolean(attempt?.helpExternal);
  const assisted = local || external;
  const tracked = Boolean(attempt?.helpTracked);
  const incomplete = !tracked;
  const reviewedAfter = Boolean(attempt?.reviewedAt || after.length);
  const autonomousSolved = attempt?.status === "solved" && !assisted;
  return { local, external, assisted, tracked, incomplete, reviewedAfter, autonomousSolved, before, after };
}

function attemptAidSummary(attempt) {
  const aid = classifyAttemptAid(attempt);
  if (aid.local && aid.external) return "Con ayuda de la biblioteca y externa";
  if (aid.local) return "Con ayuda de la biblioteca";
  if (aid.external) return "Con ayuda externa";
  if (aid.incomplete) return "Registro anterior incompleto";
  return "Sin ayuda previa";
}

function showPracticePanel(name, focus = false) {
  if (typeof setRailCollapsed === "function") setRailCollapsed(false);
  const panel = byId("panel-" + name);
  if (!panel) return;
  panel.hidden = false;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  panel.scrollIntoView({ block: "nearest", behavior: reduced ? "instant" : "smooth" });
  if (focus) {
    const target = panel.querySelector('details:not([hidden]) > summary, [aria-selected="true"]') ||
      panel.querySelector("textarea, select, button") || panel;
    target.focus?.({ preventScroll: true });
  }
}

function resetAidReview() {
  if (reviewAttemptId !== null) closeRecall();
  reviewAttemptId = null;
  byId("help-context").hidden = true;
  byId("recorded-answer").hidden = true;
}

function setAidReview(attempt) {
  closeRecall();
  reviewAttemptId = attempt.id;
  byId("help-context").hidden = false;
  byId("recorded-answer").hidden = false;
  byId("recorded-text").textContent = attempt.answer ||
    (attempt.medium === "paper" ? "Intento registrado en mi cuaderno." : "Sin respuesta escrita.");
}

function noteAid(kind, label) {
  if (!selected) return;
  const topicId = selected.id;
  if (!label && aidScope) label = aidScope;
  byId("aid-message").textContent = "";
  if (kind === "solution" && reviewAttemptId === null) {
    if (!sessionSolutions.has(topicId)) discardPendingAttempt(topicId);
    sessionSolutions.set(topicId, Symbol());
  }
  return send("help", {
    topicId, kind, ...(label ? { label } : {}), ...(reviewAttemptId === null ? {} : { reviewId: reviewAttemptId }),
  }).catch(() => {
    if (selected?.id === topicId) byId("aid-message").textContent = "No se pudo guardar la consulta. Vuelve a abrir la ayuda para reintentar.";
  });
}

// Una pregunta no cuenta como ayuda. La regla y la pista se consultan por
// separado, conservando el inciso incluso cuando se practica con «Todos».
function closeRecall() {
  const panel = byId("recall-help");
  if (panel.hidden) return;
  byId("hint-section").open = false;
  for (const button of panel.querySelectorAll('button[aria-expanded="true"]')) showRecallAnswer(button, false);
}

function showRecallAnswer(button, visible) {
  const answer = byId(button.getAttribute("aria-controls"));
  answer.hidden = !visible;
  button.setAttribute("aria-expanded", String(visible));
  button.textContent = (visible ? "Ocultar " : "Ver ") + button.dataset.answer;
  if (!visible) return;
  // Si caben juntos, mantener los controles de variante/inciso y la respuesta por debajo
  // de la cabecera fija. Si no caben, evitar dejar un control cortado bajo la cabecera.
  requestAnimationFrame(() => {
    if (!answer.isConnected || !answer.getClientRects().length) return;
    const header = document.querySelector(".site-header").getBoundingClientRect().bottom;
    let end = answer.getBoundingClientRect().bottom;
    if (end > innerHeight) {
      answer.scrollIntoView({ block: "nearest" });
      end = answer.getBoundingClientRect().bottom;
    }
    const controls = [byId("variant-tabs"), byId("next-variant"), byId("part-tabs")]
      .filter(el => el && !el.hidden && el.getClientRects().length);
    for (const control of controls) {
      const { top, bottom } = control.getBoundingClientRect();
      if (top < header && bottom > header) {
        if (end - top + header + 16 <= innerHeight) {
          control.scrollIntoView({ block: "start" });
        } else {
          window.scrollBy(0, Math.ceil(bottom - header + 4));
        }
        break;
      }
    }
  });
}

function renderRecall(letter, hasIncisos = Boolean(letter || activeVariant)) {
  const rawRecall = Array.isArray(selected?.practice?.recall) ? selected.practice.recall : [];
  if (!rawRecall.length) return;
  const directExercise = !activeVariant && !hasIncisos;
  const hasLetter = (item) => typeof item?.letter === "string" && Boolean(item.letter.trim());
  const entries = directExercise
    ? (rawRecall.length === 1 && !rawRecall[0]?.variantId && !hasLetter(rawRecall[0]) ? rawRecall : [])
    : rawRecall.filter(item =>
        hasLetter(item) &&
        (activeVariant ? item.variantId === activeVariant.id : !item.variantId) &&
        (!letter || item.letter === letter));
  if (!entries.length) return;
  const panel = byId("recall-help");
  panel.replaceChildren();
  panel.hidden = false;
  byId("topic-hint").hidden = true;
  byId("hint-section").hidden = false;
  byId("hint-section").open = false;
  if (!activeVariant) {
    aidScope = directExercise ? "Ejercicio" : letter ? "Inciso " + letter : "Todos";
    byId("guide-section").open = false;
    byId("solution-section").open = false;
    byId("solution-check").hidden = true;
  }
  byId("help-empty").hidden = true;
  for (const item of entries) {
    const partLabel = directExercise ? "Ejercicio" : "Inciso " + item.letter;
    const group = document.createElement("div");
    group.className = "recall-part";
    group.setAttribute("role", "group");
    group.setAttribute("aria-label", partLabel);
    const scope = (activeVariant ? "V" + (selected.variants.indexOf(activeVariant) + 1) + " · " : "") + partLabel;
    if (entries.length > 1) {
      const heading = document.createElement("strong");
      heading.textContent = partLabel;
      group.append(heading);
    }
    const question = renderMathInto(document.createElement("p"), item.question);
    const actions = document.createElement("div");
    actions.className = "recall-actions";
    group.append(question, actions);
    const part = !directExercise ? activeVariant?.parts.find(p => p.letter === item.letter) : null;
    const hint = item.hint ?? part?.aids.hint ?? selected.hint;
    const slug = directExercise ? "ejercicio" : item.letter;
    for (const [name, value, title] of [["regla", item.rule, "Regla de teoría"], ["pista", hint, "Pista breve"]]) {
      const answer = renderMathInto(document.createElement("p"), value);
      const label = document.createElement("strong");
      label.textContent = title;
      answer.prepend(label);
      answer.className = "recall-answer";
      answer.id = "recall-" + slug + "-" + name;
      answer.hidden = true;
      const button = makeButton("Ver " + name, "small-button", () => {
        const reveal = answer.hidden;
        showRecallAnswer(button, reveal);
        if (reveal) void noteAid("hint", scope + " · " + title);
      });
      button.dataset.answer = name;
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-controls", answer.id);
      actions.append(button);
      group.append(answer);
    }
    panel.append(group);
  }
}

function setupHelpPanels() {
  byId("hint-section").addEventListener("toggle", event => {
    if (!event.currentTarget.open) closeRecall();
  });
  for (const [id, kind] of [["hint-section", "hint"], ["guide-section", "guide"]]) {
    const details = byId(id);
    details.querySelector("summary").addEventListener("click", () => {
      if (kind === "hint" && !byId("recall-help").hidden) return;
      if (!details.open) void noteAid(kind);
    });
  }
  byId("help-new").onclick = () => {
    resetAidReview();
    solutionSection.open = false;
    byId("hint-section").querySelector("summary")?.focus();
  };
  byId("aid-filter").onchange = () => renderHistory(reportTopics());
  byId("compare-changes").onchange = drawComparison;
  byId("history-compare-changes").onchange = drawHistoryComparison;
}

function matchesAidFilter(attempt, filter) {
  if (!filter) return true;
  if (attempt.status !== "solved") return false;
  const aid = classifyAttemptAid(attempt);
  if (filter === "assisted") return aid.assisted;
  if (filter === "local") return aid.local;
  if (filter === "external") return aid.external;
  if (filter === "legacy") return aid.incomplete;
  return Boolean(aid.tracked && !aid.assisted);
}

function attemptAidDetails(attempt) {
  const aid = classifyAttemptAid(attempt);
  const details = document.createElement("details");
  details.className = "attempt-aid";
  const summary = document.createElement("summary");
  summary.textContent = "Ayuda del intento · " + attemptAidSummary(attempt);
  details.append(summary);
  const list = document.createElement("ol");
  const notes = [];
  if (aid.incomplete) notes.push("Registro anterior incompleto.");
  if (!aid.before.some(event => event.kind === "solution") && attempt.solutionSeen)
    notes.push("Solución consultada antes de registrar.");
  if (!aid.after.some(event => event.kind === "solution") && attempt.reviewedAt)
    notes.push("Solución revisada después de registrar.");
  if (aid.external) notes.push("Declaraste ayuda externa antes de registrar.");
  for (const event of attempt.helpEvents || []) {
    const item = document.createElement("li");
    item.textContent = [dateTime.format(new Date(event.at)), aidLabels[event.kind],
      event.label, event.phase === "after" ? "Después de registrar" : "Antes de registrar"].filter(Boolean).join(" · ");
    list.append(item);
  }
  if (!notes.length && !list.children.length) notes.push("Sin ayuda previa registrada.");
  else if (!aid.assisted && aid.tracked && aid.reviewedAfter)
    notes.unshift("Sin ayuda previa antes de registrar. Las consultas siguientes fueron solo de revisión posterior.");
  for (const note of notes) {
    const p = document.createElement("p");
    p.textContent = note;
    details.append(p);
  }
  if (list.children.length) details.append(list);
  return details;
}

function rubricScoreTotal(scores) {
  return scores.reduce((sum, value) => sum + value, 0);
}

function rubricSummaryTag(attempt) {
  if (!Array.isArray(attempt?.rubric) || !Array.isArray(attempt?.rubricScores)) return "";
  if (!attempt.rubric.length || attempt.rubric.length !== attempt.rubricScores.length) return "";
  if (attempt.rubricMax === 3) return "Rúbrica por criterio";
  return `Rúbrica ${rubricScoreTotal(attempt.rubricScores)}/${attempt.rubricScores.length * 2}`;
}

function renderRubricBreakdown(attempt, otherAttempt = null) {
  if (!Array.isArray(attempt?.rubric) || !Array.isArray(attempt?.rubricScores)) return null;
  if (!attempt.rubric.length || attempt.rubric.length !== attempt.rubricScores.length) return null;
  const formative = attempt.rubricMax === 3;
  if (otherAttempt?.rubricMax !== attempt.rubricMax) otherAttempt = null;
  const total = formative ? null : rubricScoreTotal(attempt.rubricScores);
  const max = attempt.rubricScores.length * 2;
  const box = document.createElement("div");
  box.className = "attempt-rubric";
  const head = document.createElement("p");
  head.className = "rubric-breakdown-head";
  let deltaSummary = "";
  if (!formative && Array.isArray(otherAttempt?.rubric) && Array.isArray(otherAttempt?.rubricScores) &&
      otherAttempt.rubric.length === attempt.rubric.length &&
      otherAttempt.rubricScores.length === attempt.rubricScores.length &&
      otherAttempt.rubric.every((criterion, i) => criterion === attempt.rubric[i])) {
    const diff = total - rubricScoreTotal(otherAttempt.rubricScores);
    deltaSummary = diff === 0 ? " · sin cambio" : ` · ${diff > 0 ? "+" : ""}${diff}`;
  }
  head.textContent = formative ? "Rúbrica por criterio" : `Rúbrica · ${total}/${max}${deltaSummary}`;
  const list = document.createElement("ol");
  list.className = "rubric-breakdown-list";
  attempt.rubric.forEach((criterion, index) => {
    const score = attempt.rubricScores[index];
    const row = document.createElement("li");
    const text = document.createElement("span");
    text.className = "rubric-breakdown-text";
    if (typeof renderMathInto === "function") renderMathInto(text, criterion);
    else text.textContent = criterion;
    const badge = document.createElement("span");
    badge.className = "rubric-breakdown-score";
    let diffTag = "";
    if (otherAttempt?.rubric?.[index] === criterion && Number.isInteger(otherAttempt?.rubricScores?.[index])) {
      const diff = score - otherAttempt.rubricScores[index];
      if (diff !== 0) diffTag = ` (${diff > 0 ? "+" : ""}${diff})`;
    }
    badge.textContent = `${score}/${formative ? 3 : 2} · ${(formative ? writingLabels : rubricScoreLabels)[score] || ""}${diffTag}`;
    row.append(text, badge);
    list.append(row);
  });
  box.append(head, list);
  return box;
}

// Strip shared edges before computing the LCS. Bound memory for pasted text.
function changedLineNumbers(left, right) {
  let start = 0, endLeft = left.length, endRight = right.length;
  while (start < Math.min(endLeft, endRight) && left[start] === right[start]) start++;
  while (endLeft > start && endRight > start && left[endLeft - 1] === right[endRight - 1]) {
    endLeft--;
    endRight--;
  }
  const leftChanges = new Set(), rightChanges = new Set();
  if ((endLeft - start) * (endRight - start) > 1_000_000) {
    for (let i = start; i < endLeft; i++) leftChanges.add(i);
    for (let i = start; i < endRight; i++) rightChanges.add(i);
    return [leftChanges, rightChanges];
  }
  const width = endRight - start + 1;
  const scores = new Uint16Array((endLeft - start + 1) * width);
  const index = (i, j) => (i - start) * width + j - start;
  for (let i = endLeft - 1; i >= start; i--) for (let j = endRight - 1; j >= start; j--)
    scores[index(i, j)] = left[i] === right[j] ? 1 + scores[index(i + 1, j + 1)] : Math.max(scores[index(i + 1, j)], scores[index(i, j + 1)]);
  let i = start, j = start;
  while (i < endLeft || j < endRight) {
    if (i < endLeft && j < endRight && left[i] === right[j]) { i++; j++; }
    else if (i < endLeft && (j === endRight || scores[index(i + 1, j)] >= scores[index(i, j + 1)])) leftChanges.add(i++);
    else rightChanges.add(j++);
  }
  return [leftChanges, rightChanges];
}

async function comparisonText(topic, attempt, draftText = "") {
  const answer = attempt ? attempt.answer : draftText;
  if (answer.trim()) return answer;
  if (!attempt) return widgets.get(topic.id)?.payload.summary || "";
  if (!attempt.hasWorkspace) return "";
  const snapshot = await request("/api/taller?tema=" + encodeURIComponent(topic.id) + "&intento=" + attempt.id);
  return snapshot.payload.summary || "";
}

async function renderChangedLines(topic, versions, { onlyChanges = false, key = "practice", draftText = "" } = {}) {
  const renderId = (compareRenderIds.get(key) || 0) + 1;
  compareRenderIds.set(key, renderId);
  if (!onlyChanges) return;
  try {
    const texts = await Promise.all(versions.map(({ attempt }) => comparisonText(topic, attempt, draftText)));
    if (renderId !== compareRenderIds.get(key) || !versions[0].box.isConnected) return;
    const lines = texts.map(text => text ? text.split(/\r?\n/) : []);
    const changes = changedLineNumbers(...lines);
    const identical = changes.every(set => !set.size);
    versions.forEach(({ answer }, side) => {
      const list = document.createElement("ol");
      list.className = "diff-lines";
      list.setAttribute("aria-label", side ? "Líneas nuevas o modificadas" : "Líneas anteriores o eliminadas");
      for (const i of changes[side]) {
        const li = document.createElement("li");
        li.value = i + 1;
        li.textContent = lines[side][i] || "«Línea vacía»";
        list.append(li);
      }
      if (list.children.length) answer.replaceWith(list);
      else answer.textContent = identical ? "Las dos versiones tienen el mismo texto." : "Sin líneas que mostrar en esta versión.";
    });
  } catch {
    if (renderId !== compareRenderIds.get(key) || !versions[0].box.isConnected) return;
    versions[0].box.append(document.createTextNode("No se pudieron cargar los pasos guardados. Vuelve a seleccionar el intento."));
  }
}

function renderComparisonPair({ key, topic, leftAttempt, rightAttempt, leftBox, rightBox, onlyChanges, draftText = "" }) {
  const entries = [
    { item: leftAttempt, other: null, box: leftBox },
    { item: rightAttempt, other: leftAttempt, box: rightBox },
  ];
  const versions = [];
  for (const { item, other, box } of entries) {
    const meta = document.createElement("p");
    const answer = document.createElement("p");
    meta.className = "comparison-meta";
    meta.textContent = item
      ? [
          dateTime.format(new Date(item.at)),
          attemptLabel(item),
          attemptAidSummary(item),
          item.variantLabel,
          item.medium === "paper" ? "Cuaderno" + (item.page ? " · pág. " + item.page : "") : "",
        ].filter(Boolean).join(" · ")
      : "En edición";
    answer.textContent = (item ? item.answer : draftText) || "Sin respuesta escrita.";
    const nodes = [meta];
    const rubric = item ? renderRubricBreakdown(item, other) : null;
    if (rubric) nodes.push(rubric);
    nodes.push(answer);
    if (item?.hasWorkspace) {
      nodes.push(makeButton("Ver pasos y pizarra", "tool-link", () => openSavedWorkspace(topic, item)));
    }
    box.replaceChildren(...nodes);
    versions.push({ box, answer, attempt: item });
  }
  void renderChangedLines(topic, versions, { onlyChanges, key, draftText });
}
