"use strict";
// Una caída del servidor local debe seguir siendo visible y recuperable.
const baseDemo = document.documentElement.dataset.demo;
let datosDemo;
async function solicitarDatos(url, opciones = {}) {
  if (!baseDemo) return fetch(url, opciones);
  const ruta = new URL(url, location.origin).pathname;
  if (ruta === "/api/contenido") {
    datosDemo ??= fetch(baseDemo + "contenido/repasos.json").then(async respuesta => {
      if (!respuesta.ok) throw new Error("Catálogo no disponible");
      return respuesta.json();
    });
    return Response.json(await datosDemo);
  }
  if (ruta === "/api/progreso") {
    return progresoDemo(opciones);
  }
  if (ruta === "/api/tarjetas") {
    return tarjetasDemo(url, opciones);
  }
  if (ruta === "/api/tarjetas/exportar") {
    return exportarTarjetasDemo(url);
  }
  if (ruta === "/api/archivo") return Response.json({boards: []});
  return new Response(null, {status: 404});
}

const prefijoDemo = baseDemo ? "biblioteca-repasos:demo:v1:" + baseDemo + ":" : "";
const claveDemo = prefijoDemo + "progreso";
const claveTarjetasDemo = prefijoDemo + "tarjetas";
let memoriaDemo = {topics: {}, lastByCollection: {}, lastTopic: null};
let memoriaTarjetasDemo = [];
let temporalDemo = false;
function avisoDemo() {
  const aviso = document.querySelector("#aviso-demo span");
  if (aviso) aviso.textContent = temporalDemo
    ? "Progreso temporal. No se puede guardar en este navegador."
    : "Demo · Progreso solo en este navegador. Ejecuta python3 servidor.py en el clon para editar mapas y crear respaldos.";
}
function leerDemo() {
  if (temporalDemo) return;
  try {
    const guardado = localStorage.getItem(claveDemo);
    if (!guardado) return;
    const datos = JSON.parse(guardado);
    if (!datos.lastByCollection || !datos.topics ||
        !Object.values(datos.topics).every(t => Array.isArray(t.attempts) && Array.isArray(t.helps))) {
      throw new Error("Formato de progreso incompatible");
    }
    memoriaDemo = datos;
  } catch {
    temporalDemo = true;
    avisoDemo();
  }
}
if (baseDemo) document.addEventListener("DOMContentLoaded", () => {
  const panel = document.createElement("aside");
  panel.id = "aviso-demo";
  const aviso = document.createElement("span");
  aviso.setAttribute("role", "status");
  const borrar = document.createElement("button");
  borrar.textContent = "Borrar demo";
  borrar.onclick = () => {
    if (!confirm(idiomaUI.texto("¿Borrar el progreso de esta demo?"))) return;
    try {
      for (const clave of Object.keys(localStorage)) {
        if (clave.startsWith(prefijoDemo)) localStorage.removeItem(clave);
      }
    } catch {
      aviso.textContent = "El navegador impidió borrar los datos guardados.";
      return;
    }
    location.replace(baseDemo);
  };
  panel.append(aviso, borrar);
  document.body.prepend(panel);
  leerDemo();
  avisoDemo();
});

async function progresoDemo(opciones) {
  if (opciones.method !== "POST") {
    leerDemo();
    return Response.json(memoriaDemo);
  }
  const {event, topicId, ...campos} = JSON.parse(opciones.body);
  const curso = (await datosDemo)?.collections.find(c => c.topics.some(t => t.id === topicId));
  if (!curso) return new Response(null, {status: 400});
  leerDemo();
  const p = memoriaDemo;
  const t = p.topics[topicId] ??= {draft: "", attempts: [], helps: [], checkpoints: {}};
  const at = new Date().toISOString();
  const previo = id => t.attempts.find(a => a.id === id);
  switch (event) {
    case "open":
      p.lastByCollection[curso.id] = p.lastTopic = topicId;
      break;
    case "draft": t.draft = campos.draft; break;
    case "checkpoint": t.checkpoints[campos.checkpointId] = campos.value; break;
    case "help": {
      const a = previo(campos.reviewId);
      (a?.helpEvents ?? t.helps).push({...campos, at, phase: a ? "after" : "before"});
      if (a) a.reviewedAt = at;
      break;
    }
    case "attempt":
      if (!campos.attemptId) return new Response(null, {status: 400});
      if (t.attempts.some(a => a.attemptId === campos.attemptId)) break;
      t.attempts.push({...campos, id: t.attempts.length + 1, at, answer: campos.draft,
        helpTracked: true, helpEvents: t.helps.splice(0)});
      t.draft = campos.draft;
      break;
    case "fresh": t.draft = ""; t.helps = []; break;
    case "error_status":
      if (previo(campos.attemptId)) previo(campos.attemptId).errorStatus = campos.status;
      break;
    default: return new Response(null, {status: 400});
  }
  if (!temporalDemo) {
    try { localStorage.setItem(claveDemo, JSON.stringify(p)); }
    catch { temporalDemo = true; avisoDemo(); }
  }
  return Response.json(p);
}

let zonaEstudio = "UTC";
function configurarZona(nombre) {
  try {
    zonaEstudio = new Intl.DateTimeFormat("en", {timeZone: nombre || "UTC"}).resolvedOptions().timeZone;
  } catch {
    zonaEstudio = "UTC";
  }
}

function diaEstudioDemo(fecha = new Date()) {
  return fecha.toLocaleDateString("sv-SE", { timeZone: zonaEstudio });
}

function sumarDiasIso(isoDia, dias) {
  const [y, m, d] = isoDia.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + dias));
  return dt.toISOString().slice(0, 10);
}

function leerTarjetasDemo() {
  if (temporalDemo) return;
  try {
    const guardado = localStorage.getItem(claveTarjetasDemo);
    if (!guardado) { memoriaTarjetasDemo = []; return; }
    const datos = JSON.parse(guardado);
    if (!Array.isArray(datos)) throw new Error("Formato de tarjetas incompatible");
    memoriaTarjetasDemo = datos;
  } catch {
    temporalDemo = true;
    avisoDemo();
  }
}

function guardarTarjetasDemo() {
  if (temporalDemo) return;
  try {
    localStorage.setItem(claveTarjetasDemo, JSON.stringify(memoriaTarjetasDemo));
  } catch {
    temporalDemo = true;
    avisoDemo();
  }
}

function enriquecerTarjetasDemo(cards, todayIso) {
  const todayMs = Date.parse(todayIso + "T00:00:00Z");
  return cards
    .filter(c => !c.archived)
    .map(c => {
      const dueMs = Date.parse(c.dueDay + "T00:00:00Z");
      const overdueDays = Math.max(0, Math.round((todayMs - dueMs) / 86400000));
      const reviews = Array.isArray(c.reviews) ? c.reviews : [];
      return {
        ...c,
        due: c.dueDay <= todayIso,
        overdueDays,
        reviewCount: reviews.length,
        masteryReviews: reviews.filter(r => r.countsAsMastery).length,
      };
    })
    .sort((a, b) => a.dueDay.localeCompare(b.dueDay) || a.createdAt.localeCompare(b.createdAt));
}

function programarTarjetaDemo(todayIso, streak, lapses, rating, evidence) {
  let countsAsMastery = false;
  let nextStreak = 0;
  let intervalDays = 1;
  let nextLapses = lapses;
  if (evidence !== "autonomous" || rating === "again") {
    intervalDays = (rating === "again" || ["conceptual_error", "procedural_error", "omitted"].includes(evidence)) ? 1 : 2;
    if (rating === "again") nextLapses += 1;
  } else if (rating === "hard") {
    nextStreak = streak;
    intervalDays = 2;
  } else if (rating === "good") {
    countsAsMastery = true;
    nextStreak = Math.min(3, streak + 1);
    intervalDays = [2, 4, 10, 21][nextStreak];
  } else if (rating === "easy") {
    countsAsMastery = true;
    nextStreak = Math.min(3, streak + 1);
    intervalDays = [4, 7, 16, 35][nextStreak];
  } else {
    throw new Error("Valoración inválida.");
  }
  return { intervalDays, dueDay: sumarDiasIso(todayIso, intervalDays), nextStreak, nextLapses, countsAsMastery };
}

function formatearExportTarjetasDemo(pairs, formato) {
  const sepMap = { csv: ",", tsv: "\t", anki: "\t", quizlet: "\t" };
  if (!(formato in sepMap)) throw new Error("Formato de exportación inválido.");
  const vistos = new Set();
  const preguntas = new Map();
  pairs.forEach(([front, back], idx) => {
    const n = idx + 1;
    for (const campo of [front, back]) {
      if (typeof campo !== "string" || !campo.trim()) throw new Error(`Fila ${n}: campo vacío`);
      if (/^\s*[=+\-@]/.test(campo) || /^[\t\r\n]/.test(campo)) {
        throw new Error(`Fila ${n}: posible fórmula de hoja de cálculo. Usa delimitadores de matemáticas.`);
      }
      if (formato === "quizlet" && /[\t\r\n]/.test(campo)) {
        throw new Error(`Fila ${n}: tabulación o salto incompatible con Quizlet`);
      }
    }
    const clavePar = JSON.stringify([front, back]);
    if (vistos.has(clavePar)) throw new Error(`Fila ${n}: tarjeta duplicada`);
    if (formato === "anki") {
      if (front.trimStart().startsWith("#")) throw new Error(`Fila ${n}: posible directiva de Anki`);
      const norm = front.replace(/\r\n|\n|\r/g, " ").normalize("NFC");
      if (preguntas.has(norm)) throw new Error(`Fila ${n}: pregunta de Anki repetida en la fila ${preguntas.get(norm)}`);
      preguntas.set(norm, n);
    }
    vistos.add(clavePar);
  });
  if (!vistos.size) throw new Error("Sin tarjetas");
  const sep = sepMap[formato];
  const quote = v => '"' + v.replace(/"/g, '""') + '"';
  const rows = pairs.map(([f, b]) => formato === "quizlet" ? `${f}\t${b}` : `${quote(f)}${sep}${quote(b)}`);
  const header = formato === "anki" ? "#separator:tab\n#html:false\n" : "";
  return header + rows.join("\r\n") + "\r\n";
}

async function tarjetasDemo(url, opciones = {}) {
  const todayIso = diaEstudioDemo();
  leerTarjetasDemo();
  const params = new URL(url, location.origin).searchParams;
  if (opciones.method !== "POST") {
    const courseFilter = params.get("curso") || "";
    const topicFilter = params.get("tema") || "";
    let cards = enriquecerTarjetasDemo(memoriaTarjetasDemo, todayIso);
    if (courseFilter) cards = cards.filter(c => c.courseId === courseFilter);
    if (topicFilter) cards = cards.filter(c => c.topicId === topicFilter);
    return Response.json({ timeZone: zonaEstudio, today: todayIso, cards });
  }
  const event = JSON.parse(opciones.body || "{}");
  const now = new Date().toISOString();
  const catalogo = await datosDemo;
  if (event.action === "create") {
    const front = String(event.front || "").trim();
    const back = String(event.back || "").trim();
    if (!front || !back) return Response.json({ error: "Completa la pregunta y la respuesta." }, { status: 400 });
    const curso = catalogo?.collections?.find(c => (c.topics || []).some(t => t.id === event.topicId));
    if (!curso) return Response.json({ error: "El tema no figura en el catálogo." }, { status: 400 });
    const id = event.id || crypto.randomUUID();
    const existing = memoriaTarjetasDemo.find(c => c.id === id);
    if (existing) {
      return Response.json({ card: enriquecerTarjetasDemo([existing], todayIso)[0], timeZone: zonaEstudio, today: todayIso });
    }
    const card = {
      id,
      courseId: curso.id,
      topicId: event.topicId,
      variantId: String(event.variantId || ""),
      variantLabel: String(event.variantLabel || ""),
      partKey: String(event.partKey || ""),
      sourceKind: ["theory", "practice", "error"].includes(event.sourceKind) ? event.sourceKind : "practice",
      sourceAnchor: String(event.sourceAnchor || ""),
      errorCause: String(event.errorCause || ""),
      errorAttemptId: event.errorAttemptId ?? null,
      front,
      back,
      createdWithHelp: Boolean(event.createdWithHelp),
      createdAt: now,
      updatedAt: now,
      archived: false,
      dueDay: todayIso,
      intervalDays: 0,
      streak: 0,
      lapses: 0,
      lastRating: "",
      lastReviewedAt: "",
      schedulerMode: "classic",
      reviews: [],
    };
    memoriaTarjetasDemo.push(card);
    guardarTarjetasDemo();
    return Response.json({ card: enriquecerTarjetasDemo([card], todayIso)[0], timeZone: zonaEstudio, today: todayIso }, { status: 201 });
  }
  const idx = memoriaTarjetasDemo.findIndex(c => c.id === event.id);
  if (idx < 0) return Response.json({ error: "Tarjeta no encontrada." }, { status: 404 });
  const card = memoriaTarjetasDemo[idx];
  if (event.action === "update") {
    const front = String(event.front ?? card.front).trim();
    const back = String(event.back ?? card.back).trim();
    if (!front || !back) return Response.json({ error: "Pregunta y respuesta requeridas." }, { status: 400 });
    card.front = front;
    card.back = back;
    if (typeof event.archived === "boolean") card.archived = event.archived;
    card.updatedAt = now;
    guardarTarjetasDemo();
    return Response.json({ card: enriquecerTarjetasDemo([card], todayIso)[0], timeZone: zonaEstudio, today: todayIso });
  }
  if (event.action === "delete") {
    memoriaTarjetasDemo.splice(idx, 1);
    guardarTarjetasDemo();
    return Response.json({ ok: true, deletedId: event.id, timeZone: zonaEstudio, today: todayIso });
  }
  if (event.action === "review") {
    const reviewId = event.reviewId || crypto.randomUUID();
    card.reviews = Array.isArray(card.reviews) ? card.reviews : [];
    if (card.reviews.some(r => r.reviewId === reviewId)) {
      return Response.json({ card: enriquecerTarjetasDemo([card], todayIso)[0], idempotent: true, timeZone: zonaEstudio, today: todayIso });
    }
    let sched;
    try {
      sched = programarTarjetaDemo(todayIso, card.streak, card.lapses, event.rating, event.evidence || "autonomous");
    } catch (err) {
      return Response.json({ error: err.message }, { status: 400 });
    }
    card.reviews.push({ reviewId, at: now, studyDay: todayIso, rating: event.rating, evidence: event.evidence || "autonomous", countsAsMastery: sched.countsAsMastery, intervalDays: sched.intervalDays, dueDay: sched.dueDay });
    card.dueDay = sched.dueDay;
    card.intervalDays = sched.intervalDays;
    card.streak = sched.nextStreak;
    card.lapses = sched.nextLapses;
    card.lastRating = event.rating;
    card.lastReviewedAt = now;
    card.updatedAt = now;
    guardarTarjetasDemo();
    return Response.json({
      card: enriquecerTarjetasDemo([card], todayIso)[0],
      review: { reviewId, rating: event.rating, evidence: event.evidence || "autonomous", countsAsMastery: sched.countsAsMastery, intervalDays: sched.intervalDays, dueDay: sched.dueDay },
      timeZone: zonaEstudio,
      today: todayIso,
    });
  }
  return Response.json({ error: "Acción de tarjeta inválida." }, { status: 400 });
}

function exportarTarjetasDemo(url) {
  leerTarjetasDemo();
  const params = new URL(url, location.origin).searchParams;
  const formato = (params.get("formato") || "anki").toLowerCase();
  const courseFilter = params.get("curso") || "";
  const idFilter = params.get("id") || "";
  let rows = memoriaTarjetasDemo.filter(c => !c.archived);
  if (courseFilter) rows = rows.filter(c => c.courseId === courseFilter);
  if (idFilter) rows = rows.filter(c => c.id === idFilter);
  try {
    const text = formatearExportTarjetasDemo(rows.map(c => [c.front, c.back]), formato);
    return new Response(text, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 422 });
  }
}
