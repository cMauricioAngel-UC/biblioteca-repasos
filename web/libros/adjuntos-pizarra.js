const rutaAdjuntos = "/api/lectura/adjuntos";
const extensiones = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};
const referencias = new Map();

export function urlAdjunto(valor, libro) {
  if (!valor) return null;
  try {
    const url = new URL(valor, location.origin);
    return url.origin === location.origin && url.pathname === rutaAdjuntos
      && url.searchParams.get("libro") === libro && url.searchParams.has("id") ? url : null;
  } catch {
    return null;
  }
}

export async function subirAdjunto(libro, blob, nombre) {
  const query = new URLSearchParams({ libro, nombre });
  const respuesta = await fetch(rutaAdjuntos + "?" + query, { method: "POST", body: blob });
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) throw new Error(datos.error || "No se pudo guardar el archivo.");
  const url = urlAdjunto(datos.url, libro);
  if (!url) throw new Error("La Biblioteca devolvió una referencia de archivo inválida.");
  return { url: url.pathname + url.search, nombre: datos.nombre };
}

export function archivosUsados(libro, elementos, archivos) {
  const usados = {};
  for (const el of elementos) {
    if (el.type !== "image" || !el.fileId || !archivos[el.fileId]) continue;
    usados[el.fileId] = referencias.get(libro + "/" + el.fileId) || archivos[el.fileId];
  }
  return usados;
}

export async function guardarImagenes(libro, pizarra) {
  const entradas = [];
  for (const [id, archivo] of Object.entries(pizarra.files)) {
    let referencia = archivo.adjunto ? archivo : referencias.get(libro + "/" + id);
    if (!referencia) {
      const { mimeType, created, dataURL } = archivo;
      if (!extensiones[mimeType] || !dataURL?.startsWith("data:")) {
        throw new Error("Retira la imagen sin guardar y usa PNG, JPEG, WebP o GIF.");
      }
      const img = await fetch(dataURL);
      const adjunto = await subirAdjunto(libro, await img.blob(), "Imagen." + extensiones[mimeType]);
      referencia = { id, mimeType, created, adjunto: adjunto.url };
      referencias.set(libro + "/" + id, referencia);
    }
    entradas.push([id, referencia]);
  }
  return { elements: pizarra.elements, files: Object.fromEntries(entradas) };
}

export async function cargarImagenes(libro, archivos) {
  const entradas = await Promise.all(Object.entries(archivos).map(async ([id, archivo]) => {
    if (!archivo.adjunto) return [id, archivo];
    const url = urlAdjunto(archivo.adjunto, libro);
    if (!url) throw new Error("Hay una referencia de imagen inválida.");
    const respuesta = await fetch(url);
    if (!respuesta.ok) throw new Error("No se pudo recuperar una imagen de esta pizarra.");
    const blob = await respuesta.blob();
    const dataURL = await new Promise((resolve, reject) => {
      const lector = new FileReader();
      lector.onload = () => resolve(lector.result);
      lector.onerror = () => reject(lector.error);
      lector.readAsDataURL(blob);
    });
    const { adjunto, ...metadatos } = archivo;
    referencias.set(libro + "/" + id, archivo);
    return [id, { ...metadatos, dataURL }];
  }));
  return Object.fromEntries(entradas);
}
