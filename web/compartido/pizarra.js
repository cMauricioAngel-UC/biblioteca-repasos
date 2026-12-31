import { archivosUsados, cargarImagenes, subirAdjunto, urlAdjunto } from "../libros/adjuntos-pizarra.js";

const vendor = "/web/taller/vendor/excalidraw/";
const clavePlantillas = (typeof prefijoDemo === "string" ? prefijoDemo : "") + "biblioteca-excalidraw:plantillas";
let biblioteca;
let visorPdf;

export function cargarBiblioteca() {
  if (biblioteca) return biblioteca;
  window.EXCALIDRAW_ASSET_PATH = location.origin + vendor;
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = vendor + "index.css";
  biblioteca = Promise.all([import(vendor + "editor.js"), new Promise((resolve, reject) => {
    css.onload = resolve;
    css.onerror = reject;
    document.head.append(css);
  })]).then(([modulo]) => modulo.default).catch(error => {
    css.remove();
    biblioteca = undefined;
    throw error;
  });
  return biblioteca;
}

// Aceptar solo un identificador de video. No pasar parámetros ni HTML del archivo al iframe.
export function videoYouTube(valor) {
  try {
    const url = new URL(valor);
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) return null;
    const host = url.hostname;
    let id;
    if (host === "youtu.be") id = url.pathname.slice(1);
    else if (["youtube.com", "www.youtube.com", "m.youtube.com", "www.youtube-nocookie.com"].includes(host)) {
      id = url.pathname === "/watch" ? url.searchParams.get("v")
        : url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)$/)?.[1];
    }
    return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? "https://www.youtube-nocookie.com/embed/" + id : null;
  } catch { return null; }
}

function estiloEscena({ viewBackgroundColor, gridSize }) {
  return { viewBackgroundColor, gridSize };
}

function firmaEscena(elements, files, appState) {
  return JSON.stringify({
    elements: elements.map(({ updated, version, versionNonce, baseline, ...elemento }) => {
      // Las métricas de un texto pueden cambiar al terminar de cargar sus fuentes.
      if (elemento.type === "text") delete elemento.width;
      if (!elemento.boundElements?.length) delete elemento.boundElements;
      return elemento;
    }),
    files,
    appState: estiloEscena(appState),
  });
}

function cargarPlantillas() {
  try {
    const valor = JSON.parse(localStorage.getItem(clavePlantillas));
    return Array.isArray(valor) ? valor : [];
  } catch {
    return [];
  }
}

/** Monta un editor local sin crear UI exterior. La persistencia pertenece al llamador.
 * modo explore mantiene navegación/zoom y bloquea las ediciones.
 */
export async function montarPizarra(contenedor, opciones = {}) {
  const { libro, escena = { elements: [], files: {} }, nombre = "Pizarra",
    modo = "editable", tema, onChange: actualizar = () => {}, encuadrarAlAbrir = false,
    prepararDialogoNativo: prepararExterno = () => {}, filtrarEscena = (escena) => escena } = opciones;
  function prepararDialogoNativo() {
    contenedor.dispatchEvent(new CustomEvent("pizarra-dialogo-nativo", { bubbles: true }));
    prepararExterno();
  }
  const soloLectura = modo === "explore";
  cargarEstilos();
  const [lib, archivos] = await Promise.all([cargarBiblioteca(), libro ? cargarImagenes(libro, escena.files || {}) : Promise.resolve(escena.files || {})]);
  validarArchivos(archivos);
  const crear = window.React.createElement;
  const eventos = new AbortController();
  let api;
  let timer;
  let cuadro;
  let anterior;
  let adjuntando = false;
  let huboInteraccion = false;
  let primerEncuadre = encuadrarAlAbrir;
  function encuadrar(zona) {
    if (!api) return;
    const todos = api.getSceneElements();
    const marco = zona && todos.find(e => e.type === "frame" && e.id === zona);
    const detalle = !marco && zona ? todos.filter(e => e.customData?.detalleMapa === zona) : [];
    const objetivo = marco ? [marco] : detalle.length ? detalle : todos;
    if (!objetivo.length) return;
    if (!opciones.sesion) return api.scrollToContent(objetivo, { fitToContent: true });
    // Reservar la superficie que ocupan las herramientas. El paso nativo de 10 %
    // deja mucho espacio vacío en mapas grandes si no se precisa el mínimo.
    const {width, height} = api.getAppState();
    const [x1, y1, x2, y2] = lib.getCommonBounds(objetivo);
    const atlas = opciones.abrirPagina && soloLectura;
    const top = atlas ? (width > 740 ? 44 : 50) : soloLectura ? 67 : width > 740 ? 102 : 78;
    const bottom = atlas ? (width > 740 ? 50 : 78) : width > 740 ? 58 : 85;
    const ajuste = Math.min(1.5, (width - 30) / (x2 - x1), (height - top - bottom) / (y2 - y1));
    // El ajuste nativo se detiene en 10 %. Para el panorama del libro en móvil
    // centramos la cámara en coordenadas de escena, sin cambiar los elementos.
    if (opciones.abrirPagina && ajuste > 0 && ajuste < .1) {
      api.updateScene({ appState: {
        zoom: { value: ajuste },
        scrollX: width / (2 * ajuste) - (x1 + x2) / 2,
        scrollY: (height + top - bottom) / (2 * ajuste) - (y1 + y2) / 2,
      } });
      return;
    }
    api.scrollToContent(objetivo, { fitToViewport: true, canvasOffsets: {top,bottom,left:0,right:0},
      minZoom: Math.max(.1, ajuste), maxZoom: Math.max(.1, ajuste) });
  }
  function guardar() {
    clearTimeout(timer);
    if (soloLectura || !api || anterior === undefined || !huboInteraccion || !contenedor.querySelector(".excalidraw")) return;
    const elements = api.getSceneElements();
    const files = libro ? archivosUsados(libro, elements, api.getFiles()) : api.getFiles();
    const appState = estiloEscena(api.getAppState());
    const contenido = firmaEscena(elements, files, appState);
    if (contenido === anterior) return;
    anterior = contenido;
    actualizar(filtrarEscena(JSON.parse(JSON.stringify({ elements, files, appState }))));
  }

  function mostrarRecurso(elemento, estado) {
    const url = recursoLocal(elemento.link, libro);
    const youtube = videoYouTube(elemento.link);
    if (!url && !youtube) return crear("span", null, "Recurso no admitido");
    const activo = estado.activeEmbeddable;
    const abierto = activo?.element?.id === elemento.id && activo.state === "active";
    if (youtube) {
      const titulo = new URL(elemento.link).searchParams.get("titulo") || "Video de clase";
      if (!abierto) return tarjeta(elemento, "YouTube", titulo);
      return crear("iframe", { src: youtube, title: titulo, className: "recurso-local-pizarra",
        allow: "encrypted-media; picture-in-picture; fullscreen", allowFullScreen: true,
        referrerPolicy: "strict-origin-when-cross-origin", sandbox: "allow-scripts allow-same-origin allow-presentation" });
    }
    const pdf = /\.pdf$/i.test(url.pathname) || url.pathname === "/api/lectura/adjuntos";
    const video = /\.(mp4|webm)$/i.test(url.pathname);
    const imagen = /\.(svg|png|jpe?g|webp)$/i.test(url.pathname);
    const laminaHtml = url.pathname === "/web/editorial/lamina.html";
    const tipo = pdf ? "PDF" : video ? "Video" : (imagen || laminaHtml) ? "Lámina" : "Biblioteca";
    const nombre = url.searchParams.get("titulo") || url.searchParams.get("tema")
      || url.pathname.split("/").pop() || "Mis cursos";
    if (url.pathname === "/web/libros/index.html") {
      // En táctil el navegador extiende el área activa del botón más allá de su
      // borde. Cuando se dibuja sobre la copia, el gesto pertenece al lienzo.
      const interactiva = soloLectura || estado.activeTool.type === "selection";
      return crear("button", {
        className: "adjunto-pizarra tarjeta-mapa pagina-mapa",
        type: "button", style: { backgroundColor: elemento.backgroundColor,
          pointerEvents: interactiva ? "auto" : "none" },
        onPointerDown: e => e.stopPropagation(),
        onClick: e => {
          e.stopPropagation();
          if (!opciones.abrirPagina?.(url)) window.open(url.href, "_blank", "noopener");
        },
      }, nombre);
    }
    if (abierto) {
      if (video) return crear("video", { src: url.href, controls: true, playsInline: true,
        className: "recurso-local-pizarra", "aria-label": nombre });
      if (pdf) {
        visorPdf ??= window.React.lazy(() => {
          const href = new URL("../libros/pdf.css", import.meta.url).href;
          if (![...document.querySelectorAll('link[rel="stylesheet"]')].some(link => link.href.split("?")[0] === href)) {
            const stylesheet = document.createElement("link");
            stylesheet.rel = "stylesheet";
            stylesheet.href = href;
            document.head.append(stylesheet);
          }
          return import("../libros/visor-adjunto.js").then(({ VisorAdjunto }) => ({ default: VisorAdjunto }));
        });
        const espera = crear("p", { className: "adjunto-pizarra", role: "status" }, "Abriendo PDF…");
        return crear(window.React.Suspense, { fallback: espera }, crear(visorPdf, { key: url.href, url: url.href, nombre }));
      }
      if (imagen)
        return crear("a", { href: url.href, target: "_blank", rel: "noopener", className: "recurso-local-pizarra" },
          crear("img", { src: url.href, alt: nombre }));
      return crear("a", { href: url.href, target: "_blank", rel: "noopener", className: "adjunto-pizarra" }, "Abrir " + nombre);
    }
    return tarjeta(elemento, tipo, nombre);
  }

  function tarjeta(elemento, tipo, nombre) {
    // En lectura la herramienta mano intercepta el gesto de selección del editor.
    // Activar el mismo estado nativo con clic, toque o teclado.
    const accion = soloLectura ? {
      type: "button",
      onPointerDown: e => e.stopPropagation(),
      onClick: e => {
        e.stopPropagation();
        api.updateScene({ appState: { activeEmbeddable: { element: elemento, state: "active" } } });
      },
    } : {};
    if (elemento.customData?.tarjetaLocal) {
      return crear(soloLectura ? "button" : "div", {
        className: "adjunto-pizarra tarjeta-mapa",
        style: { backgroundColor: elemento.backgroundColor },
        ...accion,
      }, crear("strong", null, nombre), crear("span", null, soloLectura ?
        (tipo === "Biblioteca" ? "Abrir" : "Abrir " + tipo) : "Pulsa en el centro"));
    }
    return crear(soloLectura ? "button" : "div", { className: "adjunto-pizarra", ...accion },
      crear("span", null, tipo), crear("strong", null, nombre),
      crear("span", null, soloLectura ? "Abrir" : "Pulsa en el centro para abrir"));
  }

  const selectorPdf = document.createElement("input");
  selectorPdf.type = "file";
  selectorPdf.accept = "application/pdf,.pdf";
  selectorPdf.hidden = true;
  contenedor.after(selectorPdf);
  selectorPdf.addEventListener("change", async () => {
    const archivo = selectorPdf.files[0];
    selectorPdf.value = "";
    if (!archivo || !api || adjuntando) return;
    adjuntando = true;
    api.setToast({ message: "Guardando el PDF…" });
    try {
      const adjunto = await subirAdjunto(libro, archivo, archivo.name);
      if (eventos.signal.aborted) return;
      const estado = api.getAppState();
      const centro = lib.viewportCoordsToSceneCoords({
        clientX: estado.offsetLeft + estado.width / 2,
        clientY: estado.offsetTop + estado.height / 2,
      }, estado);
      const url = urlAdjunto(adjunto.url, libro);
      url.searchParams.set("titulo", adjunto.nombre || archivo.name);
      const width = 480;
      const height = 530;
      const [base] = lib.convertToExcalidrawElements([{
        type: "rectangle", x: centro.x - width / 2, y: centro.y - height / 2, width, height,
        strokeWidth: 1, strokeColor: "#495553", backgroundColor: "#f2f0e8", link: url.href,
      }]);
      const pdf = { ...base, type: "embeddable", link: url.pathname + url.search, validated: true };
      huboInteraccion = true;
      api.updateScene({
        elements: [...api.getSceneElementsIncludingDeleted(), pdf],
        appState: { selectedElementIds: { [pdf.id]: true } }, captureUpdate: lib.CaptureUpdateAction.IMMEDIATELY,
      });
      api.setToast({ message: "PDF añadido a la pizarra." });
    } catch (error) {
      if (!eventos.signal.aborted) api.setToast({ message: error.message, closable: true });
    } finally {
      adjuntando = false;
    }
  }, { signal: eventos.signal });

  function requiereAjuste() {
    const lienzo = contenedor.querySelector(".excalidraw");
    if (!api || !lienzo) return false;
    const { left, top } = lienzo.getBoundingClientRect();
    const { offsetLeft, offsetTop } = api.getAppState();
    return Math.abs(left - offsetLeft) > .25 || Math.abs(top - offsetTop) > .25;
  }

  function refrescar() {
    api?.refresh();
  }

  function alDesplazar() {
    if (cuadro !== undefined) return;
    cuadro = requestAnimationFrame(() => {
      cuadro = undefined;
      if (requiereAjuste()) refrescar();
    });
  }

  // Un clic puede llegar antes de la actualización del siguiente cuadro.
  contenedor.addEventListener("pointerdown", () => {
    huboInteraccion = true;
    if (requiereAjuste()) window.ReactDOM.flushSync(() => api.refresh());
  }, { capture: true, signal: eventos.signal });
  for (const tipo of ["keydown", "paste", "drop"]) {
    contenedor.addEventListener(tipo, () => { huboInteraccion = true; },
      { capture: true, signal: eventos.signal });
  }
  if (!soloLectura) {
    // El editor nativo calcula los saltos a partir de autoResize y width durante
    // input. Limitar solo la nota que se está escribiendo, antes de ese cálculo.
    contenedor.addEventListener("input", ({target}) => {
      if (!api || !target.matches("textarea.excalidraw-wysiwyg")) return;
      const estado = api.getAppState();
      // Al reeditar, editingTextElement puede ser una versión anterior de la nota.
      const texto = api.getSceneElements().find(e => e.id === estado.editingTextElement?.id);
      if (!texto || texto.containerId || texto.locked) return;
      const zoom = estado.zoom.value;
      const inicio = (texto.x + estado.scrollX) * zoom;
      const margen = estado.width <= 740 ? 48 : 16; // Herramientas laterales en móvil.
      const disponible = Math.floor((estado.width - Math.max(0, inicio) - margen) / zoom);
      const limite = Math.max(texto.fontSize * 2, Math.min(estado.width - margen, disponible));
      if (texto.autoResize ? target.scrollWidth <= limite : texto.width <= limite) return;
      target.wrap = "soft";
      target.style.whiteSpace = "pre-wrap";
      target.style.wordBreak = "break-word";
      lib.mutateElement(texto, { autoResize: false, width: limite });
    }, { capture: true, signal: eventos.signal });
  }
  const selectorEscena = document.createElement("input");
  selectorEscena.type = "file";
  selectorEscena.accept = ".excalidraw,application/json";
  selectorEscena.hidden = true;
  contenedor.after(selectorEscena);
  const mostrarError = (error) => api?.setToast({ message: error.message || "No se pudo completar la operación.", closable: true });
  selectorEscena.addEventListener("change", async () => {
    const archivo = selectorEscena.files[0];
    selectorEscena.value = "";
    if (!archivo) return;
    try {
      if (archivo.size > 32 * 1024 * 1024) throw new Error("La escena supera 32 MB.");
      await importarEscena(JSON.parse(await archivo.text()));
    } catch (error) { mostrarError(error); }
  }, { signal: eventos.signal });
  function obtenerEscena() {
    if (!api) return escena;
    const estado = api.getAppState();
    return JSON.parse(JSON.stringify({ type: "excalidraw", version: 2, source: location.origin,
      elements: api.getSceneElements(), files: api.getFiles(),
      appState: estiloEscena(estado) }));
  }
  async function importarEscena(datos) {
    if (soloLectura) throw new Error("Duplica la pizarra para editarla.");
    if (!datos || !Array.isArray(datos.elements) || (datos.type && datos.type !== "excalidraw"))
      throw new Error("Selecciona una escena .excalidraw válida.");
    if (!api) throw new Error("Espera a que se abra la pizarra.");
    const files = libro ? await cargarImagenes(libro, datos.files || {}) : datos.files || {};
    validarArchivos(files);
    const elements = lib.restoreElements(datos.elements, null);
    huboInteraccion = true;
    api.addFiles(Object.values(files));
    api.updateScene({ elements, appState: {
      viewBackgroundColor: datos.appState?.viewBackgroundColor || "#f2f0e8",
      gridSize: datos.appState?.gridSize ?? null,
    }, captureUpdate: lib.CaptureUpdateAction.IMMEDIATELY });
    api.scrollToContent(undefined, { fitToContent: true });
  }
  async function exportar(formato = "excalidraw") {
    const datos = obtenerEscena();
    let blob;
    if (formato === "excalidraw") blob = new Blob([JSON.stringify(datos, null, 2)], { type: "application/json" });
    else {
      const config = { ...datos, appState: { ...api.getAppState(), exportWithDarkMode: false, exportBackground: true }, exportPadding: 24 };
      if (formato === "svg") blob = new Blob([(await lib.exportToSvg(config)).outerHTML], { type: "image/svg+xml" });
      else if (formato === "png") blob = await lib.exportToBlob({ ...config, mimeType: "image/png", maxWidthOrHeight: 4096 });
      else throw new Error("Formato de exportación desconocido.");
    }
    if (!blob) throw new Error("No se pudo exportar la imagen.");
    const enlace = document.createElement("a");
    enlace.href = URL.createObjectURL(blob);
    enlace.download = nombre.replace(/[^\p{L}\p{N}._-]+/gu, "-") + "." + formato;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(enlace.href), 30000);
    return blob;
  }
  let resolverAPI;
  const listo = new Promise((resolve) => { resolverAPI = resolve; });
  const root = window.ReactDOM.createRoot(contenedor);
  const menu = lib.MainMenu;
  root.render(crear(lib.Excalidraw, {
    langCode: document.documentElement.lang === "en" ? "en" : "es-ES",
    ...(tema ? { theme: tema } : {}),
    name: nombre,
    viewModeEnabled: soloLectura,
    // El mismo lienzo pasa entre la columna lateral y el diálogo.
    detectScroll: false,
    handleKeyboardGlobally: false,
    autoFocus: false,
    initialData: {
      ...escena,
      files: archivos,
      libraryItems: cargarPlantillas(),
      scrollToContent: Boolean(escena.elements?.length),
      // Excalidraw invierte el papel claro bajo su tema oscuro; conservar los
      // fondos guardados y usar el papel nominal solo en lienzos sin fondo propio.
      appState: { ...escena.appState, viewBackgroundColor: escena.appState?.viewBackgroundColor || "#f2f0e8" },
    },
    UIOptions: {
      canvasActions: {
        loadScene: !soloLectura, saveToActiveFile: false, saveAsImage: true,
        export: { saveFileToDisk: true }, changeViewBackgroundColor: true, toggleTheme: true,
      },
    },
    validateEmbeddable: (enlace) => Boolean(recursoLocal(enlace, libro) || videoYouTube(enlace)),
    onLinkOpen: (elemento, evento) => {
      const url = recursoLocal(elemento.link, libro);
      if (!url && !videoYouTube(elemento.link)) evento.preventDefault();
      if (url?.pathname === "/web/libros/index.html" && opciones.abrirPagina?.(url)) evento.preventDefault();
    },
    renderEmbeddable: mostrarRecurso,
    excalidrawAPI: (control) => { api = control; resolverAPI(); },
    onLibraryChange: (plantillas) => {
      try {
        localStorage.setItem(clavePlantillas, JSON.stringify(plantillas));
      } catch {
        api?.setToast({ message: "El navegador no pudo guardar las plantillas.", closable: true });
      }
    },
    onChange: (elements, estado, files) => {
      if (estado.openDialog?.name === "ttd") prepararDialogoNativo();
      if (estado.isLoading) return;
      if (opciones.sesion) contenedor.classList.toggle("mapa-lejano", estado.zoom.value < .26);
      if (primerEncuadre && estado.width > 0 && elements.length) {
        primerEncuadre = false;
        requestAnimationFrame(() => {
          if (eventos.signal.aborted) return;
          // En lectura los títulos impresos identifican las zonas. El editor
          // conserva los controles nativos para seleccionar y renombrar marcos.
          if (soloLectura && opciones.sesion && elements.some(e => e.type === "frame" && e.customData?.zonaMapa)) {
            api.updateFrameRendering({ name: false, outline: false });
          }
          encuadrar();
        });
      }
      if (soloLectura) return;
      if (!huboInteraccion || anterior === undefined) {
        // Excalidraw normaliza escenas antiguas al abrirlas. Eso no es una edición.
        anterior = firmaEscena(elements, libro ? archivosUsados(libro, elements, files) : files, estado);
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(guardar, 180);
    },
  }, crear(menu, null,
    !soloLectura && crear(menu.DefaultItems.LoadScene),
    crear(menu.DefaultItems.Export),
    crear(menu.DefaultItems.SaveAsImage),
    crear(menu.DefaultItems.SearchMenu),
    crear(menu.DefaultItems.CommandPalette),
    crear(menu.Separator),
    !soloLectura && crear(menu.Item, { onSelect: () => selectorEscena.click() }, "Importar escena .excalidraw"),
    crear(menu.Item, { onSelect: () => exportar("excalidraw").catch(mostrarError) }, "Exportar escena .excalidraw"),
    crear(menu.Item, { onSelect: () => exportar("png").catch(mostrarError) }, "Exportar imagen PNG"),
    crear(menu.Item, { onSelect: () => exportar("svg").catch(mostrarError) }, "Exportar imagen SVG"),
    !soloLectura && crear(menu.Item, { onSelect: () => {
      prepararDialogoNativo();
      api?.updateScene({ appState: { openDialog: { name: "ttd", tab: "mermaid" } } });
    } }, "Crear diagrama editable"),
    !soloLectura && libro && crear(menu.Item, { onSelect: () => selectorPdf.click() }, "Adjuntar PDF"),
    crear(menu.Separator),
    crear(menu.DefaultItems.Help),
    !soloLectura && crear(menu.DefaultItems.ClearCanvas),
    crear(menu.Separator),
    crear(menu.DefaultItems.ToggleTheme),
    !soloLectura && crear(menu.DefaultItems.ChangeCanvasBackground))));
  window.addEventListener("scroll", alDesplazar, {
    capture: true, passive: true, signal: eventos.signal,
  });
  await listo;
  return {
    guardar,
    refrescar,
    get api() { return api; },
    navegar(dx = 0, dy = 0) {
      if (!api) return;
      const estado = api.getAppState();
      api.updateScene({ appState: { scrollX: estado.scrollX + dx / estado.zoom.value, scrollY: estado.scrollY + dy / estado.zoom.value } });
    },
    encuadrar,
    obtenerEscena,
    importarEscena,
    exportar,
    cerrar() {
      eventos.abort();
      cancelAnimationFrame(cuadro);
      guardar();
      selectorPdf.remove();
      selectorEscena.remove();
      root.unmount();
    },
  };
}

let estilosCargados = false;
function cargarEstilos() {
  if (estilosCargados) return;
  estilosCargados = true;
  const enlace = document.createElement("link");
  enlace.rel = "stylesheet";
  enlace.href = new URL("./pizarra.css", import.meta.url).href;
  document.head.append(enlace);
}

/** Solo rutas del mismo servidor: nunca se incrustan URLs externas ni HTML arbitrario. */
export function recursoLocal(valor, libro) {
  if (!valor) return null;
  try {
    const url = new URL(valor, location.href);
    if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) return null;
    if (libro && urlAdjunto(valor, libro)) return url;
    if (url.username || url.password || /%2e|%2f|%5c/i.test(url.pathname)) return null;
    if (url.pathname === "/web/libros/index.html" && !url.hash &&
        url.searchParams.getAll("id").length === 1 && url.searchParams.getAll("pagina").length === 1 &&
        /^[a-z0-9-]+$/.test(url.searchParams.get("id")) && /^[1-9]\d{0,5}$/.test(url.searchParams.get("pagina")))
      return url;
    if (url.pathname === "/web/editorial/lamina.html" && !url.hash &&
        url.searchParams.getAll("id").length === 1 &&
        /^[a-z0-9-]+$/.test(url.searchParams.get("id")))
      return url;
    if (/^\/recursos\/.*\.(pdf|svg|png|jpe?g|webp|mp4|webm)$/i.test(url.pathname)) return url;
    if (/^\/libros\/[^/]+\.pdf$/i.test(url.pathname)) return url;
    if (["/", "/web/opcion-c/", "/web/opcion-c/index.html", "/web/index.html"].includes(url.pathname)) return url;
    return null;
  } catch { return null; }
}

/** Mueve el mismo nodo al diálogo; no recrea React ni pierde historial/zoom/selección. */
export function conectarExpansion(contenedor, control, boton, titulo = "Pizarra", cambio = () => {}) {
  cargarEstilos();
  const marcador = document.createComment("posición de pizarra");
  contenedor.before(marcador);
  const dialogo = document.createElement("dialog");
  dialogo.className = "pizarra-compartida-dialogo";
  const cabecera = document.createElement("div");
  cabecera.className = "pizarra-compartida-cabecera";
  const nombre = document.createElement("h2");
  nombre.textContent = titulo;
  nombre.id = "titulo-pizarra-" + Math.random().toString(36).slice(2);
  dialogo.setAttribute("aria-labelledby", nombre.id);
  dialogo.id = nombre.id + "-dialogo";
  boton?.setAttribute("aria-haspopup", "dialog");
  boton?.setAttribute("aria-controls", dialogo.id);
  const cerrar = document.createElement("button");
  cerrar.type = "button";
  cerrar.textContent = "Cerrar pizarra";
  cabecera.append(nombre, cerrar);
  const zona = document.createElement("div");
  zona.className = "pizarra-compartida-zona";
  dialogo.append(cabecera, zona);
  document.body.append(dialogo);
  let foco;
  const restaurar = () => {
    if (marcador.parentNode && contenedor.parentNode === zona) marcador.after(contenedor);
    cambio(false);
    boton?.setAttribute("aria-expanded", "false");
    requestAnimationFrame(() => { control.refrescar(); foco?.focus({ preventScroll: true }); });
  };
  function abrir() {
    if (dialogo.open) return;
    foco = document.activeElement;
    contenedor.hidden = false;
    zona.append(contenedor);
    cambio(true);
    dialogo.showModal();
    boton?.setAttribute("aria-expanded", "true");
    cerrar.focus();
    requestAnimationFrame(() => control.refrescar());
  }
  const abrirNativo = () => { if (dialogo.open) dialogo.close(); };
  contenedor.addEventListener("pizarra-dialogo-nativo", abrirNativo);
  cerrar.addEventListener("click", () => dialogo.close());
  dialogo.addEventListener("cancel", (evento) => { evento.preventDefault(); dialogo.close(); });
  dialogo.addEventListener("keydown", (evento) => {
    if (evento.key === "Escape") { evento.stopPropagation(); evento.preventDefault(); dialogo.close(); }
  }, { capture: true });
  dialogo.addEventListener("close", restaurar);
  boton?.setAttribute("aria-expanded", "false");
  boton?.addEventListener("click", abrir);
  return {
    abrir,
    cerrar() {
      boton?.removeEventListener("click", abrir);
      boton?.removeAttribute("aria-controls");
      boton?.removeAttribute("aria-haspopup");
      contenedor.removeEventListener("pizarra-dialogo-nativo", abrirNativo);
      if (dialogo.open) dialogo.close();
      restaurar();
      marcador.remove();
      dialogo.remove();
    },
  };
}

function validarArchivos(archivos) {
  for (const archivo of Object.values(archivos)) {
    if (archivo.dataURL && !/^data:image\/(png|jpe?g|webp|gif|svg\+xml);/i.test(archivo.dataURL))
      throw new Error("Las imágenes de la escena deben estar incluidas como datos locales.");
  }
}
