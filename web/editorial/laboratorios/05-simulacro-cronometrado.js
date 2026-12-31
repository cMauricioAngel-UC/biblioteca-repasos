import { descargar } from "./exportar.js";
(() => {
  const $ = id => document.getElementById(id);
  const BANK = [
    { id:"MS-1", course:"MS", topic:"Dominio máximo", prompt:"Halla el dominio máximo real de h(x) = (x² − 9) / ((x − 3)·√(x + 1)).", key:"(−1, 3) ∪ (3, +∞). La exclusión x ≠ 3 debe registrarse antes de cancelar (x − 3) y la raíz en denominador exige x + 1 > 0." },
    { id:"MS-2", course:"MS", topic:"Rango acotado", prompt:"Determina el rango de f(x) = x² + 4x − 1 para x ∈ [−3, 1).", key:"[−5, 4). Completando cuadrado: (x + 2)² − 5. Con x + 2 ∈ [−1, 3), al cruzar el cero el cuadrado toma [0, 9)." },
    { id:"MS-3", course:"MS", topic:"Logaritmos", prompt:"Resuelve log₂(x − 1) = 3 y comprueba el dominio.", key:"x > 1. La ecuación equivale a x − 1 = 8, luego x = 9." },
    { id:"MS-4", course:"MS", topic:"Rango y compatibilidad", prompt:"Clasifica el sistema x + y = 2, 2x + 2y = 5.", key:"La segunda fila menos el doble de la primera da 0 = 1. El sistema es incompatible." },
    { id:"MS-5", course:"MS", topic:"Continuidad", prompt:"¿Qué valor en x = 1 hace continua la extensión de (x² − 1)/(x − 1)?", key:"Para x distinto de 1 queda x + 1. El límite es 2, por lo que la extensión debe valer 2." },
    { id:"GIA-1", course:"GIA", topic:"Muro digital", prompt:"Una foto demuestra que se instaló el sistema. ¿Cómo probarías que ahora se abre antes el aula virtual?", key:"Mide la misma tarea antes y después con el mismo equipo y condiciones comparables." },
    { id:"GIA-2", course:"GIA", topic:"Atribución", prompt:"Recortas una fotografía CC BY 4.0 para el portafolio. ¿Qué falta en un pie que solo identifica al autor?", key:"Conserva los créditos originales, enlaza fuente y licencia e indica el recorte." },
    { id:"ALGA-1", course:"ALGA", topic:"Rectas alabeadas", prompt:"L₁: (1, 0, 2) + t(1, 1, 0) y L₂: (0, 1, 0) + s(1, −1, 1). Clasifícalas y halla la distancia mínima exacta.", key:"Alabeadas (v₁×v₂ = (1, −1, −2) ≠ 0 y producto mixto = 2 ≠ 0). Distancia d = 2 / √6 = √6 / 3." },
    { id:"ALGA-2", course:"ALGA", topic:"Coordenadas polares", prompt:"Para r = 5·cos(2θ), ¿cuántos pétalos tiene y cuál es el punto cartesiano de (−5, π/2)?", key:"4 pétalos (n = 2 par → 2n = 4). En (−5, π/2): x = −5·cos(π/2) = 0, y = −5·sin(π/2) = −5 → punto (0, −5)." },
    { id:"CPT2-1", course:"CPT2", topic:"Comparación-contraste", prompt:"¿Qué fallo presenta un párrafo que mide la opción A por 'comunidad' y la opción B por 'precio', cerrando con 'todos deberían invertir'?", key:"Asimetría de criterios (deben evaluarse los mismos ejes en ambas opciones) y deslizamiento hacia tono valorativo/moralizante." },
    { id:"CPT2-2", course:"CPT2", topic:"Jerarquía de ideas", prompt:"Distingue gramaticalmente 'tema central' frente a 'idea principal' en un texto expositivo.", key:"Tema central: frase nominal sin verbo conjugado. Idea principal: oración completa con verbo conjugado que integra las ideas secundarias." },
    { id:"MN-1", course:"MN", topic:"BPMN 2.0", prompt:"En un proceso, una compuerta XOR diverge a dos ramas que luego convergen en una compuerta AND. ¿Qué ocurre en ejecución?", key:"Deadlock (bloqueo): la XOR activa solo una rama y la unión AND espera indefinidamente un token en la otra rama. Debe cerrarse con XOR." },
    { id:"MN-2", course:"MN", topic:"Ciclo BPM", prompt:"Antes de comprar un BPMS para acelerar un trámite con reclamos, ¿qué condición es indispensable validar?", key:"Validar el proceso As-Is real con participantes y reglas explícitas; automatizar sin diagnóstico solo acelera el retrabajo existente." }
  ];

  let active = [], remain = 600, timer = null, paused = false, answers = {};

  const fmtTime = s => `${String(Math.floor(s/60)).padStart(2,"0")}:${String(s%60).padStart(2,"0")}`;

  const filtro = new URLSearchParams(location.search).get("curso");
  if (BANK.some(q => q.course === filtro)) $("sel-course").value = filtro;
  $("sel-dur").onchange = () => {
    $("timer-display").textContent = "Listo · " + fmtTime(Number($("sel-dur").value));
  };
  let limite, restante;
  function actualizar() {
    if (paused || !timer) return;
    restante = Math.max(0, limite - Date.now());
    remain = Math.ceil(restante / 1000);
    $("timer-display").textContent = "Restante · " + fmtTime(remain);
    if (!remain) finish();
  }
  document.addEventListener("visibilitychange", actualizar);
  function start() {
    $("review-list").replaceChildren();
    $("phase-status").textContent = "Fase de examen · sin pistas ni claves";
    const dur = Number($("sel-dur").value);
    const course = $("sel-course").value;
    active = course === "Mixto" ? [...BANK] : BANK.filter(q => q.course === course);
    $("questions-list").inert = false;
    $("questions-list").hidden = false;
    remain = dur; paused = false; answers = {};
    $("setup-panel").hidden = true;
    $("review-panel").hidden = true;
    $("exam-panel").hidden = false;
    $("btn-pause").textContent = "Pausar reloj";
    const list = $("questions-list");
    list.innerHTML = "";
    active.forEach((q, idx) => {
      const div = document.createElement("article");
      div.className = "q-card";
      div.innerHTML = `
        <div class="q-meta">${idx+1}. ${q.topic}</div>
        <p class="q-prompt">${q.prompt}</p>
        <textarea id="ans-${q.id}" aria-label="Respuesta pregunta ${idx+1}" placeholder="Escribe tu respuesta y justificación antes de revisar..."></textarea>
        <div class="conf-row">
          <label for="conf-${q.id}">Confianza previa:</label>
          <select id="conf-${q.id}">
            <option value="Seguro">Seguro</option>
            <option value="Dudoso" selected>Dudoso</option>
            <option value="Adivinando">Adivinando</option>
          </select>
        </div>
      `;
      list.appendChild(div);
    });
    $("timer-display").textContent = `Restante · ${fmtTime(remain)}`;
    if (timer) clearInterval(timer);
    restante = dur * 1000;
    limite = Date.now() + restante;
    timer = setInterval(actualizar, 250);
    list.querySelector("textarea").focus();
  }

  function finish() {
    if (timer) { clearInterval(timer); timer = null; }
    active.forEach(q => {
      answers[q.id] = {
        text: $(`ans-${q.id}`).value.trim(),
        conf: $(`conf-${q.id}`).value,
        grade: "Por revisar",
        cause: "Sin error"
      };
    });
    $("exam-panel").hidden = true;
    $("review-panel").hidden = false;
    $("timer-display").textContent = `Entregado · ${fmtTime(remain)} sobrantes`;
    const list = $("review-list");
    list.innerHTML = "";
    active.forEach((q, idx) => {
      const a = answers[q.id];
      const div = document.createElement("article");
      div.className = "q-card";
      div.innerHTML = `
        <div class="q-meta">${idx+1}. ${q.topic} · Confianza previa: ${a.conf}</div>
        <p class="q-prompt">${q.prompt}</p>
        <p style="font-size:0.9rem;color:var(--nota);margin:0.2rem 0;"><strong>Tu respuesta:</strong> <span class="respuesta"></span></p>
        <div class="key-box"><strong>Clave modelo:</strong> ${q.key}</div>
        <div class="row" style="margin-top:0.55rem;">
          <label class="field">Resultado
            <select id="gr-${q.id}">
              <option value="Por revisar">Por revisar</option>
              <option value="Correcto">Correcto</option>
              <option value="Parcial">Parcial</option>
              <option value="Incorrecto">Incorrecto</option>
            </select>
          </label>
          <label class="field">Causa si falló
            <select id="ca-${q.id}">
              <option value="Sin error">Sin error</option>
              <option value="Regla olvidada">Regla olvidada</option>
              <option value="Cálculo / signo">Cálculo / signo</option>
              <option value="Concepto / dominio">Concepto / dominio</option>
              <option value="Lectura de consigna">Lectura de consigna</option>
            </select>
          </label>
        </div>
      `;
      div.querySelector(".respuesta").textContent = a.text || "(en blanco)";
      list.appendChild(div);
    });
    $("btn-export").focus();
    const updateSum = () => {
      let ok = 0, ill = 0, pendientes = 0;
      active.forEach(q => {
        const g = $(`gr-${q.id}`).value;
        answers[q.id].grade = g;
        answers[q.id].cause = $(`ca-${q.id}`).value;
        if (g === "Correcto") ok++;
        if (g === "Por revisar") pendientes++;
        if (g === "Incorrecto" && answers[q.id].conf === "Seguro") ill++;
      });
      $("review-summary").textContent = `Aciertos: ${ok} · Por revisar: ${pendientes} · Errores con alta confianza: ${ill}.`;
    };
    list.querySelectorAll("select").forEach(s => s.addEventListener("change", updateSum));
    updateSum();
  }

  $("btn-start").addEventListener("click", start);
  $("btn-pause").addEventListener("click", () => {
    actualizar();
    if (!timer) return;
    paused = !paused;
    if (!paused) limite = Date.now() + restante;
    $("questions-list").inert = paused;
    $("questions-list").hidden = paused;
    $("btn-pause").textContent = paused ? "Reanudar reloj" : "Pausar reloj";
    $("phase-status").textContent = paused ? "Reloj en pausa" : "Fase de examen · sin pistas ni claves";
  });
  $("btn-submit").addEventListener("click", finish);
  $("btn-restart").addEventListener("click", () => {
    $("review-panel").hidden = true;
    $("setup-panel").hidden = false;
    $("sel-dur").focus();
    $("export-out").hidden = true;
    $("timer-display").textContent = `Listo · ${fmtTime(Number($("sel-dur").value))}`;
  });
  $("btn-export").addEventListener("click", () => {
    const lines = [`# Revisión de simulacro (${new Date().toISOString().slice(0,10)})`, ``];
    active.forEach((q, i) => {
      const a = answers[q.id];
      lines.push(`${i+1}. **${q.topic}** — ${a.grade} | Confianza: ${a.conf} | Causa: ${a.cause}`);
      lines.push(q.prompt, "Respuesta: " + (a.text || "(en blanco)"), "Clave: " + q.key, "");
    });
    $("export-out").textContent = lines.join("\n");
    $("export-out").hidden = false;
    descargar($("export-out").textContent, "simulacro.md");
  });
})();
