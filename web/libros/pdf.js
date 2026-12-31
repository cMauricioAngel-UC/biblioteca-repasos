const pdfjsLib = await import("./vendor/build/pdf.min.mjs");

const moduloURL = import.meta.url;
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "./vendor/build/pdf.worker.min.mjs",
  moduloURL,
).href;

const recursos = {
  cMapUrl: new URL("./vendor/cmaps/", moduloURL).href,
  cMapPacked: true,
  standardFontDataUrl: new URL("./vendor/standard_fonts/", moduloURL).href,
  wasmUrl: new URL("./vendor/wasm/", moduloURL).href,
  iccUrl: new URL("./vendor/iccs/", moduloURL).href,
  imageResourcesPath: new URL("./vendor/image_decoders/", moduloURL).href,
};

const renderizados = new WeakMap();

/** Motor local PDF.js. `url` debe ser accesible desde el mismo servidor. */
export class MotorPDF {
  #documento;
  #tarea;

  constructor(documento, tarea) {
    this.#documento = documento;
    this.#tarea = tarea;
  }

  static async abrir(url) {
    const tarea = pdfjsLib.getDocument({ url, ...recursos });
    return new MotorPDF(await tarea.promise, tarea);
  }

  get paginas() {
    return this.#documento.numPages;
  }

  cerrar() {
    return this.#tarea.destroy();
  }

  async renderizar(numero, contenedor, anchoCSS) {
    if (!(contenedor instanceof Element)) {
      throw new TypeError("contenedor debe ser un elemento del DOM");
    }
    if (!Number.isInteger(numero) || numero < 1 || numero > this.paginas) {
      throw new RangeError(`Página fuera de rango: ${numero}`);
    }
    if (!Number.isFinite(anchoCSS) || anchoCSS <= 0) {
      throw new RangeError("anchoCSS debe ser un número positivo");
    }

    const version = (renderizados.get(contenedor) || 0) + 1;
    renderizados.set(contenedor, version);

    const pagina = await this.#documento.getPage(numero);
    const vistaBase = pagina.getViewport({ scale: 1 });
    const escala = anchoCSS / vistaBase.width;
    const viewport = pagina.getViewport({ scale: escala });
    // Reduce el suavizado perceptible en pantallas de densidad normal.
    const limiteCanvas = Math.sqrt(20_000_000 / (viewport.width * viewport.height));
    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 2, limiteCanvas);
    const paginaDOM = document.createElement("div");
    paginaDOM.className = "pdf-pagina";
    paginaDOM.style.width = `${viewport.width}px`;
    paginaDOM.style.height = `${viewport.height}px`;
    paginaDOM.style.setProperty("--total-scale-factor", escala * (viewport.userUnit || 1));

    const canvas = document.createElement("canvas");
    canvas.className = "pdf-pagina__canvas";
    canvas.width = Math.ceil(viewport.width * dpr);
    canvas.height = Math.ceil(viewport.height * dpr);
    canvas.style.width = `${viewport.width}px`;
    canvas.style.height = `${viewport.height}px`;

    const capaTexto = document.createElement("div");
    capaTexto.className = "textLayer pdf-capa-texto";
    paginaDOM.append(canvas, capaTexto);

    const contexto = canvas.getContext("2d", { alpha: false });
    if (!contexto) throw new Error("No se pudo crear el contexto del canvas");

    const tareaCanvas = pagina.render({
      canvasContext: contexto,
      viewport,
      transform: dpr === 1 ? null : [dpr, 0, 0, dpr, 0, 0],
      intent: "display",
    });
    const textLayer = new pdfjsLib.TextLayer({
      textContentSource: pagina.streamTextContent({
        includeMarkedContent: true,
        disableNormalization: false,
      }),
      container: capaTexto,
      viewport,
    });

    await Promise.all([tareaCanvas.promise, textLayer.render()]);

    // Solo la solicitud más reciente puede reemplazar la página visible.
    // El render se prepara fuera del contenedor para evitar estados parciales.
    if (renderizados.get(contenedor) === version) {
      contenedor.replaceChildren(paginaDOM);
    }

    return { viewport, capaTexto };
  }

  async obtenerIndice() {
    const marcadores = await this.#documento.getOutline();
    if (!marcadores?.length) return [];

    const resultado = [];
    const recorrer = async (nodos, nivel) => {
      for (const nodo of nodos) {
        let pagina = null;
        try {
          const destino = typeof nodo.dest === "string"
            ? await this.#documento.getDestination(nodo.dest)
            : nodo.dest;
          const referencia = Array.isArray(destino) ? destino[0] : null;
          if (Number.isInteger(referencia)) pagina = referencia + 1;
          else if (referencia) pagina = (await this.#documento.getPageIndex(referencia)) + 1;
        } catch {
          // Un marcador sin destino resoluble sigue siendo útil como etiqueta.
        }
        resultado.push({ titulo: nodo.title || "Sin título", pagina, nivel });
        if (nodo.items?.length) await recorrer(nodo.items, nivel + 1);
      }
    };
    await recorrer(marcadores, 0);
    return resultado;
  }
}
