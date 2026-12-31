import { figura } from "../comun.js";

// Solo se exponen las sondas que tienen un modelo declarado en la colección.
const retos = {
  "exp-log": "Al duplicar la potencia, ¿cuánto cambia el exponente en base dos?",
  "circulo-unitario": "Busca dos ángulos con la misma altura y abscisas opuestas.",
  "sistema-lineal": "Busca la entrada que hace coincidir las dos ordenadas.",
  "limite-lateral": "Reduce a la mitad la distancia al hueco. ¿Qué ocurre con el error?",
};
const selector = document.getElementById("caso");
const modelo = document.getElementById("modelo");
const curso = "ms-s1-202620";
async function cargar() {
  const respuesta = await fetch("/api/contenido?vista=sondas");
  if (!respuesta.ok) throw Error();
  const { collections } = await respuesta.json();
  const temas = collections.find(c => c.id === curso).topics.filter(t => retos[t.theory?.graph?.type]);
  for (const t of temas) selector.add(new Option(t.shortTitle, t.id));
  const params = new URLSearchParams(location.search);
  if (temas.some(t => t.id === params.get("tema"))) selector.value = params.get("tema");
  function dibujar() {
    const t = temas[selector.selectedIndex];
    const paso = t.theory.steps.find(s => s.graph);
    document.getElementById("prediccion").textContent = retos[paso.graph.type];
    modelo.replaceChildren(figura(t.theory, paso.caption, paso.graph));
    document.getElementById("tema").href = "/?" + new URLSearchParams({ curso, tema: t.id, estudio: 1, seccion: "guia" });
    history.replaceState(null, "", "?tema=" + encodeURIComponent(t.id));
  }
  selector.addEventListener("change", dibujar);
  dibujar();
}
cargar().catch(() => {
  selector.disabled = true;
  modelo.textContent = "No se pudo cargar el material. Vuelve a abrir el laboratorio desde el curso.";
});
