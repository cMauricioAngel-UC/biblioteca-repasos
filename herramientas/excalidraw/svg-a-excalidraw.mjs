// Adapta ilustraciones SVG estáticas (p. ej. generadas en Gemini Canvas) al aspecto nativo
// de Excalidraw: convierte trazos de tinta en `freedraw` / `line` / `ellipse` nativos,
// eleva todos los `<text>` a `Excalifont` editable, y conserva debajo únicamente las manchas
// pastel de acuarela y las siluetas sólidas complejas (como la copa de Rubin o Kanizsa).
import { createHash } from "node:crypto";
import { medir } from "./lienzo.mjs";

const hash = (s) => createHash("sha1").update(s).digest("hex").slice(0, 12);
const red = (n) => Math.round(n * 100) / 100;

function ruido(clave) {
  const hex = createHash("sha1").update(String(clave)).digest("hex");
  return parseInt(hex.slice(0, 8), 16) / 0xffffffff;
}

function luminancia(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(hex || "")) return 1;
  const ch = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

function esTintaOscura(hex) {
  return /^#[0-9a-f]{6}$/i.test(hex || "") && luminancia(hex) < 0.35;
}

function decodificarXml(s) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function parsearAtributos(texto) {
  const attrs = {};
  for (const m of texto.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attrs[m[1]] = m[2] ?? m[3] ?? "";
  }
  return attrs;
}

function aCadenaAtributos(attrs) {
  return Object.entries(attrs)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${k}="${String(v).replace(/"/g, "&quot;")}"`)
    .join(" ");
}

// Convierte un atributo `d` de SVG (M/m, L/l, H/h, V/v, C/c, S/s, Q/q, T/t, Z/z) en subrutas
// muestreadas con leve pulso manual en segmentos rectos largos.
function muestrearRutaSvg(d, semilla) {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return [];
  const subrutas = [];
  let actual = null;
  let cx = 0,
    cy = 0,
    sx = 0,
    sy = 0;
  let prevC2x = 0,
    prevC2y = 0,
    prevQ1x = 0,
    prevQ1y = 0;
  let cmd = "";
  let i = 0;
  let segIdx = 0;

  const num = () => Number(tokens[i++]);
  const hayNum = () => i < tokens.length && !/^[a-zA-Z]$/.test(tokens[i]);

  function empujarLinea(x1, y1, x2, y2) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    if (dist < 0.2) return;
    const pasos = Math.max(1, Math.min(14, Math.ceil(dist / 22)));
    const nx = -(y2 - y1) / dist;
    const ny = (x2 - x1) / dist;
    const arco = (ruido(`${semilla}-b-${segIdx++}`) - 0.5) * Math.min(1.6, dist * 0.025);
    for (let k = 1; k <= pasos; k++) {
      const t = k / pasos;
      const panza = Math.sin(t * Math.PI) * arco;
      const temblor = k === pasos ? 0 : (ruido(`${semilla}-j-${segIdx}-${k}`) - 0.5) * 0.7;
      actual.push([x1 + (x2 - x1) * t + nx * (panza + temblor), y1 + (y2 - y1) * t + ny * (panza + temblor)]);
    }
  }

  function empujarCubica(x0, y0, x1, y1, x2, y2, x3, y3) {
    const largo =
      Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1) + Math.hypot(x3 - x2, y3 - y2);
    const pasos = Math.max(4, Math.min(20, Math.ceil(largo / 12)));
    const sid = segIdx++;
    for (let k = 1; k <= pasos; k++) {
      const t = k / pasos;
      const mt = 1 - t;
      const x =
        mt * mt * mt * x0 + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t * x3;
      const y =
        mt * mt * mt * y0 + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y3;
      const j = k === pasos ? 0 : (ruido(`${semilla}-c-${sid}-${k}`) - 0.5) * 0.55;
      actual.push([x + j, y - j * 0.6]);
    }
  }

  function empujarCuadratica(x0, y0, x1, y1, x2, y2) {
    const largo = Math.hypot(x1 - x0, y1 - y0) + Math.hypot(x2 - x1, y2 - y1);
    const pasos = Math.max(4, Math.min(16, Math.ceil(largo / 12)));
    const sid = segIdx++;
    for (let k = 1; k <= pasos; k++) {
      const t = k / pasos;
      const mt = 1 - t;
      const x = mt * mt * x0 + 2 * mt * t * x1 + t * t * x2;
      const y = mt * mt * y0 + 2 * mt * t * y1 + t * t * y2;
      const j = k === pasos ? 0 : (ruido(`${semilla}-q-${sid}-${k}`) - 0.5) * 0.55;
      actual.push([x + j, y - j * 0.6]);
    }
  }

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();

    if (C === "M") {
      const x = num() + (rel ? cx : 0);
      const y = num() + (rel ? cy : 0);
      actual = [[x, y]];
      subrutas.push(actual);
      cx = sx = x;
      cy = sy = y;
      prevC2x = cx;
      prevC2y = cy;
      prevQ1x = cx;
      prevQ1y = cy;
      cmd = rel ? "l" : "L";
      continue;
    }
    if (!actual) break;

    if (C === "L") {
      const x = num() + (rel ? cx : 0);
      const y = num() + (rel ? cy : 0);
      empujarLinea(cx, cy, x, y);
      cx = prevC2x = prevQ1x = x;
      cy = prevC2y = prevQ1y = y;
    } else if (C === "H") {
      const x = num() + (rel ? cx : 0);
      empujarLinea(cx, cy, x, cy);
      cx = prevC2x = prevQ1x = x;
      prevC2y = prevQ1y = cy;
    } else if (C === "V") {
      const y = num() + (rel ? cy : 0);
      empujarLinea(cx, cy, cx, y);
      cy = prevC2y = prevQ1y = y;
      prevC2x = prevQ1x = cx;
    } else if (C === "C") {
      const x1 = num() + (rel ? cx : 0);
      const y1 = num() + (rel ? cy : 0);
      const x2 = num() + (rel ? cx : 0);
      const y2 = num() + (rel ? cy : 0);
      const x = num() + (rel ? cx : 0);
      const y = num() + (rel ? cy : 0);
      empujarCubica(cx, cy, x1, y1, x2, y2, x, y);
      prevC2x = x2;
      prevC2y = y2;
      cx = prevQ1x = x;
      cy = prevQ1y = y;
    } else if (C === "S") {
      const x1 = 2 * cx - prevC2x;
      const y1 = 2 * cy - prevC2y;
      const x2 = num() + (rel ? cx : 0);
      const y2 = num() + (rel ? cy : 0);
      const x = num() + (rel ? cx : 0);
      const y = num() + (rel ? cy : 0);
      empujarCubica(cx, cy, x1, y1, x2, y2, x, y);
      prevC2x = x2;
      prevC2y = y2;
      cx = prevQ1x = x;
      cy = prevQ1y = y;
    } else if (C === "Q") {
      const x1 = num() + (rel ? cx : 0);
      const y1 = num() + (rel ? cy : 0);
      const x = num() + (rel ? cx : 0);
      const y = num() + (rel ? cy : 0);
      empujarCuadratica(cx, cy, x1, y1, x, y);
      prevQ1x = x1;
      prevQ1y = y1;
      cx = prevC2x = x;
      cy = prevC2y = y;
    } else if (C === "T") {
      const x1 = 2 * cx - prevQ1x;
      const y1 = 2 * cy - prevQ1y;
      const x = num() + (rel ? cx : 0);
      const y = num() + (rel ? cy : 0);
      empujarCuadratica(cx, cy, x1, y1, x, y);
      prevQ1x = x1;
      prevQ1y = y1;
      cx = prevC2x = x;
      cy = prevC2y = y;
    } else if (C === "Z") {
      empujarLinea(cx, cy, sx, sy);
      cx = prevC2x = prevQ1x = sx;
      cy = prevC2y = prevQ1y = sy;
      if (!hayNum()) continue;
    } else {
      // Comando no esperado: avanzar para evitar ciclo infinito
      while (hayNum()) num();
    }
  }
  return subrutas.filter((s) => s.length >= 2);
}

// Reemplaza la imagen SVG plana por una composición híbrida nativa de Excalidraw:
//   1. Capa base SVG (solo manchas pastel de acuarela y siluetas sólidas complejas).
//   2. Trazos de tinta nativos (`freedraw`, `line` discontinuo y `ellipse` RoughJS).
//   3. Rótulos nativos editables en `Excalifont`.
export function pintarSvgComoExcalidraw(l, idBase, ruta, cx, cy, maxW, maxH) {
  const fig = l.leerFigura(ruta);
  if (fig.mimeType !== "image/svg+xml") {
    l.figura(idBase + "-svg", ruta, cx, cy, maxW, maxH);
    return;
  }

  const svgRaw = fig.datos;
  const rootMatch = svgRaw.match(/<svg\b([^>]*)>/);
  const rootAttrs = parsearAtributos(rootMatch?.[1] || "");
  const papel = rootAttrs["data-papel"];
  // Si no es una ilustración de papel claro (`data-papel`), dejar intacto como figura SVG estándar.
  if (!papel) {
    l.figura(idBase + "-svg", ruta, cx, cy, maxW, maxH);
    return;
  }

  const vb = (rootAttrs.viewBox || "0 0 1000 440")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const [vbX, vbY, vbW, vbH] = vb.length === 4 ? vb : [0, 0, 1000, 440];
  const aspecto = vbW / vbH;
  const width = Math.min(maxW, maxH * aspecto);
  const height = width / aspecto;
  const x0 = cx - width / 2;
  const y0 = cy - height / 2;
  const esc = width / vbW;
  const tx = (x) => x0 + (x - vbX) * esc;
  const ty = (y) => y0 + (y - vbY) * esc;

  const grupo = `${idBase}-ilust-g`;
  const fondoTags = [];
  const trazosNativos = [];
  const elipsesNativas = [];
  const textosNativos = [];

  // Recorrer etiquetas en orden de documento (excluyendo la raíz <svg>).
  // Conservar íntegros <defs> y grupos recortados (<g clip-path=...>) en el SVG base
  // para no romper recortes a sangre ni desbordar el marco de Excalidraw.
  const cuerpo = svgRaw.replace(/^[\s\S]*?<svg\b[^>]*>/, "").replace(/<\/svg>\s*$/, "");
  const tokenRe =
    /<!--[\s\S]*?-->|<defs\b[^>]*>[\s\S]*?<\/defs>|<g\b[^>]*\bclip-path\s*=[^>]*>[\s\S]*?<\/g>|<text\b([^>]*)>([\s\S]*?)<\/text>|<(path|circle|ellipse|rect|line|polyline|polygon)\b([^>]*?)\s*\/?>/g;

  let m;
  let idx = 0;
  while ((m = tokenRe.exec(cuerpo)) !== null) {
    if (m[0].startsWith("<!--")) continue;
    if (m[0].startsWith("<defs") || m[0].startsWith("<g")) {
      fondoTags.push(m[0]);
      continue;
    }

    // 1. Etiquetas <text> → elevadas a Excalifont nativo
    if (m[0].startsWith("<text")) {
      const attrs = parsearAtributos(m[1] || "");
      const contenido = decodificarXml((m[2] || "").replace(/<[^>]+>/g, "").trim());
      if (!contenido) continue;
      textosNativos.push({
        id: `${idBase}-tx-${idx++}`,
        texto: contenido,
        x: Number(attrs.x ?? 0),
        y: Number(attrs.y ?? 0),
        tam: Number(attrs["font-size"] ?? 18),
        color: attrs.fill || l.tinta,
        anchor: attrs["text-anchor"] || "middle",
      });
      continue;
    }

    // 2. Formas vectoriales
    const tag = m[3];
    const attrs = parsearAtributos(m[4] || "");
    const fill = attrs.fill;
    const stroke = attrs.stroke;
    const tieneRelleno = fill && fill !== "none" && fill !== "transparent";
    const tieneTrazoOscuro = esTintaOscura(stroke);
    const opacidad = Math.max(0.1, Math.min(1, Number(attrs.opacity ?? 1)));
    const sw = Number(attrs["stroke-width"] ?? 2);
    const dash = Boolean(attrs["stroke-dasharray"]);

    // Conservar en el SVG de fondo cualquier relleno (manchas pastel, siluetas oscuras, papel)
    // o trazos pastel decorativos (como la estela amarilla bajo una flecha).
    if (tieneRelleno || (stroke && stroke !== "none" && !tieneTrazoOscuro)) {
      const copia = { ...attrs };
      if (tieneTrazoOscuro) {
        delete copia.stroke;
        delete copia["stroke-width"];
        delete copia["stroke-dasharray"];
        delete copia["stroke-linecap"];
        delete copia["stroke-linejoin"];
      }
      fondoTags.push(`<${tag} ${aCadenaAtributos(copia)}/>`);
    }

    // Convertir todo trazo de tinta oscura a elemento nativo de Excalidraw
    if (!tieneTrazoOscuro) continue;

    if (tag === "path" && attrs.d) {
      const subrutas = muestrearRutaSvg(attrs.d, `${idBase}-${idx}`);
      subrutas.forEach((pts, sIdx) => {
        const escenaPts = pts.map(([px, py]) => [tx(px), ty(py)]);
        trazosNativos.push({
          id: `${idBase}-p-${idx}-${sIdx}`,
          puntos: escenaPts,
          color: stroke,
          sw,
          dash,
          opacidad,
        });
      });
      idx++;
    } else if (tag === "circle" || tag === "ellipse") {
      const x = Number(attrs.cx ?? 0);
      const y = Number(attrs.cy ?? 0);
      const rx = Number(tag === "circle" ? attrs.r : attrs.rx) || 0;
      const ry = Number(tag === "circle" ? attrs.r : attrs.ry) || 0;
      if (rx > 0 && ry > 0) {
        elipsesNativas.push({
          id: `${idBase}-el-${idx++}`,
          x: tx(x - rx),
          y: ty(y - ry),
          w: rx * 2 * esc,
          h: ry * 2 * esc,
          color: stroke,
          sw,
          dash,
          opacidad,
        });
      }
    } else if (tag === "line") {
      const x1 = Number(attrs.x1 ?? 0),
        y1 = Number(attrs.y1 ?? 0),
        x2 = Number(attrs.x2 ?? 0),
        y2 = Number(attrs.y2 ?? 0);
      trazosNativos.push({
        id: `${idBase}-ln-${idx++}`,
        puntos: [
          [tx(x1), ty(y1)],
          [tx(x2), ty(y2)],
        ],
        color: stroke,
        sw,
        dash,
        opacidad,
      });
    }
  }

  // Capa 1: SVG base solo con rellenos/manchas/siluetas (misma resolución intrínseca 2400 px).
  const factor = 2400 / Math.max(vbW, vbH);
  const svgBase =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${vbW * factor}" height="${vbH * factor}" ` +
    `viewBox="${vbX} ${vbY} ${vbW} ${vbH}" data-papel="${papel}">\n` +
    fondoTags.join("\n") +
    `\n</svg>`;
  const fileId = hash(svgBase);
  l.escena.files[fileId] ??= {
    id: fileId,
    mimeType: "image/svg+xml",
    created: 1,
    dataURL: "data:image/svg+xml;base64," + Buffer.from(svgBase).toString("base64"),
  };

  l.reservar(idBase + "-svg", cx, cy, width, height);
  l.agregar(idBase + "-svg", "image", x0, y0, width, height, {
    fileId,
    status: "saved",
    scale: [1, 1],
    crop: null,
    backgroundColor: papel,
    strokeColor: "transparent",
    groupIds: [grupo],
    customData: { recurso: ruta, adaptadoExcalidraw: true },
  });

  // Capa 2a: Trazos de tinta nativos (freedraw orgánico o line discontinuo RoughJS)
  for (const t of trazosNativos) {
    if (t.dash) {
      // Submuestrear ligeramente para que RoughJS dibuje guiones limpios en línea discontinua
      const paso = Math.max(1, Math.floor(t.puntos.length / 10));
      const pts = t.puntos.filter((_, i) => i === 0 || i === t.puntos.length - 1 || i % paso === 0);
      l.curva(t.id, pts, t.color, Math.max(1.4, Math.min(3.2, t.sw * 0.95)), "line", {
        strokeStyle: "dashed",
        roughness: 1.4,
        opacity: Math.round(t.opacidad * 100),
        groupIds: [grupo],
      });
    } else {
      // En Excalidraw, freedraw (perfect-freehand) renderiza más grueso que strokeWidth SVG.
      const grosor = red(Math.max(0.95, Math.min(2.75, t.sw * 0.56)));
      l.curva(t.id, t.puntos, t.color, grosor, "freedraw", {
        opacity: Math.round(t.opacidad * 100),
        groupIds: [grupo],
      });
    }
  }

  // Capa 2b: Círculos y elipses con trazo de tinta → elipses RoughJS nativas
  for (const el of elipsesNativas) {
    l.agregar(el.id, "ellipse", el.x, el.y, el.w, el.h, {
      strokeColor: el.color,
      backgroundColor: "transparent",
      strokeWidth: red(Math.max(1.4, Math.min(3.2, el.sw * 0.9))),
      strokeStyle: el.dash ? "dashed" : "solid",
      roughness: 1.6,
      opacity: Math.round(el.opacidad * 100),
      groupIds: [grupo],
    });
  }

  // Capa 3: Rótulos nativos editables en Excalifont
  const fontFamily = l.mano.fontFamily;
  const lineHeight = 1.25;
  for (const txItem of textosNativos) {
    const tam = Math.max(17, Math.min(34, Math.round(txItem.tam * esc * 1.12)));
    const tw = medir(txItem.texto, fontFamily, tam);
    const th = tam * lineHeight;
    const align = txItem.anchor === "start" ? "left" : txItem.anchor === "end" ? "right" : "center";
    const px = tx(txItem.x);
    const py = ty(txItem.y);
    const leftX = align === "left" ? px : align === "right" ? px - tw : px - tw / 2;
    // En SVG `y` es línea base; desplazar hacia arriba ~78 % de la altura para alinear visualmente
    const topY = py - th * 0.78;
    // Mantener siempre dentro del rectángulo de la ilustración
    const clampedX = Math.max(x0 + 4, Math.min(x0 + width - tw - 4, leftX));
    const clampedY = Math.max(y0 + 4, Math.min(y0 + height - th - 4, topY));
    l.agregar(txItem.id, "text", clampedX, clampedY, tw, th, {
      text: txItem.texto,
      originalText: txItem.texto,
      fontFamily,
      fontSize: tam,
      strokeColor: txItem.color,
      textAlign: align,
      verticalAlign: "top",
      containerId: null,
      lineHeight,
      autoResize: true,
      groupIds: [grupo],
    });
  }
}
