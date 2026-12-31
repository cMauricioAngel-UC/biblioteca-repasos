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
    return Response.json({topics: {}, lastByCollection: {}, lastTopic: null});
  }
  if (ruta === "/api/archivo") return Response.json({boards: []});
  return new Response(null, {status: 404});
}
