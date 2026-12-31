import { guardarImagenes } from "./adjuntos-pizarra.js";

const $ = (id) => document.getElementById(id);
const colores = { amarillo: "#ad6d00", verde: "#23824b", azul: "#2472bb", rosa: "#a44073" };
const fondo = { amarillo: "#f9db69", verde: "#98e5a1", azul: "#a4d8ff", rosa: "#f4accd" };
const idiomas = { en: "Inglés", es: "Español" };
const tipos = { pasaje: "Subrayado", punto: "Sumilla", area: "Área marcada" };
const hoja = $("hoja");
const bandeja = $("bandeja-pagina");
const margen = $("margen");
const dialogoPizarra = $("dialogo-pizarra");
const soportePizarra = $("soporte-pizarra");
const espacioPizarra = $("espacio-pizarra");
const ubicacionSoporte = document.createComment("ubicación de escritorio de la pizarra");
const ubicacionMargen = document.createComment("ubicación de escritorio de las anotaciones");
soportePizarra.before(ubicacionSoporte);
margen.before(ubicacionMargen);
const panelesEnLinea = matchMedia("(max-width: 1200px)");
function ubicarPaneles() {
  if (panelesEnLinea.matches) document.querySelector(".herramientas")?.after(soportePizarra, margen);
  else {
    ubicacionSoporte.after(soportePizarra);
    ubicacionMargen.after(margen);
  }
}
ubicarPaneles();
panelesEnLinea.addEventListener("change", ubicarPaneles);
const clavePizarra = "pizarra";
const anotaciones = new Map();
const guardados = new Map();
const consecutivos = new Map();
const botones = {
  anterior: $("anterior"), siguiente: $("siguiente"), final: $("siguiente-final"),
  reducir: $("reducir"), ampliar: $("ampliar"), subrayar: $("subrayar"),
  punto: $("marcar-punto"), area: $("marcar-area"), ajustar: $("ajustar"),
};

let libro;
let motor;
let pagina = 1;
let paginaVisible;
let escala = 1;
let tarea = 0;
let ultimaAnchura = 0;
let capaTexto;
let marcas;
let seleccion;
let notaActiva;
let pizarra;
let escenaPizarra = { elements: [], files: {} };
let abrirPizarra = 0;
let vistaPizarra = "cerrada";
let gesto;
let siguienteNumero = 0;
let timerZoom;
let indiceRepaso = 0;
let sumillaRevelada = false;

async function solicitar(url, options) {
  const respuesta = await fetch(url, options);
  if (!respuesta.ok) throw new Error("No se pudo acceder a la Biblioteca.");
  return respuesta.json();
}

function prefijoBorradores() {
  return "biblioteca-lectura:" + libro.id + "/";
}

function apuntarBorrador(clave, contenido) {
  try {
    localStorage.setItem(prefijoBorradores() + clave, contenido);
  } catch {
    // SQLite sigue siendo el destino del guardado aunque el navegador limite su almacenamiento.
  }
}

function confirmarBorrador(clave, contenido) {
  try {
    const claveLocal = prefijoBorradores() + clave;
    if (localStorage.getItem(claveLocal) === contenido) localStorage.removeItem(claveLocal);
  } catch {
    // El guardado en SQLite ya terminó.
  }
}

function recuperarBorradores(lectura) {
  try {
    const prefijo = prefijoBorradores();
    for (const claveLocal of Object.keys(localStorage).filter((clave) => clave.startsWith(prefijo))) {
      const contenido = localStorage.getItem(claveLocal);
      const evento = JSON.parse(contenido);
      if (evento?.libro !== libro.id) continue;
      if (evento.accion === "pagina") lectura.pagina = evento.pagina;
      if (evento.accion === "pizarra") escenaPizarra = evento.pizarra;
      if (evento.accion === "guardar") anotaciones.set(evento.anotacion.id, evento.anotacion);
      if (evento.accion === "eliminar") anotaciones.delete(evento.id);
      guardados.set(claveLocal.slice(prefijo.length), { evento, contenido });
    }
  } catch {
    // Si el espacio local no está disponible, la lectura se recupera desde SQLite.
  }
}

function guardarCola(clave, evento, demora = 0) {
  const viejo = guardados.get(clave);
  clearTimeout(viejo?.timer);
  const entrada = { evento: { ...evento, libro: libro.id }, pendiente: false };
  entrada.contenido = JSON.stringify(entrada.evento);
  apuntarBorrador(clave, entrada.contenido);
  guardados.set(clave, entrada);
  mostrarEstadoGuardado(clave);
  if (demora) entrada.timer = setTimeout(() => guardar(clave), demora);
  else guardar(clave);
}

function guardar(clave) {
  const entrada = guardados.get(clave);
  if (!entrada || entrada.pendiente || consecutivos.has(clave)) return;
  clearTimeout(entrada.timer);
  entrada.pendiente = true;
  entrada.error = false;
  mostrarEstadoGuardado(clave);
  const enviar = () => solicitar("/api/lectura", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: entrada.contenido,
    keepalive: new Blob([entrada.contenido]).size < 48_000,
  });
  const escena = entrada.evento.pizarra;
  const tieneImagenNueva = escena && Object.values(escena.files).some((archivo) => !archivo.adjunto);
  const envio = tieneImagenNueva ? guardarImagenes(libro.id, escena).then((compacta) => {
    entrada.evento.pizarra = compacta;
    entrada.contenido = JSON.stringify(entrada.evento);
    if (guardados.get(clave) === entrada) {
      apuntarBorrador(clave, entrada.contenido);
      escenaPizarra = compacta;
    }
    return enviar();
  }) : enviar();
  consecutivos.set(clave, envio);
  envio.then(() => {
    if (guardados.get(clave) === entrada) {
      guardados.delete(clave);
      confirmarBorrador(clave, entrada.contenido);
    }
  }).catch((error) => {
    entrada.pendiente = false;
    entrada.error = error.message || "Hay cambios pendientes de guardar.";
  }).finally(() => {
    consecutivos.delete(clave);
    if (guardados.has(clave) && guardados.get(clave) !== entrada) guardar(clave);
    mostrarEstadoGuardado(clave);
  });
}

function mostrarEstadoGuardado(clave) {
  const esPizarra = clave === clavePizarra;
  if (esPizarra && mapaActivo) return;
  const pendientes = esPizarra ? [guardados.get(clavePizarra)].filter(Boolean)
    : [...guardados.entries()].filter(([id]) => id !== clavePizarra).map(([, entrada]) => entrada);
  const errores = pendientes.some((entrada) => entrada.error);
  const estado = esPizarra ? "guardado-pizarra" : "guardado";
  const reintentar = esPizarra ? "reintentar-pizarra" : "reintentar";
  $(estado).textContent = errores ? (esPizarra ? pendientes[0].error : "Hay cambios pendientes de guardar.")
    : pendientes.length ? "Guardando…" : "Guardado en esta biblioteca.";
  $(reintentar).hidden = !errores;
  if (!esPizarra) $("boton-margen").textContent = errores ? "Anotaciones · guardado pendiente" : "Anotaciones";
}

function guardarNota(nota, demora = 0) {
  guardarCola(nota.id, { accion: "guardar", anotacion: { ...nota } }, demora);
}

function elemento(tipo, clase, texto) {
  const nodo = document.createElement(tipo);
  if (clase) nodo.className = clase;
  if (texto) nodo.textContent = texto;
  return nodo;
}

// Paleta sobria de prensa universitaria para lomos físicos generados desde datos (contraste ≥ 8:1 con #FAF9F6).
const telas = ["#1C3144", "#2F4237", "#5A272B", "#2B2B28", "#4F3B27", "#21424A", "#3D2A3F"];

function mostrarEstante(catalogo) {
  $("estante").hidden = false;
  $("conteo-libros").textContent = catalogo.length === 1 ? "1 volumen" : `${catalogo.length} volúmenes`;
  const categoriasUnicas = [...new Set(catalogo.map((b) => b.categoria || "General"))];
  let categoriaActiva = "";
  let visibles = [...catalogo];
  let activo = catalogo.find((b) => location.hash === "#" + b.id)
    || catalogo.find((b) => b.pagina > 1 || b.anotaciones > 0)
    || catalogo[0];

  function seleccionarLibro(actual, enfocar = false) {
    activo = actual;
    const indice = catalogo.indexOf(actual);
    const tela = telas[indice % telas.length];
    const destino = "?id=" + encodeURIComponent(actual.id);
    const { pagina = 1, anotaciones = 0 } = actual;
    const empezado = pagina > 1 || anotaciones > 0;
    const idioma = idiomas[actual.idioma] || actual.idioma;
    const categoria = actual.categoria ? `${actual.categoria} · ` : "";
    const notas = anotaciones >= 1 ? ` · ${anotaciones} ${anotaciones === 1 ? "nota" : "notas"}` : "";
    const avanceTexto = empezado
      ? `${categoria}${idioma} · pág. ${pagina} / ${actual.paginas}${notas}`
      : `${categoria}${idioma} · ${actual.paginas} páginas`;
    const porcentaje = empezado ? Math.min(100, (100 * pagina) / actual.paginas) : 0;

    for (const boton of $("estante-grupos").querySelectorAll(".libro-lomo")) {
      const esActual = boton.dataset.libroId === actual.id;
      boton.setAttribute("aria-pressed", String(esActual));
      if (esActual && enfocar) boton.focus({ preventScroll: true });
    }

    const portadilla = $("portadilla-libro");
    portadilla.hidden = false;
    portadilla.dataset.libroId = actual.id;
    const imgSlot = $("cubierta-imagen-slot");
    const fallbackCubierta = $("cubierta-libro");
    if (actual.portada) {
      const img = document.createElement("img");
      img.className = "cubierta-imagen";
      img.src = actual.portada;
      img.alt = "";
      img.decoding = "async";
      imgSlot.replaceChildren(img);
      imgSlot.hidden = false;
      fallbackCubierta.hidden = true;
    } else {
      imgSlot.replaceChildren();
      imgSlot.hidden = true;
      fallbackCubierta.hidden = false;
      fallbackCubierta.style.setProperty("--lomo-bg", tela);
      $("cubierta-folio").textContent = `${String(indice + 1).padStart(2, "0")} / ${String(catalogo.length).padStart(2, "0")} · ${actual.idioma.toUpperCase()}`;
      $("cubierta-titulo").textContent = actual.titulo;
      $("cubierta-autor").textContent = actual.autor;
    }

    $("portadilla-titulo").textContent = actual.titulo;
    $("portadilla-autor").textContent = actual.autor;
    $("portadilla-pagina").textContent = avanceTexto;
    $("portadilla-barra").style.width = porcentaje + "%";

    const leer = $("portadilla-leer");
    leer.href = destino;
    leer.setAttribute("aria-label", "Leer libro «" + actual.titulo + "»");

    const mapa = actual.mapas?.[0];
    const enlaceMapa = $("portadilla-mapa");
    enlaceMapa.hidden = !mapa;
    if (mapa) {
      enlaceMapa.href = destino + "&mapa=" + encodeURIComponent(mapa.id);
      const mapaLabel = "Abrir mapa vivo" + (mapa.rango ? ` · ${mapa.rango}` : "");
      $("portadilla-mapa-texto").textContent = mapaLabel;
      enlaceMapa.setAttribute("aria-label", `${mapaLabel} — ${actual.titulo}`);
    }
  }

  function crearTarjetaLibro(actual) {
    const i = catalogo.indexOf(actual);
    const item = elemento("li", "libro-lomo-item");
    const boton = elemento("button", "libro-lomo");
    boton.type = "button";
    boton.dataset.libroId = actual.id;
    boton.setAttribute("aria-pressed", String(activo?.id === actual.id));
    const { pagina = 1, anotaciones = 0 } = actual;
    const empezado = pagina > 1 || anotaciones > 0;
    const porcentaje = empezado ? Math.min(100, (100 * pagina) / actual.paginas) : 0;
    boton.style.setProperty("--lomo-bg", telas[i % telas.length]);
    boton.style.setProperty("--avance", porcentaje + "%");
    boton.title = `${actual.titulo} — ${actual.autor}`;

    const marco = elemento("span", "portada-marco");
    if (actual.portada) {
      const img = document.createElement("img");
      img.className = "portada-img";
      img.src = actual.portada;
      img.alt = "";
      img.loading = "lazy";
      img.decoding = "async";
      marco.append(img);
    } else {
      const fallback = elemento("span", "portada-fallback");
      fallback.append(elemento("span", "portada-fallback-titulo", actual.titulo));
      marco.append(fallback);
    }

    const cuerpo = elemento("span", "portada-meta");
    const titulo = elemento("span", "portada-titulo", actual.titulo);
    const autorSr = elemento("span", "solo-lector", ` — ${actual.autor}`);
    const pie = elemento("span", "portada-pie");
    pie.setAttribute("aria-hidden", "true");
    pie.append(elemento("span", "lomo-idioma", actual.idioma.toUpperCase()));
    if (actual.mapas?.length) pie.append(elemento("span", "portada-mapa-chip", "Mapa vivo"));
    const barra = elemento("span", "lomo-progreso");
    barra.setAttribute("aria-hidden", "true");
    barra.append(elemento("span"));
    cuerpo.append(titulo, autorSr, pie, barra);
    boton.append(marco, cuerpo);

    boton.addEventListener("click", () => seleccionarLibro(actual));
    boton.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      const idx = visibles.indexOf(actual);
      if (idx < 0) return;
      const siguiente = visibles[(idx + (event.key === "ArrowRight" ? 1 : visibles.length - 1)) % visibles.length];
      seleccionarLibro(siguiente, true);
    });
    item.append(boton);
    return item;
  }

  function renderGrupos() {
    const contenedor = $("estante-grupos");
    const grupos = categoriaActiva
      ? [[categoriaActiva, catalogo.filter((b) => (b.categoria || "General") === categoriaActiva)]]
      : categoriasUnicas.map((cat) => [cat, catalogo.filter((b) => (b.categoria || "General") === cat)]);
    visibles = grupos.flatMap(([, items]) => items);
    $("conteo-libros").textContent = visibles.length === 1 ? "1 volumen" : `${visibles.length} volúmenes`;
    const bloques = grupos.map(([nombre, items]) => {
      const seccion = elemento("section", "grupo-libros");
      seccion.setAttribute("aria-label", nombre);
      const cabecera = elemento("div", "grupo-libros-head");
      cabecera.append(
        elemento("h2", "grupo-libros-titulo", nombre),
        elemento("span", "grupo-libros-conteo", items.length === 1 ? "1 libro" : `${items.length} libros`),
      );
      const ul = elemento("ul", "lista-libros estante-portadas");
      if (nombre === grupos[0][0]) ul.id = "lista-libros";
      ul.setAttribute("aria-label", `Volúmenes de ${nombre}`);
      ul.append(...items.map(crearTarjetaLibro));
      seccion.append(cabecera, ul);
      return seccion;
    });
    contenedor.replaceChildren(...bloques);
    if (!visibles.includes(activo) && visibles.length) activo = visibles[0];
    if (activo) seleccionarLibro(activo);
  }

  const barraCats = $("categorias-libros");
  barraCats.replaceChildren();
  if (categoriasUnicas.length > 1) {
    const opciones = [["", "Todos", catalogo.length], ...categoriasUnicas.map((c) => [c, c, catalogo.filter((b) => (b.categoria || "General") === c).length])];
    for (const [val, label, num] of opciones) {
      const btn = elemento("button", "categoria-chip", `${label} (${num})`);
      btn.type = "button";
      btn.dataset.categoria = val;
      btn.setAttribute("aria-pressed", String(val === categoriaActiva));
      btn.addEventListener("click", () => {
        categoriaActiva = val;
        for (const b of barraCats.querySelectorAll("button")) {
          b.setAttribute("aria-pressed", String(b.dataset.categoria === val));
        }
        renderGrupos();
      });
      barraCats.append(btn);
    }
    barraCats.hidden = false;
  } else {
    barraCats.hidden = true;
  }

  renderGrupos();
}

function actualizarSubrayar(habilitado) {
  botones.subrayar.disabled = !habilitado;
  if (habilitado) botones.subrayar.setAttribute("title", "Subrayar la selección actual");
  else botones.subrayar.removeAttribute("title");
}

function cambiarModo(modo) {
  hoja.dataset.modo = modo;
  botones.punto.setAttribute("aria-pressed", String(modo === "punto"));
  botones.area.setAttribute("aria-pressed", String(modo === "area"));
  const guia = $("guia-lector");
  guia.hidden = modo === "lectura";
  guia.textContent = modo === "punto" ? "Pulsa en cualquier parte de esta página para dejar una sumilla."
    : modo === "area" ? "Arrastra para marcar una zona de la página."
      : "";
  if (modo !== "lectura") {
    window.getSelection()?.removeAllRanges();
    seleccion = undefined;
    actualizarSubrayar(false);
  }
}

function actualizarControles() {
  $("numero-pagina").value = pagina;
  botones.anterior.disabled = pagina <= 1;
  botones.siguiente.disabled = pagina >= motor.paginas;
  botones.final.disabled = botones.siguiente.disabled;
  botones.reducir.disabled = escala <= 0.75;
  botones.ampliar.disabled = escala >= 2.5;
  botones.ajustar.textContent = Math.round(escala * 100) + " %";
  botones.ajustar.setAttribute("aria-label", botones.ajustar.textContent + " · Ajustar página al ancho");
}

function anchuraObjetivo() {
  const estilo = getComputedStyle(bandeja);
  const espacio = bandeja.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight);
  return Math.max(100, Math.round(Math.min(espacio, 1320) * escala));
}

async function renderizar(forzar = false) {
  if (!motor) return false;
  const ancho = anchuraObjetivo();
  if (!forzar && ancho === ultimaAnchura) return true;
  ultimaAnchura = ancho;
  const turno = ++tarea;
  const numero = pagina;
  const estado = $("estado-pagina");
  const papel = elemento("div", "papel-pdf");
  seleccion = undefined;
  actualizarSubrayar(false);
  actualizarControles();
  estado.textContent = "Cargando página " + numero + "…";
  estado.classList.toggle("solo-lector", Boolean(paginaVisible));
  estado.hidden = false;
  bandeja.setAttribute("aria-busy", "true");
  try {
    const resultado = await motor.renderizar(numero, papel, ancho);
    if (turno !== tarea) return false;
    // Mantener la página anterior hasta que la nueva pueda ocupar su lugar.
    const desplazamientoVertical = window.scrollY;
    const desplazamientoHorizontal = bandeja.scrollLeft;
    const mismaPagina = numero === paginaVisible;
    const vistaAnterior = hoja.getBoundingClientRect();
    capaTexto = resultado.capaTexto;
    marcas = elemento("div", "marcas");
    hoja.replaceChildren(papel, marcas);
    paginaVisible = numero;
    const vistaNueva = hoja.getBoundingClientRect();
    const conservarPasaje = mismaPagina && vistaAnterior.top < 0 && vistaAnterior.width !== vistaNueva.width;
    const destinoVertical = conservarPasaje
      ? window.scrollY + vistaNueva.top - (vistaAnterior.top / vistaAnterior.height) * vistaNueva.height
      : desplazamientoVertical;
    bandeja.scrollLeft = desplazamientoHorizontal;
    window.scrollTo({ top: destinoVertical, behavior: "instant" });
    hoja.setAttribute("role", "group");
    hoja.setAttribute("aria-label", "Página " + numero + " de " + motor.paginas);
    actualizarMarcas();
    estado.hidden = true;
    return true;
  } catch {
    if (turno !== tarea) return false;
    ultimaAnchura = 0;
    estado.classList.remove("solo-lector");
    estado.replaceChildren(document.createTextNode("No se pudo abrir la página. "));
    const reintentar = elemento("button", "accion", "Reintentar");
    reintentar.type = "button";
    reintentar.addEventListener("click", () => renderizar(true));
    estado.append(reintentar);
    return false;
  } finally {
    if (turno === tarea) bandeja.removeAttribute("aria-busy");
  }
}

async function irPagina(numero) {
  if (!motor || !Number.isInteger(numero)) return;
  const destino = Math.min(motor.paginas, Math.max(1, numero));
  if (destino === pagina) {
    actualizarControles();
    return;
  }
  if (notaActiva?.pagina !== destino) editarNota();
  cambiarModo("lectura");
  pagina = destino;
  const url = new URL(location.href);
  if (url.searchParams.has("pagina")) {
    url.searchParams.set("pagina", destino);
    url.searchParams.delete("titulo");
    history.replaceState(null, "", url);
  }
  actualizarLista();
  guardarCola("pagina", { accion: "pagina", pagina: destino });
  await renderizar(true);
}

function cambiarZoom(valor) {
  if (!motor) return;
  escala = Math.min(2.5, Math.max(.75, valor));
  renderizar();
}

function normalizado(izq, arriba, der, abajo, contenedor) {
  const limitar = (valor) => Math.max(0, Math.min(1, valor));
  const x = limitar((izq - contenedor.left) / contenedor.width);
  const y = limitar((arriba - contenedor.top) / contenedor.height);
  return {
    x, y,
    w: Math.max(0, limitar((der - contenedor.left) / contenedor.width) - x),
    h: Math.max(0, limitar((abajo - contenedor.top) / contenedor.height) - y),
  };
}

function leerSeleccion() {
  seleccion = undefined;
  const activa = window.getSelection();
  if (paginaVisible === pagina && capaTexto && activa?.rangeCount && !activa.isCollapsed && hoja.dataset.modo === "lectura"
      && capaTexto.contains(activa.anchorNode) && capaTexto.contains(activa.focusNode)) {
    const contenedor = hoja.getBoundingClientRect();
    const rango = activa.getRangeAt(0);
    const lineas = [...rango.getClientRects()]
      .map((r) => normalizado(r.left, r.top, r.right, r.bottom, contenedor))
      .filter((r) => r.w > 0 && r.h > 0 && r.h < .15)
      .sort((a, b) => a.y - b.y || a.x - b.x);
    const rectangulos = [];
    for (const linea of lineas) {
      const anterior = rectangulos.at(-1);
      if (anterior && Math.abs(anterior.y - linea.y) < .004
          && Math.abs(anterior.h - linea.h) < .008 && linea.x <= anterior.x + anterior.w + .006
          && linea.x + linea.w >= anterior.x - .006) {
        const fin = Math.max(anterior.x + anterior.w, linea.x + linea.w);
        anterior.x = Math.min(anterior.x, linea.x);
        anterior.w = fin - anterior.x;
      } else {
        rectangulos.push(linea);
      }
    }
    const fragmento = activa.toString().replace(/\s+/g, " ").trim().slice(0, 4000);
    if (fragmento && rectangulos.length) seleccion = { fragmento, rectangulos: rectangulos.slice(0, 400) };
  }
  actualizarSubrayar(Boolean(seleccion));
}

function dibujarRectangulo(rectangulo, clase, color) {
  const trazo = elemento("span", clase);
  const { x, y, w, h } = rectangulo;
  Object.assign(trazo.style, { left: x * 100 + "%", top: y * 100 + "%", width: w * 100 + "%", height: h * 100 + "%" });
  trazo.style.setProperty("--tinta-nota", colores[color] || colores.amarillo);
  trazo.style.setProperty("--fondo-nota", fondo[color] || fondo.amarillo);
  return trazo;
}

function notasOrdenadas(filtroPagina) {
  return [...anotaciones.values()]
    .filter((nota) => !filtroPagina || nota.pagina === pagina)
    .sort((a, b) => a.pagina - b.pagina || a.rectangulos[0].y - b.rectangulos[0].y || a.rectangulos[0].x - b.rectangulos[0].x);
}

function actualizarMarcas() {
  if (!marcas || paginaVisible !== pagina) return;
  const marcadores = notasOrdenadas(true).flatMap((nota, i) => {
    const marcaActiva = notaActiva?.id === nota.id;
    const clase = "trazo-nota" + (nota.tipo === "area" ? " es-area" : "") + (marcaActiva ? " activa" : "");
    const rectangulos = nota.tipo === "punto" ? [] : nota.rectangulos.map((rect) => dibujarRectangulo(rect, clase, nota.color));
    const { x, y } = nota.rectangulos[0];
    const pin = elemento("button", "punto-nota", String(i + 1));
    pin.type = "button";
    pin.style.left = Math.min(.978, Math.max(.024, x)) * 100 + "%";
    pin.style.top = Math.min(.978, Math.max(.024, y)) * 100 + "%";
    if (nota.tipo !== "punto") pin.classList.add("pin-subrayado");
    pin.style.setProperty("--tinta-nota", fondo[nota.color] || fondo.amarillo);
    pin.setAttribute("aria-label", "Abrir " + tipos[nota.tipo].toLowerCase() + " " + (i + 1));
    if (marcaActiva) pin.setAttribute("aria-current", "true");
    pin.addEventListener("click", () => abrirNota(nota, false));
    return [...rectangulos, pin];
  });
  marcas.replaceChildren(...marcadores);
}

function actualizarLista() {
  const notas = notasFiltradas();
  const soloPagina = $("filtro-notas").value === "pagina";
  $("sin-notas").hidden = !$("repaso-sumillas").hidden || Boolean(notas.length);
  $("lista-notas").replaceChildren(...notas.map((nota, i) => {
    const item = elemento("li");
    const boton = elemento("button");
    boton.type = "button";
    const prefijo = soloPagina ? String(i + 1).padStart(2, "0") : "Pág. " + nota.pagina;
    boton.append(elemento("span", "nota-num", prefijo),
      elemento("span", "nota-color", colorNota(nota)),
      elemento("span", "nota-resumen", nota.texto.trim() || nota.fragmento || tipos[nota.tipo]));
    if (notaActiva?.id === nota.id) boton.setAttribute("aria-current", "true");
    boton.addEventListener("click", () => abrirNota(nota, true));
    item.append(boton);
    return item;
  }));
  const disponibles = notas.filter((nota) => nota.texto.trim());
  $("iniciar-repaso").disabled = !disponibles.length;
  $("iniciar-repaso").textContent = disponibles.length
    ? `Repasar sumillas · ${disponibles.length}` : "Repasar sumillas";
  if (!$("repaso-sumillas").hidden) renderizarRepaso();
}

function colorNota(nota) { return nota.color || "amarillo"; }

function notasFiltradas() {
  const soloPagina = $("filtro-notas").value === "pagina";
  const color = $("filtro-color-notas").value;
  return notasOrdenadas(soloPagina).filter((nota) => color === "todos" || colorNota(nota) === color);
}

function notasParaRepaso() {
  return notasFiltradas().filter((nota) => nota.texto.trim());
}

function mostrarModoRepaso(activo) {
  $("repaso-sumillas").hidden = !activo;
  $("lista-notas").hidden = activo;
  $("sin-notas").hidden = activo || notasFiltradas().length > 0;
  $("edicion-nota").hidden = activo || !notaActiva;
  $("guardado").parentElement.hidden = activo;
  $("nota-pagina").hidden = activo;
  $("iniciar-repaso").hidden = activo;
}

function renderizarRepaso() {
  const notas = notasParaRepaso();
  if (!notas.length) {
    $("progreso-repaso").textContent = "No hay sumillas con este filtro.";
    $("pregunta-repaso").textContent = "";
    $("respuesta-repaso").textContent = "";
    $("respuesta-repaso").hidden = true;
    $("revelar-sumilla").disabled = $("siguiente-sumilla").disabled = $("pagina-sumilla").disabled = true;
    return;
  }
  indiceRepaso %= notas.length;
  const nota = notas[indiceRepaso];
  $("progreso-repaso").textContent = `${indiceRepaso + 1} de ${notas.length} · página ${nota.pagina}`;
  $("pregunta-repaso").textContent = nota.fragmento.trim()
    ? `¿Qué idea anotaste para este pasaje? “${nota.fragmento.trim()}”`
    : `¿Qué idea anotaste en la página ${nota.pagina} (${tipos[nota.tipo].toLowerCase()})?`;
  $("respuesta-repaso").textContent = nota.texto;
  $("respuesta-repaso").hidden = !sumillaRevelada;
  $("revelar-sumilla").textContent = sumillaRevelada ? "Ocultar nota" : "Revelar nota";
  $("revelar-sumilla").disabled = $("siguiente-sumilla").disabled = $("pagina-sumilla").disabled = false;
}

function mostrarMargen(visible, enfocar = false) {
  margen.hidden = !visible;
  $("boton-margen").setAttribute("aria-expanded", String(visible));
  if (!enfocar) return;
  if (visible) {
    margen.scrollTop = 0;
    $("titulo-margen").focus({ preventScroll: true });
  } else {
    $("boton-margen").focus({ preventScroll: true });
  }
}

function editarNota(nota) {
  notaActiva = nota;
  $("edicion-nota").hidden = !nota;
  if (nota) {
    $("ancla-nota").textContent = tipos[nota.tipo] + " · página " + nota.pagina;
    $("fragmento-nota").textContent = nota.fragmento;
    $("fragmento-nota").hidden = !nota.fragmento;
    $("texto-nota").value = nota.texto;
    $("color-nota").value = nota.color;
  }
  actualizarLista();
  actualizarMarcas();
}

async function abrirNota(nota, desplazar) {
  if (!$("repaso-sumillas").hidden) mostrarModoRepaso(false);
  if (nota.pagina !== pagina) {
    await irPagina(nota.pagina);
    if (nota.pagina !== pagina) return;
  }
  mostrarMargen(true);
  editarNota(nota);
  if (desplazar && hoja.clientHeight) {
    const barra = $("ir-pagina").parentElement;
    const top = hoja.getBoundingClientRect().top + window.scrollY - barra.offsetHeight - 16;
    const y = nota.rectangulos[0].y;
    window.scrollTo(0, Math.max(0, top + y * hoja.clientHeight));
  }
  const ancla = $("ancla-nota");
  const limites = margen.getBoundingClientRect();
  const espacio = ancla.getBoundingClientRect();
  if (espacio.top < limites.top || espacio.bottom > limites.bottom) {
    margen.scrollTop += espacio.top - limites.top - 16;
  }
  ancla.focus({ preventScroll: true });
}

function crearNota(tipo, rectangulos, fragmento = "") {
  if (!motor || paginaVisible !== pagina) return;
  const nota = {
    id: typeof crypto.randomUUID === "function" ? crypto.randomUUID() : "nota-" + Date.now() + "-" + ++siguienteNumero,
    pagina, tipo, rectangulos, fragmento, texto: "",
    color: $("color-nota").value,
  };
  anotaciones.set(nota.id, nota);
  guardarNota(nota);
  abrirNota(nota, false);
}

document.addEventListener("selectionchange", leerSeleccion);
botones.subrayar.addEventListener("pointerdown", (event) => event.preventDefault());
botones.subrayar.addEventListener("click", () => {
  if (!seleccion) return;
  const { fragmento, rectangulos } = seleccion;
  window.getSelection()?.removeAllRanges();
  crearNota("pasaje", rectangulos, fragmento);
});
for (const tipo of ["punto", "area"]) {
  botones[tipo].addEventListener("click", () => cambiarModo(hoja.dataset.modo === tipo ? "lectura" : tipo));
}

hoja.addEventListener("pointerdown", (event) => {
  if (!marcas || paginaVisible !== pagina || !event.isPrimary || event.button !== 0) return;
  const modo = hoja.dataset.modo;
  if (modo === "lectura") return;
  event.preventDefault();
  const { clientX, clientY, pointerId } = event;
  const contenedor = hoja.getBoundingClientRect();
  if (modo === "punto") {
    crearNota("punto", [normalizado(clientX, clientY, clientX, clientY, contenedor)]);
    cambiarModo("lectura");
    return;
  }
  const borrador = dibujarRectangulo({ x: 0, y: 0, w: 0, h: 0 }, "trazo-nota es-area borrador-area", "amarillo");
  gesto = { clientX, clientY, pointerId, contenedor, borrador };
  hoja.setPointerCapture(pointerId);
  marcas.append(borrador);
});

function rectanguloGesto(event) {
  const { clientX, clientY, contenedor } = gesto;
  return normalizado(Math.min(clientX, event.clientX), Math.min(clientY, event.clientY),
    Math.max(clientX, event.clientX), Math.max(clientY, event.clientY), contenedor);
}

hoja.addEventListener("pointermove", (event) => {
  if (gesto?.pointerId !== event.pointerId) return;
  const { x, y, w, h } = rectanguloGesto(event);
  Object.assign(gesto.borrador.style, { left: x * 100 + "%", top: y * 100 + "%", width: w * 100 + "%", height: h * 100 + "%" });
});
hoja.addEventListener("pointerup", (event) => {
  if (gesto?.pointerId !== event.pointerId) return;
  const rect = rectanguloGesto(event);
  gesto.borrador.remove();
  gesto = undefined;
  if (rect.w > .005 && rect.h > .005) {
    crearNota("area", [rect]);
    cambiarModo("lectura");
  }
});
hoja.addEventListener("lostpointercapture", () => {
  gesto?.borrador.remove();
  gesto = undefined;
});

$("ir-pagina").addEventListener("submit", (event) => {
  event.preventDefault();
  irPagina($("numero-pagina").valueAsNumber);
});
$("numero-pagina").addEventListener("change", () => irPagina($("numero-pagina").valueAsNumber));
botones.anterior.addEventListener("click", () => irPagina(pagina - 1));
botones.siguiente.addEventListener("click", () => irPagina(pagina + 1));
botones.final.addEventListener("click", () => irPagina(pagina + 1));
botones.reducir.addEventListener("click", () => cambiarZoom(escala - .25));
botones.ampliar.addEventListener("click", () => cambiarZoom(escala + .25));
botones.ajustar.addEventListener("click", () => cambiarZoom(1));
$("boton-margen").addEventListener("click", async () => {
  const visible = margen.hidden;
  if (visible && vistaPizarra !== "cerrada" && !await cerrarPizarra(false)) return;
  mostrarMargen(visible, true);
});
$("cerrar-margen").addEventListener("click", () => mostrarMargen(false, true));
$("filtro-notas").addEventListener("change", () => { indiceRepaso = 0; sumillaRevelada = false; actualizarLista(); });
$("filtro-color-notas").addEventListener("change", () => { indiceRepaso = 0; sumillaRevelada = false; actualizarLista(); });
$("iniciar-repaso").addEventListener("click", () => {
  if (!notasParaRepaso().length) return;
  indiceRepaso = 0;
  sumillaRevelada = false;
  mostrarModoRepaso(true);
  renderizarRepaso();
  $("titulo-repaso").focus({ preventScroll: true });
});
$("revelar-sumilla").addEventListener("click", () => {
  sumillaRevelada = !sumillaRevelada;
  renderizarRepaso();
});
$("siguiente-sumilla").addEventListener("click", () => {
  indiceRepaso++;
  sumillaRevelada = false;
  renderizarRepaso();
});
$("salir-repaso").addEventListener("click", () => {
  sumillaRevelada = false;
  mostrarModoRepaso(false);
  $("iniciar-repaso").focus({ preventScroll: true });
});
$("pagina-sumilla").addEventListener("click", () => {
  const nota = notasParaRepaso()[indiceRepaso];
  if (nota) irPagina(nota.pagina);
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || dialogoPizarra.open || margen.hidden) return;
  event.preventDefault();
  mostrarMargen(false, true);
});
$("nota-pagina").addEventListener("click", () => crearNota("punto", [{ x: .96, y: .04, w: 0, h: 0 }]));

$("texto-nota").addEventListener("input", (event) => {
  if (!notaActiva) return;
  notaActiva.texto = event.target.value;
  guardarNota(notaActiva, 350);
});
$("texto-nota").addEventListener("blur", () => {
  if (notaActiva) guardar(notaActiva.id);
  actualizarLista();
});
$("color-nota").addEventListener("change", (event) => {
  if (!notaActiva) return;
  notaActiva.color = event.target.value;
  guardarNota(notaActiva);
  actualizarMarcas();
});
$("eliminar-nota").addEventListener("click", () => {
  if (!notaActiva || !window.confirm("¿Eliminar esta anotación?")) return;
  const id = notaActiva.id;
  editarNota();
  anotaciones.delete(id);
  actualizarLista();
  actualizarMarcas();
  guardarCola(id, { accion: "eliminar", id });
  $("titulo-margen").focus();
});

function mostrarPizarra(modo) {
  const mesa = $("mesa");
  const conColumna = modo !== "cerrada";
  const cambiaAncho = (mesa.dataset.pizarra === "lateral") !== conColumna;
  const bordeAnterior = cambiaAncho ? hoja.getBoundingClientRect().top : 0;
  vistaPizarra = modo;
  mesa.dataset.pizarra = conColumna ? "lateral" : "cerrada";
  const ampliada = modo === "ampliada";
  soportePizarra.hidden = modo !== "lateral";
  $("boton-pizarra").setAttribute("aria-expanded", String(modo !== "cerrada"));
  $("alternar-pizarra").textContent = ampliada ? "Junto al libro" : "Ampliar";
  if (ampliada) {
    dialogoPizarra.append(espacioPizarra);
    if (!dialogoPizarra.open) dialogoPizarra.showModal();
  } else {
    if (dialogoPizarra.open) dialogoPizarra.close();
    soportePizarra.append(espacioPizarra);
  }
  if (bordeAnterior < 0) {
    const diferencia = hoja.getBoundingClientRect().top - bordeAnterior;
    if (diferencia) window.scrollBy({ top: diferencia, behavior: "instant" });
  }
  requestAnimationFrame(() => {
    pizarra?.refrescar();
    if (modo !== "cerrada" && mapaActivo) encuadrarMapa();
  });
}

const selectorPizarra = $("elegir-pizarra");
const zonasMapa = $("zonas-mapa");
let mapaActivo, copiaActiva, zonaActiva;
let cambiando = false;

function estadoCopia(texto, error = false) {
  $("guardado-pizarra").textContent = texto;
  $("reintentar-pizarra").hidden = !error;
}

function encuadrarMapa() {
  // React y el ResizeObserver del editor necesitan el tamaño del diálogo ya abierto.
  requestAnimationFrame(() => {
    if (!mapaActivo || !pizarra) return;
    pizarra.refrescar();
    requestAnimationFrame(() => { if (mapaActivo) pizarra?.encuadrar(zonaActiva); });
  });
}

function actualizarZonas(elementos) {
  const destinos = $("destinos-mapa");
  const marcos = elementos.filter(el => el.type === "frame" && el.name && !el.isDeleted);
  zonasMapa.hidden = !marcos.length;
  destinos.replaceChildren();
  const detalles = elemento("select");
  detalles.setAttribute("aria-label", "Acercar a un ejemplo");
  detalles.append(new Option("Acercar a un ejemplo", ""));
  detalles.onchange = () => {
    if (!detalles.value) return;
    zonaActiva = detalles.value;
    detalles.value = "";
    destinos.querySelector("[aria-current]")?.removeAttribute("aria-current");
    zonasMapa.open = false;
    pizarra?.encuadrar(zonaActiva);
    $("pizarra").focus({ preventScroll: true });
  };
  for (const { id, name } of [{ id: "", name: "Mapa completo" }, ...marcos]) {
    const boton = elemento("button", "", name);
    boton.type = "button";
    if (id === zonaActiva) boton.setAttribute("aria-current", "true");
    boton.onclick = () => {
      zonaActiva = id;
      destinos.querySelector("[aria-current]")?.removeAttribute("aria-current");
      boton.setAttribute("aria-current", "true");
      zonasMapa.open = false;
      pizarra?.encuadrar(id);
      $("pizarra").focus({ preventScroll: true });
    };
    destinos.append(boton);
    const grupo = elemento("optgroup");
    grupo.label = name;
    for (const el of elementos) {
      if (el.frameId === id && el.type === "text" && el.fontFamily === 7 && el.customData?.detalleMapa) {
        grupo.append(new Option(el.text, el.customData.detalleMapa));
      }
    }
    if (grupo.children.length) detalles.append(grupo);
  }
  if (detalles.options.length > 1) destinos.append(detalles);
}

function abrirPagina(url) {
  if (url.searchParams.get("id") !== libro.id) return false;
  const numero = Number(url.searchParams.get("pagina"));
  if (!Number.isInteger(numero) || numero < 1 || numero > motor.paginas) return true;
  if (vistaPizarra === "ampliada") mostrarPizarra("lateral");
  irPagina(numero).then(() => {
    if (numero !== pagina) return;
    bandeja.focus({ preventScroll: true });
    bandeja.scrollLeft = 0;
    const top = bandeja.getBoundingClientRect().top - $("ir-pagina").parentElement.offsetHeight - 8;
    window.scrollBy({ top, behavior: "instant" });
  });
  return true;
}

async function guardarAntesDeSalir() {
  pizarra?.guardar();
  if (copiaActiva && !await copiaActiva.guardar()) return false;
  return true;
}

async function cerrarPizarra(devolverFoco = true) {
  if (cambiando || !await guardarAntesDeSalir()) return false;
  abrirPizarra++;
  pizarra?.cerrar();
  pizarra = copiaActiva = mapaActivo = undefined;
  zonasMapa.open = false;
  $("pizarra").replaceChildren();
  guardar(clavePizarra);
  mostrarPizarra("cerrada");
  if (devolverFoco) $("boton-pizarra").focus({ preventScroll: true });
  return true;
}

async function cargarPizarra(mapa, anotar = false) {
  if (cambiando) return;
  cambiando = true;
  selectorPizarra.disabled = $("copia-mapa").disabled = true;
  const anterior = mapaActivo;
  try {
    if (!await guardarAntesDeSalir()) {
      selectorPizarra.value = anterior?.id || "";
      return;
    }
    const turno = ++abrirPizarra;
    pizarra?.cerrar();
    pizarra = copiaActiva = undefined;
    mapaActivo = mapa;
    $("ir-personal").hidden = !mapa;
    selectorPizarra.value = mapa?.id || "";
    zonaActiva = "";
    zonasMapa.open = false;
    zonasMapa.hidden = $("copia-mapa").hidden = true;
    estadoCopia("");
    $("estado-pizarra").textContent = "Abriendo pizarra…";
    const base = elemento("div", "pizarra-envoltura");
    $("pizarra").replaceChildren(base);
    $("pizarra").tabIndex = mapa && !anotar ? 0 : -1;
    const modulo = await import("./pizarra-libros.js?v=mapas-1");
    const preparar = () => {
      if (vistaPizarra === "ampliada") mostrarPizarra("lateral");
    };
    if (mapa) {
      const copia = anotar ? await modulo.abrirCopia(libro.id, mapa, estadoCopia) : null;
      const escena = copia?.escena || await solicitar(mapa.src);
      const actualizar = copia && (datos => {
        actualizarZonas(datos.elements);
        copia.actualizar(datos);
      });
      pizarra = await modulo.montarMapa(base, mapa, escena, abrirPagina, preparar, actualizar);
      copiaActiva = copia;
      actualizarZonas(escena.elements);
      $("copia-mapa").hidden = false;
      $("copia-mapa").textContent = copia ? "Ver original" : "Anotar copia";
      estadoCopia(copia ? "Copia editable" : "Solo lectura");
    } else {
      const lectura = guardados.has(clavePizarra) ? null : await solicitar("/api/lectura?id=" + encodeURIComponent(libro.id));
      if (lectura?.pizarra && !guardados.has(clavePizarra)) escenaPizarra = lectura.pizarra;
      pizarra = await modulo.montarPizarra(base, libro.id, escenaPizarra, (escena) => {
        if (turno !== abrirPizarra) return;
        escenaPizarra = escena;
        guardarCola(clavePizarra, { accion: "pizarra", pizarra: escena }, 250);
      }, preparar, abrirPagina);
      if (guardados.has(clavePizarra)) mostrarEstadoGuardado(clavePizarra);
    }
    $("estado-pizarra").textContent = "";
  } catch (error) {
    $("pizarra").replaceChildren();
    $("estado-pizarra").textContent = "No se pudo abrir la pizarra. " + error.message;
  } finally {
    selectorPizarra.disabled = $("copia-mapa").disabled = cambiando = false;
  }
}

$("boton-pizarra").addEventListener("click", () => {
  if (!libro) return;
  if (vistaPizarra !== "cerrada") return cerrarPizarra();
  mostrarMargen(false);
  $("libro-pizarra").textContent = libro.titulo;
  mostrarPizarra("lateral");
  $("alternar-pizarra").focus({ preventScroll: true });
  const conTrazos = escenaPizarra.elements.some(elemento => !elemento.isDeleted);
  cargarPizarra(conTrazos ? undefined : libro.mapas?.[0]).then(() => {
    if (vistaPizarra === "lateral" && panelesEnLinea.matches)
      soportePizarra.scrollIntoView({ block: "start", behavior: "instant" });
  });
});
$("ir-personal").onclick = async () => {
  if (cambiando) return;
  await cargarPizarra();
  selectorPizarra.focus({ preventScroll: true });
};

selectorPizarra.addEventListener("change", () => {
  cargarPizarra(libro.mapas.find(m => m.id === selectorPizarra.value)).then(() => selectorPizarra.focus({ preventScroll: true }));
});
$("copia-mapa").addEventListener("click", () => {
  cargarPizarra(mapaActivo, !copiaActiva).then(() => $("copia-mapa").focus({ preventScroll: true }));
});
document.addEventListener("pointerdown", e => {
  if (!zonasMapa.contains(e.target)) zonasMapa.open = false;
}, true);
espacioPizarra.addEventListener("keydown", e => {
  if (e.key === "Escape" && zonasMapa.open) {
    e.preventDefault();
    e.stopPropagation();
    zonasMapa.open = false;
    zonasMapa.querySelector("summary").focus();
  }
  if (e.target !== $("pizarra") || !mapaActivo || copiaActiva) return;
  const pasos = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] };
  if (Object.hasOwn(pasos, e.key)) {
    e.preventDefault();
    pizarra?.navegar(...pasos[e.key]);
  }
}, true);
window.addEventListener("beforeunload", e => {
  if (!copiaActiva) return;
  pizarra?.guardar();
  if (copiaActiva.pendiente) e.preventDefault();
});

function alternarVistaPizarra() {
  mostrarPizarra(vistaPizarra === "ampliada" ? "lateral" : "ampliada");
  $("alternar-pizarra").focus({ preventScroll: true });
}

$("alternar-pizarra").addEventListener("click", alternarVistaPizarra);
$("cerrar-pizarra").addEventListener("click", cerrarPizarra);
dialogoPizarra.addEventListener("cancel", (event) => {
  event.preventDefault();
  alternarVistaPizarra();
});
$("reintentar-pizarra").addEventListener("click", () => {
  pizarra?.guardar();
  if (copiaActiva) copiaActiva.guardar();
  else guardar(clavePizarra);
});

$("capitulos").addEventListener("change", (event) => {
  const selector = event.target;
  if (selector.value) irPagina(Number(selector.value));
  selector.value = "";
});

async function cargarIndice() {
  try {
    const indice = (await motor.obtenerIndice()).filter((item) => item.pagina);
    if (!indice.length) return;
    const selector = $("capitulos");
    for (const { titulo, pagina, nivel } of indice) {
      const opcion = elemento("option", "", "  ".repeat(Math.min(nivel, 4)) + titulo);
      opcion.value = pagina;
      selector.append(opcion);
    }
    selector.hidden = false;
  } catch {
    // The page field remains available when a PDF has no usable outline.
  }
}

function vaciarCola() {
  pizarra?.guardar();
  for (const clave of guardados.keys()) guardar(clave);
}

$("reintentar").addEventListener("click", vaciarCola);
window.addEventListener("pagehide", vaciarCola);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) vaciarCola();
});
window.addEventListener("keydown", (event) => {
  if (!motor || event.defaultPrevented) return;
  if (event.key === "Escape" && hoja.dataset.modo !== "lectura") {
    cambiarModo("lectura");
    return;
  }
  if (event.target !== bandeja) return;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    irPagina(pagina + (event.key === "ArrowLeft" ? -1 : 1));
  }
});

new ResizeObserver(() => {
  clearTimeout(timerZoom);
  timerZoom = setTimeout(() => renderizar(), 120);
}).observe(bandeja);

async function iniciar() {
  const estado = $("estado-libros");
  try {
    const id = new URL(location.href).searchParams.get("id");
    const { libros } = await solicitar("/api/libros");
    if (!id) {
      mostrarEstante(libros);
      estado.hidden = true;
      return;
    }
    libro = libros.find((actual) => actual.id === id);
    if (!libro) throw new Error("El libro no está en esta biblioteca.");
    $("titulo-libro").textContent = libro.titulo;
    $("autor-libro").textContent = libro.autor + " · " + (idiomas[libro.idioma] || libro.idioma);
    document.querySelector(".volver-libros").href = "./index.html#" + encodeURIComponent(libro.id);
    document.title = libro.titulo + " · Biblioteca de repasos";
    for (const mapa of libro.mapas || []) {
      selectorPizarra.append(new Option("Mapa · " + mapa.rango, mapa.id));
    }
    $("mapas-libro").hidden = !libro.mapas?.length;
    $("total-paginas").textContent = "de " + libro.paginas;
    $("numero-pagina").max = libro.paginas;
    bandeja.setAttribute("aria-busy", "true");
    $("lector").hidden = false;
    estado.hidden = true;
    $("estado-pagina").textContent = "Abriendo " + libro.titulo + "…";
    $("estado-pagina").hidden = false;

    const [lectura, { MotorPDF }] = await Promise.all([
      solicitar("/api/lectura?id=" + encodeURIComponent(id)),
      import("./pdf.js?v=nitidez-2"),
    ]);
    lectura.anotaciones.forEach((nota) => anotaciones.set(nota.id, nota));
    if (lectura.pizarra) escenaPizarra = lectura.pizarra;
    recuperarBorradores(lectura);
    $("boton-pizarra").disabled = false;
    vaciarCola();
    motor = await MotorPDF.abrir(libro.archivo);
    const solicitada = new URL(location.href).searchParams.get("pagina");
    pagina = /^[1-9]\d*$/.test(solicitada) && Number(solicitada) <= motor.paginas
      ? Number(solicitada) : Math.min(motor.paginas, Math.max(1, lectura.pagina));
    if (pagina !== lectura.pagina) guardarCola("pagina", { accion: "pagina", pagina });
    $("numero-pagina").max = motor.paginas;
    $("total-paginas").textContent = "de " + motor.paginas;
    actualizarLista();
    await renderizar(true);
    cargarIndice();
    const mapaSolicitado = new URL(location.href).searchParams.get("mapa");
    if (mapaSolicitado) {
      const mapa = (libro.mapas || []).find((m) => m.id === mapaSolicitado);
      if (mapa) {
        mostrarMargen(false);
        $("libro-pizarra").textContent = libro.titulo;
        mostrarPizarra("lateral");
        void cargarPizarra(mapa);
      }
    }
  } catch (error) {
    estado.replaceChildren(elemento("span", "", error.message || "No se pudo abrir la lectura."), document.createTextNode(" "));
    const reintentar = elemento("button", "accion", "Reintentar");
    reintentar.type = "button";
    reintentar.addEventListener("click", () => location.reload());
    estado.append(reintentar);
  }
}

iniciar();
