"use strict";
async function openLibrary(render, params) {
  const status = document.getElementById("loading");
  try {
    const estudio = params?.get("estudio") === "1" && params.get("curso") && params.get("tema");
    const portada = params?.size === 0 && matchMedia("(max-width: 760px)").matches;
    const contenido = portada ? "/api/contenido?vista=inicio" : estudio ? "/api/contenido?" + new URLSearchParams({
      vista: "estudio", curso: params.get("curso"), tema: params.get("tema"), indice: "breve",
    }) : "/api/contenido";
    const [catalog, progress] = await Promise.all(
      [contenido, "/api/progreso"].map(async (url) => {
        const response = await (window.lecturaInicial?.get(url) ?? solicitarDatos(url, { cache: "no-store" }));
        if (!response?.ok) throw new Error();
        return response.json();
      }),
    );
    // Un servicio iniciado antes del cambio de catálogo puede omitir los laboratorios
    // en la ficha breve. El índice de práctica ya los recibe con la recarga en caliente.
    if (estudio && catalog.collections.length === 1 && !("labs" in catalog.collections[0])) {
      const ficha = catalog.collections[0];
      try {
        const response = await solicitarDatos("/api/contenido?vista=practica", { cache: "no-store" });
        if (response.ok) {
          const data = await response.json();
          ficha.labs = data.collections.find(c => c.id === ficha.id)?.labs || [];
        }
      } catch {
        // La ficha ya cargada sigue siendo legible aunque falle el recurso secundario.
      }
    }
    const courses = catalog.collections
      .filter((c) => !c.archived)
      .map((c) => ({
        ...c,
        code: String(c.course || c.id),
        name: courseName(c),
        resources: (c.resources || []).map(r => r.scopeLabel
          ? { ...r, scopeLabel: r.scopeLabel.replace(/\s*·\s*\d+UC\d+$/i, "") }
          : r),
        topics: c.topics || [],
      }));
    // Solo Retomar necesita las secciones de un tema. El índice inicial carece de teoría.
    configurarZona(progress.timeZone);
    await render(courses, progress, portada);
    status.hidden = true;
    document.getElementById("contenido").hidden = false;
    const mapa = document.getElementById("overview");
    if (mapa && !mapa.hidden && document.referrer) {
      const anterior = new URL(document.referrer);
      if (anterior.origin === location.origin && anterior.searchParams.get("vista") === "mapa" &&
          anterior.searchParams.get("curso") === params?.get("curso")) mapa.focus();
    }
  } catch (error) {
    console.error("Error al cargar la biblioteca", error);
    status.replaceChildren("No se pudo abrir la biblioteca. ");
    const retry = document.createElement("button");
    retry.textContent = "Reintentar";
    retry.onclick = () => location.reload();
    status.append(retry);
  }
}
window.addEventListener("pageshow", (event) => {
  if (event.persisted) location.reload();
});
