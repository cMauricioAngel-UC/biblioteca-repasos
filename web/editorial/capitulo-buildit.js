// Muestra de lectura. El pliego ordinario sigue siendo la fuente del caso,
// del desarrollo y de las reglas, incluso si la muestra no se puede cargar.
import { texto, iconoEditorial } from "./comun.js";

// Solicitar la imagen en paralelo con la hoja, sin bloquear la lectura por su descarga.
const lamina = document.createElement("picture");
const movil = document.createElement("source");
movil.media = "(max-width: 800px)";
movil.srcset = "/recursos/mn/solicitud-buildit-560.webp";
const imagen = new Image(1040, 562);
lamina.append(movil, imagen);
imagen.alt = "Una excavadora recoge formularios de alquiler con la pala.";
imagen.fetchPriority = "high";
imagen.onerror = () => { lamina.hidden = true; };
imagen.src = "/recursos/mn/solicitud-buildit.webp";

const hoja = document.createElement("link");
hoja.rel = "stylesheet";
hoja.href = new URL("capitulo-buildit.css", import.meta.url);
await new Promise((resolve, reject) => {
  hoja.onload = resolve;
  hoja.onerror = reject;
  document.head.append(hoja);
});

function abrirCapitulo(ficha, unidad) {
  const presentacion = ficha.querySelector(".presentacion");
  const titulo = presentacion.querySelector("h1");
  const entrada = texto("p", "La obra se retrasa mientras una solicitud de alquiler pasa de mano en mano.", "entrada-capitulo");
  titulo.after(entrada);
  const enlace = texto("a", "", "ilustracion-caso");
  enlace.href = "#caso-buildit";
  const leyenda = texto("span", "Seguir el caso BuildIT");
  leyenda.append(iconoEditorial("flecha-caso", "M12 3v17m-7-7 7 7 7-7"));
  enlace.append(lamina, leyenda);
  presentacion.append(enlace);
  if (unidad != null) {
    ficha.querySelector(".migas > span").prepend(texto("span", "U" + unidad + " · ", "unidad-capitulo"));
  }
}

// Cada acción conserva una descripción legible sin depender de las flechas.
const etapas = [
  ["Obra", "Solicita la excavadora", "M3 15v-2a9 9 0 0 1 6-8.5M15 4.5a9 9 0 0 1 6 8.5v2M9 10V3h6v7M2 15h20v4H2z"],
  ["Compras", "Busca en el catálogo", "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14M5 9h4m6 0h4M5 13h4m6 0h4"],
  ["Ingeniería", "Revisa los datos", "M18 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6M8 10l2 2 4-4"],
  ["Compras", "Emite la orden", "M5 2h9l5 5v15H5ZM14 2v6h5M8 14l3 3 5-6"],
];

function recorrido() {
  const figura = document.createElement("figure");
  figura.className = "recorrido-caso";
  const opciones = document.createElement("fieldset");
  opciones.append(texto("legend", "Recorrido de la solicitud"));
  const pasos = document.createElement("ol");
  for (const [area, accion, trazo] of etapas) {
    const paso = document.createElement("li");
    paso.append(iconoEditorial("estacion", trazo), texto("strong", area), texto("span", accion));
    pasos.append(paso);
  }
  const retorno = texto("div", "", "retorno");
  retorno.setAttribute("aria-hidden", "true");
  const resultado = texto("figcaption", "");
  resultado.setAttribute("aria-live", "polite");
  function elegir(incompleta) {
    figura.classList.toggle("con-devolucion", incompleta);
    pasos.lastElementChild.querySelector("span").textContent = incompleta ? "Orden en espera" : etapas.at(-1)[1];
    resultado.textContent = incompleta
      ? "Ingeniería devuelve la solicitud a obra para completar las especificaciones. La revisión tendrá que repetirse."
      : "Con los datos completos, Ingeniería puede aprobar el alquiler y Compras puede emitir la orden.";
  }
  for (const [valor, nombre] of [["incompleta", "Faltan datos"], ["completa", "Datos completos"]]) {
    const control = document.createElement("input");
    control.type = "radio";
    control.name = "datos-solicitud";
    control.value = valor;
    control.checked = valor === "incompleta";
    control.addEventListener("change", () => elegir(valor === "incompleta"));
    const etiqueta = texto("label", nombre);
    etiqueta.prepend(control);
    opciones.append(etiqueta);
  }
  elegir(true);
  figura.append(opciones, pasos, retorno, resultado);
  return figura;
}

// Separar los apartados ya marcados en el original, sin copiar la solución.
function separarDesarrollo(cuerpo) {
  const parrafo = cuerpo?.querySelector(":scope > p:only-child");
  if (!parrafo) return;
  let destino = parrafo;
  for (const parte of [...parrafo.childNodes]) {
    if (parte.matches?.("strong") && parte.textContent.trim().endsWith(":") && parte !== parrafo.firstChild) {
      destino = document.createElement("p");
      cuerpo.append(destino);
    }
    if (destino !== parrafo) destino.append(parte);
  }
}

function destacarTiempos(panel) {
  // El primer ejemplo es el de la distribuidora. No trasladar sus cifras a BuildIT.
  const inicio = panel.querySelector(".pista-prosa > p")?.firstChild;
  if (inicio?.nodeType !== Node.TEXT_NODE) return;
  const fragmentos = inicio.data.split(/(ocho días|menos de cuatro horas)/);
  if (fragmentos.length === 5) {
    inicio.replaceWith(...fragmentos.map((parte, i) => i % 2 ? texto("strong", parte, "dato-tiempo") : parte));
  }
}

function destacarPregunta(caso) {
  const enunciado = caso.querySelector(".ejemplo-enunciado");
  const final = enunciado?.lastChild;
  if (final?.nodeType !== Node.TEXT_NODE) return;
  const inicio = final.data.lastIndexOf("¿");
  if (inicio < 0) return;
  const pregunta = texto("p", final.data.slice(inicio), "pregunta-caso");
  final.deleteData(inicio, final.length - inicio);
  const planteamiento = texto("div", "", "planteamiento-caso");
  enunciado.before(planteamiento);
  planteamiento.append(enunciado, pregunta);
}

export function ilustrar(panel, topic) {
  const ficha = panel.closest(".ficha");
  const caso = [...panel.querySelectorAll(".ejemplo-bloque")].find(b => b.querySelector(".ejemplo-titulo")?.textContent.includes("BuildIT"));
  const desarrollo = caso?.querySelector(".ejemplo-desarrollo");
  if (!ficha || !desarrollo) return;

  ficha.classList.add("capitulo-ilustrado");
  abrirCapitulo(ficha, topic.unit);
  destacarTiempos(panel);
  const sintesis = panel.querySelector(".cuadro-sintesis");
  if (sintesis) {
    sintesis.querySelector("h2").textContent = "Ideas para recordar";
    sintesis.setAttribute("aria-label", "Síntesis del tema");
    panel.querySelector("footer").before(sintesis);
  }

  // El caso pasa a todo el ancho sin salir del paso al que pertenece.
  caso.closest(".paso").append(caso);
  caso.id = "caso-buildit";
  caso.tabIndex = -1;
  caso.querySelector(".ejemplo-rol")?.remove();
  const titulo = caso.querySelector(".ejemplo-titulo");
  const nombre = titulo.textContent.replace(/^Caso trabajado\s*·\s*/i, "");
  const [asunto, fuente] = nombre.split(" (adaptado de ");
  titulo.replaceWith(texto("h3", asunto));
  if (fuente) caso.querySelector("h3").after(texto("small", "Adaptado de " + fuente.replace(/\)$/, "")));
  destacarPregunta(caso);
  desarrollo.before(recorrido());
  separarDesarrollo(desarrollo.querySelector(".ejemplo-cuerpo"));
}
