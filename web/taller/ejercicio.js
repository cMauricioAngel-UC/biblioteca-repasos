"use strict";
const el = (id) => document.getElementById(id);
const context = parent.tallerContexto(window);
const example = context.topic;
const readonly = context.readonly;
const guided = example.practice?.mode === "guided-graph";
const exercises = guided
  ? [
      {
        title: "Inicializar distancias",
        label: "Inicialización",
        instruction:
          "El origen es B. Escribe la distancia inicial de cada vértice antes de recorrer las aristas.",
        hint: example.guide[0],
      },
      {
        title: "Fijar y actualizar",
        label: "Recorrido",
        instruction:
          "Marca los vértices en el orden en que los fijas. Anota las distancias que mejoran al salir de B y de C.",
        hint: example.guide[1],
      },
      {
        title: "Reconstruir la ruta",
        label: "Ruta mínima",
        instruction:
          "Marca en el grafo la ruta mínima de B a A y escribe su costo total.",
        hint: example.guide[3],
      },
      {
        title: "Matrices de Floyd",
        label: "Floyd",
        instruction: example.prompt[2],
        hint: example.guide[2],
      },
    ]
  : genericSteps(example);
const floyd = guided && context.activity === "floyd";
const diagramMode = guided && !floyd;
const visibleSteps = exercises.map((_,i) => i).filter(i => !guided || (floyd ? i === 3 : i < 3));
const boardKey = floyd ? "floydBoard" : "board";
function automaticStep(i) {
  return guided && i < 3;
}
function genericSteps(topic) {
  const prompts = topic.prompt || [];
  const parts = prompts.filter((p) => /^[a-z]\)\s/.test(p));
  if (parts.length)
    return parts.map((p, i) => ({
      title: "Inciso " + String.fromCharCode(97 + i),
      label: "Inciso " + String.fromCharCode(97 + i),
      instruction: p,
      hint: topic.hint,
    }));
  return [
    {
      title: "Datos del ejercicio",
      label: "Planteamiento",
      instruction: prompts.join("\n\n"),
      hint: topic.hint,
    },
    {
      title: "Resolver el ejercicio",
      label: "Desarrollo",
      instruction: prompts.at(-1) || topic.title,
      hint: topic.hint,
    },
  ];
}
function emptyAttempt() {
  return {
    step: 0,
    topic: example.id,
    done: exercises.map(() => false),
    values: {},
    questions: exercises.map(() => ""),
    vertex: "",
    hints: exercises.map(() => false),
  };
}
let work = Object.assign(
  emptyAttempt(),
  structuredClone(context.payload.practice || {}),
);
if (!visibleSteps.includes(work.step)) work.step = diagramMode && visibleSteps.includes(work.lastDijkstraStep) ? work.lastDijkstraStep : visibleSteps[0];
let started = false;
function fullSummary() {
  if (!guided) {
    const parts = exercises.map((e, i) => e.label + ": " + (work.values["part" + i] || "—"));
    if (work.theory?.previousDraft)
      parts.push("Borrador anterior: " + work.theory.previousDraft);
    return parts.join("\n");
  }
  return exercises
    .map((e, i) => e.label + ": " + responseSummary(i))
    .join("\n");
}
function save() {
  if (started && !readonly)
    parent.tallerEditar(window, {
      practice: structuredClone(work),
      summary: fullSummary(),
    });
}
function btn(text, cls, action) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = text;
  b.className = cls;
  b.addEventListener("click", action);
  return b;
}
function graphMarkup(interactive = true) {
  const circles = [
    ["A", 77, 136],
    ["B", 259, 48],
    ["C", 441, 136],
  ]
    .map(([id, x, y]) => {
      const on = interactive && work.vertex === id;
      return (
        "<g " +
        (interactive
          ? 'class="node" tabindex="0" role="button" aria-label="Marcar vértice ' +
            id +
            '" data-node="' +
            id +
            '"'
          : "") +
        '><circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="23" fill="' +
        (on ? "#1E3A5F" : "#FAF9F6") +
        '" stroke="#1E3A5F" stroke-width="2"/><text x="' +
        x +
        '" y="' +
        (y + 7) +
        '" text-anchor="middle" fill="' +
        (on ? "#FAF9F6" : "#161614") +
        '" font-family="IBM Plex Sans, sans-serif" font-size="20" font-weight="600">' +
        id +
        "</text></g>"
      );
    })
    .join("");
  const labels = [
    [158, 76, "2"],
    [359, 76, "1"],
    [260, 132, "5"],
    [262, 207, "4"],
  ]
    .map(
      ([x, y, v]) =>
        '<g><rect x="' +
        (x - 12) +
        '" y="' +
        (y - 13) +
        '" width="24" height="22" rx="4" fill="#FAF9F6" stroke="#DDD8CE"/><text x="' +
        x +
        '" y="' +
        (y + 3) +
        '" fill="#161614" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="16">' +
        v +
        "</text></g>",
    )
    .join("");
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 240" aria-label="Grafo dirigido. A a B cuesta 2, A a C cuesta 5, B a C cuesta 1 y C a A cuesta 4."><defs><marker id="tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 10 5 0 10 2.7 5Z" fill="#57534E"/></marker></defs><g fill="none" stroke="#57534E" stroke-width="2" marker-end="url(#tip)"><path data-edge="AB" d="M99 124 234 60"/><path data-edge="BC" d="M282 59 416 124"/><path data-edge="AC" d="M102 136H413"/><path data-edge="CA" d="M426 156Q263 243 94 155"/></g>' +
    labels +
    circles +
    "</svg>"
  );
}
function drawGraph() {
  if (!diagramMode) {
    const empty = document.createElement("div");
    empty.className = "board-empty";
    const title = document.createElement("strong");
    title.textContent = "Tu espacio de trabajo";
    const description = document.createElement("p");
    description.textContent = "Abre la pizarra para trazar, ordenar tus ideas o resolver en pasos.";
    const open = btn("Abrir pizarra", "primary", () => el("draw").click());
    empty.append(title, description, open);
    el("diagram").replaceChildren(empty);
    graphInfo();
    return;
  }
  // Grafo local fijo, compartido con la imagen de fondo de la pizarra.
  const doc = new DOMParser().parseFromString(graphMarkup(), "image/svg+xml");
  el("diagram").replaceChildren(document.importNode(doc.documentElement, true));
  annotateGraph();
  const pick = (id) => {
    if (readonly) return;
    work.vertex = id;
    const field = work.step === 1 ? "order" : work.step === 2 ? "path" : null;
    if (field) {
      const list = work.values[field] || [];
      if (list.length < 3 && !list.includes(id)) {
        work.values[field] = [...list, id];
        changed();
        renderQuestions();
      }
    }
    save();
    drawGraph();
    el("diagram")
      .querySelector('[data-node="' + id + '"]')
      .focus({ preventScroll: true });
  };
  el("diagram")
    .querySelectorAll(".node")
    .forEach((g) => {
      g.addEventListener("click", () => pick(g.dataset.node));
      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          pick(g.dataset.node);
        }
      });
    });
  graphInfo();
}
function annotateGraph() {
  const svg = el("diagram").querySelector("svg");
  const sequence = work.values[work.step === 1 ? "order" : "path"] || [];
  for (const node of svg.querySelectorAll("[data-node]")) {
    const id = node.dataset.node;
    const distance = (work.values["init" + id] || "").trim();
    const position = sequence.indexOf(id);
    let note = "";
    if (work.step === 0 && distance) {
      note = "d = " + distance.slice(0, 8);
    } else if ((work.step === 1 || work.step === 2) && position >= 0) {
      note = (work.step === 1 ? "Fijado " : "Paso ") + (position + 1);
    }
    if (!note) continue;
    const circle = node.querySelector("circle");
    const label = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "text",
    );
    label.setAttribute("x", circle.getAttribute("cx"));
    label.setAttribute("y", Number(circle.getAttribute("cy")) + 43);
    label.setAttribute("text-anchor", "middle");
    label.setAttribute("class", "graph-annotation");
    label.textContent = note;
    node.append(label);
  }
  if (work.step === 2) {
    sequence.slice(1).forEach((id, i) => {
      const edge = svg.querySelector('[data-edge="' + sequence[i] + id + '"]');
      if (edge) edge.setAttribute("class", "route-edge");
    });
  }
}
function graphInfo() {
  if (!diagramMode) {
    el("graph-info").textContent = el("board").hidden
      ? ""
      : "Pizarra · " + example.title;
    return;
  }
  el("graph-info").textContent = el("board").hidden
    ? work.vertex
      ? "Vértice seleccionado · " + work.vertex
      : "3 vértices · 4 aristas dirigidas"
    : "Excalidraw · trazos de este ejercicio";
}
function progress() {
  const n = visibleSteps.filter(i => work.done[i]).length;
  el("count").textContent = n + " de " + visibleSteps.length + " trabajados";
  el("steps").replaceChildren(
    ...visibleSteps.map((i, position) => {
      const item = exercises[i];
      const b = btn("", work.done[i] ? "complete" : "", () =>
        changeStep(i, true),
      );
      b.innerHTML =
        '<span class="step-index">' +
        (work.done[i] ? "✓" : String(position + 1).padStart(2, "0")) +
        "</span> " +
        item.label;
      if (i === work.step) b.setAttribute("aria-current", "step");
      b.setAttribute("aria-description", work.done[i]
        ? (automaticStep(i) ? "Comprobado" : "Trabajado")
        : "Pendiente");
      return b;
    }),
  );
}
function changed() {
  work.done[work.step] = false;
  el("feedback").textContent = "";
  el("next").hidden = true;
  progress();
  save();
}
function input(group, id, label, placeholder, kind = "text") {
  const l = document.createElement("label");
  l.htmlFor = "field-" + id;
  l.textContent = label;
  const f = document.createElement("input");
  f.id = l.htmlFor;
  f.type = "text";
  f.autocomplete = "off";
  f.placeholder = placeholder;
  if (kind === "number") f.inputMode = "numeric";
  f.value = work.values[id] || "";
  f.addEventListener("input", () => {
    work.values[id] = f.value;
    changed();
    drawGraph();
  });
  l.append(f);
  group.append(l);
}
function sequence(parent, field, label) {
  const box = document.createElement("div");
  box.className = "sequence";
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", label);
  const title = document.createElement("span");
  title.className = "seq-label";
  title.textContent = label;
  box.append(title);
  const value = document.createElement("b");
  const list = work.values[field] || [];
  value.textContent = list.length ? list.join(" → ") : "—";
  box.append(value);
  const controls = document.createElement("div");
  controls.className = "seq-controls";
  for (const id of ["A", "B", "C"]) {
    const b = btn(id, "seq-node", () => {
      work.values[field] = [...(work.values[field] || []), id];
      work.vertex = id;
      changed();
      renderQuestions();
      drawGraph();
    });
    b.disabled = list.includes(id);
    b.setAttribute("aria-label", "Añadir " + id);
    controls.append(b);
  }
  const undo = btn("Deshacer", "text-button", () => {
    work.values[field] = list.slice(0, -1);
    work.vertex = work.values[field].at(-1) || "";
    changed();
    renderQuestions();
    drawGraph();
  });
  undo.disabled = !list.length;
  controls.append(undo);
  box.append(controls);
  parent.append(box);
}
function renderQuestions() {
  el("check").textContent = "Comprobar paso";
  if (!automaticStep(work.step)) {
    const label = document.createElement("label");
    label.textContent = "Tu desarrollo";
    const field = document.createElement("textarea");
    field.id = "part-response";
    field.rows = 4;
    field.maxLength = 10000;
    field.value = work.values["part" + work.step] || "";
    field.readOnly = readonly;
    field.addEventListener("input", () => {
      work.values["part" + work.step] = field.value;
      changed();
    });
    label.append(field);
    el("questions").replaceChildren(label);
    el("check").textContent = "Marcar como trabajado";
    return;
  }
  const q = el("questions");
  q.replaceChildren();
  const fields = document.createElement("div");
  fields.className = "fields";
  if (work.step === 0) {
    for (const n of ["A", "B", "C"])
      input(fields, "init" + n, "d(" + n + ")", "…");
    q.append(fields);
    const s = document.createElement("small");
    s.textContent = "Puedes escribir ∞ o inf para infinito.";
    q.append(s);
  } else if (work.step === 1) {
    sequence(q, "order", "Orden de fijación");
    input(fields, "toC", "d(C) al fijar B", "…", "number");
    input(fields, "toA", "d(A) al fijar C", "…", "number");
    q.append(fields);
  } else {
    sequence(q, "path", "Tu ruta");
    input(fields, "cost", "Costo total", "…", "number");
    q.append(fields);
  }
}
function showResult(correct, text) {
  el("feedback").textContent = text;
  el("feedback").classList.toggle("ok", correct);
  el("next").hidden = !correct || work.step === visibleSteps.at(-1);
}
function changeStep(i, focus = false) {
  work.step = i;
  if (diagramMode) work.lastDijkstraStep = i;
  const s = exercises[i];
  el("step-title").textContent = s.title;
  if (typeof renderMathInto === "function") renderMathInto(el("instruction"), s.instruction);
  else el("instruction").textContent = s.instruction;
  el("question").value = work.questions[i] || "";
  el("question-label").textContent = "Tu pregunta sobre «" + s.label + "»";
  el("hint-text").textContent = example.variants?.length ? "" : s.hint;
  el("hint").hidden = !s.hint;
  el("hint-text").hidden = !work.hints[i];
  el("copy-result").textContent = "";
  resetCopyFeedback();
  showResult(
    work.done[i],
    work.done[i]
      ? automaticStep(i)
        ? "Paso comprobado."
        : "Paso marcado como trabajado."
      : "",
  );
  renderQuestions();
  progress();
  drawGraph();
  save();
  if (readonly) {
    el("questions")
      .querySelectorAll("button,input,textarea")
      .forEach((control) => (control.disabled = true));
    el("check").hidden = true;
    el("question").readOnly = true;
  }
  if (focus) el("step-title").focus({ preventScroll: true });
}
function testAnswer() {
  if (!automaticStep(work.step)) {
    if (
      !(work.values["part" + work.step] || "").trim() &&
      !context.payload[boardKey]?.elements?.length
    ) {
      showResult(
        false,
        "Escribe tu desarrollo o dibújalo antes de marcar este paso.",
      );
      return;
    }
    work.done[work.step] = true;
    progress();
    save();
    showResult(true, "Paso marcado como trabajado.");
    return;
  }
  const v = work.values;
  const infinity = (s) =>
    ["∞", "inf", "infinito", "infinity"].includes(
      (s || "").trim().toLowerCase(),
    );
  const isNum = (s, n) =>
    typeof s === "string" && /^\d+$/.test(s.trim()) && Number(s) === n;
  const correct =
    work.step === 0
      ? infinity(v.initA) && isNum(v.initB, 0) && infinity(v.initC)
      : work.step === 1
        ? (v.order || []).join("") === "BCA" &&
          isNum(v.toC, 1) &&
          isNum(v.toA, 5)
        : (v.path || []).join("") === "BCA" && isNum(v.cost, 5);
  const retry = [
    "Revisa el origen y qué vértices aún no has alcanzado.",
    "Revisa el orden y las dos distancias acumuladas.",
    "Revisa el sentido de las aristas y la suma de sus pesos.",
  ];
  work.done[work.step] = correct;
  progress();
  save();
  showResult(
    correct,
    correct
      ? visibleSteps.every(i => work.done[i])
        ? "Todos los pasos trabajados."
        : "Paso comprobado."
      : retry[work.step],
  );
}
function toggleTutor(open) {
  el("tutor").hidden = !open;
  el("tutor-open").setAttribute("aria-expanded", String(open));
  if (open) el("question").focus();
  else el("tutor-open").focus();
}
function responseSummary(step = work.step) {
  if (!automaticStep(step)) return work.values["part" + step] || "—";
  const v = work.values;
  if (step === 0)
    return ["A", "B", "C"]
      .map((n) => "d(" + n + ")=" + (v["init" + n] || "—"))
      .join(", ");
  if (step === 1)
    return (
      "Orden " +
      (v.order || []).join(" → ") +
      ", d(C)=" +
      (v.toC || "—") +
      ", d(A)=" +
      (v.toA || "—")
    );
  return "Ruta " + (v.path || []).join(" → ") + ", costo " + (v.cost || "—");
}
let copyTimer;
function resetCopyFeedback() {
  clearTimeout(copyTimer);
  el("copy")?.removeAttribute("data-copied");
}
async function copyTutorText(text) {
  const trigger = el("copy");
  try {
    await navigator.clipboard.writeText(text);
    el("copy-result").textContent =
      "Consulta copiada. Puedes pegarla en tu tutor.";
    clearTimeout(copyTimer);
    trigger?.setAttribute("data-copied", "true");
    copyTimer = setTimeout(() => trigger?.removeAttribute("data-copied"), 1700);
  } catch {
    resetCopyFeedback();
    const field = document.createElement("textarea");
    field.value = text;
    field.readOnly = true;
    el("copy-result").replaceChildren("Selecciona y copia la consulta:", field);
    field.select();
  }
}

function initStandardExercise() {
  el("check").onclick = testAnswer;
  el("next").onclick = () =>
    changeStep(Math.min(work.step + 1, exercises.length - 1), true);
  if (example.variants?.length) {
    // Solo la pestaña del enunciado conoce el inciso y la variante seleccionados.
    el("tutor-open").hidden = readonly;
    el("tutor-open").removeAttribute("aria-expanded");
    el("tutor-open").removeAttribute("aria-controls");
    el("tutor-open").textContent = "Ayuda del inciso";
    el("tutor-open").onclick = () => parent.tallerMostrarAyuda(window);
  } else el("tutor-open").onclick = () => toggleTutor(el("tutor").hidden);
  el("tutor-close").onclick = () => toggleTutor(false);
  el("more-help").onclick = () => parent.tallerMostrarAyuda(window);
  el("question").oninput = (e) => {
    work.questions[work.step] = e.target.value;
    el("copy-result").textContent = "";
    resetCopyFeedback();
    save();
  };
  el("hint").onclick = () => {
    work.hints[work.step] = !work.hints[work.step];
    if (work.hints[work.step] && !readonly && exercises[work.step].hint)
      parent.tallerAyuda(window, exercises[work.step].label);
    el("hint-text").hidden = !work.hints[work.step];
    save();
  };
  el("copy").onclick = () => copyTutorText([
    ...example.prompt,
    "Paso: " + exercises[work.step].label,
    "Respuesta actual: " + responseSummary(),
    work.vertex ? "Vértice señalado: " + work.vertex : "",
    work.questions[work.step],
  ]
    .filter(Boolean)
    .join("\n"));
  if (!diagramMode) {
    if (!guided) document.body.classList.add("canvas-only");
    document.querySelector(".graph-head h2").textContent = "Pizarra de trabajo";
    el("explore").closest(".segmented").hidden = true;
  }
  if (example.automaton && !readonly) {
    const jump = btn("Abrir tabla y recorridos", "text-button", () =>
      parent.tallerRecorridos(window),
    );
    document.querySelector(".graph-foot").prepend(jump);
  }
  changeStep(work.step);
  started = true;
}

if (readonly) {
  document.body.classList.add("historical");
  el("saved").textContent = "Intento registrado · solo lectura";
}
initStandardExercise();
document.querySelector("main").hidden = false;
new ResizeObserver(() =>
  parent.tallerAltura(window, document.documentElement.offsetHeight),
).observe(document.body);
