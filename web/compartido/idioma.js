"use strict";
// El texto original es la clave. Solo se enlazan nodos de controles propios.
window.idiomaUI = (() => {
  const pares = {
    "Mis cursos": "My courses",
    "Estudiar tema": "Study topic",
    "Abrir práctica": "Open practice",
    "Ver lámina": "View sheet",
    "[ Objetivo ]": "[ Goal ]",
    "[ Prerrequisitos ]": "[ Prerequisites ]",
    "Menú": "Menu",
    "Temas": "Topics",
    "Práctica": "Practice",
    "Libros": "Books",
    "Tandas": "Sets",
    "Progreso": "Progress",
    "Navegación principal": "Main navigation",
    "Ir al contenido": "Skip to content",
    "Cargando la biblioteca…": "Loading library…",
    "Cargando la hoja de consulta…": "Loading reference sheet…",
    "No se pudo abrir la biblioteca.": "Unable to open the library.",
    "No se pudo cargar el repaso.": "Unable to load the review.",
    "Reintentar": "Retry",
    "Volver a cargar": "Reload",
    "Retomar": "Resume",
    "Buscar curso o tema": "Find a course or topic",
    "Ver lista": "Show list",
    "Ocultar lista": "Hide list",
    "Arrastra para girar": "Drag to rotate",
    "Retomar en este curso": "Resume this course",
    "Ir a Semana {n}": "Go to week {n}",
    "{n} temas": "{n} topics",
    "{n} tema": "{n} topic",
    "{n} / {total} resueltos": "{n} / {total} solved",
    "{n} de {total} resueltos": "{n} of {total} solved",
    "Vistas del curso": "Course views",
    "Por unidad": "By unit",
    "Matriz": "Grid",
    "semanal": "by week",
    "Matriz semanal": "Grid by week",
    "Índice de recursos": "Index of resources",
    "Índice de": "Index of",
    "recursos": "resources",
    "Rutas de estudio": "Paths for study",
    "Rutas": "Paths",
    "de estudio": "for study",
    "Mapa visual": "Visual map",
    "Mapa del curso": "Course map",
    "Índice": "Index",
    "Índice de temas": "Index of topics",
    "Hojas de consulta": "Reference sheets",
    "Laboratorios": "Labs",
    "Desplegar todo": "Expand all",
    "Plegar todo": "Collapse all",
    "Herramientas": "Tools",
    "Filtrar temas del curso": "Filter course topics",
    "Todos": "All",
    "Pendientes": "Pending",
    "Pendiente": "Pending",
    "Por reforzar": "Needs review",
    "Resuelto": "Solved",
    "Ver todos los temas": "View all topics",
    "Semana {n}": "Week {n}",
    "Unidad {n}": "Unit {n}",
    "Hoja A4": "A4 sheet",
    "Gráfica viva": "Interactive graph",
    "Estudio del tema": "Study topic",
    "Teoría": "Theory",
    "Láminas": "Sheets",
    "Intentos": "Attempts",
    "Pendiente · {n} intentos": "Pending · {n} attempts",
    "Ir a práctica": "Go to practice",
    "Abrir pizarra": "Open board",
    "Acercar detalle": "Zoom in",
    "Plano matemático": "Math view",
    "Lectura lineal": "Linear view",
    "Imprimir": "Print",
    "Laboratorios del tema": "Topic labs",
    "Simulacro cronometrado": "Timed mock exam",
    "Errores frecuentes": "Common errors",
    "Referencias del tema": "Topic references",
    "Temas vecinos del curso": "Adjacent course topics",
    "← Tema anterior": "← Previous topic",
    "Siguiente tema →": "Next topic →",
    "Imprimir / Guardar PDF A4": "Print / Save A4 PDF",
    "Solo lectura.": "Read only.",
    "Acciones de la biblioteca": "Library actions",
    "Explorar lienzo": "Explore canvas",
    "Zonas": "Areas",
    "Expandir": "Expand",
    "Anotar copia": "Annotate a copy",
    "Cerrar": "Close",
    "Volver": "Back",
    "Abrir": "Open",
    "Practicar ejercicio": "Practise exercise",
    "Ruta del ejercicio": "Exercise path",
    "{n} puntos de práctica": "{n} practice points",
    "Opciones": "Options",
    "Volver a los temas": "Back to topics",
    "Ampliar taller": "Expand workspace",
    "Concentración": "Focus",
    "Copiar enlace del bloque": "Copy link to exercise",
    "Copiado": "Copied",
    "Nuevo intento en blanco": "New blank attempt",
    "Enunciado, ayuda y registro": "Question, help and submission",
    "Enunciado del bloque": "Exercise prompt",
    "Variantes del ejercicio": "Exercise variants",
    "Subir paso {n}": "Move step {n} up",
    "Bajar paso {n}": "Move step {n} down",
    "Paso {n} movido a la posición {p} de {total}.": "Step {n} moved to position {p} of {total}.",
    "Comprobar": "Check",
    "Reiniciar": "Reset",
    "Pista": "Hint",
    "Ayuda progresiva": "Step-by-step help",
    "Pista breve": "Short hint",
    "Nivel {n}": "Level {n}",
    "Ver regla": "Show rule",
    "Ver pista": "Show hint",
    "Siguiente paso": "Next step",
    "Consultar lámina": "View sheet",
    "Solución razonada": "Worked solution",
    "Ver solución ahora": "Show solution now",
    "Volver al ejercicio": "Return to exercise",
    "Registro del intento": "Record attempt",
    "Tu respuesta": "Your answer",
    "Escribe los pasos o registra el intento de tu cuaderno.": "Write the steps or record your work on paper.",
    "Puedes dejar la respuesta vacía si trabajaste en papel.": "You can leave the answer blank if you worked on paper.",
    "Lugar de resolución": "Where did you work?",
    "En la biblioteca": "In the library",
    "En mi cuaderno": "In my notebook",
    "Página (opcional)": "Page (optional)",
    "Usé ayuda externa": "I used external help",
    "¿Cómo te fue?": "How did it go?",
    "Elige una autoevaluación": "Choose a self-assessment",
    "Registrar intento": "Save attempt",
    "Guardando…": "Saving…",
    "Borrador guardado": "Draft saved",
    "Pendiente de guardar": "Not saved yet",
    "El intento sigue pendiente. Pulsa «Registrar intento» para reintentar.": "Attempt pending. Press “Save attempt” to retry.",
    "Con ayuda previa · volverá a repaso en 2 días.": "With prior help · review again in 2 days.",
    "Sin ayuda previa.": "Without prior help.",
    "Volverá a repaso en 1 día.": "Review again in 1 day.",
    "Completaste los pendientes.": "You finished the remaining exercises.",
    "Mesa de trabajo": "Workspace",
    "Modo de trabajo": "Work mode",
    "Pizarra": "Board",
    "Borrador": "Draft",
    "Ampliar pizarra": "Expand board",
    "Curso": "Course",
    "Resumen del curso": "Course summary",
    "Practicados": "Practised",
    "Resueltos": "Solved",
    "Primer bloque sugerido": "Suggested first exercise",
    "Retomar bloque": "Resume exercise",
    "Errores activos": "Active errors",
    "Causa": "Cause",
    "Todas": "All",
    "Estado del error": "Error status",
    "Activos": "Active",
    "Archivados": "Archived",
    "Al marcar Por reforzar, anota la causa o el paso que quieras repasar.": "When selecting Needs review, note the cause or step to review.",
    "Archivo de productos": "Saved work",
    "Aquí aparecerán los temas resueltos, borradores y pizarras que guardes.": "Saved solutions, drafts and boards will appear here.",
    "Hojas A4 del catálogo": "A4 sheets in the catalogue",
    "Abrir A4": "Open A4",
    "Último intento": "Last attempt",
    "Tu primer intento aparecerá aquí cuando lo registres.": "Your first attempt will appear here after you save it.",
    "Exportar para revisión": "Export for review",
    "Descargar respaldo SQLite": "Download SQLite backup",
    "No se guardó el cambio. Vuelve a intentarlo.": "Change could not be saved. Try again.",
    "Borrar demo": "Clear demo",
    "¿Borrar el progreso de esta demo?": "Clear progress for this demo?",
    "El navegador impidió borrar los datos guardados.": "This browser blocked removal of saved data.",
    "Progreso temporal. No se puede guardar en este navegador.": "Temporary progress. This browser cannot save it.",
    "Demo · Progreso solo en este navegador. Ejecuta python3 servidor.py en el clon para editar mapas y crear respaldos.": "Demo · Progress stays in this browser. Run python3 servidor.py in your clone to edit maps and create backups.",
    "Repasar ahora": "Review now",
    "Practicar pendientes": "Practise pending exercises",
    "Practicar este bloque": "Practise this exercise",
    "Guardaste «{titulo}» como «{estado}».": "Saved “{titulo}” as “{estado}”.",
    "Sin ayuda previa · comprobación diferida pendiente (1/2): repite otro día sin ayuda para archivar el error activo.": "Unassisted · follow-up due (1/2). Repeat without help on another day to archive the error.",
    "Sin ayuda previa · comprobación diferida pendiente (1/2): repite otro día y en otra variante sin ayuda para archivar el error activo.": "Unassisted · follow-up due (1/2). Try another variant without help on another day to archive the error.",
    "Crear tarjeta": "Create card",
    "Crear tarjeta de repaso": "Create review card",
    "Editar tarjeta de repaso": "Edit review card",
    "Tarjetas contextuales": "Contextual cards",
    "Tarjetas guardadas": "Saved cards",
    "Pregunta (anverso)": "Question (front)",
    "Respuesta (reverso)": "Answer (back)",
    "Vista previa de la tarjeta": "Card preview",
    "Vista previa · Pregunta": "Preview · Question",
    "Vista previa · Respuesta": "Preview · Answer",
    "Cancelar": "Cancel",
    "Guardar tarjeta": "Save card",
    "Guardar cambios": "Save changes",
    "Guardando tarjeta…": "Saving card…",
    "Tarjeta guardada para repaso.": "Card saved for review.",
    "Tarjeta actualizada.": "Card updated.",
    "Tarjeta eliminada.": "Card deleted.",
    "Ir al repaso de tarjetas": "Go to card review",
    "Seguir estudiando": "Keep studying",
    "Creada con ayuda: se repasa como tarjeta nueva y no cuenta como dominio autónomo.": "Created with help: reviewed as a new card and does not count as autonomous mastery.",
    "Creada con ayuda": "Created with help",
    "Completa la pregunta y la respuesta antes de guardar.": "Complete both question and answer before saving.",
    "No se pudo guardar la tarjeta.": "Could not save the card.",
    "No se pudo guardar el repaso.": "Could not save the review.",
    "No se pudo eliminar la tarjeta.": "Could not delete the card.",
    "No se pudieron cargar las tarjetas.": "Could not load cards.",
    "¿Eliminar esta tarjeta de repaso?": "Delete this review card?",
    "Mostrar respuesta": "Show answer",
    "Pulsa Espacio o Enter en esta tarjeta para revelar.": "Press Space or Enter on this card to reveal.",
    "Cómo la recordaste": "How you recalled it",
    "Valorar recuerdo": "Rate recall",
    "Respuesta autónoma": "Autonomous answer",
    "Respuesta con pista": "Answered with hint",
    "Consulta de teoría": "Theory consulted",
    "Solución revelada": "Solution revealed",
    "Error conceptual": "Conceptual error",
    "Error de procedimiento": "Procedural error",
    "Ejercicio omitido": "Skipped exercise",
    "Otra vez": "Again",
    "Difícil": "Hard",
    "Bien": "Good",
    "Fácil": "Easy",
    "Ver explicación": "View explanation",
    "Abrir ejercicio": "Open exercise",
    "Practicar otra variante": "Practise another variant",
    "Editar": "Edit",
    "Eliminar": "Delete",
    "Inciso": "Part",
    "Error registrado": "Logged error",
    "pendiente hoy": "due today",
    "pendientes hoy": "due today",
    "guardada": "saved",
    "guardadas": "saved",
    "Pendiente hoy": "Due today",
    "Venció hace {n} días": "Overdue by {n} days",
    "En {n} días": "In {n} days",
    "Dominio autónomo: {n}": "Autonomous mastery: {n}",
    "Sin dominio autónomo aún": "No autonomous mastery yet",
    "Próximo repaso en {n} días.": "Next review in {n} days.",
    "Registrado sin sumar dominio autónomo. Vuelve en {n} día(s).": "Logged without adding autonomous mastery. Returns in {n} day(s).",
    "Exportar tarjetas": "Export cards",
    "Copiar para Quizlet": "Copy for Quizlet",
    "Formato de exportación": "Export format",
    "Archivo exportado en formato {f}.": "Exported file in {f} format.",
    "Tarjetas copiadas en formato Quizlet.": "Cards copied in Quizlet format.",
    "No se pudo exportar.": "Export failed.",
    "No se pudo copiar. Usa Exportar tarjetas.": "Could not copy. Use Export cards.",
    "Aún no has creado tarjetas. Abre una explicación, una ayuda o un error y pulsa «Crear tarjeta de repaso».": "You have not created any cards yet. Open an explanation, hint, or logged error and select “Create review card”.",
    "No tienes tarjetas pendientes para hoy. Puedes editar, volver al contexto o exportar tus tarjetas guardadas.": "No cards due today. You can edit, return to context, or export your saved cards.",
    "Aviso: el texto empieza con un carácter de fórmula (=, +, -, @). Usa delimitadores matemáticos ($...$) para exportar sin bloqueos.": "Warning: text starts with a spreadsheet formula character (=, +, -, @). Wrap math in $...$ to export safely.",
  };
  const es = Object.fromEntries(Object.keys(pares).map(clave => [clave, clave]));
  const diccionarios = {es, en: pares};
  const clave = prefijoDemo + "biblioteca-idioma";
  let idioma = "es";
  try { if (localStorage.getItem(clave) === "en") idioma = "en"; } catch {}
  document.documentElement.lang = idioma;
  // El editor embebido intenta asignar a toda la página el idioma del lienzo.
  new MutationObserver(() => {
    if (document.documentElement.lang !== idioma) document.documentElement.lang = idioma;
  }).observe(document.documentElement, {attributeFilter:["lang"]});
  const region = () => idioma === "en" ? "en-US" : "es-PE";
  const numero = n => new Intl.NumberFormat(region()).format(n);
  const texto = (clave, valores = {}) => (diccionarios[idioma][clave] ?? clave)
    .replace(/\{(\w+)\}/g, (original, k) => valores[k] ?? original);
  const plantillas = Object.keys(es).filter(k => k.includes("{n}")).map(clave => {
    const patron = clave.replaceAll(".", "\\.").replace(/\{(\w+)\}/g, "(?<$1>\\d+)");
    return [clave, new RegExp("^" + patron + "$")];
  });
  function traducir(s) {
    const original = s.trim();
    if (Object.hasOwn(es, original)) return s.replace(original, () => texto(original));
    for (const [plantilla, patron] of plantillas) {
      const grupos = patron.exec(original)?.groups;
      if (grupos) return texto(plantilla, Object.fromEntries(
        Object.entries(grupos).map(([k, v]) => [k, numero(Number(v))])));
    }
    return s;
  }

  const controles = [
    ".skip", "#menu", "#nav", "#nav a", "#loading", "#loading button", "#load-status",
    "#load-status button", "#aviso-demo span", "#aviso-demo button", ".stage.home #titulo", ".stage.catalog #titulo", ".mapa-titulo",
    "#study", "#open-practice", "#sheet", ".info .label", "#back", "#quick-open", "#show-list", "#resume .label", "#gesture", "#count",
    "#course-progress", "#course-resume", "#current-week", "#course-views", "#course-views a",
    "#course-views span", "#course-links > *", "#study-paths span", "#quick-filter",
    "#quick-filter button", "#all", ".unit-code", "#course-panel .progress", ".week h3",
    ".topic-badge", ".row .status", "[role=tablist]", "[role=tab]", ".historial",
    ".accion", "a.pizarra", ".pliego-btn", ".pliego-barra-info", ".pliego-barra-btn",
    ".laboratorios", ".laboratorios a", ".referencias-tema", ".referencias-tema h2",
    ".pliego-cierre-nav", ".pliego-cierre-nav span", "#imprimir", ".sesion-estado",
    ".sesion-capsula", ".sesion-control:not([data-frame])", ".sesion-control span",
    ".sesion-marcos summary", ".practice-crumb", ".practice-crumb a:first-child",
    "#topic-points", "#ejercicio summary", "#expand-work", "#focus-toggle", ".copy-idle",
    ".copy-done", "#fresh-attempt", "#work-record", "#panel-enunciado", "#variant-tabs",
    "#parsons button", "#parsons [role=status]", ".rail-heading", ".help-level",
    "#recall-help button", "#practice-resource", "#reveal-solution", "#return-to-practice",
    ".answer-label", "#draft", "#draft-help", "#attempt-form label", "#attempt-medium option",
    "#self-assess option", "#register-attempt", "#save-message", "#retry-save", "#attempt-message",
    "#canvas-pane", "#canvas-mode-bar", "[data-work-mode]", "#toggle-desk-rail",
    "#progreso label", "#progreso h1", "#progreso h2", "#progreso dt", ".study-totals",
    "#practice-pending", "#error-filter option:first-child", "#error-state", "#error-state button",
    "#error-feedback", "#error-list > li:only-child", "#archive-empty", "#progreso summary",
    "#progreso .tool-link", "#last-attempt", "#export-review", "#backup",
    "#study-create-card", "#help-create-card", "#attempt-create-card", "#options-create-card",
    "#card-dialog-title", "#card-dialog-close", "#card-dialog-help-notice", "#card-dialog-form label",
    "#card-dialog-save", "#card-dialog-review-link", "#card-dialog-done button", ".card-preview-label",
    "#cards-title", "#card-reveal-btn", ".card-key-hint", ".card-evidence-label",
    "#card-evidence-select option", ".card-rating-btn", ".card-context-links a",
    "#card-export-btn", "#card-copy-quizlet", ".card-list-details > summary",
    ".card-list-actions a", ".card-list-actions button", ".card-stage-badge"
  ].join(",");
  // Recordar el original permite volver al español sin invertir traducciones ambiguas.
  const originales = new WeakMap();
  function aplicar(nodo, valor) {
    const previo = originales.get(nodo);
    const fuente = previo?.salida === valor ? previo.fuente : valor;
    const salida = traducir(fuente);
    originales.set(nodo, {fuente, salida});
    if (salida !== valor) {
      if (nodo.nodeType === Node.TEXT_NODE) nodo.data = salida;
      else nodo.value = salida;
    }
  }
  function localizar(el) {
    if (!el?.matches?.(controles)) return;
    for (const nodo of el.childNodes) {
      if (nodo.nodeType === Node.TEXT_NODE && nodo.data.trim()) aplicar(nodo, nodo.data);
    }
    for (const attr of ["aria-label", "title", "placeholder"]) {
      const nodo = el.getAttributeNode(attr);
      if (nodo) aplicar(nodo, nodo.value);
    }
  }
  function recorrido(raiz) {
    localizar(raiz);
    raiz.querySelectorAll?.(controles).forEach(localizar);
  }
  const observador = new MutationObserver(cambios => {
    for (const cambio of cambios) {
      const el = cambio.target.parentElement;
      if (el?.closest(".katex, .excalidraw, svg, .prose")) continue;
      localizar(cambio.type === "characterData" ? el : cambio.target);
      for (const nuevo of cambio.addedNodes) if (nuevo.nodeType === 1) recorrido(nuevo);
    }
  });
  function observar() {
    observador.observe(document.body, {subtree:true, childList:true, characterData:true,
      attributeFilter:["aria-label","title","placeholder"]});
  }
  document.addEventListener("DOMContentLoaded", () => {
    if (idioma === "en") { recorrido(document.body); observar(); }
  });
  function selector() {
    const boton = document.createElement("button");
    boton.type = "button";
    boton.id = "idioma";
    function rotulo() {
      boton.lang = idioma === "es" ? "en" : "es";
      boton.textContent = boton.lang.toUpperCase();
      boton.setAttribute("aria-label", idioma === "es" ? "EN · English" : "ES · Español");
    }
    rotulo();
    boton.onclick = () => {
      observador.disconnect();
      idioma = boton.lang;
      document.documentElement.lang = idioma;
      try { localStorage.setItem(clave, idioma); } catch {}
      rotulo();
      recorrido(document.body);
      window.dispatchEvent(new Event("idioma"));
      if (idioma === "en") observar();
    };
    return boton;
  }
  return {diccionarios, region, numero, texto, selector};
})();
