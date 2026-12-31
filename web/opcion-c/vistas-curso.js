import { enlacesTema } from "/web/editorial/laboratorios/enlaces.js";

const categories = {
  hojas: "Hojas A4", figuras: "Diagramas y atlas", pizarras: "Pizarras",
  laboratorios: "Laboratorios", fuentes: "Bibliografía y fuentes", otros: "Otros materiales",
};
const isSheet = r => r.sheet || (r.kind || "cheatsheet") === "cheatsheet";
const unitLabel = n => n == null ? "General" : "Unidad " + n;

function link(title, href, label) {
  const a = sessionNode("a", title);
  a.href = href;
  if (label) a.setAttribute("aria-label", label);
  return a;
}

function studyUrl(c, t, section = "guia", hash = "", params = new URLSearchParams(location.search)) {
  return courseReturnUrl(c, params) +
    "&tema=" + encodeURIComponent(t.id) + "&estudio=1&seccion=" + section + hash;
}

// La misma hoja puede estar declarada por tema, semana o en weekMeta.
function covers(c, r, t) {
  return r.topicIds?.includes(t.id) || (t.week != null && (
    (r.unit === t.unit && r.week === t.week) ||
    c.weekMeta?.some(w => w.unit === t.unit && w.number === t.week && w.resourceIds?.includes(r.id))
  ));
}

function matrix(panel, c, groups, active, progress, weeks) {
  const table = sessionNode("table", "", "week-matrix");
  const summary = sessionNode("div", "", "matrix-summary");
  summary.append(sessionNode("h2", weeks + " semanas de estudio"));
  for (const lab of c.labs || []) if (!lab.topics) summary.append(link(lab.title, lab.src));
  panel.append(summary, table);
  table.setAttribute("aria-label", "Matriz semanal de " + c.name);
  const head = table.createTHead().insertRow();
  for (const [key, title] of Object.entries({
    semana: "Semana", tema: "Temas / Teoría", hoja: "Hoja A4", practica: "Práctica / Lab", estado: "Estado",
  })) {
    const th = sessionNode("th", title);
    th.id = "matriz-" + key;
    th.scope = "col";
    head.append(th);
  }
  for (const unit of groups) {
    for (const [week, topics] of unit.weeks) {
      const body = table.createTBody();
      body.dataset.week = week ?? "";
      const current = week != null && week === active.week && unit.number === active.unit;
      const weekHead = sessionNode("th");
      weekHead.id = "grupo-" + table.tBodies.length;
      weekHead.headers = "matriz-semana";
      weekHead.scope = "rowgroup";
      weekHead.rowSpan = topics.length;
      weekHead.append(sessionNode("strong", week == null ? "Repaso" : "S" + pad(week)),
        sessionNode("small", unitLabel(unit.number)));
      if (current) {
        weekHead.setAttribute("aria-current", "true");
        weekHead.tabIndex = -1;
        weekHead.append(sessionNode("small", "Actual"));
      }
      const sheets = c.resources.filter(r => isSheet(r) && topics.some(t => covers(c, r, t)));
      const sheetCell = sessionNode("td", "", "matrix-sheet");
      sheetCell.headers = weekHead.id + " matriz-hoja";
      sheetCell.rowSpan = topics.length;
      if (!sheets.length) sheetCell.append(sessionNode("span", "Sin hoja"));
      for (const r of sheets) {
        const title = r.previewTitle || r.title;
        const a = link(sheets.length === 1 ? "Hoja A4" : title, sheetUrl(c, r), "Hoja A4 · " + title);
        a.title = title;
        sheetCell.append(a);
      }
      for (const [i, t] of topics.entries()) {
        const row = body.insertRow();
        row.dataset.topic = t.id;
        if (!i) row.append(weekHead);
        const topic = sessionNode("th");
        topic.id = weekHead.id + "-tema-" + i;
        topic.headers = weekHead.id + " matriz-tema";
        topic.scope = "row";
        topic.append(link(t.title, studyUrl(c, t), t.title + " · Teoría"));
        row.append(topic);
        if (!i) row.append(sheetCell);
        const actions = row.insertCell();
        actions.headers = weekHead.id + " " + topic.id + " matriz-practica";
        actions.className = "matrix-actions";
        actions.append(link("Practicar", blockUrl(c, t), "Practicar · " + short(t)));
        for (const lab of enlacesTema(c.labs, t.id)) {
          if (lab.topics) actions.append(link("Lab", lab.href, "Lab · " + lab.title + " · " + short(t)));
        }
        const state = row.insertCell();
        state.headers = weekHead.id + " " + topic.id + " matriz-estado";
        state.className = "matrix-state";
        state.append(sessionNode("span", statusOf(progress.topics[t.id])));
      }
    }
  }
}

function resourceIndex(c) {
  const entries = new Map();
  function add(kind, key, title, href, units, note = "", diagram = "") {
    const id = kind + ":" + key;
    if (!entries.has(id)) entries.set(id, { kind, title, href, units: new Set(), note, diagram });
    for (const unit of units) if (unit != null) entries.get(id).units.add(unit);
  }
  for (const r of c.resources) {
    const units = c.topics.filter(t => covers(c, r, t)).map(t => t.unit);
    const sheet = isSheet(r);
    const href = sheet ? sheetUrl(c, r) : r.src;
    add(sheet ? "hojas" : "otros", href, r.previewTitle || r.title, href, [...units, r.unit]);
  }
  if (c.overviewBoard) {
    const href = courseReturnUrl(c, new URLSearchParams(location.search)) + "&vista=mapa";
    add("pizarras", c.overviewBoard.src, "Mapa del curso · " + c.overviewBoard.title, href, []);
  }
  const sources = new Map();
  for (const t of c.topics) {
    const refs = [...(t.sourceRef || []), ...(t.theory?.sourceRef || []),
      ...(t.variants || []).map(v => v.sourceRef)];
    for (const ref of refs) {
      if (!ref?.sourceId) continue;
      if (!sources.has(ref.sourceId)) sources.set(ref.sourceId, new Set());
      sources.get(ref.sourceId).add(t.unit);
    }
    const src = t.theory?.diagram || t.diagram;
    const diagram = src && sessionResource(src, "image") ? src : "";
    const atlas = t.theory?.layout === "continuo" && t.theory.steps?.length;
    if (diagram || atlas) {
      add("figuras", t.id, short(t), atlas ? studyUrl(c, t, "guia", "#paso-1") : diagram,
        [t.unit], atlas ? "Atlas" : "Diagrama", atlas && diagram);
    }
    const blocks = t.session?.blocks || [];
    for (const board of studyBoards(c, t).values()) {
      const block = blocks.find(b => b.type === "board" && b.boardId === board.id);
      const section = block || (blocks.length && board.placement === "session") ? "sesion" : "pizarras";
      const hash = block?.id && /^[a-z0-9][a-z0-9-]*$/.test(block.id) ? "#sesion-" + block.id : "";
      add("pizarras", board.src, board.title, studyUrl(c, t, section, hash), [t.unit]);
    }
  }
  for (const lab of c.labs || []) {
    const units = c.topics.filter(t => lab.topics?.some(ref => ref.topicId === t.id)).map(t => t.unit);
    add("laboratorios", lab.src, lab.title, lab.src, units);
  }
  for (const [id, source] of Object.entries(c.sources || {})) {
    const kind = source.tipo || "local";
    const href = kind === "web" && /^https:\/\//.test(source.url) ? source.url : "";
    const detail = { local: "Archivo local", libro: "Libro", web: "Web externa" }[kind];
    const title = source.etiqueta || id;
    const note = [detail, source.referencia !== title && source.referencia].filter(Boolean).join(" · ");
    add("fuentes", href || source.archivo || id, title, href, sources.get(id) || [], note);
  }
  return [...entries.values()];
}

function resources(panel, c, groups, params, updateResume) {
  let items = resourceIndex(c);
  const fields = sessionNode("div", "", "resource-filters");
  function select(key, label, values) {
    const field = sessionNode("label", label);
    const input = sessionNode("select");
    input.name = key;
    for (const [value, text] of values) input.add(new Option(text, value));
    if (params.has(key) && values.some(([v]) => v === params.get(key))) input.value = params.get(key);
    field.append(input);
    fields.append(field);
    return input;
  }
  const kinds = Object.entries(categories).filter(([key]) => items.some(r => r.kind === key));
  const type = select("tipo", "Tipo de recurso", [["", "Todos los tipos"], ...kinds]);
  const units = groups.filter(u => u.number != null).map(u => [String(u.number), unitLabel(u.number)]);
  if (items.some(r => !r.units.size)) units.push(["general", "General del curso"]);
  const unit = select("unidad", "Unidad", [["", "Todas las unidades"], ...units]);
  unit.parentElement.hidden = !units.length;
  const result = sessionNode("p");
  result.setAttribute("role", "status");
  fields.append(result);
  const list = sessionNode("div", "", "resource-index");
  panel.append(fields, list);

  function draw() {
    const filtered = items.filter(r => (!type.value || type.value === r.kind) &&
      (!unit.value || (unit.value === "general" ? !r.units.size : r.units.has(Number(unit.value)))));
    list.replaceChildren();
    result.textContent = filtered.length === 1 ? "1 recurso" : filtered.length + " recursos";
    if (!filtered.length) {
      list.append(sessionNode("p", items.length ? "No hay recursos con estos filtros." : "Este curso aún no tiene recursos."));
      return;
    }
    for (const [kind, label] of kinds) {
      const matches = filtered.filter(r => r.kind === kind);
      if (!matches.length) continue;
      const section = sessionNode("section");
      section.dataset.kind = kind;
      const group = sessionNode("ul");
      section.append(sessionNode("h2", label), group);
      for (const r of matches) {
        const row = sessionNode("li");
        const scope = [...r.units].sort((a, b) => a - b).map(n => "U" + n).join(" · ");
        const title = sessionNode("div");
        title.append(r.href ? link(r.title, r.href) : sessionNode("span", r.title));
        if (r.note) title.append(sessionNode("small", r.note));
        row.append(sessionNode("span", scope || "General", "resource-scope"), title);
        if (r.diagram) row.append(link("Diagrama", r.diagram, "Diagrama · " + r.title));
        group.append(row);
      }
      list.append(section);
    }
  }

  fields.onchange = () => {
    const url = new URL(location.href);
    for (const input of [type, unit]) {
      if (input.value) url.searchParams.set(input.name, input.value);
      else url.searchParams.delete(input.name);
    }
    history.replaceState({ ...history.state, courseAnchor: null }, "", url);
    updateResume(url.searchParams);
    // Los enlaces de regreso a este índice deben conservar ambos filtros.
    items = resourceIndex(c);
    draw();
  };
  draw();
}

function courseGuide(c) {
  const guide = c.courseGuide;
  const topics = new Map(c.topics.map(t => [t.id, t]));
  // Una proyección parcial puede omitir temas. Nunca ofrecer una ruta truncada.
  const routes = guide?.studyPaths.filter(path => path.steps.every(step => topics.has(step.topicId))) || [];
  el("study-paths").hidden = !routes.length;
  if (!routes.length) return;
  const panel = el("course-guide");
  panel.append(sessionNode("p", guide.focus, "guide-focus"));
  const paths = sessionNode("div", "", "study-paths");
  for (const path of routes) {
    const section = sessionNode("section");
    const title = sessionNode("h2", path.title);
    if (path.minutes) title.append(sessionNode("small", path.minutes + " min"));
    const list = sessionNode("ol");
    for (const step of path.steps) {
      const topic = topics.get(step.topicId);
      const read = step.action === "teoria";
      const item = sessionNode("li");
      const label = (read ? "Leer" : "Practicar") + " · " + short(topic);
      const href = read ? studyUrl(c, topic, "guia", "", new URLSearchParams()) : blockUrl(c, topic);
      item.append(link(label, href), sessionNode("p", step.instruction));
      list.append(item);
    }
    section.append(title, list);
    paths.append(section);
  }
  const check = sessionNode("p", "", "guide-check");
  check.append(sessionNode("strong", "Criterio de examen"), " ", guide.examCriterion);
  panel.append(paths, check);
}

export function courseViews(c, groups, active, progress, navigate, target) {
  const nav = el("course-views");
  const panel = el("course-content");
  courseGuide(c);
  const jump = el("current-week");
  const unitJump = jump.onclick;
  function updateResume(params) {
    el("course-resume").href = courseReturnUrl(c, params) +
      "&tema=" + encodeURIComponent(target.id) + "&estudio=1&retomar=1";
  }
  // La biblioteca usa scrollRestoration manual. Volver a una fila larga debe
  // recuperar también el foco, incluso después de abrir una lámina o un lab.
  const guide = el("course-guide");
  panel.onclick = guide.onclick = event => {
    const a = event.target.closest("a");
    if (!a || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    // Un mismo destino puede aparecer en la ruta rápida y la completa.
    const courseStep = [...guide.querySelectorAll("a")].indexOf(a);
    history.replaceState({ ...history.state, courseAnchor: a.href, courseStep }, "");
  };
  const weeks = groups.reduce((n, u) => n + [...u.weeks.keys()].filter(w => Number.isInteger(w) && w > 0).length, 0);
  const matrixAvailable = weeks >= 8;
  nav.hidden = false;
  for (const a of nav.children) {
    a.hidden = a.dataset.view === "matriz" && !matrixAvailable;
    a.href = locationFor(c) + (a.dataset.view === "unidad" ? "" : "&vistaCurso=" + a.dataset.view);
    a.onclick = event => {
      if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (!a.hasAttribute("aria-current")) navigate(a.href);
    };
  }
  let previous;
  return params => {
    const requested = params.get("vistaCurso");
    const mode = requested === "recursos" || (requested === "matriz" && matrixAvailable) ? requested : "unidad";
    const key = JSON.stringify([mode, params.get("tipo"), params.get("unidad")]);
    if (previous === key) return;
    previous = key;
    const byUnit = mode === "unidad";
    updateResume(byUnit ? new URLSearchParams() : params);
    for (const a of nav.children) {
      if (a.dataset.view === mode) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    }
    for (const id of ["study-paths", "outline", "sheets", "labs"]) {
      el(id).setAttribute("aria-expanded", "false");
      el(el(id).getAttribute("aria-controls")).hidden = true;
    }
    el("rows").hidden = el("course-links").hidden = !byUnit;
    el("quick-filter").hidden = !byUnit || c.topics.length < 12;
    el("empty").hidden = !byUnit || !!el("rows").querySelector(".row:not([hidden])");
    jump.hidden = active.week == null || mode === "recursos";
    jump.onclick = unitJump;
    panel.hidden = byUnit;
    panel.replaceChildren();
    if (mode === "matriz") {
      matrix(panel, c, groups, active, progress, weeks);
      jump.onclick = () => {
        const target = panel.querySelector("[aria-current]");
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: "start" });
      };
    }
    if (mode === "recursos") resources(panel, c, groups, params, updateResume);
    const anchor = history.state?.courseAnchor;
    if (anchor) requestAnimationFrame(() => {
      const step = guide.querySelectorAll("a")[history.state?.courseStep];
      const a = byUnit ? step : [...panel.querySelectorAll("a")].find(a => a.href === anchor);
      if (!a || a.href !== anchor) return;
      if (byUnit && guide.hidden) el("study-paths").click();
      a?.focus({ preventScroll: true });
      a?.scrollIntoView({ block: "nearest" });
    });
  };
}
