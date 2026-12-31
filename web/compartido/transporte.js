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
  if (ruta === "/api/archivo") return Response.json({boards: []});
  return new Response(null, {status: 404});
}

const prefijoDemo = baseDemo ? "biblioteca-repasos:demo:v1:" + baseDemo + ":" : "";
const claveDemo = prefijoDemo + "progreso";
let memoriaDemo = {topics: {}, lastByCollection: {}, lastTopic: null};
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
