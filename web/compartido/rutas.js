"use strict";
const routeParams = new URLSearchParams(location.search);
function catalogParams() {
  const result = new URLSearchParams();
  for (const key of ["q", "area", "orden"]) {
    const value = routeParams.get(key);
    if (value) result.set(key, value);
  }
  return result;
}
function appUrl(course, hash) {
  const params = catalogParams();
  params.set("curso", course.id);
  return "/web/index.html?" + params + "#" + hash;
}
function blockUrl(course, topic, activity) {
  const parts = ["bloque", course.id, topic.id];
  if (activity) parts.push(activity);
  return appUrl(course, parts.map(encodeURIComponent).join("/"));
}
function sheetUrl(course, resource) {
  if (resource.sheet) return resource.src;
  return appUrl(course, "lamina/" + encodeURIComponent(course.id) + "/" + encodeURIComponent(resource.id));
}

// Conservar la vista desde la que se abrió un tema o el mapa del curso.
function courseReturnUrl(course, params = routeParams) {
  const result = new URLSearchParams({ curso: course.id });
  const mode = params.get("vistaCurso");
  if (mode === "matriz" || mode === "recursos") {
    result.set("vistaCurso", mode);
    if (mode === "recursos") {
      for (const key of ["tipo", "unidad"]) if (params.get(key)) result.set(key, params.get(key));
    }
  }
  return "/?" + result;
}
