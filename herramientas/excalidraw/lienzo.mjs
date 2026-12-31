import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const metricas = JSON.parse(readFileSync(new URL("metricas.json", import.meta.url)));
const tinta = "#14283a";
const redondeo = { type: 2 };
const red = (n) => Math.round(n * 100) / 100;
const hash = (s) => createHash("sha1").update(s).digest("hex");

export function campos(obj, permitidos, nombre) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj))
    throw Error("Se esperaba un objeto en " + nombre);
  for (const k of Object.keys(obj))
    if (!permitidos.includes(k)) throw Error("Campo desconocido en " + nombre + ": " + k);
}
export function cadena(s, nombre, max = 64, lineas = 1) {
  if (
    typeof s !== "string" ||
    !s.trim() ||
    s.length > max ||
    /[\r\t]/.test(s) ||
    s.split("\n").length > lineas ||
    s.split("\n").some((l) => !l.trim())
  )
    throw Error(`${nombre}: usa de 1 a ${lineas} líneas y hasta ${max} caracteres.`);
  return s.trim();
}
export function lista(a, nombre, min = 1, max = Infinity) {
  if (!Array.isArray(a) || a.length < min || a.length > max)
    throw Error(`${nombre}: se espera una lista de ${min} a ${max} entradas.`);
  return a;
}

export function medir(s, familia, tam) {
  return Math.max(
    ...s.split("\n").map((linea) =>
      [...linea].reduce((w, c) => {
        const avance = metricas[familia][metricas.chars.indexOf(c)] ?? 860;
        return w + (avance * tam) / 1000;
      }, 0),
    ),
  );
}

function luz(hex) {
  const [r, g, b] = hex
    .slice(1)
    .match(/../g)
    .map((c) => {
      const x = parseInt(c, 16) / 255;
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// El amarillo de la muestra necesita una variante oscura sobre papel claro.
function trazo(color, papel, minimo = 3.2) {
  while ((luz(papel) + 0.05) / (luz(color) + 0.05) < minimo) {
    color =
      "#" +
      color
        .slice(1)
        .match(/../g)
        .map((c) =>
          Math.floor(parseInt(c, 16) * 0.93)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("");
  }
  return color;
}

export function crearLienzo(tokens, receta, leerFigura, resolverEnlace) {
  const papel = receta.papel ?? tokens.papel_base;
  if (![tokens.papel_base, tokens.papel_alternativo_calido].includes(papel))
    throw Error("Papel fuera del catálogo.");
  const {
    manuscrita_principal: mano,
    display_anclas: display,
    mono_codigo_y_formulas: mono,
  } = tokens.tipografia_excalidraw_018;
  const {
    roughness_predominante: roughness,
    grosores_jerarquia_ramas: grosores,
    max_lineas_recomendadas_por_nota: limite,
  } = tokens.trazo_y_rugosidad;
  const paleta = tokens.paleta_notas_por_rol;
  const escena = {
    type: "excalidraw",
    version: 2,
    source: "https://excalidraw.com",
    elements: [],
    appState: { viewBackgroundColor: papel, gridSize: 20, gridModeEnabled: false },
    files: {},
  };
  let frameId = null;
  const nombres = new Set();
  const cajas = [];
  function agregar(id, type, x, y, width, height, estilo = {}) {
    id = frameId ? frameId + "-" + id : id;
    const seed = parseInt(hash(id).slice(0, 7), 16);
    const elemento = {
      id,
      type,
      x: red(x),
      y: red(y),
      width: red(width),
      height: red(height),
      angle: 0,
      strokeColor: tinta,
      backgroundColor: "transparent",
      fillStyle: "solid",
      strokeWidth: 2,
      strokeStyle: "solid",
      roughness,
      opacity: 100,
      groupIds: [],
      frameId,
      roundness: null,
      seed,
      version: 1,
      versionNonce: seed,
      isDeleted: false,
      boundElements: null,
      updated: 1,
      link: null,
      locked: false,
      ...estilo,
    };
    escena.elements.push(elemento);
    return elemento;
  }
  // Reservar la superficie de lectura, sin contar subrayados y fondos intencionales.
  function reservar(id, x, y, w, h) {
    const otro = cajas.find((b) => Math.abs(x - b.x) < (w + b.w) / 2 && Math.abs(y - b.y) < (h + b.h) / 2);
    if (otro) throw Error(`Solapamiento de ${id} y ${otro.id}. Abrevia el texto o divide la zona.`);
    cajas.push({ id, x, y, w, h });
  }
  function marco(id, name, x, y, width, height, contenido) {
    if (nombres.has(name)) throw Error("Zona repetida: " + name);
    nombres.add(name);
    frameId = id;
    const inicio = escena.elements.length;
    contenido();
    frameId = null;
    for (const el of escena.elements.slice(inicio)) {
      const puntos = el.points ?? [
        [0, 0],
        [el.width, el.height],
      ];
      if (
        puntos.some(
          ([dx, dy]) => Math.abs(el.x + dx - x) > width / 2 + 1 || Math.abs(el.y + dy - y) > height / 2 + 1,
        )
      )
        throw Error("Elemento fuera del marco: " + el.id);
    }
    agregar(id, "frame", x - width / 2, y - height / 2, width, height, {
      name,
      strokeColor: "#bbb",
      roughness: 0,
      customData: { zonaMapa: true },
    });
  }
  function texto(id, s, x, y, { voz = mano, tam = 26, max = Infinity, color = tinta, grupo } = {}) {
    const fontFamily = voz.fontFamily;
    const width = medir(s, fontFamily, tam);
    if (width > max) throw Error(`Texto demasiado ancho en ${id}: «${s}». Abrevia o separa las líneas.`);
    const lineHeight = 1.25,
      height = tam * lineHeight * s.split("\n").length;
    reservar(id, x, y, width, height);
    return agregar(id, "text", x - width / 2, y - height / 2, width, height, {
      text: s,
      originalText: s,
      fontFamily,
      fontSize: tam,
      strokeColor: color,
      textAlign: "center",
      verticalAlign: "top",
      containerId: null,
      lineHeight,
      autoResize: true,
      groupIds: grupo ? [grupo] : [],
    });
  }
  function ancla(id, s, x, y, max, tam = display.tamanos_px[2], color = tinta) {
    const size = Math.min(tam, Math.floor(max / medir(s, display.fontFamily, 1)));
    if (size < Math.min(tam, 50)) throw Error("Abrevia el título: " + s);
    return texto(id, s, x, y, { voz: display, tam: size, color, max });
  }
  function curva(id, puntos, color, strokeWidth, type = "arrow", extra = {}) {
    const [x, y] = puntos[0];
    const xs = puntos.map((p) => p[0]),
      ys = puntos.map((p) => p[1]);
    const libre = type === "freedraw";
    return agregar(id, type, x, y, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), {
      strokeColor: color,
      strokeWidth,
      points: puntos.map(([a, b]) => [red(a - x), red(b - y)]),
      lastCommittedPoint: null,
      ...(libre
        ? { pressures: [], simulatePressure: true }
        : {
            roundness: redondeo,
            startBinding: null,
            endBinding: null,
            startArrowhead: null,
            endArrowhead: type === "arrow" ? "arrow" : null,
          }),
      ...extra,
    });
  }
  function divisor(id, x, y, dx, dy, color, ancho = 4, extra = {}) {
    const largo = Math.hypot(dx, dy);
    const pts = Array.from({ length: 45 }, (_, i) => {
      const t = i / 44,
        onda = Math.sin(t * 3 * Math.PI) * 2.5 + Math.sin(t * 8 * Math.PI);
      return [x + dx * t - (onda * dy) / largo, y + dy * t + (onda * dx) / largo];
    });
    curva(id, pts, color, ancho, "freedraw", extra);
  }
  function nota(id, dato, x, y, max, marcador = false) {
    campos(dato, ["rol", "texto"], "nota");
    const s = cadena(dato.texto, "nota", 128, limite);
    const rol = dato.rol ?? "intuicion_o_idea";
    if (!Object.hasOwn(paleta, rol)) throw Error("Rol de nota desconocido: " + rol);
    const grupo = (frameId ?? "mapa") + "-grupo-" + id;
    const w = medir(s, mano.fontFamily, 30) + 48,
      h = 37.5 * s.split("\n").length + 34;
    if (marcador) divisor(id + "-marca", x - w / 2, y + 6, w, 0, paleta[rol], 14, { groupIds: [grupo] });
    else
      agregar(id + "-papel", "rectangle", x - w / 2, y - h / 2, w, h, {
        backgroundColor: paleta[rol],
        strokeColor: tinta,
        strokeWidth: 1,
        groupIds: [grupo],
      });
    texto(id, s, x, y, { max: max - 48, grupo, tam: 30 });
  }
  function figura(id, ruta, x, y, maxW, maxH) {
    const { datos, aspecto, mimeType, ...dimensiones } = leerFigura(ruta);
    const width = Math.min(maxW, maxH * aspecto),
      height = width / aspecto;
    const fileId = hash(datos);
    escena.files[fileId] ??= {
      id: fileId,
      mimeType,
      ...dimensiones,
      created: 1,
      dataURL: "data:" + mimeType + ";base64," + Buffer.from(datos).toString("base64"),
    };
    reservar(id, x, y, width, height);
    agregar(id, "image", x - width / 2, y - height / 2, width, height, {
      fileId,
      status: "saved",
      scale: [1, 1],
      crop: null,
      strokeColor: "transparent",
      customData: { recurso: ruta },
    });
  }
  function tarjeta(id, item, x, y, w, h) {
    const link = resolverEnlace(item);
    reservar(id, x, y, w, h);
    agregar(id, "embeddable", x - w / 2, y - h / 2, w, h, {
      link,
      roundness: { type: 3 },
      backgroundColor: paleta.formula_o_enlace,
      customData: { tarjetaLocal: true },
    });
  }
  return {
    escena,
    agregar,
    reservar,
    leerFigura,
    marco,
    texto,
    ancla,
    curva,
    divisor,
    nota,
    figura,
    tarjeta,
    grosores,
    tinta,
    paleta,
    mano,
    display,
    mono,
    anillos: tokens.paleta_anillos_radial,
    ramas: tokens.paleta_ramas_mapa_mental.map((c) => trazo(c, papel)),
    // El color de estas ramas también es tinta sobre los dos anillos superpuestos.
    tintasAtlas: tokens.paleta_ramas_mapa_mental.map((c) => trazo(c, "#d3d3d0", 4.6)),
  };
}
