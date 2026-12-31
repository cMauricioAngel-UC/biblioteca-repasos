"use strict";

// Los recorridos se guardan como texto legible junto con las notas del estudiante.
// Así también aparecen en el historial, la comparación y la exportación Markdown.
const traceHeading = "Recorridos del autómata";
const answerLimit = 10000;
let traceRows = [];

function renderAutomaton(topic, prompt) {
  const fields = byId("trace-fields");
  fields.replaceChildren();
  fields.hidden = !topic.automaton;
  traceRows = [];
  if (!topic.automaton) return;

  const { alphabet, transitions, initial, words } = topic.automaton;
  const states = Object.keys(transitions);
  const table = document.createElement("table");
  table.className = "transition-table";
  table.createCaption().textContent = "Tabla de transiciones";
  const head = table.createTHead().insertRow();
  for (const label of ["Estado", ...alphabet]) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = label;
    head.append(cell);
  }
  const body = table.createTBody();
  for (const [state, targets] of Object.entries(transitions)) {
    const row = body.insertRow();
    const label = document.createElement("th");
    label.scope = "row";
    label.textContent = state;
    row.append(label);
    for (const target of targets) row.insertCell().textContent = target;
  }
  prompt.firstElementChild.after(table);
  for (const word of words) {
    const group = document.createElement("fieldset");
    group.className = "trace-row";
    const legend = document.createElement("legend");
    legend.textContent = "Recorrido de " + word;
    const steps = document.createElement("div");
    steps.className = "trace-steps";
    const start = document.createElement("span");
    start.className = "trace-start";
    start.textContent = "Inicio " + initial;
    steps.append(start);
    const controls = [];
    function addChoice(labelText, accessibleName, options) {
      const label = document.createElement("label");
      label.append(labelText);
      const select = document.createElement("select");
      select.setAttribute("aria-label", accessibleName);
      select.add(new Option("—", ""));
      for (const value of options) select.add(new Option(value, value));
      label.append(select);
      steps.append(label);
      controls.push(select);
    }
    Array.from(word).forEach((symbol, i) => addChoice(symbol,
      `Cadena ${word}, paso ${i + 1}, estado tras leer ${symbol}`, states));
    addChoice("Decisión", "Aceptación de " + word, ["Acepta", "Rechaza"]);
    group.append(legend, steps);
    fields.append(group);
    traceRows.push({ word, initial, controls });
  }
}

function traceText() {
  if (!traceRows.some(row => row.controls.some(control => control.value))) return "";
  return [traceHeading, ...traceRows.map(({ word, initial, controls }) => {
    const choices = controls.map(control => control.value || "·");
    const decision = choices.pop();
    return word + ": " + [initial, ...choices].join(" → ") + " | " + decision;
  })].join("\n");
}

function currentAnswer() {
  const trace = traceText();
  return trace ? trace + "\n\n" + draftField.value : draftField.value;
}

function restoreAnswer(saved) {
  draftField.value = saved;
  if (traceRows.length && saved.startsWith(traceHeading + "\n")) {
    const split = saved.indexOf("\n\n");
    const lines = saved.slice(0, split).split("\n").slice(1);
    const choices = traceRows.map(({ word, initial, controls }, i) => {
      const prefix = word + ": " + initial + " → ";
      if (!lines[i]?.startsWith(prefix)) return null;
      const values = lines[i].slice(prefix.length).split(/ → | \| /);
      if (values.length !== controls.length) return null;
      return values.every((v, k) => v === "·" || [...controls[k].options].some(o => o.value === v)) ? values : null;
    });
    if (split >= 0 && lines.length === traceRows.length && choices.every(Boolean)) {
      for (const [i, row] of traceRows.entries()) {
        row.controls.forEach((control, k) => {
          const v = choices[i][k];
          control.value = v === "·" ? "" : v;
        });
      }
      draftField.value = saved.slice(split + 2);
    }
  }
  setTraceAllowance();
}

function setTraceAllowance() {
  const trace = traceText();
  draftField.maxLength = answerLimit - (trace ? trace.length + 2 : 0);
  for (const row of traceRows) {
    for (const control of row.controls) control.dataset.savedValue = control.value;
  }
}

function changeTrace(event) {
  if (currentAnswer().length > answerLimit) {
    event.target.value = event.target.dataset.savedValue;
    setFeedback("El recorrido y las notas admiten 10 000 caracteres en total. Acorta las notas para añadir este paso.", true);
    return;
  }
  setTraceAllowance();
  handleDraft();
}
