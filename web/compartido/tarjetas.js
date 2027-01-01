"use strict";
// Módulo compartido y defensivo: funciona en OSS (con solicitarDatos/idiomaUI)
// y en la edición local (fetch directo y español por defecto).
window.TarjetasContexto = (() => {
  const tr = (clave, vals = {}) => {
    if (window.idiomaUI && typeof window.idiomaUI.texto === "function") {
      return window.idiomaUI.texto(clave, vals);
    }
    return String(clave).replace(/\{(\w+)\}/g, (m, k) => vals[k] ?? m);
  };
  const apiFetch = (url, opts) =>
    typeof solicitarDatos === "function" ? solicitarDatos(url, opts) : fetch(url, opts);

  const EVIDENCE_OPTIONS = [
    ["autonomous", "Respuesta autónoma"],
    ["with_hint", "Respuesta con pista"],
    ["theory_consulted", "Consulta de teoría"],
    ["solution_revealed", "Solución revelada"],
    ["conceptual_error", "Error conceptual"],
    ["procedural_error", "Error de procedimiento"],
    ["omitted", "Ejercicio omitido"],
  ];
  const RATING_OPTIONS = [
    ["again", "Otra vez", "1"],
    ["hard", "Difícil", "2"],
    ["good", "Bien", "3"],
    ["easy", "Fácil", "4"],
  ];
  const ERROR_LABELS = {
    concepto: "Concepto",
    calculo: "Cálculo / signo",
    planteamiento: "Planteamiento",
    formula: "Fórmula",
  };
  const SOURCE_LABELS = {
    theory: "Teoría",
    practice: "Práctica",
    error: "Error registrado",
  };
  const EXPORT_FORMATS = [
    ["anki", "Anki (.txt TSV)"],
    ["quizlet", "Quizlet (.tsv)"],
    ["csv", "CSV (.csv)"],
    ["tsv", "TSV (.tsv)"],
  ];

  let mathHelperPromise = null;
  function getMathRenderer() {
    if (typeof renderMathInto === "function") return Promise.resolve(renderMathInto);
    if (!mathHelperPromise) {
      mathHelperPromise = import("/web/editorial/comun.js")
        .then((mod) => (node, raw) => {
          node.replaceChildren();
          const paragraphs = mod.parrafos ? mod.parrafos([String(raw || "")]) : [];
          if (paragraphs.length) {
            for (const p of paragraphs) node.append(...p.childNodes);
          } else {
            node.textContent = String(raw || "");
          }
          return node;
        })
        .catch(() => (node, raw) => {
          node.textContent = String(raw || "");
          return node;
        });
    }
    return mathHelperPromise;
  }

  function renderRich(node, text) {
    const clean = limpiarMarcas(text);
    if (typeof renderMathInto === "function") {
      renderMathInto(node, clean);
      return;
    }
    node.textContent = clean;
    void getMathRenderer().then((fn) => {
      if (node.isConnected) fn(node, clean);
    });
  }

  function limpiarMarcas(raw) {
    return String(raw || "")
      .replace(/\[\[t:([^\]]+)\]\]/g, "$1")
      .replace(/\[\[r#[^:\]]+:([^\]]+)\]\]/g, "$1")
      .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, "$1")
      .replace(/\[\[([^\]]+)\]\]/g, "$1")
      .replace(/\s+\n/g, "\n")
      .trim();
  }

  function formulaWarning(text) {
    const s = String(text || "");
    if (!s.trim()) return "";
    if (/^\s*[=+\-@]/.test(s) || /^[\t\r\n]/.test(s)) {
      return tr("Aviso: el texto empieza con un carácter de fórmula (=, +, -, @). Usa delimitadores matemáticos ($...$) para exportar sin bloqueos.");
    }
    return "";
  }

  function basePrefix() {
    const base = document.documentElement.dataset.demo || "/";
    return base.endsWith("/") ? base : base + "/";
  }

  function explanationUrl(card) {
    const q = new URLSearchParams({
      curso: card.courseId,
      tema: card.topicId,
      estudio: "1",
    });
    if (card.sourceAnchor) q.set("seccion", "guia");
    const hash = card.sourceAnchor && /^[a-zA-Z0-9_-]{1,120}$/.test(card.sourceAnchor)
      ? "#" + card.sourceAnchor
      : "";
    return basePrefix() + "?" + q.toString() + hash;
  }

  function exerciseUrl(card, variantId = card.variantId) {
    const q = new URLSearchParams({ curso: card.courseId });
    if (variantId) q.set("variante", variantId);
    const hash = "#bloque/" + encodeURIComponent(card.courseId) + "/" + encodeURIComponent(card.topicId);
    return basePrefix() + "web/index.html?" + q.toString() + hash;
  }

  function cardsPageUrl(courseId) {
    const q = courseId ? "?" + new URLSearchParams({ curso: courseId }) : "";
    return basePrefix() + "web/index.html" + q + "#tarjetas";
  }

  function findTopic(catalog, courseId, topicId) {
    const cols = catalog?.collections || [];
    const course = cols.find((c) => c.id === courseId) || cols.find((c) => (c.topics || []).some((t) => t.id === topicId));
    const topic = course?.topics?.find((t) => t.id === topicId) || null;
    return { course, topic };
  }

  function nextVariantFor(catalog, card) {
    const { topic } = findTopic(catalog, card.courseId, card.topicId);
    const variants = Array.isArray(topic?.variants) ? topic.variants : [];
    if (variants.length < 2) return null;
    const idx = variants.findIndex((v) => v.id === card.variantId);
    const nextIdx = idx >= 0 ? (idx + 1) % variants.length : 1;
    return variants[nextIdx];
  }

  // Compositor modal reusable
  let dialogEl = null;
  let dialogState = null;

  function ensureDialog() {
    if (dialogEl) return dialogEl;
    dialogEl = document.createElement("dialog");
    dialogEl.id = "card-dialog";
    dialogEl.setAttribute("aria-labelledby", "card-dialog-title");

    const head = document.createElement("div");
    head.className = "card-dialog-head";
    const title = document.createElement("h2");
    title.id = "card-dialog-title";
    title.textContent = tr("Crear tarjeta de repaso");
    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "small-button";
    closeBtn.id = "card-dialog-close";
    closeBtn.textContent = tr("Cerrar");
    closeBtn.onclick = () => dialogEl.close();
    head.append(title, closeBtn);

    const meta = document.createElement("p");
    meta.id = "card-dialog-meta";
    meta.className = "card-dialog-meta";

    const helpNotice = document.createElement("p");
    helpNotice.id = "card-dialog-help-notice";
    helpNotice.className = "card-help-notice";
    helpNotice.hidden = true;
    helpNotice.textContent = tr("Creada con ayuda: se repasa como tarjeta nueva y no cuenta como dominio autónomo.");

    const form = document.createElement("form");
    form.id = "card-dialog-form";
    form.className = "card-dialog-form";

    const frontLabel = document.createElement("label");
    frontLabel.setAttribute("for", "card-front-input");
    frontLabel.textContent = tr("Pregunta (anverso)");
    const frontInput = document.createElement("textarea");
    frontInput.id = "card-front-input";
    frontInput.required = true;
    frontInput.maxLength = 4000;
    frontLabel.append(frontInput);

    const backLabel = document.createElement("label");
    backLabel.setAttribute("for", "card-back-input");
    backLabel.textContent = tr("Respuesta (reverso)");
    const backInput = document.createElement("textarea");
    backInput.id = "card-back-input";
    backInput.required = true;
    backInput.maxLength = 4000;
    backLabel.append(backInput);

    const warning = document.createElement("p");
    warning.id = "card-dialog-warning";
    warning.className = "card-dialog-warning";
    warning.role = "status";
    warning.hidden = true;

    const preview = document.createElement("div");
    preview.className = "card-preview-grid";
    preview.setAttribute("aria-label", tr("Vista previa de la tarjeta"));
    for (const [key, labelText] of [["front", "Vista previa · Pregunta"], ["back", "Vista previa · Respuesta"]]) {
      const box = document.createElement("div");
      box.className = "card-preview-box";
      const lbl = document.createElement("span");
      lbl.className = "card-preview-label";
      lbl.textContent = tr(labelText);
      const body = document.createElement("div");
      body.id = "card-preview-" + key;
      body.className = "card-preview-body";
      box.append(lbl, body);
      preview.append(box);
    }

    const status = document.createElement("p");
    status.id = "card-dialog-status";
    status.className = "card-dialog-status";
    status.setAttribute("role", "status");

    const actions = document.createElement("div");
    actions.className = "card-dialog-actions";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "small-button";
    cancelBtn.textContent = tr("Cancelar");
    cancelBtn.onclick = () => dialogEl.close();
    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.className = "primary";
    saveBtn.id = "card-dialog-save";
    saveBtn.textContent = tr("Guardar tarjeta");
    actions.append(cancelBtn, saveBtn);

    const done = document.createElement("div");
    done.id = "card-dialog-done";
    done.className = "card-dialog-done";
    done.hidden = true;
    const goReview = document.createElement("a");
    goReview.id = "card-dialog-review-link";
    goReview.className = "primary";
    goReview.textContent = tr("Ir al repaso de tarjetas");
    const keepStudying = document.createElement("button");
    keepStudying.type = "button";
    keepStudying.className = "small-button";
    keepStudying.textContent = tr("Seguir estudiando");
    keepStudying.onclick = () => dialogEl.close();
    done.append(goReview, keepStudying);

    const updatePreview = () => {
      renderRich(dialogEl.querySelector("#card-preview-front"), frontInput.value);
      renderRich(dialogEl.querySelector("#card-preview-back"), backInput.value);
      const warn = formulaWarning(frontInput.value) || formulaWarning(backInput.value);
      warning.textContent = warn;
      warning.hidden = !warn;
    };
    frontInput.addEventListener("input", updatePreview);
    backInput.addEventListener("input", updatePreview);

    form.append(frontLabel, backLabel, warning, preview, status, actions, done);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (!dialogState || saveBtn.disabled) return;
      const front = frontInput.value.trim();
      const back = backInput.value.trim();
      if (!front || !back) {
        status.dataset.error = "true";
        status.textContent = tr("Completa la pregunta y la respuesta antes de guardar.");
        return;
      }
      saveBtn.disabled = true;
      status.dataset.error = "false";
      status.textContent = tr("Guardando tarjeta…");
      try {
        const body = dialogState.editingId
          ? { action: "update", id: dialogState.editingId, front, back }
          : {
              action: "create",
              topicId: dialogState.ctx.topicId,
              sourceKind: dialogState.ctx.sourceKind || "practice",
              sourceAnchor: dialogState.ctx.sourceAnchor || "",
              variantId: dialogState.ctx.variantId || "",
              variantLabel: dialogState.ctx.variantLabel || "",
              partKey: dialogState.ctx.partKey || "",
              errorCause: dialogState.ctx.errorCause || "",
              errorAttemptId: dialogState.ctx.errorAttemptId ?? null,
              createdWithHelp: Boolean(dialogState.ctx.createdWithHelp),
              front,
              back,
            };
        const resp = await apiFetch("/api/tarjetas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) throw new Error(data.error || tr("No se pudo guardar la tarjeta."));
        status.dataset.error = "false";
        status.textContent = dialogState.editingId
          ? tr("Tarjeta actualizada.")
          : tr("Tarjeta guardada para repaso.");
        goReview.href = cardsPageUrl(data.card?.courseId || dialogState.ctx.courseId);
        goReview.onclick = () => dialogEl.close();
        done.hidden = false;
        window.dispatchEvent(new CustomEvent("tarjetas:actualizadas", { detail: data }));
        dialogState.onSaved?.(data.card);
      } catch (err) {
        status.dataset.error = "true";
        status.textContent = err.message || tr("No se pudo guardar la tarjeta.");
      } finally {
        saveBtn.disabled = false;
      }
    });

    dialogEl.addEventListener("close", () => {
      const trigger = dialogState?.trigger;
      dialogState = null;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    });

    dialogEl.append(head, meta, helpNotice, form);
    document.body.append(dialogEl);
    return dialogEl;
  }

  function abrirCompositor(ctx, opts = {}) {
    const dlg = ensureDialog();
    const editing = opts.editingCard || null;
    dialogState = { ctx, editingId: editing?.id || null, onSaved: opts.onSaved || null, trigger: document.activeElement };
    dlg.querySelector("#card-dialog-title").textContent = editing
      ? tr("Editar tarjeta de repaso")
      : tr("Crear tarjeta de repaso");
    const pieces = [
      ctx.courseLabel || ctx.courseId,
      ctx.topicTitle || ctx.topicId,
      ctx.variantLabel,
      ctx.partKey && ctx.partKey !== "all" ? tr("Inciso") + " " + ctx.partKey : "",
      ctx.errorCause ? (ERROR_LABELS[ctx.errorCause] || ctx.errorCause) : "",
      SOURCE_LABELS[ctx.sourceKind] ? tr(SOURCE_LABELS[ctx.sourceKind]) : "",
    ].filter(Boolean);
    dlg.querySelector("#card-dialog-meta").textContent = pieces.join(" · ");
    const showHelpNotice = Boolean(editing ? editing.createdWithHelp : ctx.createdWithHelp);
    dlg.querySelector("#card-dialog-help-notice").hidden = !showHelpNotice;
    const frontInput = dlg.querySelector("#card-front-input");
    const backInput = dlg.querySelector("#card-back-input");
    frontInput.value = limpiarMarcas(editing ? editing.front : ctx.suggestedFront || "");
    backInput.value = limpiarMarcas(editing ? editing.back : ctx.suggestedBack || "");
    dlg.querySelector("#card-dialog-status").textContent = "";
    dlg.querySelector("#card-dialog-status").dataset.error = "false";
    dlg.querySelector("#card-dialog-done").hidden = true;
    dlg.querySelector("#card-dialog-save").textContent = editing ? tr("Guardar cambios") : tr("Guardar tarjeta");
    renderRich(dlg.querySelector("#card-preview-front"), frontInput.value);
    renderRich(dlg.querySelector("#card-preview-back"), backInput.value);
    const warn = formulaWarning(frontInput.value) || formulaWarning(backInput.value);
    const warnEl = dlg.querySelector("#card-dialog-warning");
    warnEl.textContent = warn;
    warnEl.hidden = !warn;
    if (!dlg.open) dlg.showModal();
    frontInput.focus();
  }

  // Sesión de repaso y gestión
  let reviewHost = null;
  let reviewState = {
    catalog: null,
    courseId: null,
    allCourses: false,
    cards: [],
    today: "",
    revealed: false,
    currentCardId: null,
    keyBound: false,
    eventsBound: false,
  };

  function filteredCards() {
    if (reviewState.allCourses || !reviewState.courseId) return reviewState.cards;
    return reviewState.cards.filter((c) => c.courseId === reviewState.courseId);
  }

  function dueCards() {
    return filteredCards().filter((c) => c.due);
  }

  function currentReviewCard() {
    const due = dueCards();
    if (!due.length) return null;
    const found = due.find((c) => c.id === reviewState.currentCardId);
    if (found) return found;
    reviewState.currentCardId = due[0].id;
    reviewState.revealed = false;
    return due[0];
  }

  function setCardsStatus(msg, isError = false) {
    if (!reviewHost) return;
    const el = reviewHost.querySelector("#cards-status");
    if (!el) return;
    el.textContent = msg;
    el.dataset.error = String(isError);
  }

  function renderCardLinks(card, className = "card-context-links") {
    const nav = document.createElement("div");
    nav.className = className;
    const explain = document.createElement("a");
    explain.href = explanationUrl(card);
    explain.textContent = tr("Ver explicación");
    const practice = document.createElement("a");
    practice.href = exerciseUrl(card);
    practice.textContent = tr("Abrir ejercicio");
    nav.append(explain, practice);
    const nextVar = nextVariantFor(reviewState.catalog, card);
    if (nextVar) {
      const varLink = document.createElement("a");
      varLink.href = exerciseUrl(card, nextVar.id);
      varLink.textContent = tr("Practicar otra variante");
      nav.append(varLink);
    }
    return nav;
  }

  function renderReviewUI() {
    if (!reviewHost) return;
    const all = filteredCards();
    const due = dueCards();
    reviewHost.replaceChildren();

    const head = document.createElement("div");
    head.className = "cards-head";
    const title = document.createElement("h2");
    title.id = "cards-title";
    title.tabIndex = -1;
    title.textContent = tr("Tarjetas contextuales");
    const summary = document.createElement("p");
    summary.className = "cards-summary";
    summary.id = "cards-summary";
    summary.textContent = `${due.length} ${due.length === 1 ? tr("pendiente hoy") : tr("pendientes hoy")} · ${all.length} ${all.length === 1 ? tr("guardada") : tr("guardadas")}`;
    head.append(title, summary);
    reviewHost.append(head);

    const status = document.createElement("p");
    status.id = "cards-status";
    status.className = "cards-status";
    status.setAttribute("role", "status");

    const card = currentReviewCard();
    const stage = document.createElement("div");
    stage.id = "card-review-stage";
    stage.className = "card-review-stage";
    stage.tabIndex = 0;

    if (!all.length) {
      const empty = document.createElement("p");
      empty.textContent = tr("Aún no has creado tarjetas. Abre una explicación, una ayuda o un error y pulsa «Crear tarjeta de repaso».");
      stage.append(empty);
      reviewHost.append(stage, status);
      return;
    }

    if (card) {
      const { course, topic } = findTopic(reviewState.catalog, card.courseId, card.topicId);
      const meta = document.createElement("p");
      meta.className = "card-stage-meta";
      meta.textContent = [
        course?.course || course?.title || card.courseId,
        topic?.shortTitle || topic?.title || card.topicId,
        card.variantLabel,
        card.errorCause ? (ERROR_LABELS[card.errorCause] || card.errorCause) : "",
        tr(SOURCE_LABELS[card.sourceKind] || "Práctica"),
      ].filter(Boolean).join(" · ");
      if (card.createdWithHelp) {
        const badge = document.createElement("span");
        badge.className = "card-stage-badge";
        badge.textContent = tr("Creada con ayuda");
        meta.append(badge);
      }
      stage.append(meta);

      const front = document.createElement("div");
      front.id = "card-stage-front";
      front.className = "card-stage-face";
      renderRich(front, card.front);
      stage.append(front);

      if (!reviewState.revealed) {
        const controls = document.createElement("div");
        controls.className = "card-stage-controls";
        const revealBtn = document.createElement("button");
        revealBtn.type = "button";
        revealBtn.id = "card-reveal-btn";
        revealBtn.className = "primary";
        revealBtn.textContent = tr("Mostrar respuesta");
        revealBtn.onclick = () => {
          reviewState.revealed = true;
          renderReviewUI();
          reviewHost.querySelector('.card-rating-btn[data-rating="good"]')?.focus();
        };
        const hint = document.createElement("p");
        hint.className = "card-key-hint";
        hint.textContent = tr("Pulsa Espacio o Enter en esta tarjeta para revelar.");
        controls.append(revealBtn, hint);
        stage.append(controls);
      } else {
        const answer = document.createElement("div");
        answer.id = "card-stage-answer";
        answer.className = "card-stage-face card-stage-answer";
        renderRich(answer, card.back);
        stage.append(answer);

        const panel = document.createElement("div");
        panel.className = "card-rating-panel";

        const evLabel = document.createElement("label");
        evLabel.className = "card-evidence-label";
        evLabel.setAttribute("for", "card-evidence-select");
        evLabel.textContent = tr("Cómo la recordaste");
        const evSelect = document.createElement("select");
        evSelect.id = "card-evidence-select";
        for (const [val, text] of EVIDENCE_OPTIONS) {
          evSelect.add(new Option(tr(text), val));
        }
        evSelect.value = "autonomous";
        evLabel.append(evSelect);

        const ratingRow = document.createElement("div");
        ratingRow.className = "card-rating-row";
        ratingRow.setAttribute("role", "group");
        ratingRow.setAttribute("aria-label", tr("Valorar recuerdo"));
        for (const [rating, label, shortcut] of RATING_OPTIONS) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "card-rating-btn";
          btn.dataset.rating = rating;
          btn.textContent = `${tr(label)} (${shortcut})`;
          btn.onclick = () => void submitReview(card, rating, evSelect.value);
          ratingRow.append(btn);
        }
        panel.append(evLabel, ratingRow);
        stage.append(panel);
      }
      stage.append(renderCardLinks(card));
    } else {
      const done = document.createElement("p");
      done.textContent = tr("No tienes tarjetas pendientes para hoy. Puedes editar, volver al contexto o exportar tus tarjetas guardadas.");
      stage.append(done);
    }

    // Controles de exportación
    const exportBar = document.createElement("div");
    exportBar.id = "card-export-controls";
    exportBar.className = "card-export-controls";
    const fmtLabel = document.createElement("label");
    fmtLabel.setAttribute("for", "card-export-format");
    fmtLabel.className = "sr-only";
    fmtLabel.textContent = tr("Formato de exportación");
    const fmtSelect = document.createElement("select");
    fmtSelect.id = "card-export-format";
    for (const [val, label] of EXPORT_FORMATS) fmtSelect.add(new Option(label, val));
    const exportBtn = document.createElement("button");
    exportBtn.type = "button";
    exportBtn.id = "card-export-btn";
    exportBtn.className = "small-button";
    exportBtn.textContent = tr("Exportar tarjetas");
    exportBtn.onclick = () => void exportCards(fmtSelect.value);
    const copyQuizletBtn = document.createElement("button");
    copyQuizletBtn.type = "button";
    copyQuizletBtn.id = "card-copy-quizlet";
    copyQuizletBtn.className = "small-button";
    copyQuizletBtn.textContent = tr("Copiar para Quizlet");
    copyQuizletBtn.onclick = () => void copyCardsQuizlet();
    exportBar.append(fmtLabel, fmtSelect, exportBtn, copyQuizletBtn);

    // Lista de tarjetas guardadas
    const details = document.createElement("details");
    details.className = "card-list-details";
    details.open = true;
    const sum = document.createElement("summary");
    sum.textContent = `${tr("Tarjetas guardadas")} (${all.length})`;
    const list = document.createElement("ul");
    list.id = "card-list";
    list.className = "card-list";
    for (const item of all) {
      const { topic } = findTopic(reviewState.catalog, item.courseId, item.topicId);
      const li = document.createElement("li");
      li.className = "card-list-item";
      li.dataset.cardId = item.id;

      const front = document.createElement("p");
      front.className = "card-list-front";
      renderRich(front, item.front);

      const dueText = item.due
        ? (item.overdueDays > 0 ? tr("Venció hace {n} días", { n: item.overdueDays }) : tr("Pendiente hoy"))
        : tr("En {n} días", { n: item.intervalDays });
      const masteryText = item.masteryReviews > 0
        ? tr("Dominio autónomo: {n}", { n: item.masteryReviews })
        : tr("Sin dominio autónomo aún");
      const meta = document.createElement("p");
      meta.className = "card-list-meta";
      meta.textContent = [
        topic?.shortTitle || topic?.title || item.topicId,
        item.createdWithHelp ? tr("Creada con ayuda") : "",
        dueText,
        masteryText,
      ].filter(Boolean).join(" · ");

      const rowActions = document.createElement("div");
      rowActions.className = "card-list-actions";
      const explain = document.createElement("a");
      explain.className = "tool-link";
      explain.href = explanationUrl(item);
      explain.textContent = tr("Ver explicación");
      const ex = document.createElement("a");
      ex.className = "tool-link";
      ex.href = exerciseUrl(item);
      ex.textContent = tr("Abrir ejercicio");
      rowActions.append(explain, ex);
      const nextVar = nextVariantFor(reviewState.catalog, item);
      if (nextVar) {
        const varLink = document.createElement("a");
        varLink.className = "tool-link";
        varLink.href = exerciseUrl(item, nextVar.id);
        varLink.textContent = tr("Practicar otra variante");
        rowActions.append(varLink);
      }
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "tool-link";
      editBtn.textContent = tr("Editar");
      editBtn.onclick = () => {
        const { course } = findTopic(reviewState.catalog, item.courseId, item.topicId);
        abrirCompositor({
          courseId: item.courseId,
          courseLabel: course?.course || course?.title || item.courseId,
          topicId: item.topicId,
          topicTitle: topic?.title || item.topicId,
          variantLabel: item.variantLabel,
          partKey: item.partKey,
          sourceKind: item.sourceKind,
          sourceAnchor: item.sourceAnchor,
          errorCause: item.errorCause,
          createdWithHelp: item.createdWithHelp,
        }, {
          editingCard: item,
          onSaved: () => void cargarTarjetas(),
        });
      };
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "tool-link";
      delBtn.textContent = tr("Eliminar");
      delBtn.onclick = () => void deleteCard(item);
      rowActions.append(editBtn, delBtn);

      li.append(front, meta, rowActions);
      list.append(li);
    }
    details.append(sum, list);
    reviewHost.append(stage, exportBar, status, details);
  }

  async function submitReview(card, rating, evidence) {
    try {
      const resp = await apiFetch("/api/tarjetas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "review",
          id: card.id,
          reviewId: crypto.randomUUID(),
          rating,
          evidence,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || tr("No se pudo guardar el repaso."));
      reviewState.revealed = false;
      reviewState.currentCardId = null;
      await cargarTarjetas();
      const note = data.review?.countsAsMastery
        ? tr("Próximo repaso en {n} días.", { n: data.review.intervalDays })
        : tr("Registrado sin sumar dominio autónomo. Vuelve en {n} día(s).", { n: data.review?.intervalDays ?? 1 });
      setCardsStatus(note, false);
    } catch (err) {
      setCardsStatus(err.message || tr("No se pudo guardar el repaso."), true);
    }
  }

  async function deleteCard(card) {
    if (!confirm(tr("¿Eliminar esta tarjeta de repaso?"))) return;
    try {
      const resp = await apiFetch("/api/tarjetas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete", id: card.id }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || tr("No se pudo eliminar la tarjeta."));
      if (reviewState.currentCardId === card.id) {
        reviewState.currentCardId = null;
        reviewState.revealed = false;
      }
      await cargarTarjetas();
      setCardsStatus(tr("Tarjeta eliminada."), false);
    } catch (err) {
      setCardsStatus(err.message || tr("No se pudo eliminar la tarjeta."), true);
    }
  }

  async function fetchExport(formato) {
    const q = new URLSearchParams({ formato });
    if (!reviewState.allCourses && reviewState.courseId) q.set("curso", reviewState.courseId);
    const resp = await apiFetch("/api/tarjetas/exportar?" + q.toString(), { cache: "no-store" });
    if (!resp.ok) {
      const data = await resp.json().catch(() => ({}));
      throw new Error(data.error || tr("No se pudo exportar."));
    }
    return resp.text();
  }

  async function exportCards(formato) {
    try {
      const text = await fetchExport(formato);
      const ext = formato === "anki" ? "txt" : formato;
      const mime = formato === "csv" ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8";
      const blob = new Blob([text], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `tarjetas-${formato}.${ext}`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setCardsStatus(tr("Archivo exportado en formato {f}.", { f: formato }), false);
    } catch (err) {
      setCardsStatus(err.message || tr("No se pudo exportar."), true);
    }
  }

  async function copyCardsQuizlet() {
    try {
      const text = await fetchExport("quizlet");
      await navigator.clipboard.writeText(text);
      setCardsStatus(tr("Tarjetas copiadas en formato Quizlet."), false);
    } catch (err) {
      setCardsStatus(err.message || tr("No se pudo copiar. Usa Exportar tarjetas."), true);
    }
  }

  async function cargarTarjetas() {
    if (!reviewHost) return;
    try {
      const resp = await apiFetch("/api/tarjetas", { cache: "no-store" });
      if (!resp.ok) throw new Error();
      const data = await resp.json();
      reviewState.cards = Array.isArray(data.cards) ? data.cards : [];
      reviewState.today = data.today || "";
      renderReviewUI();
    } catch {
      setCardsStatus(tr("No se pudieron cargar las tarjetas."), true);
    }
  }

  function bindStageKeyboard() {
    if (reviewState.keyBound || !reviewHost) return;
    reviewState.keyBound = true;
    reviewHost.addEventListener("keydown", (event) => {
      const stage = event.target.closest?.("#card-review-stage");
      if (!stage) return;
      if (event.target.matches("input, textarea, select, a, button")) return;
      if (!reviewState.revealed && (event.key === " " || event.key === "Enter")) {
        const card = currentReviewCard();
        if (!card) return;
        event.preventDefault();
        reviewState.revealed = true;
        renderReviewUI();
        reviewHost.querySelector('.card-rating-btn[data-rating="good"]')?.focus();
        return;
      }
      if (reviewState.revealed && ["1", "2", "3", "4"].includes(event.key)) {
        const card = currentReviewCard();
        if (!card) return;
        const idx = Number(event.key) - 1;
        const rating = RATING_OPTIONS[idx][0];
        const evidence = reviewHost.querySelector("#card-evidence-select")?.value || "autonomous";
        event.preventDefault();
        void submitReview(card, rating, evidence);
      }
    });
  }

  async function refrescarRepaso({ catalog, collection, allCourses = false, focusCards = false } = {}) {
    reviewHost = document.getElementById("contextual-cards");
    if (!reviewHost) return;
    reviewState.catalog = catalog || reviewState.catalog;
    reviewState.courseId = collection?.id || null;
    reviewState.allCourses = Boolean(allCourses);
    bindStageKeyboard();
    if (!reviewState.eventsBound) {
      reviewState.eventsBound = true;
      window.addEventListener("tarjetas:actualizadas", () => { void cargarTarjetas(); });
      window.addEventListener("idioma", () => renderReviewUI());
    }
    await cargarTarjetas();
    if (focusCards) {
      const heading = reviewHost.querySelector("#cards-title");
      heading?.scrollIntoView({ block: "start", behavior: "instant" });
      heading?.focus({ preventScroll: true });
    }
  }

  return {
    abrirCompositor,
    refrescarRepaso,
    limpiarMarcas,
    explanationUrl,
    exerciseUrl,
  };
})();
