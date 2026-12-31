import { montarPizarra as montarCompartida } from "../compartido/pizarra.js";

// Solo el cuaderno personal usa book_boards y el gestor de adjuntos de Libros.
export function montarPizarra(contenedor, libro, escena, actualizar, prepararDialogoNativo, abrirPagina) {
  return montarCompartida(contenedor, {
    libro, escena, nombre: "Pizarra del libro", onChange: actualizar, prepararDialogoNativo, abrirPagina,
  });
}

export function montarMapa(contenedor, mapa, escena, abrirPagina, prepararDialogoNativo, actualizar) {
  return montarCompartida(contenedor, {
    escena, nombre: mapa.titulo, modo: actualizar ? "editable" : "explore",
    sesion: true, encuadrarAlAbrir: true, abrirPagina, prepararDialogoNativo, onChange: actualizar,
  });
}

// La identidad y la revisión se fijan al abrir, nunca se toman del selector al guardar.
// Una nueva llamada a duplicate recupera la copia existente sin reemplazarla.
export async function abrirCopia(libro, mapa, estado) {
  const identidad = { topicId: "libro:" + libro, boardId: mapa.id };
  async function enviar(action, datos) {
    const respuesta = await fetch("/api/pizarra", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...identidad, action, ...datos }),
    });
    const resultado = await respuesta.json();
    if (!respuesta.ok) throw Error(resultado.error || "No se pudo guardar la copia.");
    return resultado;
  }
  const copia = await enviar("duplicate");
  let pendiente, envio;
  async function vaciar() {
    estado("Guardando copia…");
    try {
      while (pendiente) {
        const scene = pendiente;
        const guardado = await enviar("save", { revision: copia.revision, scene });
        copia.revision = guardado.revision;
        if (pendiente === scene) pendiente = null;
      }
      estado("Copia guardada");
      return true;
    } catch (error) {
      estado(error.message, true);
      return false;
    } finally {
      envio = null;
    }
  }
  function guardar() {
    if (pendiente && !envio) envio = vaciar();
    return envio || Promise.resolve(true);
  }
  return {
    escena: copia.scene, guardar,
    get pendiente() { return Boolean(pendiente); },
    actualizar(datos) {
      pendiente = { type: "excalidraw", version: 2, source: location.origin, ...datos };
      guardar();
    },
  };
}
