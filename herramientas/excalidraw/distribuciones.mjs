import { cadena, campos, lista, medir } from "./lienzo.mjs";

const comunes = ["layout", "titulo", "papel", "curso"];
const seccion = ["titulo", "figuras", "formula", "nota", "enlaces"];
const numero = (i) => String(i + 1).padStart(2, "0");
const centro = (i, n, paso) => (i - (n - 1) / 2) * paso;

// La altura sale de las filas que se usarán. Un paso puede tener una sola
// figura protagonista o una comparación de dos sin deformar el viewBox.
function medirZona(datos, esFlujo, indice) {
  campos(datos, [...seccion, esFlujo ? "hacia" : "ancla"], "zona");
  const titulo = cadena(datos.titulo, "título de zona", 32);
  const figuras = lista(datos.figuras ?? [], "figuras", esFlujo ? 1 : 0, 2);
  const enlaces = lista(datos.enlaces ?? [], "enlaces", 0);
  const columnas = esFlujo ? 2 : 3;
  // Un visor de PDF necesita espacio para la página y los controles de lectura.
  const filas = [];
  for (const item of enlaces) {
    const pdf = typeof item?.archivo === "string" && /\.pdf$/i.test(item.archivo);
    if (pdf || !filas.length || filas.at(-1).pdf || filas.at(-1).items.length === columnas)
      filas.push({ pdf, items: [] });
    filas.at(-1).items.push(item);
  }
  const piezas = [];
  let alto = 24;
  function fila(h, pintar) {
    const y = alto + h / 2;
    piezas.push((l, x, top) => pintar(l, x, top + y));
    alto += h + 20;
  }
  const ancho = esFlujo ? 784 : 940;
  const encabezado = esFlujo ? indice + 1 + ". " + titulo : titulo;
  fila(esFlujo ? 104 : 124, (l, x, y) => l.ancla("titulo", encabezado, x, y, ancho - 60, esFlujo ? 77 : 96));
  if (figuras.length) {
    const h = figuras.length === 2 ? 236 : esFlujo ? 374 : 292;
    fila(h, (l, x, y) =>
      figuras.forEach((ruta, j) => {
        const paso = (ancho - 28) / figuras.length;
        l.figura("figura-" + j, ruta, x + centro(j, figuras.length, paso), y, paso - 26, h);
      }),
    );
  }
  if ("formula" in datos) {
    const f = cadena(datos.formula, "fórmula", 96, 2);
    fila(40 * f.split("\n").length, (l, x, y) =>
      l.texto("formula", f, x, y, { voz: l.mono, tam: 30, max: ancho - 62 }),
    );
  }
  if ("nota" in datos) {
    const lineas = datos.nota?.texto?.split?.("\n").length;
    fila(38 + (lineas || 1) * 38, (l, x, y) =>
      l.nota("nota", datos.nota, x, y, ancho - 56, esFlujo && lineas === 1),
    );
  }
  let indiceTarjeta = 0;
  for (const { pdf, items } of filas) {
    // Dejar espacio para el indicador de enlace nativo, de tamaño fijo en pantalla.
    const base = indiceTarjeta;
    indiceTarjeta += items.length;
    // Incluso al 10 %, las filas contiguas necesitan al menos 24 px
    // entre los centros táctiles (WCAG 2.2, 2.5.8).
    alto += base ? 94 : 40;
    fila(pdf ? 530 : esFlujo ? 186 : 158, (l, x, y) =>
      items.forEach((item, j) => {
        const paso = esFlujo ? 358 : 306;
        l.tarjeta(
          "enlace-" + (base + j),
          item,
          x + centro(j, items.length, paso),
          y,
          pdf ? 480 : esFlujo ? 322 : 264,
          pdf ? 530 : esFlujo ? 184 : 156,
        );
      }),
    );
  }
  alto += 16;
  return {
    ancho,
    alto,
    titulo,
    colocar(l, i, x, y) {
      const id = "zona-" + numero(i);
      l.marco(id, numero(i) + " · " + titulo, x, y, ancho, alto, () => {
        for (const pintar of piezas) pintar(l, x, y - alto / 2);
      });
    },
  };
}

export function radial(l, receta) {
  campos(receta, [...comunes, "sectores"], "radial");
  const titulo = cadena(receta.titulo, "núcleo", 16, 2);
  const sectores = lista(receta.sectores, "sectores", 2);
  const zonas = sectores.map((s) => medirZona(s, false));
  const n = zonas.length,
    paso = (2 * Math.PI) / n;
  const caja = Math.max(...zonas.map((z) => Math.hypot(z.ancho, z.alto) / 2));
  const nucleo = 290;
  // Cada sector dispone de un disco propio, tangente como máximo a sus vecinos.
  const radio = Math.max(caja + nucleo + 34, (caja + 45) / Math.sin(paso / 2));
  const radioExterior = radio + caja + 24;
  const angulo = (i) => -Math.PI / 2 + (i - 0.5) * paso;
  const fondo = { locked: true, strokeWidth: 4 };
  [radioExterior, radio, nucleo].forEach((r, i) => {
    const color = l.anillos[2 - i];
    l.agregar("anillo-" + i, "ellipse", -r, -r, 2 * r, 2 * r, {
      ...fondo,
      strokeColor: l.tinta,
      backgroundColor: color,
      opacity: [36, 26, 100][i],
    });
  });
  zonas.forEach((z, i) => {
    const a = angulo(i) + paso / 2,
      largo = radioExterior - nucleo;
    l.divisor(
      "radio-" + i,
      nucleo * Math.cos(a),
      nucleo * Math.sin(a),
      largo * Math.cos(a),
      largo * Math.sin(a),
      l.tinta,
      4,
      { locked: true },
    );
  });
  l.ancla("nucleo", titulo, 0, 0, 495, 165, "#ffffff");
  zonas.forEach((z, i) => {
    const a = angulo(i);
    z.colocar(l, i, radio * Math.cos(a), radio * Math.sin(a));
    const regla = cadena(sectores[i].ancla, "ancla", 48, 2);
    const ancho = Math.min(1370, 1.28 * (radioExterior + 165) * Math.sin(paso / 2) - 44);
    // Proyectar al perímetro cuadrado exterior para que el texto sea horizontal.
    const dx = Math.cos(a),
      dy = Math.sin(a);
    const d = (radioExterior + 165) / Math.max(Math.abs(dx), Math.abs(dy));
    const x = Math.abs(dx) >= Math.abs(dy) + 0.001 ? dx * d + (Math.sign(dx) * ancho) / 2 : dx * d * 0.65;
    l.ancla("regla-" + i, regla, x, dy * d, ancho, 108);
  });
}

export function flujo(l, receta) {
  campos(receta, [...comunes, "estaciones", "regla"], "flujo-visual");
  const estaciones = lista(receta.estaciones, "estaciones", 2);
  const zonas = estaciones.map((s, i) => medirZona(s, true, i));
  const filas = Math.ceil(zonas.length / 2),
    pasoX = zonas[0].ancho + 430;
  const alto = Math.max(...zonas.map((z) => z.alto));
  const pasoY = alto + 288,
    desnivel = 152;
  const puntos = zonas.map((_, i) => {
    const derecha = i % 4 === 1 || i % 4 === 2;
    return [derecha ? pasoX / 2 : -pasoX / 2, Math.floor(i / 2) * pasoY + (derecha ? desnivel : 0)];
  });
  l.ancla("titulo", cadena(receta.titulo, "título", 48), 0, -alto / 2 - 164, 1960);
  zonas.forEach((zona, i) => {
    const [x, y] = puntos[i];
    zona.colocar(l, i, x, y);
    if (i === zonas.length - 1) {
      if ("hacia" in estaciones[i]) throw Error("La última estación no tiene flecha de salida.");
      return;
    }
    const etiqueta = cadena(estaciones[i].hacia, "etiqueta de flecha", 24);
    if (etiqueta.split(/\s+/).length > 4) throw Error("Usa como máximo cuatro palabras por flecha.");
    const [nx, ny] = puntos[i + 1],
      signo = Math.sign(x);
    const mx = (x + nx) / 2,
      my = (y + ny) / 2;
    if (x === nx) {
      const a = y + zona.alto / 2 + 22,
        b = ny - zonas[i + 1].alto / 2 - 24;
      l.curva(
        "paso-" + i,
        [
          [x, a],
          [x + signo * 65, (a + b) / 2],
          [x, b],
        ],
        l.tinta,
        4,
      );
      l.texto("verbo-" + i, etiqueta, x - signo * 152, (a + b) / 2, { max: 294 });
    } else {
      const borde = zona.ancho / 2 + 20,
        curva = signo * 92;
      l.curva(
        "paso-" + i,
        [
          [x - signo * borde, y],
          [mx, my + curva],
          [nx + signo * borde, ny],
        ],
        l.tinta,
        4,
      );
      l.texto("verbo-" + i, etiqueta, 0, my + curva * 1.85, { max: 360 });
    }
  });
  const regla = cadena(receta.regla, "regla final", 72, 2);
  const base = pasoY * (filas - 1) + desnivel + alto / 2;
  l.divisor("separador", -855, base + 92, 1710, 0, l.ramas[2], 4);
  l.ancla("cierre", regla, 0, base + 270, 2060, 108);
}

export function mental(l, receta) {
  campos(receta, [...comunes, "ramas"], "mapa-mental");
  const titulo = cadena(receta.titulo, "título", 32, 2);
  const ramas = lista(receta.ramas, "ramas", 2);
  const [tronco, rama, hoja] = l.grosores;
  const lados = [[], []];
  const altos = [0, 0];
  ramas.forEach((r, i) => {
    campos(r, ["titulo", "grupos"], "rama");
    cadena(r.titulo, "rama", 30, 2);
    const grupos = lista(r.grupos, "grupos").map((g) => {
      campos(g, ["titulo", "hojas"], "grupo");
      cadena(g.titulo, "grupo", 30, 2);
      const hojas = lista(g.hojas, "hojas").map((h) => cadena(h, "hoja", 54, 2));
      return { ...g, hojas, alto: 108 * hojas.length + 56 };
    });
    const alto = grupos.reduce((a, g) => a + g.alto, 0);
    const lado = altos[0] <= altos[1] ? 0 : 1;
    lados[lado].push({ ...r, grupos, alto, i });
    altos[lado] += alto + 118;
  });
  l.agregar("centro", "rectangle", -240, -114, 480, 228, {
    backgroundColor: l.paleta.concepto_o_conexion,
    roundness: { type: 3 },
    strokeWidth: 4,
  });
  l.ancla("titulo", titulo, 0, 0, 438, 68);
  for (const [lado, listaRamas] of lados.entries()) {
    const s = lado ? -1 : 1;
    let top = -(altos[lado] - 118) / 2;
    listaRamas.forEach(({ titulo, grupos, alto, i }, j) => {
      const color = l.ramas[i % l.ramas.length],
        y = top + alto / 2;
      // Un marco se ajusta a su rama, incluso si otra rama tiene textos largos.
      // Los extremos de cada curva dependen del ancho de las dos etiquetas.
      const raiz = 478,
        paso = 114,
        margen = 14;
      const rotulo = medir(titulo, l.display.fontFamily, 36);
      const ancho = (texto) => medir(texto, l.mano.fontFamily, 26);
      const fin = raiz + rotulo;
      const entrada = fin + paso;
      const largo = Math.max(...grupos.map((g) => ancho(g.titulo) + paso + Math.max(...g.hojas.map(ancho))));
      const anchoMarco = entrada + largo - raiz + 48;
      const inicio = 156 * ((j + 0.5) / listaRamas.length - 0.5);
      l.curva(
        "tronco-" + i,
        [
          [s * 241, inicio],
          [s * 320, inicio + 0.16 * (y - inicio) + 15],
          [s * 398, y - 17],
          [s * (raiz - margen), y],
        ],
        color,
        tronco,
        "line",
      );
      function conectar(id, x, desde, hasta, grosor) {
        l.curva(
          id,
          [
            [s * (x + margen), desde],
            [s * (x + paso / 2), (desde + hasta) / 2 + (hasta >= desde ? 12 : -12)],
            [s * (x + paso - margen), hasta],
          ],
          color,
          grosor,
          "line",
        );
      }
      l.marco("rama-" + i, titulo, s * (raiz - 24 + anchoMarco / 2), y, anchoMarco, alto + 30, () => {
        l.texto("nombre", titulo, s * (raiz + rotulo / 2), y, { voz: l.display, tam: 36 });
        let h = top;
        grupos.forEach((g, k) => {
          const gy = h + g.alto / 2;
          const salida = entrada + ancho(g.titulo);
          conectar("rama-" + k, fin, y, gy, rama);
          l.texto("grupo-" + k, g.titulo, (s * (entrada + salida)) / 2, gy);
          g.hojas.forEach((t, m) => {
            const hy = gy + centro(m, g.hojas.length, 108);
            conectar("brote-" + k + "-" + m, salida, gy, hy, hoja);
            l.texto("hoja-" + k + "-" + m, t, s * (salida + paso + ancho(t) / 2), hy);
          });
          h += g.alto;
        });
      });
      top += alto + 118;
    });
  }
}

// Cuatro marcos independientes, unidos por el mismo núcleo. El signo vertical
// sitúa la raíz de cada árbol junto al centro y deja las tesis en el perímetro.
export function atlasLibro(l, receta) {
  campos(receta, [...comunes, "bloque", "rango", "sectores"], "atlas-libro");
  const sectores = lista(receta.sectores, "sectores", 4, 4);
  const [tronco, rama, hoja] = l.grosores;
  const fondo = { locked: true, strokeWidth: 4 };
  for (const [i, [rx, ry]] of [
    [2760, 1775],
    [2030, 1320],
    [552, 320],
  ].entries()) {
    const color = l.anillos[2 - i];
    l.agregar("anillo-" + i, "ellipse", -rx, -ry, 2 * rx, 2 * ry, {
      ...fondo,
      backgroundColor: color,
      strokeColor: i === 2 ? l.tinta : color,
      opacity: [22, 12, 100][i],
    });
  }
  for (const s of [-1, 1]) {
    l.divisor("horizontal-" + s, s * 556, 0, s * 2200, 0, l.anillos[0], 2, { locked: true });
    l.divisor("vertical-" + s, 0, s * 324, 0, s * 1440, l.anillos[0], 2, { locked: true });
  }
  l.ancla("nucleo", cadena(receta.titulo, "núcleo", 20, 2), 0, -52, 918, 144, "#ffffff");
  l.texto("bloque", cadena(receta.bloque, "bloque", 16) + " · " + cadena(receta.rango, "rango", 18), 0, 110, {
    tam: 48,
    max: 848,
    color: "#ffffff",
  });

  sectores.forEach((sector, i) => {
    campos(sector, ["titulo", "ancla", "fuente", "figuras", "grupos", "enlaces", "tramo"], "sector");
    const titulo = numero(i) + " · " + cadena(sector.titulo, "título", 32);
    const figuras = lista(sector.figuras, "figuras", 3, 4);
    const grupos = lista(sector.grupos, "grupos", 4, 4);
    const enlaces = lista(sector.enlaces, "enlaces", 4, 4);
    const sx = i % 2 ? 1 : -1,
      sy = i < 2 ? -1 : 1;
    const x = 1400 * sx,
      y = 996 * sy;
    const color = l.tintasAtlas[[4, 1, 2, 3][i]];
    const curva = (id, puntos, grosor) => l.curva(id, puntos, color, grosor, "line");
    curva(
      "raiz-" + i,
      [
        [sx * 494, sy * 144],
        [sx * 584, sy * 176],
        [sx * 642, sy * 320],
        [sx * 790, sy * 395],
      ],
      tronco,
    );
    if (sector.tramo)
      l.texto("tramo-" + i, "PDF " + cadena(sector.tramo, "tramo", 15), x + 242 * sx, 270 * sy, {
        voz: l.mono,
        tam: 58,
        color,
        max: 920,
      });
    l.marco("sector-" + numero(i), titulo, x, y, 2600, 1430, () => {
      l.ancla("titulo", titulo, x + 242 * sx, y - 587 * sy, 1670, 116, color);
      const inicio = y - sy * 487;
      const mitad = y + sy * 116;
      const nudo = (lado) => [x + (lado < 0 ? -34 : 22) * sx, mitad + lado * 190];
      curva(
        "tronco",
        [
          [x, inicio],
          [x - 48 * sx, inicio + 116 * sy],
          nudo(-sy),
          [x, mitad],
          nudo(sy),
          [x, mitad + 258 * sy],
        ],
        tronco,
      );
      grupos.forEach((grupo, j) => {
        campos(grupo, ["titulo", "hojas", "nota", "codigo"], "grupo");
        const primerElemento = l.escena.elements.length;
        const lado = j % 2 ? 1 : -1;
        const cy = mitad + (j < 2 ? -282 : 282) + lado * (j < 2 ? 12 : -12);
        const tx = x + lado * 484,
          fx = x + lado * 1020;
        const raiz = mitad + (j < 2 ? -190 : 190);
        const nivel = cy - 79;
        curva(
          "rama-" + j,
          [
            nudo(j < 2 ? -1 : 1),
            [x + lado * 76, raiz - 16],
            [x + lado * 110, nivel + 18],
            [x + lado * 164, nivel],
          ],
          rama,
        );
        curva(
          "hoja-" + j,
          [
            [x + lado * 110, nivel + 18],
            [x + lado * 129, cy + 18],
            [x + lado * 174, cy + 42],
          ],
          hoja,
        );
        l.ancla("idea-" + j, cadena(grupo.titulo, "idea", 28), tx, cy - 156, 620, 54, color);
        const lineas = lista(grupo.hojas, "hojas", 1, 2);
        lineas.forEach((s, k) => {
          l.texto("hoja-" + j + "-" + k, cadena(s, "hoja", 78, 2), tx, cy - 54 + k * 106, {
            tam: 32,
            max: 610,
            ...(grupo.codigo && k === 1 ? { voz: l.mono, tam: 28 } : {}),
          });
        });
        l.nota("nota-" + j, grupo.nota, tx, cy + 169, 632);
        if (j < figuras.length) l.figura("figura-" + j, figuras[j], fx, cy - 57, 474, 348);
        else {
          // Variación controlada en la cuarta rama de sectores con tres recortes.
          for (let fila = 0; fila < 3; fila++) {
            for (let k = -2; k <= 2; k++) {
              const r = 23;
              l.agregar(
                "serie-" + fila + "-" + k,
                "ellipse",
                fx + k * (52 + fila * 22) - r,
                cy - 148 + fila * 92 - r,
                r * 2,
                r * 2,
                { backgroundColor: color, strokeColor: color },
              );
            }
          }
        }
        l.tarjeta("enlace-" + j, enlaces[j], fx, cy + 182, 442, 100);
        for (const el of l.escena.elements.slice(primerElemento)) {
          el.customData = { ...el.customData, detalleMapa: el.frameId + "-detalle-" + j };
        }
      });
    });
    l.ancla("tesis-" + i, cadena(sector.ancla, "tesis", 80, 2), x, 2000 * sy, 2640, 142);
    l.texto("fuente-" + i, cadena(sector.fuente, "fuente", 60), x, 1768 * sy, { tam: 42, color, max: 2460 });
  });
}
