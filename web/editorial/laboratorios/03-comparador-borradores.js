import { descargar } from "./exportar.js";
(() => {
  const $ = id => document.getElementById(id);
  const CASES = [
    {
      title: "Introducción del texto expositivo",
      tags: ["cliche", "tono", "anticipo"],
      weak: `<mark class="fault" data-tag="cliche">Desde el origen de la humanidad, la educación ha sido fundamental. En la actualidad,</mark> este texto trata sobre las plataformas virtuales y <mark class="fault" data-tag="tono">es inaceptable que muchas universidades no las usen bien.</mark> <mark class="fault" data-tag="anticipo">A continuación se hablará de sus costos.</mark>`,
      revised: `<mark class="gain" data-tag="cliche">La adopción de sistemas de gestión de aprendizaje en la educación superior ha transformado la distribución de contenidos académicos.</mark> En este contexto, el presente texto explica dos dimensiones operativas del aula virtual en cursos de pregrado: <mark class="gain" data-tag="anticipo">su arquitectura de accesibilidad y sus protocolos de evaluación continua.</mark>`,
      diag: "Se eliminan los clichés enciclopédicos, el juicio valorativo y el tema abierto. El anticipo se alinea con los dos ejes exactos del desarrollo.",
      rubric: [
        "Abre con un marco contextual verificable sin clichés.",
        "Delimita el tema en tercera persona objetiva.",
        "Anticipa los subtemas en el orden exacto del desarrollo.",
        "Enlaza marco, enunciación y anticipo con transición precisa."
      ]
    },
    {
      title: "Desarrollo · Comparación-contraste",
      tags: ["asimetria", "conector", "tono"],
      weak: `El software libre tiene código abierto y <mark class="fault" data-tag="asimetria">una comunidad grande.</mark> En cambio, el software propietario cuesta dinero y <mark class="fault" data-tag="conector">luego las empresas tuvieron más fallas de seguridad porque no capacitaron a nadie;</mark> por eso <mark class="fault" data-tag="tono">todos deberían invertir más en sus equipos.</mark>`,
      revised: `Los dos contratos del ejemplo difieren en el acceso al código y el cobro del soporte. <mark class="gain" data-tag="conector">Por un lado,</mark> la licencia libre de este caso permite revisar el código, <mark class="gain" data-tag="asimetria">con soporte facturado por hora.</mark> <mark class="gain" data-tag="conector">Por el contrario,</mark> el proveedor propietario reserva el acceso al código, <mark class="gain" data-tag="asimetria">con soporte incluido en la cuota mensual.</mark>`,
      diag: "Restaura simetría bilateral (código y costos en ambos modelos), quita la falsa causalidad temporal y sustituye la exhortación final por exposición objetiva.",
      rubric: [
        "Anuncia un único patrón relacional desde la oración temática.",
        "Aplica exactamente los mismos criterios a ambas alternativas.",
        "Emplea conectores de contraste con puntuación correcta.",
        "Mantiene tono expositivo sin recomendaciones personales."
      ]
    },
    {
      title: "Conclusión de síntesis",
      tags: ["dato", "tono", "conector"],
      weak: `<mark class="fault" data-tag="conector">En conclusión, en este trabajo vimos las causas de la deserción estudiantil.</mark> <mark class="fault" data-tag="dato">Además, un estudio reciente en Canadá muestra que las becas subieron 15 %.</mark> <mark class="fault" data-tag="tono">Por lo tanto, debemos exigir a las autoridades que cambien el reglamento de inmediato.</mark>`,
      revised: `<mark class="gain" data-tag="conector">En síntesis,</mark> la permanencia estudiantil en primer año depende tanto del acompañamiento académico temprano como de la estabilidad financiera. <mark class="gain" data-tag="dato">Así, la detección oportuna reduce el rezago inicial, mientras que el apoyo económico mitiga el abandono laboral.</mark> De este modo, ambos ejes explican la retención en las cohortes analizadas.`,
      diag: "Suprime el metadiscurso vago, el dato inédito y la exhortación prescriptiva. Parafrasea ambos ejes anunciados sin copiar literalmente el cuerpo.",
      rubric: [
        "Inicia con una transición de cierre adecuada.",
        "Recapitula todos los ejes del anticipo mediante paráfrasis propia.",
        "Omite datos o argumentos inéditos no tratados en el cuerpo.",
        "Cierra con tono objetivo sin exhortaciones moralizantes."
      ]
    }
  ];
  const TAG_LABELS = {
    cliche: "Cliché / marco",
    tono: "Tono valorativo",
    anticipo: "Anticipo",
    asimetria: "Asimetría",
    conector: "Conector / causalidad",
    dato: "Dato inédito"
  };

  let cur = 0;
  let activeTag = "all";

  const referencias = [[0,1,1,1],[1,0,1,0],[2,1,0,0]];
  const estados = CASES.map(() => ({ versiones: [], calibrado: false, campos: {} }));
  const niveles = ["Ausente", "Mencionado", "Desarrollado", "Sustentado"];
  function renderRubric() {
    for (const [box, prefijo] of [["ensayo", "cal"], ["rubric-rows", "sc"]]) {
      $(box).replaceChildren();
      CASES[cur].rubric.forEach((criterio, i) => {
        const row = document.createElement("div");
        row.className = "rubric-row";
        const id = `${prefijo}-${i}`;
        const label = document.createElement("label");
        label.htmlFor = id;
        label.textContent = `${i+1}. ${criterio}`;
        const select = document.createElement("select");
        select.id = id;
        select.add(new Option("Elige un nivel", ""));
        niveles.forEach((n, j) => select.add(new Option(`${j} · ${n}`, j)));
        select.onchange = updateScore;
        row.append(label, select);
        if (prefijo === "sc") {
          const cita = document.createElement("input");
          cita.type = "text";
          cita.id = "ev-"+i;
          cita.placeholder = "Frase que lo demuestra";
          cita.setAttribute("aria-label", "Evidencia del criterio " + (i+1));
          row.append(cita);
        } else {
          const diferencia = document.createElement("span");
          diferencia.id = "delta-"+i;
          row.append(diferencia);
        }
        $(box).append(row);
      });
    }
  }

  function updateScore() {
    const { calibrado } = estados[cur];
    const todos = CASES[cur].rubric.map((_, i) => $("sc-"+i).value);
    const pendientes = todos.map(n => n === "" ? -1 : Number(n));
    const menor = Math.min(...pendientes);
    $("score-live").textContent = !calibrado ? "" : menor === 3
      ? "Comprueba que cada cita respalde su criterio."
      : "Siguiente revisión · " + CASES[cur].rubric[pendientes.indexOf(menor)];
    referencias[cur].forEach((nivel, i) => {
      const control = $("cal-"+i);
      control.disabled = calibrado;
      $("delta-"+i).textContent = calibrado ? `Referencia ${nivel} · diferencia ${Number(control.value)-nivel}` : "";
    });
  }

  function applyHighlight() {
    document.querySelectorAll("mark.fault, mark.gain").forEach(m => {
      const match = activeTag === "all" || m.dataset.tag === activeTag;
      m.classList.toggle("active", match);
    });
    document.querySelectorAll(".tag-btn").forEach(b => {
      b.setAttribute("aria-pressed", String(b.dataset.tag === activeTag));
    });
  }

  const campos = () => document.querySelectorAll("main input, main textarea, main select");
  function seleccionar(i) {
    if (i === cur) return;
    for (const el of campos()) estados[cur].campos[el.id] = el.value;
    cur = i;
    renderCase();
  }

  function mostrarEstado() {
    const { versiones, calibrado } = estados[cur];
    const n = versiones.length;
    for (const id of ["model", "diag-box", "tag-bar", "view-uni", "view-split", "calibrar"])
      $(id).hidden = n === 0;
    $("propia").hidden = !calibrado;
    $("contrastar").hidden = calibrado;
    $("resultado").textContent = calibrado ? "Revisa las diferencias antes de aplicar estos criterios a tu versión." : "";
    $("save-version").hidden = n === 3;
    $("save-version").textContent = n === 3 ? "Tres versiones guardadas" : "Guardar V" + (n+1);
    $("revision").hidden = !n || n === 3;
    $("own-draft").readOnly = n === 3;
    $("versiones").replaceChildren();
    versiones.forEach(({texto, tipo, que, por}, i) => {
      const h = document.createElement("h3");
      h.textContent = "V"+(i+1) + (i ? " · "+tipo : "");
      const p = document.createElement("p");
      p.textContent = texto + (i ? `\nCambio · ${que}\nMotivo · ${por}` : "");
      $("versiones").append(h,p);
    });
    const forma = versiones.filter(v => v.tipo === "Superficie").length;
    $("aviso").textContent = forma > .70 * (n-1) && n > 1
      ? "Más del 70 % de las revisiones solo cambia la forma. Revisa si las ideas se conectan."
      : n ? "V"+n+" guardada en esta pestaña." : "";
    $("weak-text").innerHTML = CASES[cur].weak;
    if (!n) $("weak-text").textContent = $("weak-text").textContent;
    applyHighlight();
    updateScore();
  }

  $("save-version").onclick = () => {
    const { versiones } = estados[cur];
    const texto = $("own-draft").value.trim();
    const que = $("que").value.trim(), por = $("por").value.trim();
    if (!texto || texto === versiones.at(-1)?.texto) {
      $("aviso").textContent = "Escribe una versión distinta antes de guardarla.";
      return;
    }
    if (versiones.length && (!que || !por)) {
      $("aviso").textContent = "Completa qué cambió y por qué.";
      return;
    }
    if (versiones.length >= 3) return;
    const notas = CASES[cur].rubric.map((_, i) => [$("sc-"+i).value, $("ev-"+i).value]);
    if (versiones.length) versiones.at(-1).notas = notas;
    versiones.push({ texto, que, por, tipo: versiones.length ? $("tipo").value : "" });
    $("que").value = $("por").value = "";
    renderRubricPropia();
    mostrarEstado();
  };
  function renderRubricPropia() {
    for (const input of $("rubric-rows").querySelectorAll("select,input")) input.value = "";
  }
  $("contrastar").onclick = () => {
    const vacio = $("ensayo").querySelector("select:has(option:checked[value=''])");
    if (vacio) {
      $("resultado").textContent = "Valora cada criterio del borrador inicial.";
      vacio.focus();
      return;
    }
    estados[cur].calibrado = true;
    mostrarEstado();
  };

  function renderCase() {
    const c = CASES[cur];
    [0,1,2].forEach(i => $(`case-${i}`).setAttribute("aria-pressed", String(i === cur)));
    $("weak-text").innerHTML = c.weak;
    $("revised-text").innerHTML = c.revised;
    $("diag-box").textContent = c.diag;
    const tb = $("tag-bar");
    tb.innerHTML = "";
    const allBtn = document.createElement("button");
    allBtn.type = "button"; allBtn.className = "tag-btn"; allBtn.dataset.tag = "all";
    allBtn.textContent = "Todos los focos";
    allBtn.addEventListener("click", () => { activeTag = "all"; applyHighlight(); });
    tb.appendChild(allBtn);
    c.tags.forEach(t => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "tag-btn"; b.dataset.tag = t;
      b.textContent = TAG_LABELS[t] || t;
      b.addEventListener("click", () => { activeTag = t; applyHighlight(); });
      tb.appendChild(b);
    });
    activeTag = "all";
    applyHighlight();
    renderRubric();
    for (const el of campos()) el.value = estados[cur].campos[el.id] ?? (el.id === "tipo" ? "Significado" : "");
    $("own-draft").dispatchEvent(new Event("input"));
    mostrarEstado();
    $("export-out").hidden = true;
  }

  [0,1,2].forEach(i => $(`case-${i}`).addEventListener("click", () => seleccionar(i)));
  $("view-split").addEventListener("click", () => {
    $("compare-grid").classList.remove("unified");
    $("view-split").setAttribute("aria-pressed", "true");
    $("view-uni").setAttribute("aria-pressed", "false");
  });
  $("view-uni").addEventListener("click", () => {
    $("compare-grid").classList.add("unified");
    $("view-split").setAttribute("aria-pressed", "false");
    $("view-uni").setAttribute("aria-pressed", "true");
  });
  $("own-draft").addEventListener("input", () => {
    const words = $("own-draft").value.trim().split(/\s+/).filter(Boolean).length;
    $("word-count").textContent = `${words} palabras`;
  });
  $("btn-export").addEventListener("click", () => {
    const c = CASES[cur];
    const lines = [
      `# Revisión · ${c.title}`,
      ``,
      `## Mi versión`,
      $("own-draft").value.trim() || "(sin redactar aún)",
      ``,
      `## Rúbrica y justificación`
    ];
    const { versiones, calibrado } = estados[cur];
    versiones.forEach((v,i) => {
      lines.push("", "## V"+(i+1), v.texto);
      if (i) lines.push(v.tipo, "Qué cambió · "+v.que, "Por qué · "+v.por);
      if (calibrado) c.rubric.forEach((criterio,j) => {
        const [sc,ev] = v.notas?.[j] ?? [$("sc-"+j).value, $("ev-"+j).value];
        lines.push(`- [${sc === "" ? "sin evaluar" : sc + "/3"}] ${criterio} — ${ev || "sin cita"}`);
      });
    });
    if (calibrado) lines.push("", $("score-live").textContent);
    $("export-out").textContent = lines.join("\n");
    $("export-out").hidden = false;
    descargar($("export-out").textContent, "borrador.md");
  });
  renderCase();
})();
