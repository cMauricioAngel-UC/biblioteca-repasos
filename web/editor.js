"use strict";

function setupEditor() {
  const modal = byId("editor");
  const form = byId("editor-form");
  const preview = byId("editor-preview");
  const submit = byId("editor-submit");
  const course = byId("editor-course");
  let entry;
  let saving = false;
  let saved = false;

  function showPreview(visible) {
    preview.hidden = !visible;
    byId("editor-fields").hidden = visible;
    byId("editor-edit").hidden = !visible;
    byId("editor-heading").textContent = visible ? "Vista previa del ejercicio" : "Añadir ejercicio";
    submit.textContent = visible ? "Guardar y practicar" : "Vista previa";
    byId("editor-message").textContent = "";
  }
  byId("new-topic").addEventListener("click", () => {
    if (!entry || saved) {
      form.reset();
      course.replaceChildren(...collections.map(item => new Option(item.course || item.title, item.id)));
      course.value = collection.id;
      entry = { id: crypto.randomUUID() };
      saved = false;
      showPreview(false);
    }
    modal.showModal();
    (preview.hidden ? byId("editor-title") : submit).focus();
  });
  byId("editor-close").addEventListener("click", () => { if (!saving) modal.close(); });
  modal.addEventListener("cancel", event => { if (saving) event.preventDefault(); });
  byId("editor-edit").addEventListener("click", () => {
    showPreview(false);
    byId("editor-title").focus();
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (saving) return;
    if (preview.hidden) {
      entry.collectionId = course.value;
      for (const key of ["title", "prompt", "hint", "solution"]) {
        entry[key] = byId("editor-" + key).value.trim();
      }
      if (!entry.title || !entry.prompt) {
        byId("editor-message").textContent = "Escribe un título y un enunciado.";
        byId(entry.title ? "editor-prompt" : "editor-title").focus();
        return;
      }
      const title = document.createElement("h3");
      title.textContent = entry.title;
      const context = document.createElement("p");
      context.className = "measure";
      context.textContent = course.selectedOptions[0].textContent;
      preview.replaceChildren(title, context);
      for (const [name, value] of [["Enunciado", entry.prompt], ["Pista", entry.hint], ["Solución", entry.solution]]) {
        if (!value) continue;
        const label = document.createElement("h4");
        const text = document.createElement("p");
        label.textContent = name;
        text.textContent = value;
        preview.append(label, text);
      }
      showPreview(true);
      byId("editor-edit").focus();
      return;
    }
    saving = true;
    for (const id of ["editor-submit", "editor-edit", "editor-close"]) byId(id).disabled = true;
    try {
      const response = await request("/api/ejercicios", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(entry),
      });
      const target = collections.find(item => item.id === response.collectionId);
      if (!target.topics.some(topic => topic.id === response.topic.id)) target.topics.push(response.topic);
      saved = true;
      modal.close();
      selectCollection(target);
      selectTopic(response.topic, true);
    } catch {
      byId("editor-message").textContent = "No se pudo guardar. Conservamos el ejercicio aquí para que puedas reintentar.";
    } finally {
      saving = false;
      for (const id of ["editor-submit", "editor-edit", "editor-close"]) byId(id).disabled = false;
    }
  });
}
