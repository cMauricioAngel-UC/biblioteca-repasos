// Distribución abierta de alto volumen «libro-vivo» (inspirada en SYM Conference Summary).
// Una sola pizarra viva por libro que crece con fricción cero conforme se añaden capítulos:
// compás radial compacto al centro + divisores freedraw largos + territorios abiertos
// apretados contra el compás + dibujos nacidos de conceptos (trazos.mjs) + puentes
// transversales + satélites flotantes (mapa mental orgánico y taller abierto de bocetos).
import { cadena, campos, lista, medir } from "./lienzo.mjs";
import { dibujarBoceto, suavizarTrazo } from "./trazos.mjs";

const NUM = (i) => String(i + 1).padStart(2, "0");

const PALETA_TERRITORIOS = [
  "#1e5273", // azul profundo
  "#9b1c1c", // rojo editorial
  "#0f5c4d", // verde petróleo
  "#7c4a03", // ocre oscuro
  "#5b3275", // violeta tinta
  "#1a5e63", // cian oscuro
  "#8b3a1a", // terracota oscuro
  "#2e4a7d", // índigo
];

const ROLES_ALIAS = {
  cian: "concepto_o_conexion",
  ambar: "intuicion_o_idea",
  lila: "sintesis_o_meta",
  verde: "verificacion_o_resuelto",
  coral: "trampa_o_alerta",
  azul: "formula_o_enlace",
};

function resolverRol(l, rol) {
  const clave = ROLES_ALIAS[rol] ?? rol ?? "intuicion_o_idea";
  if (!Object.hasOwn(l.paleta, clave)) throw Error("Rol de nota desconocido: " + rol);
  return clave;
}

function colorTerritorio(i) {
  return PALETA_TERRITORIOS[i % PALETA_TERRITORIOS.length];
}

function tituloDisplay(l, id, s, x, y, max, tamMax, color, grupo) {
  const med = medir(s, l.display.fontFamily, 1) || 1;
  const tam = Math.max(24, Math.min(tamMax, Math.floor((max - 8) / med)));
  return l.texto(id, s, x, y, { voz: l.display, tam, color, max, ...(grupo ? { grupo } : {}) });
}

function envolver2(s, familia, tam, maxW) {
  if (s.includes("\n") || medir(s, familia, tam) <= maxW) return s;
  const palabras = s.split(/\s+/);
  let mejor = s,
    mejorAncho = Infinity;
  for (let i = 1; i < palabras.length; i++) {
    const a = palabras.slice(0, i).join(" ");
    const b = palabras.slice(i).join(" ");
    const w = Math.max(medir(a, familia, tam), medir(b, familia, tam));
    if (w < mejorAncho) {
      mejorAncho = w;
      mejor = a + "\n" + b;
    }
  }
  return mejor;
}

function envolverN(s, familia, tam, maxW, maxLineas = 6) {
  if (s.includes("\n")) return s;
  const palabras = s.split(/\s+/).filter(Boolean);
  const lineas = [];
  let actual = "";
  for (const p of palabras) {
    const cand = actual ? actual + " " + p : p;
    if (medir(cand, familia, tam) <= maxW || !actual) {
      actual = cand;
    } else {
      lineas.push(actual);
      actual = p;
    }
  }
  if (actual) lineas.push(actual);
  if (lineas.length > maxLineas)
    throw Error(`Texto excede ${maxLineas} líneas al envolver: «${s}» (${lineas.length} líneas).`);
  return lineas.join("\n");
}

// Calcula el tamaño interno compacto y sin aire muerto de cada territorio.
function planificarTerritorio(t, i) {
  campos(
    t,
    [
      "id",
      "titulo",
      "tramo",
      "ancla",
      "fuente",
      "boceto",
      "boceto_extra",
      "figuras",
      "notas",
      "ideas",
      "tacticas",
      "ritmo",
    ],
    "territorio",
  );
  const id = cadena(t.id, "territorio.id", 36);
  const titulo = cadena(t.titulo, "territorio.titulo", 34);
  const tramo = cadena(t.tramo, "territorio.tramo", 20);
  const ancla = cadena(t.ancla, "territorio.ancla", 86, 2);
  const fuente = t.fuente ? cadena(t.fuente, "territorio.fuente", 80) : "";
  const figuras = lista(t.figuras ?? [], "territorio.figuras", 0, 8);
  const notas = lista(t.notas ?? [], "territorio.notas", 0, 4);
  const ideas = lista(t.ideas ?? [], "territorio.ideas", 0, 4);
  const tacticas = lista(t.tacticas ?? [], "territorio.tacticas", 0, 4);
  const tieneExtra = Boolean(t.boceto_extra);

  const ancho = 2480;
  const filasRest = Math.ceil(Math.max(0, figuras.length - 2) / (tieneExtra ? 2 : 3));
  const altoCabeza = 410;
  const altoFilaMedia = 860;
  const altoFilaBaja = tieneExtra
    ? Math.max(700, filasRest * 405 + 60)
    : filasRest > 0
      ? filasRest * 405 + 60
      : tacticas.length > 0
        ? 640
        : 100;
  const alto = altoCabeza + altoFilaMedia + altoFilaBaja + 60;
  const ritmo = t.ritmo ?? (i % 2 === 0 ? "izq" : "der");
  return {
    id,
    titulo,
    tramo,
    ancla,
    fuente,
    figuras,
    notas,
    ideas,
    tacticas,
    tieneExtra,
    ancho,
    alto,
    altoCabeza,
    altoFilaMedia,
    altoFilaBaja,
    ritmo,
    raw: t,
  };
}

// Empaqueta N territorios tirando de cada uno hacia el borde del compás a lo largo de su rayo,
// eliminando el halo blanco vacío alrededor de la rueda central (como SYM tablero-completo).
function ubicarTerritorios(planes, rCompas, margen = 150, corredor = 210) {
  const n = planes.length;
  const paso = (2 * Math.PI) / n;
  const angulos = planes.map((_, i) => -Math.PI / 2 + i * paso);

  const radios = planes.map((p, i) => {
    const a = angulos[i];
    const semiWedge = paso / 2 - 0.025;
    let lo = rCompas,
      hi = rCompas + Math.max(p.ancho, p.alto) * 3.5;
    for (let k = 0; k < 26; k++) {
      const mid = (lo + hi) / 2;
      const cx = mid * Math.cos(a),
        cy = mid * Math.sin(a);
      const nx = Math.max(cx - p.ancho / 2, Math.min(0, cx + p.ancho / 2));
      const ny = Math.max(cy - p.alto / 2, Math.min(0, cy + p.alto / 2));
      const fueraCompas = Math.hypot(nx, ny) >= rCompas + corredor;
      // Comprobar que las 4 esquinas queden dentro de su cuña angular para que los divisores radiales no crucen textos
      const esquinas = [
        [cx - p.ancho / 2, cy - p.alto / 2],
        [cx + p.ancho / 2, cy - p.alto / 2],
        [cx - p.ancho / 2, cy + p.alto / 2],
        [cx + p.ancho / 2, cy + p.alto / 2],
      ];
      const dentroCuna = esquinas.every(([ex, ey]) => {
        let da = Math.atan2(ey, ex) - a;
        while (da > Math.PI) da -= 2 * Math.PI;
        while (da < -Math.PI) da += 2 * Math.PI;
        return Math.abs(da) <= semiWedge;
      });
      if (fueraCompas && dentroCuna) hi = mid;
      else lo = mid;
    }
    return hi;
  });

  for (let iter = 0; iter < 120; iter++) {
    let movido = false;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const xi = radios[i] * Math.cos(angulos[i]),
          yi = radios[i] * Math.sin(angulos[i]);
        const xj = radios[j] * Math.cos(angulos[j]),
          yj = radios[j] * Math.sin(angulos[j]);
        const minX = (planes[i].ancho + planes[j].ancho) / 2 + margen;
        const minY = (planes[i].alto + planes[j].alto) / 2 + margen;
        if (Math.abs(xi - xj) < minX && Math.abs(yi - yj) < minY) {
          radios[i] += 28;
          radios[j] += 28;
          movido = true;
        }
      }
    }
    if (!movido) break;
  }

  return {
    angulos,
    radios,
    posiciones: angulos.map((a, i) => [Math.round(radios[i] * Math.cos(a)), Math.round(radios[i] * Math.sin(a))]),
  };
}

// Dibuja un recorte real del libro directamente sobre el papel (sin rectángulo envolvente).
// Solo las estaciones protagonistas llevan tarjeta clicable de gran tamaño (WCAG 2.2 target-size);
// las figuras secundarias llevan su página en mono para evitar ruido visual y botones apretados.
function pintarFiguraSuelta(l, idBase, fig, libro, x, y, maxW, maxH, { conTarjeta = false, detalleId } = {}) {
  campos(fig, ["archivo", "pie", "pagina", "titulo_enlace"], "figura");
  const inicio = l.escena.elements.length;
  const altoPie = conTarjeta ? 196 : 108;
  const altoImg = Math.max(150, maxH - altoPie);
  const yImg = y - maxH / 2 + altoImg / 2 + 4;
  l.figura(idBase + "-img", fig.archivo, x, yImg, maxW, altoImg);
  const pie = envolver2(cadena(fig.pie, "figura.pie", 62, 2), l.mano.fontFamily, 20, maxW + 12);
  if (conTarjeta && fig.pagina) {
    l.texto(idBase + "-pie", pie, x, y + maxH / 2 - 150, { tam: 20, max: maxW + 24 });
    const tit = fig.titulo_enlace ? cadena(fig.titulo_enlace, "titulo_enlace", 24) : `Pág. ${fig.pagina} · Ver`;
    l.tarjeta(idBase + "-lnk", { titulo: tit, libro, pagina: fig.pagina }, x, y + maxH / 2 - 58, Math.min(440, maxW), 108);
  } else {
    l.texto(idBase + "-pie", pie, x, y + maxH / 2 - 66, { tam: 20, max: maxW + 24 });
    if (fig.pagina) {
      l.texto(idBase + "-pag", `PDF pág. ${fig.pagina}`, x, y + maxH / 2 - 16, {
        voz: l.mono,
        tam: 19,
        color: "#475569",
        max: 240,
      });
    }
  }
  if (detalleId) {
    for (const el of l.escena.elements.slice(inicio)) {
      el.customData = { ...el.customData, detalleMapa: detalleId };
    }
  }
}

function pintarTerritorio(l, plan, i, cx, cy, libro) {
  const color = colorTerritorio(i);
  const frameId = `terr-${NUM(i)}`;
  const frameName = `${NUM(i)} · ${plan.titulo}`;
  const { ancho: W, alto: H, altoCabeza, altoFilaMedia, ritmo } = plan;
  const top = cy - H / 2;
  const left = cx - W / 2;
  const t = plan.raw;

  l.marco(frameId, frameName, cx, cy, W, H, () => {
    // ── CABECERA MACRO (legible incluso al 8–10 % de zoom panorámico) ────────
    const yHead = top + 28;
    l.texto("tramo", `${NUM(i)} · ${plan.tramo}`, cx, yHead + 22, { voz: l.mono, tam: 30, color, max: 900 });
    tituloDisplay(l, "titulo", plan.titulo, cx, yHead + 112, W - 120, 96, color);
    tituloDisplay(l, "ancla", plan.ancla, cx, yHead + 246, W - 120, 52, l.tinta);
    if (plan.fuente) {
      l.texto("fuente", plan.fuente, cx, yHead + 344, { tam: 23, color, max: W - 160 });
    }
    l.curva(
      "sub-head",
      suavizarTrazo(
        [
          [cx - 520, yHead + 374],
          [cx, yHead + 368],
          [cx + 520, yHead + 376],
        ],
        `${frameId}-sub`,
        { pasos: 8, temblor: 2.6 },
      ),
      color,
      2.0,
      "freedraw",
    );

    // ── FILA MEDIA: BOCETO CONCEPTO PROTAGONISTA + 2 FIGURAS DEL LIBRO ──────
    const yMid = top + altoCabeza + altoFilaMedia / 2;
    const inv = ritmo === "der";
    const xBoceto = inv ? cx + 610 : cx - 610;
    const xColsFig = inv ? [cx - 860, cx - 265] : [cx + 265, cx + 860];
    const bocetoW = 1140;
    const bocetoH = 660;

    // 1. Dibujo protagonista nacido del concepto (sin tarjeta envolvente)
    const detBoceto = `${frameId}-detalle-0`;
    const iniBoc = l.escena.elements.length;
    if (t.boceto) {
      dibujarBoceto(l, "boceto", t.boceto, xBoceto, yMid - 54, bocetoW, bocetoH, color);
      if (t.boceto.enlace) {
        l.tarjeta(
          "boceto-lnk",
          {
            titulo: cadena(t.boceto.enlace.titulo, "enlace", 24),
            libro: t.boceto.enlace.libro ?? libro,
            pagina: t.boceto.enlace.pagina,
          },
          xBoceto,
          yMid + bocetoH / 2 + 24,
          440,
          108,
        );
      }
    }
    for (const el of l.escena.elements.slice(iniBoc)) {
      el.customData = { ...el.customData, detalleMapa: detBoceto };
    }

    // 2. Dos figuras principales del libro en el lado opuesto (solo la exterior lleva tarjeta PDF
    // para mantener >= 1000 px entre centros táctiles y pasar WCAG 2.2 target-size a 375 px).
    // Si el libro es puramente textual (sin recortes), renderizar 2 columnas conceptuales (`ideas`).
    const figTop = plan.figuras.slice(0, 2);
    if (figTop.length) {
      figTop.forEach((fig, k) => {
        const detId = `${frameId}-detalle-${k + 1}`;
        const fx = xColsFig[k];
        const fy = yMid - 120;
        const esExterior = inv ? k === 0 : k === 1;
        const ini = l.escena.elements.length;
        tituloDisplay(
          l,
          `figtop-tit-${k}`,
          cadena(fig.titulo_enlace ?? `Figura ${k + 1}`, "título figura", 28),
          fx,
          fy - 252,
          520,
          28,
          color,
        );
        pintarFiguraSuelta(l, `figtop-${k}`, fig, libro, fx, fy + 24, 520, 470, {
          conTarjeta: esExterior,
          detalleId: detId,
        });
        for (const el of l.escena.elements.slice(ini)) {
          el.customData = { ...el.customData, detalleMapa: detId };
        }
      });
    } else if (plan.ideas.length) {
      const ideasTop = plan.ideas.slice(0, 2);
      ideasTop.forEach((idea, k) => {
        campos(idea, ["titulo", "texto", "ref", "enlace"], "idea");
        const detId = `${frameId}-detalle-${k + 1}`;
        const fx = xColsFig[k];
        const fy = yMid - 120;
        const esExterior = inv ? k === 0 : k === 1;
        const ini = l.escena.elements.length;
        tituloDisplay(l, `idea-tit-${k}`, cadena(idea.titulo, "idea.titulo", 32), fx, fy - 238, 520, 30, color);
        l.curva(
          `idea-ul-${k}`,
          suavizarTrazo(
            [
              [fx - 210, fy - 204],
              [fx, fy - 208],
              [fx + 210, fy - 203],
            ],
            `${frameId}-iul-${k}`,
            { pasos: 6, temblor: 1.8 },
          ),
          color,
          2.0,
          "freedraw",
        );
        const cuerpo = envolverN(cadena(idea.texto, "idea.texto", 280, 6), l.mano.fontFamily, 24, 510, 7);
        l.texto(`idea-txt-${k}`, cuerpo, fx, fy - 42, { tam: 24, max: 530 });
        if (esExterior && idea.enlace) {
          l.tarjeta(
            `idea-lnk-${k}`,
            {
              titulo: cadena(idea.enlace.titulo, "enlace", 24),
              libro: idea.enlace.libro ?? libro,
              pagina: idea.enlace.pagina,
            },
            fx,
            fy + 188,
            440,
            108,
          );
        } else if (idea.ref) {
          l.texto(`idea-ref-${k}`, cadena(idea.ref, "idea.ref", 48), fx, fy + 168, {
            voz: l.mono,
            tam: 19,
            color: "#475569",
            max: 520,
          });
        }
        for (const el of l.escena.elements.slice(ini)) {
          el.customData = { ...el.customData, detalleMapa: detId };
        }
      });
    }

    // Notas adhesivas semánticas debajo de las 2 figuras superiores
    const notasTop = plan.notas.slice(0, 2);
    notasTop.forEach((nt, k) => {
      const nx = xColsFig[k] ?? (inv ? cx - 560 : cx + 560);
      const ny = yMid + 310;
      l.nota(`nota-${k}`, { rol: resolverRol(l, nt.rol), texto: nt.texto }, nx, ny, 560);
    });

    // Flecha orgánica conectando el boceto conceptual con la figura más cercana (sin cruzar otras imágenes)
    const dir = inv ? -1 : 1;
    const figCercana = inv ? xColsFig[1] : xColsFig[0];
    const xIniFl = xBoceto + dir * (bocetoW / 2 - 4);
    const xFinFl = figCercana - dir * 256;
    l.curva(
      "flecha-evidencia",
      [
        [xIniFl, yMid - 86],
        [(xIniFl + xFinFl) / 2, yMid - 102],
        [xFinFl, yMid - 86],
      ],
      color,
      2.2,
      "arrow",
      { strokeStyle: "dashed" },
    );

    // ── FILA INFERIOR: SEGUNDO BOCETO Y FIGURAS COMPLEMENTARIAS ─────────────
    const yLowTop = top + altoCabeza + altoFilaMedia + 24;
    const figsRest = plan.figuras.slice(2);
    let idxDetalle = 3;

    if (plan.tieneExtra) {
      const exW = 1180,
        exH = 510;
      const exX = inv ? left + exW / 2 + 50 : left + W - exW / 2 - 50;
      const exY = yLowTop + exH / 2 + 12;
      const detEx = `${frameId}-detalle-${idxDetalle++}`;
      const iniEx = l.escena.elements.length;
      dibujarBoceto(l, "extra", t.boceto_extra, exX, exY, exW, exH, color);
      if (t.boceto_extra.enlace) {
        l.texto(
          "extra-pag",
          `${cadena(t.boceto_extra.enlace.titulo, "enlace", 28)} · PDF pág. ${t.boceto_extra.enlace.pagina}`,
          exX,
          exY + exH / 2 + 34,
          { voz: l.mono, tam: 21, color, max: 620 },
        );
      }
      for (const el of l.escena.elements.slice(iniEx)) {
        el.customData = { ...el.customData, detalleMapa: detEx };
      }

      const baseFigX = inv ? left + exW + 130 : left + 60;
      const anchoDisp = W - exW - 190;
      if (figsRest.length) {
        figsRest.forEach((fig, k) => {
          const col = k % 2,
            row = Math.floor(k / 2);
          const fx = baseFigX + (col + 0.5) * (anchoDisp / Math.min(2, figsRest.length));
          const fy = yLowTop + 195 + row * 400;
          const detId = `${frameId}-detalle-${idxDetalle++}`;
          const ini = l.escena.elements.length;
          tituloDisplay(
            l,
            `figrest-tit-${k}`,
            cadena(fig.titulo_enlace ?? `Detalle ${k + 1}`, "título figura", 28),
            fx,
            fy - 182,
            500,
            26,
            color,
          );
          pintarFiguraSuelta(l, `figrest-${k}`, fig, libro, fx, fy + 16, 500, 340, {
            conTarjeta: false,
            detalleId: detId,
          });
          for (const el of l.escena.elements.slice(ini)) {
            el.customData = { ...el.customData, detalleMapa: detId };
          }
        });
      } else if (plan.tacticas.length) {
        const txCol = baseFigX + anchoDisp / 2;
        const detTact = `${frameId}-detalle-${idxDetalle++}`;
        const iniTact = l.escena.elements.length;
        tituloDisplay(l, "tact-hdr", "Tácticas aplicables hoy", txCol, yLowTop + 42, anchoDisp - 40, 34, color);
        l.curva(
          "tact-ul",
          suavizarTrazo(
            [
              [txCol - 320, yLowTop + 76],
              [txCol, yLowTop + 72],
              [txCol + 320, yLowTop + 77],
            ],
            `${frameId}-tul`,
            { pasos: 8, temblor: 1.8 },
          ),
          color,
          2.0,
          "freedraw",
        );
        const pasoT = Math.min(182, 540 / Math.max(1, plan.tacticas.length));
        plan.tacticas.forEach((tac, k) => {
          campos(tac, ["texto", "ref"], "tactica");
          const ty = yLowTop + 158 + k * pasoT;
          const cuerpo = envolverN(
            `${k + 1}. ${cadena(tac.texto, "tactica.texto", 160, 3)}`,
            l.mano.fontFamily,
            23,
            anchoDisp - 48,
            3,
          );
          l.texto(`tact-txt-${k}`, cuerpo, txCol, ty, { tam: 23, max: anchoDisp - 20 });
          if (tac.ref) {
            const nLin = cuerpo.split("\n").length;
            l.texto(`tact-ref-${k}`, cadena(tac.ref, "tactica.ref", 58), txCol, ty + nLin * 15 + 26, {
              voz: l.mono,
              tam: 18,
              color: "#475569",
              max: anchoDisp - 40,
            });
          }
        });
        for (const el of l.escena.elements.slice(iniTact)) {
          el.customData = { ...el.customData, detalleMapa: detTact };
        }
      }
    } else if (figsRest.length) {
      const cols = Math.min(3, figsRest.length);
      const pasoX = (W - 160) / cols;
      figsRest.forEach((fig, k) => {
        const col = k % cols,
          row = Math.floor(k / cols);
        const fx = left + 80 + (col + 0.5) * pasoX;
        const fy = yLowTop + 195 + row * 400;
        const detId = `${frameId}-detalle-${idxDetalle++}`;
        const ini = l.escena.elements.length;
        tituloDisplay(
          l,
          `figrest-tit-${k}`,
          cadena(fig.titulo_enlace ?? `Detalle ${k + 1}`, "título figura", 28),
          fx,
          fy - 182,
          Math.min(680, pasoX - 60),
          26,
          color,
        );
        pintarFiguraSuelta(l, `figrest-${k}`, fig, libro, fx, fy + 16, Math.min(680, pasoX - 60), 340, {
          conTarjeta: false,
          detalleId: detId,
        });
        for (const el of l.escena.elements.slice(ini)) {
          el.customData = { ...el.customData, detalleMapa: detId };
        }
      });
    }
  });
}

// Satélite superior derecho: mapa mental orgánico transversal sin cajas en las hojas.
function pintarSateliteMental(l, mental, cx, cy) {
  campos(mental, ["titulo", "ramas"], "satelite_mental");
  const ramas = lista(mental.ramas, "satelite_mental.ramas", 2, 6);
  const W = 3820,
    H = 2500;
  l.marco("sat-mental", "Mapa mental · Conceptos conectados", cx, cy, W, H, () => {
    tituloDisplay(l, "sat-m-tit", "Mapa mental transversal", cx, cy - H / 2 + 88, 2800, 86, PALETA_TERRITORIOS[0]);
    const hubG = "sat-m-hub";
    l.agregar("sat-m-bg", "rectangle", cx - 255, cy - 92, 510, 184, {
      backgroundColor: l.paleta.concepto_o_conexion,
      strokeColor: l.tinta,
      strokeWidth: 4.5,
      roundness: { type: 3 },
      groupIds: [hubG],
    });
    tituloDisplay(l, "sat-m-centro", cadena(mental.titulo, "mental.titulo", 36, 2), cx, cy, 460, 44, l.tinta, hubG);

    const lados = [[], []];
    ramas.forEach((r, i) => lados[i % 2].push({ r, i }));

    for (const [lado, grupoRamas] of lados.entries()) {
      const s = lado === 0 ? -1 : 1;
      const nR = grupoRamas.length;
      const pasoR = (H - 360) / Math.max(1, nR);
      grupoRamas.forEach(({ r, i }, idx) => {
        campos(r, ["nombre", "subgrupos"], "rama");
        const nombre = cadena(r.nombre, "rama.nombre", 32);
        const subgrupos = lista(r.subgrupos, "rama.subgrupos", 1, 3);
        const color = colorTerritorio(i);
        const ry = cy - (H - 360) / 2 + (idx + 0.5) * pasoR + 40;
        const rx = cx + s * 490;
        const rw = medir(nombre, l.display.fontFamily, 36);
        const rxIn = rx - s * (rw / 2 + 14);
        const rxOut = rx + s * (rw / 2 + 14);
        l.curva(
          `mm-tr-${i}`,
          [
            [cx + s * 256, cy + (idx - (nR - 1) / 2) * 48],
            [cx + s * 335, (cy + ry) / 2],
            [rxIn, ry],
          ],
          color,
          6,
          "line",
        );
        l.texto(`mm-r-${i}`, nombre, rx, ry, { voz: l.display, tam: 36, max: 450, color });

        const subX = cx + s * 920;
        const pasoSub = Math.min(220, (pasoR - 50) / Math.max(1, subgrupos.length));
        subgrupos.forEach((sg, k) => {
          campos(sg, ["nombre", "hojas"], "subgrupo");
          const sNom = cadena(sg.nombre, "subgrupo.nombre", 28);
          const hojas = lista(sg.hojas, "subgrupo.hojas", 1, 2);
          const sy = ry + (k - (subgrupos.length - 1) / 2) * pasoSub;
          const sw = medir(sNom, l.mano.fontFamily, 25);
          const sxIn = subX - s * (sw / 2 + 12);
          const sxOut = subX + s * (sw / 2 + 12);
          l.curva(
            `mm-sg-${i}-${k}`,
            [
              [rxOut, ry],
              [(rxOut + sxIn) / 2, (ry + sy) / 2],
              [sxIn, sy],
            ],
            color,
            3.5,
            "line",
          );
          l.texto(`mm-sgt-${i}-${k}`, sNom, subX, sy, { tam: 25, max: 350, color });

          hojas.forEach((ht, m) => {
            const clean = cadena(ht, "hoja", 44);
            const hy = sy + (m - (hojas.length - 1) / 2) * 60;
            const hw = medir(clean, l.mano.fontFamily, 23);
            const hxIn = cx + s * 1190;
            const hx = hxIn + s * (hw / 2 + 14);
            l.curva(
              `mm-h-${i}-${k}-${m}`,
              [
                [sxOut, sy],
                [(sxOut + hxIn) / 2, hy],
                [hxIn, hy],
              ],
              color,
              1.8,
              "line",
            );
            l.texto(`mm-ht-${i}-${k}-${m}`, clean, hx, hy, { tam: 23, max: 690 });
          });
        });
      });
    }
  });
}

// Satélite inferior derecho: retos activos, preguntas de colisión y zona de boceto libre.
function pintarSateliteTaller(l, taller, libro, cx, cy) {
  campos(taller, ["titulo", "subtitulo", "retos", "colisiones"], "satelite_taller");
  const retos = lista(taller.retos, "satelite_taller.retos", 2, 8);
  const colisiones = lista(taller.colisiones ?? [], "satelite_taller.colisiones", 0, 4);
  const W = 3820,
    H = 2500;
  const left = cx - W / 2,
    top = cy - H / 2;

  l.marco("sat-taller", "Taller de bocetos y colisiones", cx, cy, W, H, () => {
    const color = PALETA_TERRITORIOS[3];
    tituloDisplay(l, "sat-t-tit", cadena(taller.titulo, "taller.titulo", 44), cx, top + 84, 3400, 84, color);
    if (taller.subtitulo) {
      l.texto("sat-t-sub", cadena(taller.subtitulo, "taller.subtitulo", 96), cx, top + 162, { tam: 26, max: 3500 });
    }

    // 6 post-its abiertos en 2 columnas × 3 filas (sin apiñar botones clicables: los saltos
    // de referencia se colocan en las esquinas opuestas con > 1050 px de separación WCAG)
    const cols = 2;
    const rows = Math.ceil(retos.length / cols);
    const pasoY = Math.min(440, (H - 380) / Math.max(1, rows));
    retos.forEach((rt, i) => {
      campos(rt, ["titulo", "consigna", "meta", "pagina", "libro", "etiqueta_ref", "rol"], "reto");
      const col = i % cols,
        row = Math.floor(i / cols);
      const px = left + 510 + col * 1020;
      const py = top + 430 + row * pasoY;
      const rol = resolverRol(l, rt.rol);
      const g = `reto-g-${i}`;
      const det = `sat-taller-detalle-${i}`;
      const ini = l.escena.elements.length;
      l.agregar(`rt-bg-${i}`, "rectangle", px - 455, py - 185, 910, 370, {
        backgroundColor: l.paleta[rol],
        strokeColor: l.tinta,
        strokeWidth: 1.5,
        roughness: 2,
        roundness: { type: 3 },
        groupIds: [g],
      });
      l.texto(`rt-tit-${i}`, cadena(rt.titulo, "reto.titulo", 32), px, py - 144, {
        voz: l.display,
        tam: 30,
        max: 850,
        grupo: g,
      });
      l.texto(`rt-con-${i}`, cadena(rt.consigna, "reto.consigna", 84, 2), px, py - 66, {
        tam: 24,
        max: 850,
        grupo: g,
      });
      l.texto(`rt-met-${i}`, "Meta: " + cadena(rt.meta, "reto.meta", 84, 2), px, py + 18, {
        tam: 20,
        max: 850,
        grupo: g,
      });
      // Tarjeta clicable en los retos 0 y 5 (esquina superior izquierda e inferior derecha: distancia > 1300 px)
      const libroReto = rt.libro ?? libro;
      if (rt.pagina && (i === 0 || i === retos.length - 1)) {
        const titTarjeta = rt.etiqueta_ref
          ? cadena(rt.etiqueta_ref, "reto.etiqueta_ref", 24)
          : `Pág. ${rt.pagina} · Reto`;
        l.tarjeta(`rt-lnk-${i}`, { titulo: titTarjeta, libro: libroReto, pagina: rt.pagina }, px, py + 122, 430, 102);
      } else if (rt.pagina) {
        const txtRef = rt.etiqueta_ref
          ? cadena(rt.etiqueta_ref, "reto.etiqueta_ref", 44)
          : `Referencia: PDF pág. ${rt.pagina}`;
        l.texto(`rt-pag-${i}`, txtRef, px, py + 122, {
          voz: l.mono,
          tam: 20,
          color: l.tinta,
          max: 560,
          grupo: g,
        });
      }
      for (const el of l.escena.elements.slice(ini)) {
        el.customData = { ...el.customData, detalleMapa: det };
      }
    });

    // Columna derecha: preguntas de colisión + zona blanca punteada de bocetos
    const rx = left + W - 890;
    if (colisiones.length) {
      tituloDisplay(l, "col-hdr", "¿Qué conectan estos capítulos?", rx, top + 286, 1580, 42, PALETA_TERRITORIOS[4]);
      colisiones.forEach((c, k) => {
        const cyCol = top + 394 + k * 140;
        l.nota(`col-n-${k}`, { rol: "sintesis_o_meta", texto: cadena(c, "colision", 96, 2) }, rx, cyCol, 1580);
      });
    }

    const padTop = top + (colisiones.length ? 394 + colisiones.length * 140 + 65 : 280);
    const padH = Math.max(760, top + H - 80 - padTop);
    const padW = 1580;
    l.agregar("pad-libre", "rectangle", rx - padW / 2, padTop, padW, padH, {
      backgroundColor: "#ffffff",
      strokeColor: l.anillos[0],
      strokeWidth: 2,
      strokeStyle: "dashed",
      roundness: { type: 3 },
    });
    l.texto("pad-tit", "Zona libre para dibujar en «Anotar copia»", rx, padTop + 48, {
      voz: l.display,
      tam: 32,
      max: padW - 60,
      color,
    });
    l.texto("pad-sub", "Dibuja aquí tus propias metáforas, pruebas y cruces entre capítulos.", rx, padTop + 102, {
      tam: 23,
      max: padW - 60,
    });
  });
}

export function libroVivo(l, receta) {
  campos(
    receta,
    ["layout", "papel", "libro", "titulo", "subtitulo", "rango", "territorios", "conexiones", "satelite_mental", "satelite_taller"],
    "libro-vivo",
  );
  const libro = cadena(receta.libro, "libro", 40);
  const titulo = cadena(receta.titulo, "titulo", 44, 2);
  const subtitulo = cadena(receta.subtitulo ?? receta.rango ?? "", "subtitulo", 84);
  const territorios = lista(receta.territorios, "territorios", 2, 16);
  const conexiones = lista(receta.conexiones ?? [], "conexiones", 0, 24);

  const planes = territorios.map((t, i) => planificarTerritorio(t, i));
  const rCompas = 1220;
  const rMid = 880;
  const rCore = 490;
  const { angulos, radios, posiciones } = ubicarTerritorios(planes, rCompas);
  const paso = (2 * Math.PI) / planes.length;

  // ── 1. COMPÁS RADIAL PROTAGONISTA AL CENTRO (opacidad 100%, sin oscurecer el papel) ──
  const fondo = { locked: true, strokeWidth: 4, opacity: 100 };
  const ringIds = ["compas-ext", "compas-mid", "compas-core"];
  [
    [rCompas, l.anillos[2], l.tinta],
    [rMid, l.anillos[1], l.tinta],
    [rCore, l.anillos[0], l.tinta],
  ].forEach(([r, bg, st], k) => {
    l.agregar(ringIds[k], "ellipse", -r, -r, 2 * r, 2 * r, {
      ...fondo,
      backgroundColor: bg,
      strokeColor: st,
      groupIds: k === 2 ? ["compas-core-g"] : [],
    });
  });

  const bordeDer = Math.max(...planes.map((p, i) => posiciones[i][0] + p.ancho / 2));
  const maxExt = Math.max(...radios) + 1250;

  for (let i = 0; i < planes.length; i++) {
    const aSep = angulos[i] - paso / 2;
    const x0 = rCore * Math.cos(aSep),
      y0 = rCore * Math.sin(aSep);
    const x1 = rCompas * Math.cos(aSep),
      y1 = rCompas * Math.sin(aSep);
    l.divisor(`compas-rad-${i}`, x0, y0, x1 - x0, y1 - y0, l.tinta, 3.2, { locked: true });

    // Trazos freedraw orgánicos largos dividiendo las cuñas exteriores (se detienen antes de los satélites)
    const limiteDer = Math.cos(aSep) > 0.25 ? (bordeDer + 140) / Math.cos(aSep) : maxExt;
    const largoRayo = Math.min(maxExt, limiteDer);
    const xOut0 = (rCompas + 24) * Math.cos(aSep),
      yOut0 = (rCompas + 24) * Math.sin(aSep);
    const xOutMid = ((rCompas + largoRayo) * 0.5) * Math.cos(aSep + 0.018),
      yOutMid = ((rCompas + largoRayo) * 0.5) * Math.sin(aSep + 0.018);
    const xOut1 = largoRayo * Math.cos(aSep),
      yOut1 = largoRayo * Math.sin(aSep);
    l.curva(
      `divisor-libre-${i}`,
      suavizarTrazo(
        [
          [xOut0, yOut0],
          [xOutMid, yOutMid],
          [xOut1, yOut1],
        ],
        `div-libre-${i}`,
        { pasos: 14, temblor: 14 },
      ),
      l.tinta,
      2.2,
      "freedraw",
      { locked: true },
    );

    // Etiqueta clara de cada capítulo sobre el anillo exterior del compás
    const aChap = angulos[i];
    const rTag = (rMid + rCompas) / 2;
    const tx = Math.round(rTag * Math.cos(aChap));
    const ty = Math.round(rTag * Math.sin(aChap));
    const tagG = `compas-tag-${i}`;
    l.agregar(`ctag-bg-${i}`, "rectangle", tx - 165, ty - 46, 330, 92, {
      backgroundColor: "#fff6f0",
      strokeColor: colorTerritorio(i),
      strokeWidth: 3,
      roundness: { type: 3 },
      groupIds: [tagG],
      locked: true,
    });
    const corto = planes[i].titulo.length > 18 ? planes[i].titulo.slice(0, 17).trim() + "…" : planes[i].titulo;
    l.texto(`ctag-txt-${i}`, `${NUM(i)} · ${corto}`, tx, ty, {
      tam: 24,
      max: 310,
      color: l.tinta,
      grupo: tagG,
    });
  }

  // Título grande dentro del núcleo oscuro (#ffffff sobre #3E6F8D: contraste 5.44:1)
  tituloDisplay(l, "compas-tit", titulo, 0, -76, 860, 88, "#ffffff", "compas-core-g");
  l.texto("compas-sub", subtitulo, 0, 108, { tam: 34, max: 820, color: "#ffffff", grupo: "compas-core-g" });

  // ── 2. TERRITORIOS ABIERTOS RADIANDO ALREDEDOR DEL COMPÁS ─────────────────
  const mapaPos = new Map();
  planes.forEach((plan, i) => {
    const [tx, ty] = posiciones[i];
    mapaPos.set(plan.id, { x: tx, y: ty, ang: angulos[i], plan, idx: i });
    pintarTerritorio(l, plan, i, tx, ty, libro);
  });

  // ── 3. PUENTES TRANSVERSALES ENTRE CAPÍTULOS (colisión y conexión de ideas) ─
  // Se apoyan limpiamente sobre el borde del compás para enlazar capítulos sin cruzar textos.
  const usadosPuente = [];
  conexiones.forEach((con, k) => {
    campos(con, ["desde", "hacia", "etiqueta", "color"], "conexion");
    const a = mapaPos.get(con.desde);
    const b = mapaPos.get(con.hacia);
    if (!a || !b) throw Error(`Conexión inválida: ${con.desde} -> ${con.hacia}`);
    const color = colorTerritorio(a.idx);
    const rAncla = rCompas + 100;
    const p0 = [rAncla * Math.cos(a.ang), rAncla * Math.sin(a.ang)];
    const p2 = [rAncla * Math.cos(b.ang), rAncla * Math.sin(b.ang)];
    let da = b.ang - a.ang;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    let midAng = a.ang + da / 2;
    let mejor = [Math.round((rCompas + 230) * Math.cos(midAng)), Math.round((rCompas + 230) * Math.sin(midAng))];
    let encontrado = false;
    const radiosCand =
      conexiones.length > 8
        ? [rCompas + 340, rCompas + 520, rCompas + 700, rCompas + 900, rCompas + 1120, rCompas + 1350]
        : [rCompas + 240, rCompas + 390, rCompas + 540, rCompas + 700, rCompas + 900];
    for (const rCand of radiosCand) {
      if (encontrado) break;
      for (let step = 0; step < 36; step++) {
        const angCand = midAng + (step % 2 === 0 ? 1 : -1) * 0.09 * Math.ceil(step / 2);
        const lx = Math.round(rCand * Math.cos(angCand)),
          ly = Math.round(rCand * Math.sin(angCand));
        const tocaTerr = planes.some((p, j) => {
          const [px, py] = posiciones[j];
          return Math.abs(lx - px) < p.ancho / 2 + 275 && Math.abs(ly - py) < p.alto / 2 + 95;
        });
        const tocaOtro = usadosPuente.some(([ux, uy]) => Math.abs(lx - ux) < 510 && Math.abs(ly - uy) < 165);
        if (!tocaTerr && !tocaOtro) {
          mejor = [lx, ly];
          encontrado = true;
          break;
        }
      }
    }
    const p1 = mejor;
    usadosPuente.push(p1);
    l.curva(`puente-${k}`, [p0, p1, p2], color, 3.2, "arrow", {
      strokeStyle: "dashed",
      startArrowhead: "arrow",
    });
    const et = cadena(con.etiqueta, "conexion.etiqueta", 44, 2);
    l.nota(`puente-lab-${k}`, { rol: "sintesis_o_meta", texto: et }, p1[0], p1[1], 490);
  });

  // ── 4. SATÉLITES FLOTANTES A LA DERECHA (pegados con aire limpio al radial) ─
  const satX = bordeDer + 2160;
  if (receta.satelite_mental) {
    pintarSateliteMental(l, receta.satelite_mental, satX, -1420);
  }
  if (receta.satelite_taller) {
    pintarSateliteTaller(l, receta.satelite_taller, libro, satX, 1420);
  }
}
