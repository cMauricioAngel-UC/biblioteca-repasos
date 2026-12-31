// Una sola asociación para el margen del atlas y las filas de la matriz.
export function enlacesTema(labs = [], tema) {
  const enlaces = [];
  for (const lab of labs) {
    const ref = lab.topics?.find(t => t.topicId === tema);
    if (lab.topics && !ref) continue;
    const url = new URL(lab.src, location.origin);
    if (url.origin !== location.origin || !url.pathname.startsWith("/web/editorial/laboratorios/")) continue;
    if (ref?.targetTopicId) url.searchParams.set("tema", ref.targetTopicId);
    enlaces.push({ ...lab, href: url.pathname + url.search });
  }
  return enlaces;
}

export function laboratorios(tema, labs) {
  const nav = document.createElement("nav");
  nav.className = "laboratorios";
  nav.setAttribute("aria-label", "Laboratorios del tema");
  for (const { title, href } of enlacesTema(labs, tema)) {
    const a = document.createElement("a");
    a.href = href;
    a.textContent = title;
    nav.append(a);
  }
  return nav.childElementCount ? nav : document.createDocumentFragment();
}
