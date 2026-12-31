#!/usr/bin/env node
// Sin navegador, paquetes npm ni reloj. Validar el lote completo antes de publicar.
import { spawnSync } from "node:child_process";
import {
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { crearLienzo, cadena, campos } from "./lienzo.mjs";
import { radial, mental, flujo, atlasLibro } from "./distribuciones.mjs";
import { muralEstudio } from "./mural.mjs";
import { libroVivo } from "./libro-vivo.mjs";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(aqui, "../..");
const leer = (path) => JSON.parse(readFileSync(path, "utf8"));
const tokens = leer(join(aqui, "tokens.json"));
const cursos = leer(join(raiz, "contenido/repasos.json")).collections;
const layouts = new Map([
  ["radial", radial],
  ["flujo-visual", flujo],
  ["mapa-mental", mental],
  ["atlas-libro", atlasLibro],
  ["mural-estudio", muralEstudio],
  ["libro-vivo", libroVivo],
]);

// Los tamaños de PNG y de los tres contenedores WebP se leen sin abrir un navegador.
// El validador comprueba después la decodificación y las dimensiones de la imagen.
function raster(path, ruta) {
  if (statSync(path).size > 12_000_000) throw Error("Imagen demasiado grande: " + ruta);
  const datos = readFileSync(path);
  const png = /\.png$/i.test(ruta);
  let width, height;
  if (png && datos.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") {
    width = datos.readUInt32BE(16);
    height = datos.readUInt32BE(20);
  } else if (!png && datos.toString("ascii", 0, 4) === "RIFF" && datos.toString("ascii", 8, 12) === "WEBP") {
    switch (datos.toString("ascii", 12, 16)) {
      case "VP8 ":
        width = datos.readUInt16LE(26) & 0x3fff;
        height = datos.readUInt16LE(28) & 0x3fff;
        break;
      case "VP8L": {
        const size = datos.readUInt32LE(21);
        width = 1 + (size & 0x3fff);
        height = 1 + ((size >>> 14) & 0x3fff);
        break;
      }
      case "VP8X":
        width = 1 + datos.readUIntLE(24, 3);
        height = 1 + datos.readUIntLE(27, 3);
        break;
    }
  }
  if (!width || !height || width * height > 32_000_000) throw Error("Imagen inválida: " + ruta);
  return { datos, mimeType: png ? "image/png" : "image/webp", width, height, aspecto: width / height };
}

function recurso(ruta, figura = false) {
  if (
    typeof ruta !== "string" ||
    !/^\/(recursos|libros)\//.test(ruta) ||
    /[%?#\\\x00-\x1f]/.test(ruta) ||
    ruta
      .slice(1)
      .split("/")
      .some((p) => !p || p === "." || p === "..") ||
    !(figura ? /\.(svg|webp|png)$/i : /\.(svg|pdf)$/i).test(ruta)
  )
    throw Error(
      "Se esperaba una ruta local a un " + (figura ? "SVG, WebP o PNG" : "SVG o PDF") + ": " + ruta,
    );
  const libro = ruta.startsWith("/libros/");
  if (libro && !/^\/libros\/[\w-]+\.pdf$/.test(ruta)) throw Error("Libro inválido: " + ruta);
  const base = realpathSync(join(raiz, libro ? "data/libros" : "contenido/recursos"));
  const path = realpathSync(join(base, ...ruta.split("/").slice(2)));
  if (!path.startsWith(base + sep) || !statSync(path).isFile())
    throw Error("Recurso fuera del catálogo: " + ruta);
  if (!figura) return encodeURI(ruta);
  if (!/\.svg$/i.test(ruta)) return raster(path, ruta);
  const svg = readFileSync(path, "utf8");
  if (
    /<(?:!DOCTYPE|script|foreignObject|iframe|video|audio)\b|\son\w+\s*=|@import|url\(\s*['"]?(?![#'"])/i.test(
      svg,
    )
  )
    throw Error("La figura debe ser un SVG estático y autónomo: " + ruta);
  // Conservar el viewBox y aumentar la resolución intrínseca que usa la caché del editor.
  const tag = svg.match(/<svg\b[^>]*>/)?.[0];
  const box = tag
    ?.match(/\bviewBox\s*=\s*["']([^"']+)["']/)?.[1]
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const width = box?.[2] ?? Number(tag?.match(/\swidth=["']([\d.]+)(?:px)?["']/)?.[1]);
  const height = box?.[3] ?? Number(tag?.match(/\sheight=["']([\d.]+)(?:px)?["']/)?.[1]);
  if (
    !(width > 0 && height > 0 && Number.isFinite(width + height)) ||
    (box && (box.length !== 4 || !box.every(Number.isFinite)))
  )
    throw Error("SVG sin dimensiones válidas: " + ruta);
  const factor = 2400 / Math.max(width, height);
  const header = tag
    .replace(/\sxmlns=["']http:\/\/www\.w3\.org\/2000\/svg["']/, "")
    .replace(/\s(?:width|height)\s*=\s*("[^"]*"|'[^']*')/g, "")
    .replace(
      "<svg",
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width * factor}" height="${height * factor}"` +
        (box ? "" : ` viewBox="0 0 ${width} ${height}"`),
    );
  return { datos: svg.replace(tag, () => header).trim(), mimeType: "image/svg+xml", aspecto: width / height };
}

function enlace(item, curso) {
  campos(item, ["titulo", "tema", "practica", "archivo", "lamina", "libro", "pagina"], "enlace");
  const titulo = encodeURIComponent(cadena(item.titulo, "título de tarjeta", 24));
  const tipos = ["tema", "practica", "archivo", "lamina", "libro"].filter((k) => k in item);
  if (tipos.length !== 1 || "libro" in item !== "pagina" in item)
    throw Error("Cada enlace exige un solo destino: tema, practica, archivo, lamina o libro con página.");
  if ("libro" in item) {
    if (
      typeof item.libro !== "string" ||
      !/^[a-z0-9-]+$/.test(item.libro) ||
      !Number.isSafeInteger(item.pagina) ||
      item.pagina < 1
    )
      throw Error("Libro o página inválidos.");
    return `/web/libros/index.html?id=${item.libro}&pagina=${item.pagina}&titulo=${titulo}`;
  }
  if ("lamina" in item) {
    const id = item.lamina;
    if (typeof id !== "string" || !curso?.resources?.some((r) => r.id === id && r.sheet))
      throw Error("Lámina editorial fuera del curso: " + id);
    return `/web/editorial/lamina.html?id=${encodeURIComponent(id)}&titulo=${titulo}`;
  }
  if ("archivo" in item) return recurso(item.archivo) + "?titulo=" + titulo;
  const tema = item[tipos[0]];
  if (!curso?.topics.some((t) => t.id === tema)) throw Error("Tema o práctica fuera del curso: " + tema);
  const c = encodeURIComponent(curso.id),
    t = encodeURIComponent(tema);
  return "tema" in item
    ? `/?curso=${c}&tema=${t}&estudio=1&titulo=${titulo}`
    : `/web/index.html?curso=${c}&titulo=${titulo}#bloque/${c}/${t}`;
}

function compilar(entrada) {
  const receta = leer(entrada);
  const distribuir = layouts.get(receta?.layout);
  if (!distribuir) throw Error("Layout desconocido. Usa " + [...layouts.keys()].join(", "));
  const curso = cursos.find((c) => c.id === receta.curso);
  if ("curso" in receta && !curso) throw Error("Curso inexistente: " + receta.curso);
  const lienzo = crearLienzo(
    tokens,
    receta,
    (ruta) => recurso(ruta, true),
    (item) => enlace(item, curso),
  );
  distribuir(lienzo, receta);
  const salida = JSON.stringify(lienzo.escena) + "\n";
  const check = spawnSync("python3", ["-B", join(aqui, "validar-mapa.py")], {
    input: salida,
    encoding: "utf8",
  });
  if (check.error) throw check.error;
  if (check.status !== 0) throw Error(check.stderr.trim() || "No se pudo validar con servidor.py.");
  return salida;
}

function recetas(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .flatMap((e) => {
      const path = join(dir, e.name);
      return e.isDirectory() ? recetas(path) : e.isFile() && path.endsWith(".mapa.json") ? [path] : [];
    })
    .sort();
}

const args = process.argv.slice(2);
const comprobar = args.at(-1) === "--check";
if (comprobar) args.pop();
const [entrada, salida, extra] = args;
const uso =
  "Uso: node herramientas/excalidraw/compilar-mapa.mjs <entrada.mapa.json> [salida.excalidraw] | --all [--check]";
try {
  if (entrada === "--help") console.log(uso);
  else {
    if (
      extra !== undefined ||
      (entrada === "--all" ? salida !== undefined : !entrada?.endsWith(".mapa.json")) ||
      (salida !== undefined && !salida.endsWith(".excalidraw"))
    )
      throw Error(uso);
    const archivos = entrada === "--all" ? recetas(join(raiz, "contenido/pizarras")) : [entrada];
    if (!archivos.length) throw Error("No se encontraron recetas.");
    const lote = archivos.map((path) => {
      try {
        return [salida ?? path.replace(/\.mapa\.json$/, ".excalidraw"), compilar(path)];
      } catch (error) {
        throw Error(path + ": " + error.message);
      }
    });
    for (const [path, data] of lote) {
      if (statSync(path, { throwIfNoEntry: false })?.isFile() && readFileSync(path, "utf8") === data) {
        console.log(relative(raiz, path) + " · sin cambios");
        continue;
      }
      if (comprobar) throw Error("Escena ausente o desactualizada: " + path);
      const tmp = path + "." + process.pid + ".tmp";
      writeFileSync(tmp, data, { flag: "wx" });
      try {
        renameSync(tmp, path);
      } finally {
        rmSync(tmp, { force: true });
      }
      console.log(relative(raiz, path) + " · " + Buffer.byteLength(data) + " bytes");
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
