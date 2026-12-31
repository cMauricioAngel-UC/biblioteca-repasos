import { cadena, campos, lista, medir } from "./lienzo.mjs";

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

function dibujarEsquema(l, item, cx, cy, color) {
  const tipo = item.tipo;
  const etiquetas = lista(item.etiquetas, "etiquetas", 3, 4).map((e) => cadena(e, "etiqueta", 28));
  if (tipo === "venn_3") {
    const ox = cx - 140, oy = cy + 6;
    const circulos = [
      [ox - 66, oy - 34, l.paleta.formula_o_enlace, l.tintasAtlas[4]],
      [ox + 66, oy - 34, l.paleta.intuicion_o_idea, l.tintasAtlas[3]],
      [ox, oy + 44, l.paleta.verificacion_o_resuelto, l.tintasAtlas[2]],
    ];
    circulos.forEach(([x, y, bg, st], k) => {
      l.agregar("venn-" + k, "ellipse", x - 88, y - 88, 176, 176, {
        backgroundColor: bg,
        strokeColor: st,
        strokeWidth: 2,
        opacity: 100,
        fillStyle: "hachure",
      });
    });
    // Etiquetas fuera de las superposiciones para legibilidad y contraste AA garantizado.
    l.texto("v-lab-0", etiquetas[0], ox - 280, oy - 90, { tam: 22, max: 250 });
    l.curva("v-arr-0", [[ox - 165, oy - 82], [ox - 125, oy - 65]], l.tinta, 2);
    l.texto("v-lab-1", etiquetas[1], ox + 280, oy - 90, { tam: 22, max: 250 });
    l.curva("v-arr-1", [[ox + 165, oy - 82], [ox + 125, oy - 65]], l.tinta, 2);
    l.texto("v-lab-2", etiquetas[2], ox - 280, oy + 92, { tam: 22, max: 250 });
    l.curva("v-arr-2", [[ox - 165, oy + 86], [ox - 78, oy + 72]], l.tinta, 2);
    if (etiquetas[3]) {
      const gx = cx + 360, gy = oy + 40;
      const gId = "venn-centro-g";
      l.agregar("v-centro-bg", "rectangle", gx - 145, gy - 32, 290, 64, {
        backgroundColor: l.paleta.trampa_o_alerta,
        strokeColor: l.tinta,
        strokeWidth: 2,
        roundness: { type: 3 },
        groupIds: [gId],
      });
      l.texto("v-lab-3", etiquetas[3], gx, gy, { tam: 22, max: 270, grupo: gId });
      l.curva("v-arr-3", [[gx - 150, gy - 6], [ox + 100, oy + 12], [ox + 12, oy - 4]], color, 3);
    }
    return;
  }

  if (tipo === "ciclo_iterativo") {
    const nodos = [
      [cx, cy - 92, l.paleta.formula_o_enlace],
      [cx + 350, cy + 4, l.paleta.intuicion_o_idea],
      [cx, cy + 100, l.paleta.verificacion_o_resuelto],
      [cx - 350, cy + 4, l.paleta.sintesis_o_meta],
    ];
    nodos.forEach(([nx, ny, bg], k) => {
      if (!etiquetas[k]) return;
      const gId = "ciclo-g-" + k;
      l.agregar("ciclo-box-" + k, "rectangle", nx - 135, ny - 30, 270, 60, {
        backgroundColor: bg,
        strokeColor: l.tinta,
        strokeWidth: 2,
        roundness: { type: 3 },
        groupIds: [gId],
      });
      l.texto("ciclo-txt-" + k, etiquetas[k], nx, ny, { tam: 24, max: 250, grupo: gId });
    });
    l.curva("ciclo-a0", [[cx + 145, cy - 86], [cx + 265, cy - 66], [cx + 325, cy - 34]], color, 3);
    l.curva("ciclo-a1", [[cx + 325, cy + 42], [cx + 265, cy + 80], [cx + 145, cy + 96]], color, 3);
    l.curva("ciclo-a2", [[cx - 145, cy + 96], [cx - 265, cy + 80], [cx - 325, cy + 42]], color, 3);
    l.curva("ciclo-a3", [[cx - 325, cy - 34], [cx - 265, cy - 66], [cx - 145, cy - 86]], color, 3);
    return;
  }

  if (tipo === "progresion_3") {
    const xs = [cx - 410, cx, cx + 410];
    const sy = cy - 34;
    // 1. Punto con ejes sutiles
    l.curva("p-ax-h", [[xs[0] - 62, sy], [xs[0] + 62, sy]], l.anillos[0], 1, "line");
    l.curva("p-ax-v", [[xs[0], sy - 54], [xs[0], sy + 54]], l.anillos[0], 1, "line");
    l.agregar("p-dot", "ellipse", xs[0] - 16, sy - 16, 32, 32, {
      backgroundColor: l.tinta,
      strokeColor: l.tinta,
    });
    // 2. Línea en movimiento (curva expresiva)
    l.curva(
      "p-line",
      [
        [xs[1] - 96, sy + 28],
        [xs[1] - 32, sy - 44],
        [xs[1] + 34, sy + 36],
        [xs[1] + 98, sy - 26],
      ],
      color,
      4,
      "line",
    );
    // 3. Plano con relleno hachure
    l.agregar("p-plane", "rectangle", xs[2] - 88, sy - 50, 176, 100, {
      backgroundColor: l.paleta.formula_o_enlace,
      strokeColor: l.tinta,
      strokeWidth: 2,
      fillStyle: "hachure",
    });
    // Flechas conectoras
    l.curva("p-conn-0", [[xs[0] + 100, sy], [xs[1] - 125, sy]], l.tinta, 3);
    l.curva("p-conn-1", [[xs[1] + 125, sy], [xs[2] - 115, sy]], l.tinta, 3);
    xs.forEach((px, k) => {
      if (etiquetas[k]) l.texto("p-lab-" + k, etiquetas[k], px, cy + 72, { tam: 22, max: 350 });
    });
    return;
  }

  if (tipo === "barras_ritmo") {
    const base = cy + 36;
    const alturas = [74, 74, 74, 74, 108, 86, 138, 74];
    const startX = cx - 420;
    const paso = 114;
    alturas.forEach((h, k) => {
      const bx = startX + k * paso;
      const esAcento = k === 6;
      const bg = esAcento
        ? l.tintasAtlas[1]
        : k >= 4
          ? l.tintasAtlas[4]
          : l.anillos[0];
      l.agregar("bar-" + k, "rectangle", bx - 24, base - h, 48, h, {
        backgroundColor: bg,
        strokeColor: l.tinta,
        strokeWidth: esAcento ? 3 : 2,
        fillStyle: esAcento ? "solid" : "hachure",
      });
    });
    l.curva("bar-base", [[startX - 46, base + 6], [startX + 7 * paso + 46, base + 6]], l.tinta, 2, "line");
    const posLab = [startX + 1.5 * paso, startX + 4.3 * paso, startX + 6 * paso];
    if (etiquetas[0]) l.texto("b-lab-0", etiquetas[0], posLab[0], cy + 84, { tam: 21, max: 320 });
    if (etiquetas[1]) l.texto("b-lab-1", etiquetas[1], posLab[1], cy + 84, { tam: 21, max: 280 });
    if (etiquetas[3] || etiquetas[2]) {
      const acentoTxt = etiquetas[3] ?? etiquetas[2];
      l.texto("b-lab-2", acentoTxt, posLab[2], cy - 158, { tam: 21, max: 260, color: l.tintasAtlas[1] });
      l.curva("b-arr-ac", [[posLab[2], cy - 138], [posLab[2], base - 144]], l.tintasAtlas[1], 2);
    }
    return;
  }

  throw Error("Tipo de esquema desconocido: " + tipo);
}

function dibujarBocetoContraste(l, clave, cx, cy, color) {
  const s = clave.toLowerCase();
  if (s.includes("caja")) {
    // 1 flecha corta -> caja vacía
    l.curva("boc-a", [[cx - 110, cy], [cx - 26, cy]], color, 3);
    l.agregar("boc-box", "rectangle", cx - 10, cy - 34, 96, 68, {
      backgroundColor: "transparent",
      strokeColor: l.tinta,
      strokeWidth: 2,
    });
    return;
  }
  if (s.includes("3x3") || s.includes("estrella")) {
    // Red 3x3 -> flecha a rombo/estrella destacada
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        l.agregar(`boc-g-${r}-${c}`, (r + c) % 2 ? "ellipse" : "rectangle", cx - 135 + c * 36, cy - 42 + r * 32, 22, 22, {
          backgroundColor: l.paleta.intuicion_o_idea,
          strokeColor: l.tinta,
          strokeWidth: 1.5,
        });
      }
    }
    l.curva("boc-arr", [[cx - 15, cy], [cx + 42, cy]], color, 3);
    l.agregar("boc-star", "diamond", cx + 52, cy - 34, 68, 68, {
      backgroundColor: l.paleta.verificacion_o_resuelto,
      strokeColor: color,
      strokeWidth: 3,
    });
    return;
  }
  if (s.includes("fugan") || s.includes("horizonte")) {
    // 2 líneas fugan a 1 punto de fuga
    l.curva("boc-h", [[cx - 125, cy - 28], [cx + 125, cy - 28]], l.anillos[0], 1, "line", { strokeStyle: "dashed" });
    l.agregar("boc-vp", "ellipse", cx - 6, cy - 34, 12, 12, { backgroundColor: color, strokeColor: color });
    l.curva("boc-r1", [[cx, cy - 28], [cx - 110, cy + 44]], l.tinta, 2, "line");
    l.curva("boc-r2", [[cx, cy - 28], [cx + 110, cy + 44]], l.tinta, 2, "line");
    l.curva("boc-r3", [[cx - 72, cy + 20], [cx + 72, cy + 20]], color, 2, "line");
    l.curva("boc-r4", [[cx - 38, cy - 2], [cx + 38, cy - 2]], color, 2, "line");
    return;
  }
  if (s.includes("cubo") || s.includes("paralela")) {
    // Dos cubos paralelos de igual escala
    for (const dx of [-62, 42]) {
      l.agregar("boc-c1-" + dx, "rectangle", cx + dx - 28, cy - 18, 52, 52, {
        backgroundColor: l.paleta.concepto_o_conexion,
        strokeColor: l.tinta,
        strokeWidth: 2,
      });
      l.curva("boc-c2-" + dx, [[cx + dx - 28, cy - 18], [cx + dx - 8, cy - 38], [cx + dx + 44, cy - 38], [cx + dx + 24, cy - 18]], l.tinta, 2, "line");
      l.curva("boc-c3-" + dx, [[cx + dx + 44, cy - 38], [cx + dx + 44, cy + 14], [cx + dx + 24, cy + 34]], l.tinta, 2, "line");
    }
    return;
  }
  if (s.includes("clavo") || s.includes("hilo")) {
    const pts = [
      [cx - 105, cy - 28],
      [cx - 35, cy + 32],
      [cx + 12, cy - 36],
      [cx + 95, cy + 24],
      [cx - 75, cy + 26],
      [cx + 68, cy - 22],
    ];
    for (let k = 0; k < pts.length - 1; k++) {
      l.curva("boc-th-" + k, [pts[k], pts[k + 1]], k % 2 ? color : l.tinta, 2, "line");
    }
    l.curva("boc-th-x", [pts[0], pts[3]], color, 1.5, "line");
    pts.forEach(([px, py], k) =>
      l.agregar("boc-pin-" + k, "ellipse", px - 6, py - 6, 12, 12, { backgroundColor: l.tinta, strokeColor: l.tinta }),
    );
    return;
  }
  if (s.includes("bucle") || s.includes("haz") || s.includes("curva")) {
    for (let k = 0; k < 6; k++) {
      const f = k * 14;
      l.curva("boc-fan-" + k, [[cx - 110, cy + 34], [cx - 20 + f, cy - 42 + k * 6], [cx + 105, cy - 26 + f]], color, 1.8, "line");
    }
    return;
  }
  if (s.includes("eje") && s.includes("2")) {
    l.curva("boc-axis", [[cx, cy - 44], [cx, cy + 44]], l.anillos[0], 2, "line", { strokeStyle: "dashed" });
    l.agregar("boc-s1", "ellipse", cx - 88, cy - 26, 52, 52, { backgroundColor: l.paleta.formula_o_enlace, strokeColor: l.tinta, strokeWidth: 2 });
    l.agregar("boc-s2", "ellipse", cx + 36, cy - 26, 52, 52, { backgroundColor: l.paleta.formula_o_enlace, strokeColor: l.tinta, strokeWidth: 2 });
    return;
  }
  // Asimetría por defecto: eje + 1 círculo grande + 2 chicos
  l.curva("boc-axis-a", [[cx, cy - 44], [cx, cy + 44]], l.anillos[0], 2, "line", { strokeStyle: "dashed" });
  l.agregar("boc-big", "ellipse", cx - 106, cy - 36, 74, 74, { backgroundColor: l.paleta.trampa_o_alerta, strokeColor: l.tinta, strokeWidth: 2 });
  l.agregar("boc-sm1", "ellipse", cx + 32, cy - 28, 30, 30, { backgroundColor: l.paleta.intuicion_o_idea, strokeColor: l.tinta, strokeWidth: 2 });
  l.agregar("boc-sm2", "ellipse", cx + 76, cy + 12, 26, 26, { backgroundColor: l.paleta.verificacion_o_resuelto, strokeColor: l.tinta, strokeWidth: 2 });
}

export function muralEstudio(l, receta) {
  campos(
    receta,
    ["layout", "titulo", "subtitulo", "papel", "libro", "esquemas_dibujados", "contrastes", "mapa_mental", "galeria", "retos_repaso"],
    "mural-estudio",
  );
  const titulo = cadena(receta.titulo, "título del mural", 44);
  const subtitulo = cadena(receta.subtitulo, "subtítulo", 96);
  const libro = cadena(receta.libro, "libro", 40);
  const esquemas = lista(receta.esquemas_dibujados, "esquemas_dibujados", 4, 4);
  const contrastes = lista(receta.contrastes, "contrastes", 4, 4);
  const retos = lista(receta.retos_repaso, "retos_repaso", 4, 6);
  const galeria = lista(receta.galeria, "galeria", 1, 14);
  campos(receta.mapa_mental, ["titulo", "ramas"], "mapa_mental");
  const ramas = lista(receta.mapa_mental.ramas, "ramas", 4, 4);

  // Cabecera macro del mural
  l.ancla("mural-titulo", titulo, 0, -2120, 4400, 128);
  l.texto("mural-subtitulo", subtitulo, 0, -2005, { tam: 36, max: 4600, color: l.tintasAtlas[4] });
  l.divisor("mural-div-top", -3120, -1938, 6240, 0, l.anillos[0], 3, { locked: true });

  // ── ZONA 01 · ESQUEMAS DIBUJADOS NATIVOS ──────────────────────────────────
  l.marco("zona-01", "01 · Esquemas dibujados", -1630, -1120, 3120, 1520, () => {
    const color = l.tintasAtlas[2];
    l.ancla("titulo", "01 · Esquemas dibujados", -1630, -1800, 2200, 74, color);
    esquemas.forEach((esq, i) => {
      campos(esq, ["id", "tipo", "titulo", "pagina_pdf", "etiquetas", "nota_clave"], "esquema");
      const col = i % 2, row = Math.floor(i / 2);
      const cx = col === 0 ? -2400 : -860;
      const cy = row === 0 ? -1415 : -725;
      const inicio = l.escena.elements.length;
      l.agregar("card-" + i, "rectangle", cx - 725, cy - 315, 1450, 630, {
        backgroundColor: "#faf7f2",
        strokeColor: l.anillos[0],
        strokeWidth: 2,
        roundness: { type: 3 },
      });
      l.ancla("esq-tit-" + i, cadena(esq.titulo, "título de esquema", 34), cx, cy - 262, 1340, 44, color);
      dibujarEsquema(l, esq, cx, cy - 42, color);
      l.nota("esq-nota-" + i, { rol: "intuicion_o_idea", texto: cadena(esq.nota_clave, "nota_clave", 80, 2) }, cx - 220, cy + 215, 860);
      l.tarjeta(
        "esq-pag-" + i,
        { titulo: `Pág. ${esq.pagina_pdf} · Ver figura`, libro, pagina: esq.pagina_pdf },
        cx + 465,
        cy + 215,
        360,
        92,
      );
      for (const el of l.escena.elements.slice(inicio)) {
        el.customData = { ...el.customData, detalleMapa: `zona-01-detalle-${i}` };
      }
    });
  });

  // ── ZONA 02 · PANELES DE CONTRASTE A VS. B ───────────────────────────────
  l.marco("zona-02", "02 · Contrastes A vs. B", 1630, -1120, 3120, 1520, () => {
    const color = l.tintasAtlas[1];
    l.ancla("titulo", "02 · Contrastes A vs. B", 1630, -1800, 2200, 74, color);
    contrastes.forEach((c, i) => {
      campos(c, ["titulo", "lado_a", "lado_b", "regla", "pagina_pdf"], "contraste");
      campos(c.lado_a, ["etiqueta", "idea", "boceto_simple"], "lado_a");
      campos(c.lado_b, ["etiqueta", "idea", "boceto_simple"], "lado_b");
      const col = i % 2, row = Math.floor(i / 2);
      const cx = col === 0 ? 860 : 2400;
      const cy = row === 0 ? -1415 : -725;
      const inicio = l.escena.elements.length;
      l.agregar("ccard-" + i, "rectangle", cx - 725, cy - 315, 1450, 630, {
        backgroundColor: "#faf7f2",
        strokeColor: l.anillos[0],
        strokeWidth: 2,
        roundness: { type: 3 },
      });
      l.ancla("ctit-" + i, cadena(c.titulo, "título de contraste", 34), cx, cy - 262, 1340, 44, color);
      l.divisor("cdiv-" + i, cx, cy - 195, 0, 310, l.anillos[0], 2);
      const ax = cx - 355, bx = cx + 355;
      l.texto("ca-et-" + i, cadena(c.lado_a.etiqueta, "lado_a.etiqueta", 26), ax, cy - 182, { voz: l.display, tam: 28, max: 620, color: l.tintasAtlas[4] });
      l.texto("cb-et-" + i, cadena(c.lado_b.etiqueta, "lado_b.etiqueta", 26), bx, cy - 182, { voz: l.display, tam: 28, max: 620, color: l.tintasAtlas[2] });
      dibujarBocetoContraste(l, c.lado_a.boceto_simple, ax, cy - 75, l.tintasAtlas[4]);
      dibujarBocetoContraste(l, c.lado_b.boceto_simple, bx, cy - 75, l.tintasAtlas[2]);
      l.texto("ca-id-" + i, cadena(c.lado_a.idea, "lado_a.idea", 74, 2), ax, cy + 62, { tam: 24, max: 640 });
      l.texto("cb-id-" + i, cadena(c.lado_b.idea, "lado_b.idea", 74, 2), bx, cy + 62, { tam: 24, max: 640 });
      l.nota("creg-" + i, { rol: "trampa_o_alerta", texto: cadena(c.regla, "regla", 80, 2) }, cx - 220, cy + 215, 860);
      l.tarjeta(
        "cpag-" + i,
        { titulo: `Pág. ${c.pagina_pdf} · Contraste`, libro, pagina: c.pagina_pdf },
        cx + 465,
        cy + 215,
        360,
        92,
      );
      for (const el of l.escena.elements.slice(inicio)) {
        el.customData = { ...el.customData, detalleMapa: `zona-02-detalle-${i}` };
      }
    });
  });

  // ── ZONA 03 · MAPA MENTAL ORGÁNICO SIN CAJAS ─────────────────────────────
  l.marco("zona-03", "03 · Mapa mental orgánico", -1430, 480, 3520, 1420, () => {
    const mx = -1430, my = 525;
    l.ancla("titulo", "03 · Mapa mental orgánico", mx, -160, 2400, 68, l.tintasAtlas[4]);
    const hubG = "zona-03-hub-g";
    l.agregar("hub", "rectangle", mx - 230, my - 78, 460, 156, {
      backgroundColor: l.paleta.concepto_o_conexion,
      strokeColor: l.tinta,
      strokeWidth: 4,
      roundness: { type: 3 },
      groupIds: [hubG],
    });
    const hubEl = l.ancla("hub-txt", cadena(receta.mapa_mental.titulo, "mapa_mental.titulo", 34, 2), mx, my, 420, 40);
    hubEl.groupIds = [hubG];

    const [tronco, rama, hoja] = l.grosores;
    const coloresRama = [l.tintasAtlas[4], l.tintasAtlas[1], l.tintasAtlas[2], l.tintasAtlas[3]];
    // 2 ramas a la izquierda (indices 0, 2), 2 a la derecha (indices 1, 3)
    const ubicaciones = [
      { s: -1, y: my - 305 },
      { s: 1, y: my - 305 },
      { s: -1, y: my + 315 },
      { s: 1, y: my + 315 },
    ];
    ramas.forEach((r, i) => {
      campos(r, ["nombre", "subgrupos"], "rama");
      const nombre = cadena(r.nombre, "nombre rama", 34);
      const subgrupos = lista(r.subgrupos, "subgrupos", 2, 3);
      const { s, y } = ubicaciones[i];
      const color = coloresRama[i];

      const rx = mx + s * 460;
      const rw = medir(nombre, l.display.fontFamily, 30);
      const rxEdge = rx - s * (rw / 2 + 12);
      const rxOut = rx + s * (rw / 2 + 12);
      l.curva(
        "m-tronco-" + i,
        [
          [mx + s * 232, my + (i < 2 ? -35 : 35)],
          [mx + s * 310, my + (i < 2 ? -155 : 155)],
          [rxEdge, y],
        ],
        color,
        tronco,
        "line",
      );
      l.texto("m-rama-" + i, nombre, rx, y, { voz: l.display, tam: 30, max: 460, color });

      const subBaseX = mx + s * 865;
      const pasoSub = 195;
      subgrupos.forEach((sg, k) => {
        campos(sg, ["nombre", "hojas"], "subgrupo");
        const sNombre = cadena(sg.nombre, "subgrupo", 28);
        const hojas = lista(sg.hojas, "hojas", 1, 2);
        const sy = y + (k - (subgrupos.length - 1) / 2) * pasoSub;
        const sw = medir(sNombre, l.mano.fontFamily, 23);
        const sxIn = subBaseX - s * (sw / 2 + 10);
        const sxOut = subBaseX + s * (sw / 2 + 10);

        l.curva(
          `m-sub-${i}-${k}`,
          [
            [rxOut, y],
            [(rxOut + sxIn) / 2, (y + sy) / 2],
            [sxIn, sy],
          ],
          color,
          rama,
          "line",
        );
        l.texto(`m-subtxt-${i}-${k}`, sNombre, subBaseX, sy, { tam: 23, max: 320, color });

        hojas.forEach((hText, m) => {
          const cleanH = cadena(hText, "hoja", 40);
          const hy = sy + (m - (hojas.length - 1) / 2) * 58;
          const hw = medir(cleanH, l.mano.fontFamily, 21);
          const hxIn = mx + s * 1140;
          const hxCenter = hxIn + s * (hw / 2 + 12);
          l.curva(
            `m-hcur-${i}-${k}-${m}`,
            [
              [sxOut, sy],
              [(sxOut + hxIn) / 2, hy],
              [hxIn, hy],
            ],
            color,
            hoja,
            "line",
          );
          l.texto(`m-htxt-${i}-${k}-${m}`, cleanH, hxCenter, hy, { tam: 21, max: 520 });
        });
      });
    });
  });

  // ── ZONA 04 · TALLER DE RETOS EN POST-ITS + ZONA DE BOCETOS ──────────────
  l.marco("zona-04", "04 · Taller de retos (Anotar copia)", 1810, 480, 2760, 1420, () => {
    const color = l.tintasAtlas[3];
    l.ancla("titulo", "04 · Taller de retos (Anotar copia)", 1810, -160, 2400, 68, color);
    // 6 post-its en 2 columnas × 3 filas a la izquierda del marco
    retos.forEach((rt, i) => {
      campos(rt, ["titulo", "consigna", "criterio_exito", "pagina_pdf", "rol"], "reto");
      const col = i % 2, row = Math.floor(i / 2);
      const px = col === 0 ? 855 : 1695;
      const py = 120 + row * 410;
      const rol = resolverRol(l, rt.rol);
      const grupo = "reto-g-" + i;
      const inicio = l.escena.elements.length;
      l.agregar("reto-bg-" + i, "rectangle", px - 390, py - 185, 780, 370, {
        backgroundColor: l.paleta[rol],
        strokeColor: l.tinta,
        strokeWidth: 2,
        roundness: { type: 3 },
        groupIds: [grupo],
      });
      l.texto("reto-tit-" + i, cadena(rt.titulo, "título reto", 28), px, py - 140, { voz: l.display, tam: 28, max: 720, grupo });
      l.texto("reto-con-" + i, cadena(rt.consigna, "consigna", 76, 2), px, py - 58, { tam: 24, max: 720, grupo });
      l.texto("reto-cri-" + i, "Meta: " + cadena(rt.criterio_exito, "criterio", 76, 2), px, py + 34, { tam: 21, max: 720, grupo });
      l.tarjeta(
        "reto-pag-" + i,
        { titulo: `Pág. ${rt.pagina_pdf} · Referencia`, libro, pagina: rt.pagina_pdf },
        px,
        py + 126,
        460,
        82,
      );
      for (const el of l.escena.elements.slice(inicio)) {
        el.customData = { ...el.customData, detalleMapa: `zona-04-detalle-${i}` };
      }
    });

    // Espacio libre reservado para bocetar en "Anotar copia"
    const sx = 2645, sy = 530;
    l.agregar("sketch-zone", "rectangle", sx - 485, sy - 595, 970, 1190, {
      backgroundColor: "#ffffff",
      strokeColor: l.anillos[0],
      strokeWidth: 2,
      strokeStyle: "dashed",
      roundness: { type: 3 },
    });
    l.texto("sketch-hdr", "Zona libre de bocetos", sx, sy - 540, { voz: l.display, tam: 34, max: 860, color });
    l.texto("sketch-sub", "Pulsa «Anotar copia» arriba y dibuja aquí tus 6 pruebas.", sx, sy - 485, { tam: 22, max: 880 });
    for (let k = 0; k < 6; k++) {
      const c = k % 2, r = Math.floor(k / 2);
      const bx = sx + (c === 0 ? -225 : 225);
      const by = sy - 270 + r * 340;
      l.agregar("pad-" + k, "rectangle", bx - 205, by - 145, 410, 290, {
        backgroundColor: "#faf7f2",
        strokeColor: "#8fa0aa",
        strokeWidth: 1.5,
        strokeStyle: "dashed",
        roundness: { type: 2 },
      });
      l.texto("pad-num-" + k, `Reto 0${k + 1}`, bx - 135, by - 115, { voz: l.mono, tam: 18, max: 140, color: l.tintasAtlas[4] });
    }
  });

  // ── ZONA 05 · GALERÍA NUEVA DEL LIBRO (14 RECORTES) ──────────────────────
  l.marco("zona-05", "05 · Galería nueva (14 láminas)", 0, 2020, 6380, 1440, () => {
    const color = l.tintasAtlas[4];
    l.ancla("titulo", "05 · Galería nueva del libro (14 láminas)", 0, 1375, 3600, 70, color);
    l.texto("sub", "Recortes complementarios de págs. 13–49 · pulsa una tarjeta para saltar al PDF", 0, 1442, { tam: 26, max: 4000 });
    const cols = 7;
    const pasoX = 885;
    galeria.forEach((item, i) => {
      campos(item, ["archivo", "pagina_pdf", "pie"], "galeria");
      const col = i % cols, row = Math.floor(i / cols);
      const gx = (col - (cols - 1) / 2) * pasoX;
      const gy = row === 0 ? 1780 : 2395;
      const inicio = l.escena.elements.length;
      l.agregar("gcard-" + i, "rectangle", gx - 418, gy - 275, 836, 550, {
        backgroundColor: "#faf7f2",
        strokeColor: l.anillos[0],
        strokeWidth: 1.5,
        roundness: { type: 3 },
      });
      l.figura("gfig-" + i, item.archivo, gx, gy - 66, 770, 355);
      l.texto("gpie-" + i, cadena(item.pie, "pie de galería", 36), gx, gy + 150, { tam: 23, max: 780 });
      l.tarjeta(
        "gpag-" + i,
        { titulo: `Pág. ${item.pagina_pdf} · Abrir`, libro, pagina: item.pagina_pdf },
        gx,
        gy + 220,
        300,
        74,
      );
      for (const el of l.escena.elements.slice(inicio)) {
        el.customData = { ...el.customData, detalleMapa: `zona-05-detalle-${i}` };
      }
    });
  });
}
