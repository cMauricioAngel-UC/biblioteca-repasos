"use strict";

const STUDY_ANCHOR_KEY = prefijoDemo + "biblioteca-repasos-lectura-v1";
const STUDY_SECTIONS = new Set(["sesion", "guia", "practica", "pizarras", "laminas", "intentos"]);
const STUDY_SECTION_LABELS = {
  sesion: "Sesión",
  guia: "Teoría",
  practica: "Práctica",
  pizarras: "Pizarras",
  laminas: "Láminas",
  intentos: "Intentos",
};

function readAllStudyAnchors() {
  try {
    const storage = window.localStorage;
    if (!storage) return {};
    const raw = storage.getItem(STUDY_ANCHOR_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function readStudyAnchor(topicId) {
  if (typeof topicId !== "string" || !topicId) return null;
  const entry = readAllStudyAnchors()[topicId];
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  const seccion = STUDY_SECTIONS.has(entry.seccion) ? entry.seccion : null;
  const paso = Number.isInteger(entry.paso) && entry.paso >= 1 && entry.paso <= 200 ? entry.paso : null;
  const stepId = typeof entry.stepId === "string" && entry.stepId.trim() ? entry.stepId.trim().slice(0, 120) : null;
  if (!seccion && !paso && !stepId) return null;
  return { seccion, paso, stepId };
}

function writeStudyAnchor(topicId, patch) {
  if (typeof topicId !== "string" || !topicId || !patch) return;
  try {
    const storage = window.localStorage;
    if (!storage) return;
    const all = readAllStudyAnchors();
    const prev = all[topicId] && typeof all[topicId] === "object" && !Array.isArray(all[topicId]) ? all[topicId] : {};
    const next = { ...prev };
    if ("seccion" in patch && STUDY_SECTIONS.has(patch.seccion)) next.seccion = patch.seccion;
    if ("paso" in patch) {
      if (Number.isInteger(patch.paso) && patch.paso >= 1 && patch.paso <= 200) next.paso = patch.paso;
      else delete next.paso;
    }
    if ("stepId" in patch) {
      if (typeof patch.stepId === "string" && patch.stepId.trim()) next.stepId = patch.stepId.trim().slice(0, 120);
      else delete next.stepId;
    }
    next.updatedAt = Date.now();
    all[topicId] = next;
    const keys = Object.keys(all);
    if (keys.length > 120) {
      keys
        .sort((a, b) => (all[a]?.updatedAt || 0) - (all[b]?.updatedAt || 0))
        .slice(0, keys.length - 120)
        .forEach((key) => delete all[key]);
    }
    storage.setItem(STUDY_ANCHOR_KEY, JSON.stringify(all));
  } catch {
    // Degradación silenciosa si el almacenamiento local está deshabilitado o sin cuota.
  }
}

function resolveTheoryStepIndex(topic, saved, stepsCount) {
  if (!saved || stepsCount <= 0) return 0;
  const theorySteps = topic.theory?.steps || [];
  if (saved.stepId && theorySteps.length) {
    const byId = theorySteps.findIndex((item) => item?.id === saved.stepId);
    if (byId >= 0) return byId;
  }
  if (Number.isInteger(saved.paso) && saved.paso >= 1 && saved.paso <= stepsCount) {
    return saved.paso - 1;
  }
  return 0;
}

function studyTabKeys(course, topic, progress) {
  const entry = progress?.topics?.[topic.id];
  const attempts = entry?.attempts || [];
  const sheets = (course.resources || []).filter((r) => r.topicIds?.includes(topic.id));
  const stepsCount = (topic.theory?.steps || []).length || (topic.guide || []).length;
  const boards = studyBoards(course, topic);
  const blocks = Array.isArray(topic.session?.blocks) ? topic.session.blocks.slice() : [];
  const listed = new Set(blocks.filter((block) => block?.type === "board").map((block) => block.boardId));
  let hasStudyBoard = false;
  for (const board of boards.values()) {
    if (listed.has(board.id)) continue;
    if (blocks.length && board.placement === "session") blocks.push({ type: "board", boardId: board.id });
    else hasStudyBoard = true;
  }
  const keys = [];
  if (blocks.length) keys.push("sesion");
  if (stepsCount) keys.push("guia");
  keys.push("practica");
  if (hasStudyBoard) keys.push("pizarras");
  if (sheets.length) keys.push("laminas");
  if (attempts.length) keys.push("intentos");
  return keys;
}

function resumeAnchorSummary(course, topic, progress) {
  const saved = readStudyAnchor(topic.id);
  if (!saved) return "";
  const keys = studyTabKeys(course, topic, progress);
  const defaultTab = keys[0] || "guia";
  const section = saved.seccion && keys.includes(saved.seccion) ? saved.seccion : defaultTab;
  const stepsCount = (topic.theory?.steps || []).length || (topic.guide || []).length;
  const stepIndex = resolveTheoryStepIndex(topic, saved, stepsCount);
  if (section === "guia" && stepIndex > 0) {
    return "Teoría · " + (stepIndex + 1) + "/" + stepsCount;
  }
  if (section !== defaultTab) {
    return STUDY_SECTION_LABELS[section] || "";
  }
  return "";
}

async function studyUnitIndex(course, topic) {
  // El índice breve omite las unidades de los demás temas. Una ausencia en
  // esa proyección no equivale a pertenecer a la sección General.
  if (course.units || course.topics.length < 2 || course.topics.some(t => t !== topic && "unit" in t)) {
    return course;
  }
  try {
    const query = new URLSearchParams({ vista: "estudio", curso: course.id, tema: topic.id });
    const response = await solicitarDatos("/api/contenido?" + query, { cache: "no-store" });
    if (!response.ok) return null;
    const data = await response.json();
    const index = data.collections.find(c => c.id === course.id);
    if (!index?.topics.some(t => t.id === topic.id)) return null;
    return { ...course, units: index.units, topics: index.topics };
  } catch {
    // Sin el índice, conservar la lectura sin mostrar una posición inventada.
    return null;
  }
}

async function openStudy(course, topic, progress, catalog) {
  // Registrar la apertura en paralelo con la preparación del pliego.
  void solicitarDatos("/api/progreso", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event: "open", topicId: topic.id }),
    keepalive: true,
  }).then(response => response.arrayBuffer()).catch(() => {});
  let editorial;
  let pliegoMod;
  let unitCourse = course;
  if (topic.theory?.layout === "continuo") {
    [editorial, unitCourse, pliegoMod] = await Promise.all([
      import("/web/editorial/teoria.js"),
      studyUnitIndex(course, topic),
      import("/web/editorial/pliego.js").catch(() => null),
    ]);
  }
  const units = [...new Set(unitCourse?.topics.map(t => t.unit ?? null))];
  const unitIdx = units.indexOf(topic.unit ?? null);
  const unitTone = ((unitIdx >= 0 ? unitIdx : 0) % 4) + 1;
  const main = el("contenido");
  const position = course.topics.indexOf(topic);
  const animate = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const listUrl = catalog ? locationFor(null, null, true) : courseReturnUrl(course);
  el("topics").setAttribute("aria-current", "page");
  el("practice").href = blockUrl(course, topic);
  el("progress").href = appUrl(course, "progreso");
  document.title = short(topic) + " · Estudio · Biblioteca de repasos";
  document.addEventListener("keydown", (event) => {
    if (!event.defaultPrevented && event.key === "Escape" && !document.querySelector("dialog[open]")) location.assign(listUrl);
  });
  const count = (n, name) => n + " " + name + (n === 1 ? "" : "s");
  const html = (value) =>
    String(value).replace(
      /[&<>"']/g,
      (s) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[s],
    );
  const icon = (name, cls = "") => `<span class="${cls}" data-icono="${name}"></span>`;
  function createIcon(name, cls = "") {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", cls);
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS(svg.namespaceURI, "use");
    use.setAttribute("href", "#" + name);
    svg.append(use);
    return svg;
  }
  const { resaltar, parrafos, texto } = await import("/web/editorial/comun.js");
  // La guía se lee sin crear intentos. La escritura y Excalidraw siguen en el taller.
  function workshop(activity, board = false) {
    const url = new URL(blockUrl(course, topic, activity), location.href);
    if (board) url.searchParams.set("pizarra", topic.id);
    return html(url.pathname + url.search + url.hash);
  }
  async function renderStudy() {
    const entry = progress.topics[topic.id];
    const attempts = entry?.attempts || [];
    const checkpoints = entry?.checkpoints || {};
    const sheets = course.resources
      .filter((r) => r.topicIds?.includes(topic.id))
      .sort((a, b) => a.topicIds.length - b.topicIds.length);
    const guide = topic.guide || [];
    const theorySteps = topic.theory?.steps || [];
    const stepsCount = theorySteps.length || guide.length;
    const boards = studyBoards(course, topic);
    const blocks = Array.isArray(topic.session?.blocks) ? topic.session.blocks.slice() : [];
    const listed = new Set(blocks.filter((block) => block?.type === "board").map((block) => block.boardId));
    const boardBlocks = [];
    for (const board of boards.values()) {
      if (listed.has(board.id)) continue;
      const block = { type: "board", boardId: board.id };
      (blocks.length && board.placement === "session" ? blocks : boardBlocks).push(block);
    }
    const paths = topic.id === "md2-caminos";
    const tabs = [];
    if (blocks.length) tabs.push(["sesion", "Sesión"]);
    if (stepsCount) tabs.push(["guia", "Teoría"]);
    tabs.push(["practica", "Práctica"]);
    if (boardBlocks.length) tabs.push(["pizarras", "Pizarras"]);
    if (sheets.length) tabs.push(["laminas", "Láminas"]);
    if (attempts.length) tabs.push(["intentos", "Intentos"]);
    const query = new URLSearchParams(location.search);
    const hasHash = Boolean(location.hash && location.hash.length > 1);
    let hashId = "";
    if (hasHash) {
      try {
        hashId = decodeURIComponent(location.hash.slice(1));
      } catch {
        hashId = location.hash.slice(1);
      }
    }
    const tabIds = tabs.map(([id]) => id);
    const explicitSection = tabIds.includes(query.get("seccion")) ? query.get("seccion") : null;
    const explicitPasoRaw = query.get("paso");
    const explicitPaso = explicitPasoRaw != null && /^\d+$/.test(explicitPasoRaw.trim());
    const isResume = query.get("retomar") === "1";
    const savedAnchor = isResume ? readStudyAnchor(topic.id) : null;
    const explicitStep = explicitPaso
      ? Math.min(Math.max(stepsCount - 1, 0), Math.max(0, parseInt(explicitPasoRaw, 10) - 1))
      : 0;
    const savedStep = resolveTheoryStepIndex(topic, savedAnchor, stepsCount);
    const initialSection =
      explicitSection ||
      (hasHash
        ? hashId.startsWith("sesion-") && tabIds.includes("sesion")
          ? "sesion"
          : (/^paso-\d+$/.test(hashId) || hashId === "figura-tema") && tabIds.includes("guia")
            ? "guia"
            : tabs[0][0]
        : isResume && savedAnchor?.seccion && tabIds.includes(savedAnchor.seccion)
          ? savedAnchor.seccion
          : tabs[0][0]);
    const canRestoreTheory = isResume && !explicitPaso && !hasHash && !explicitSection && savedStep > 0;
    const initialTheoryStep = explicitPaso ? explicitStep : canRestoreTheory ? savedStep : 0;
    let pendingTheoryStep =
      editorial && canRestoreTheory && initialSection !== "guia" ? initialTheoryStep : 0;
    if (isResume) query.delete("retomar");
    const updateUrl = () => history.replaceState(null, "", "?" + query + location.hash);
    let step = initialTheoryStep;
    let restoringScroll = false;
    let scrollRaf = 0;
    let lastSavedStep = null;

    function recordTheoryStep(index) {
      if (index < 0 || index >= stepsCount) return;
      if (lastSavedStep === index) return;
      lastSavedStep = index;
      const item = theorySteps[index];
      writeStudyAnchor(topic.id, {
        seccion: "guia",
        paso: index + 1,
        stepId: typeof item?.id === "string" ? item.id : null,
      });
    }

    function scrollToTheoryStep(targetIndex) {
      if (!editorial || targetIndex <= 0) return;
      restoringScroll = true;
      const attempt = (tries) => {
        const panel = el("panel-guia");
        if (!panel || panel.hidden) {
          restoringScroll = false;
          return;
        }
        if (main.hidden) {
          if (tries > 0) requestAnimationFrame(() => attempt(tries - 1));
          else restoringScroll = false;
          return;
        }
        const target = panel.querySelectorAll(".paso")[targetIndex];
        if (target) target.scrollIntoView({ block: "start", behavior: "instant" });
        requestAnimationFrame(() => {
          lastSavedStep = targetIndex;
          restoringScroll = false;
        });
      };
      requestAnimationFrame(() => attempt(10));
    }

    main.innerHTML = `<article class="ficha" data-unit-tone="${unitTone}">
    <div class="migas"><a class="volver" href="${html(listUrl)}">${icon("flecha", "izq")}${catalog ? "Todos los temas" : html(course.name)}</a>
      <span>Tema ${pad(position + 1)} / ${pad(course.topics.length)}</span></div>
    <div class="menu"><div role="tablist" aria-label="Estudio del tema">${tabs
      .map(
        ([key, label]) => `<button role="tab" id="tab-${key}" aria-controls="panel-${key}">${label}</button>`,
      )
      .join("")}</div>
      <span class="historial">${statusOf(entry)} · ${count(attempts.length, "intento")}</span></div>
    <div class="presentacion"><div><h1 id="titulo" tabindex="-1">${html(short(topic))}</h1>
      ${topic.goal && !editorial ? `<p>${html(topic.goal)}</p>` : ""}</div>
      ${editorial ? `<a class="accion" href="${workshop()}">Ir a práctica${icon("flecha")}</a>` : ""}
      <button type="button" class="tarjeta-ctx-btn" id="study-create-card">Crear tarjeta</button>
      <a class="pizarra" href="${workshop(null, true)}">${icon("lapiz")} Abrir pizarra ${icon("abrir")}</a>
    </div>
    ${tabs.map(([key]) => `<section id="panel-${key}" role="tabpanel" tabindex="0" aria-labelledby="tab-${key}" hidden></section>`).join("")}
  </article>`;

    function choose(key, focus = false, persist = true) {
      for (const [id] of tabs) {
        const selected = id === key,
          b = el("tab-" + id);
        b.setAttribute("aria-selected", String(selected));
        b.tabIndex = selected ? 0 : -1;
        el("panel-" + id).hidden = !selected;
        if (selected && focus) b.focus();
      }
      query.set("seccion", key);
      updateUrl();
      if (persist) writeStudyAnchor(topic.id, { seccion: key });
      if (persist && key === "guia" && pendingTheoryStep > 0) {
        const targetIndex = pendingTheoryStep;
        pendingTheoryStep = 0;
        scrollToTheoryStep(targetIndex);
      }
    }
    for (const [i, [key]] of tabs.entries()) {
      const tab = el("tab-" + key);
      tab.onclick = () => choose(key, false, true);
      tab.onkeydown = (e) => {
        const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        choose(tabs[(next + tabs.length) % tabs.length][0], true, true);
      };
    }

    const practiceHref = (activity) => blockUrl(course, topic, /^[a-z0-9-]+$/.test(activity || "") ? activity : null);
    if (blocks.length)
      renderSession(
        el("panel-sesion"),
        blocks,
        boards,
        topic,
        practiceHref,
        checkpoints,
      );
    for (const tabla of main.querySelectorAll(".sesion-table table")) {
      const marco = sessionNode("div", "", "tabla-marco");
      tabla.replaceWith(marco);
      marco.append(tabla);
    }
    if (boardBlocks.length) renderSession(el("panel-pizarras"), boardBlocks, boards, topic, practiceHref);
    if (editorial) {
      editorial.pliego(el("panel-guia"), topic, checkpoints, practiceHref(), 0, course.labs, unitCourse);
      const guiaPanel = el("panel-guia");
      await pliegoMod?.montarPliego(guiaPanel, topic, unitCourse || course);
      function detectActiveTheoryStep() {
        if (!guiaPanel || guiaPanel.hidden || main.hidden) return -1;
        const sections = guiaPanel.querySelectorAll(".paso");
        if (!sections.length) return -1;
        if (window.scrollY <= 24) return 0;
        const line = Math.min(200, Math.round(window.innerHeight * 0.28));
        let active = 0;
        for (let i = 0; i < sections.length; i++) {
          if (sections[i].getBoundingClientRect().top <= line) active = i;
        }
        const atBottom = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 24;
        if (atBottom) {
          const lastRect = sections[sections.length - 1].getBoundingClientRect();
          if (lastRect.top < window.innerHeight * 0.78) active = sections.length - 1;
        }
        return active;
      }
      const markSectionFromEvent = (event) => {
        if (restoringScroll || !guiaPanel || guiaPanel.hidden) return;
        const section = event.target?.closest?.(".paso");
        if (!section) return;
        const sections = Array.from(guiaPanel.querySelectorAll(".paso"));
        const idx = sections.indexOf(section);
        if (idx >= 0) recordTheoryStep(idx);
      };
      guiaPanel.addEventListener("click", markSectionFromEvent);
      guiaPanel.addEventListener("focusin", markSectionFromEvent);
      window.addEventListener(
        "scroll",
        () => {
          if (restoringScroll || scrollRaf) return;
          scrollRaf = requestAnimationFrame(() => {
            scrollRaf = 0;
            const idx = detectActiveTheoryStep();
            if (idx >= 0) recordTheoryStep(idx);
          });
        },
        { passive: true },
      );
      const flushAnchor = () => {
        if (restoringScroll) return;
        if (scrollRaf) {
          cancelAnimationFrame(scrollRaf);
          scrollRaf = 0;
        }
        if (window.scrollY > 24 || lastSavedStep !== null) {
          const idx = detectActiveTheoryStep();
          if (idx >= 0) recordTheoryStep(idx);
        }
      };
      window.addEventListener("pagehide", flushAnchor);
      document.addEventListener("visibilitychange", () => {
        if (document.hidden) flushAnchor();
      });
    } else if (stepsCount && topic.theory?.layout !== "continuo") {
      el("panel-guia").innerHTML = `<div class="guia-tema">
      <figure id="grafico"></figure>
      <div class="lectura">
        <div class="pasos" role="group" aria-label="Elegir paso">${Array.from({ length: stepsCount }, (_, i) => `<button aria-label="Paso ${pad(i + 1)}">${pad(i + 1)}</button>`).join("")}</div>
        <div aria-live="polite" aria-atomic="true" id="concepto"></div>
        <div class="cambiar"><button id="retroceder" aria-label="Paso anterior">${icon("flecha", "izq")}</button>
          <button id="avanzar" class="cta"></button></div>
      </div></div>`;
      const controls = Array.from(main.querySelectorAll(".pasos button"));
      function showStep(i, persist = false) {
        step = i;
        controls.forEach((b, k) => {
          if (k === i) b.setAttribute("aria-current", "step");
          else b.removeAttribute("aria-current");
        });
        el("retroceder").disabled = i === 0;
        el("avanzar").replaceChildren(
          i === stepsCount - 1 ? "Ir a práctica" : "Siguiente paso", createIcon("flecha")
        );
        if (theorySteps.length) {
          const s = theorySteps[i];
          el("concepto").innerHTML =
            `<h2></h2>` +
            (s.example ? `<p><strong>Ejemplo guiado:</strong> ${html(s.example)}</p>` : "") +
            (s.check ? `<details class="verificacion">
              <summary><strong>Control de examen</strong><span>Ver verificación</span></summary>
              <p>${html(s.check)}</p>
            </details>` : "");
          const titulo = texto("h2", s.title);
          el("concepto").firstChild.replaceWith(titulo, ...parrafos(s.body));
          if (s.check) {
            renderCheckpointActions(el("concepto").querySelector(".verificacion"), topic,
              "theory:" + i, checkpoints, practiceHref());
          }
        } else {
          const title = paths
            ? ["Elige el origen", "Actualiza las distancias", "Compara todos los pares", "Verifica la ruta"][
                i
              ]
            : null;
          el("concepto").innerHTML =
            `<h2>${title || "Paso " + (i + 1) + " de " + guide.length}</h2><p>${html(guide[i])}</p>`;
        }
        el("grafico").replaceChildren(studyGraphic(i, paths));
        if (persist || explicitPaso || initialSection === "guia") {
          query.set("paso", i + 1);
          updateUrl();
        }
        if (persist) recordTheoryStep(i);
        if (animate())
          el("concepto").animate(
            [
              { opacity: 0.6, transform: "translateY(6px)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 180 },
          );
      }
      controls.forEach((b, i) => (b.onclick = () => showStep(i, true)));
      el("retroceder").onclick = () => showStep(step - 1, true);
      el("avanzar").onclick = () => (step === stepsCount - 1 ? choose("practica", true, true) : showStep(step + 1, true));
      showStep(step, false);
    }
    const practice = paths
      ? [
          ["dijkstra", "Practicar Dijkstra"],
          ["floyd", "Practicar Floyd"],
        ]
      : [[null, "Abrir práctica"]];
    const formatInline = (value) => html(value).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    el("panel-practica").innerHTML = `<div class="ejercicio">
    <div><h2>${html(topic.title)}</h2>${(topic.prompt || []).map((p) => `<p>${formatInline(p)}</p>`).join("")}</div>
    <div class="acciones">${practice.map(([id, label], i) => `<a class="${i ? "alternativa" : "cta"}" href="${workshop(id)}">${label}${icon("flecha")}</a>`).join("")}
    ${paths ? "<p>La pizarra se guarda por separado para cada algoritmo.</p>" : ""}</div></div>`;
    if (sheets.length)
      el("panel-laminas").innerHTML = sheets
        .map(
          (r) => `
    <a class="hoja" href="${html(sheetUrl(course, r))}">
      ${r.sheet ? "" : `<img src="${html(r.thumbnail || r.src)}" alt="">`}<div><h2>${html(r.previewTitle || r.title)}</h2>
      <p>${html(r.previewScope || r.scopeLabel || r.title)}</p></div>${icon("abrir")}</a>`,
        )
        .join("");
    if (attempts.length) {
      const dates = new Intl.DateTimeFormat(idiomaUI.region(), {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: zonaEstudio,
      });
      el("panel-intentos").innerHTML = attempts
        .slice()
        .reverse()
        .map(
          (a, i) => `
      <details><summary>Intento ${pad(attempts.length - i)} · ${dates.format(new Date(a.at))} · ${a.status === "solved" ? "Resuelto" : "Por reforzar"}</summary>
      ${a.medium === "paper" ? `<p>En mi cuaderno${a.page ? " · pág. " + html(a.page) : ""}</p>` : ""}
      <p>${html(a.answer || "Sin respuesta escrita.")}</p>
      ${a.solutionSeen ? "<p>Se consultó la solución.</p>" : ""}</details>`,
        )
        .join("");
    }
    for (const node of main.querySelectorAll("[data-icono]"))
      node.replaceWith(createIcon(node.dataset.icono, node.className));
    const studyCardBtn = el("study-create-card");
    if (studyCardBtn && window.TarjetasContexto) {
      studyCardBtn.onclick = () => {
        const currentStep = theorySteps[step] || theorySteps[0] || null;
        const stepTitle = currentStep?.title || short(topic);
        const bodyRaw = Array.isArray(currentStep?.body) ? currentStep.body[0] : (guide[step] || "");
        const anchor = currentStep?.id && /^[a-zA-Z0-9_-]{1,120}$/.test(currentStep.id)
          ? currentStep.id
          : (editorial && stepsCount ? "paso-" + (step + 1) : "");
        TarjetasContexto.abrirCompositor({
          courseId: course.id,
          courseLabel: course.code || course.name,
          topicId: topic.id,
          topicTitle: topic.title,
          sourceKind: "theory",
          sourceAnchor: anchor,
          createdWithHelp: false,
          suggestedFront: stepTitle ? `¿Qué establece «${stepTitle}»?` : short(topic),
          suggestedBack: topic.keyFact || bodyRaw || "",
        });
      };
    }
    choose(initialSection, false, false);
    if (hasHash) {
      const applyHash = (tries) => {
        if (main.hidden) {
          if (tries > 0) requestAnimationFrame(() => applyHash(tries - 1));
          return;
        }
        const target = el(hashId);
        if (!target || target.closest("[hidden]")) return;
        if (location.hash.startsWith("#sesion-")) target.focus();
        else target.scrollIntoView({ block: "start", behavior: "instant" });
      };
      requestAnimationFrame(() => applyHash(10));
    } else if (editorial && initialSection === "guia" && initialTheoryStep > 0) {
      scrollToTheoryStep(initialTheoryStep);
    }
  }

  function studyGraphic(step, paths) {
    const fragment = document.createDocumentFragment();
    const src = topic.theory?.diagram || topic.diagram;
    const img = document.createElement("img");
    const pie = sessionNode("figcaption", topic.theory?.steps?.[step]?.caption || topic.title);
    if (src) {
      img.src = src;
      img.alt = topic.theory?.diagramAlt || "Grafo del ejercicio";
      fragment.append(img);
    } else {
      appendIcon(fragment, "lapiz");
      fragment.firstChild.setAttribute("class", "motivo propio");
    }
    // Misma geometría de la lámina archivada grafo-dirigido.svg (400 × 192).
    if (paths && src === "/recursos/md2/grafo-dirigido.svg") {
      const circle = (cx, cy, r) => ({ kind: "circle", cx, cy, r });
      const parte = [
        [[circle(200,30,29)], "B es el origen. Su distancia inicial es cero."],
        [[{kind:"path", d:"m220 44 86 53"}, circle(332,116,29)], "El arco que sale de B llega a C y cuesta 1."],
        [[circle(68,116,29), circle(200,30,29), circle(332,116,29)], "En Floyd, cada vértice puede servir de intermediario."],
        [[circle(125,60,13), circle(274,60,13), circle(200,100,13), circle(200,179,12)], "Comprueba la dirección de cada arco y suma los costos."],
      ][step];
      if (parte) {
        const marco = sessionNode("div", "", "diagrama");
        img.alt = "Grafo dirigido con costos de A a B 2, de A a C 5, de B a C 1 y de C a A 4.";
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("viewBox", "0 0 400 192");
        resaltar(svg, parte[0]);
        marco.append(img, svg);
        fragment.append(marco);
        pie.textContent = parte[1];
      }
    }
    fragment.append(pie);
    return fragment;
  }

  await renderStudy();
}

function openCourseMap(course) {
  const main = el("contenido");
  const article = sessionNode("article", "", "ficha");
  const back = sessionNode("a", "← " + course.name, "volver");
  back.href = courseReturnUrl(course);
  const heading = sessionNode("h1", "Mapa del curso");
  heading.className = "mapa-titulo";
  document.title = heading.textContent + " · " + course.name;
  el("practice").href = appUrl(course, "ejercicio");
  el("progress").href = appUrl(course, "progreso");
  heading.id = "titulo";
  heading.tabIndex = -1;
  article.append(back, heading);
  main.replaceChildren(article);
  el("home").setAttribute("aria-current", "page");
  const board = course.overviewBoard;
  if (!board.id || !board.title || !sessionResource(board.src, "board")) {
    article.append(studyBlockError());
    return;
  }
  renderSession(article, [{ type: "board", boardId: board.id }],
    new Map([[board.id, board]]), { id: "curso:" + course.id });
}
