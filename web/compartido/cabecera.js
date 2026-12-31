"use strict";
// Una sola navegación para el catálogo, el estudio, las herramientas y el lector.
function setMenu(open) {
  document.getElementById("menu").setAttribute("aria-expanded", String(open));
}

{
  const header = document.querySelector(".site-header");
  const tools = document.body.hasAttribute("data-vista") ? "" : "/web/index.html";
  header.innerHTML = `
    <a class="brand" href="/">Biblioteca de repasos</a>
    <button type="button" id="menu" aria-expanded="false" aria-controls="nav">
      Menú
    </button>
    <nav id="nav" aria-label="Navegación principal">
      <a id="home" data-nav="cursos" href="/">Mis cursos</a>
      <a id="topics" data-nav="biblioteca" href="/?vista=indice">Temas</a>
      <a id="practice" data-nav="ejercicio" href="${tools}#ejercicio">Práctica</a>
      <a data-nav="libros" href="/web/libros/index.html">Libros</a>
      <a data-nav="tanda" href="${tools}#tanda">Tandas</a>
      <a id="progress" data-nav="progreso" href="${tools}#progreso">Progreso</a>
    </nav>`;
  if (document.body.classList.contains("libros"))
    header.querySelector('[data-nav="libros"]').setAttribute("aria-current", "page");
  const menu = header.querySelector("#menu");
  if (window.idiomaUI) menu.before(idiomaUI.selector());
  const symbol = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  symbol.setAttribute("aria-hidden", "true");
  symbol.setAttribute("viewBox", "0 0 24 24");
  const lines = document.createElementNS(symbol.namespaceURI, "path");
  lines.setAttribute("d", "M2 8h20M2 16h20");
  symbol.append(lines);
  menu.append(symbol);
  menu.onclick = () => setMenu(menu.getAttribute("aria-expanded") !== "true");
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
      e.preventDefault();
      setMenu(false);
      menu.focus();
    }
  });
  document.addEventListener("click", (e) => {
    if (!menu.contains(e.target)) setMenu(false);
  });
  header.addEventListener("focusout", (e) => {
    if (e.relatedTarget && !header.contains(e.relatedTarget)) setMenu(false);
  });
}
