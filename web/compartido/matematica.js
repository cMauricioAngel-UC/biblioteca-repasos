"use strict";

// Renderizado matemático local con KaTeX sin conexión.
// Admite segmentos explícitos $...$ (sin confundir precios como $90) y fórmulas
// matemáticas habituales en los enunciados, pistas y soluciones del catálogo.
(function initMatematica() {
  const SUPERS = {
    "⁰": "0", "¹": "1", "²": "2", "³": "3", "⁴": "4",
    "⁵": "5", "⁶": "6", "⁷": "7", "⁸": "8", "⁹": "9",
    "⁺": "+", "⁻": "-",
  };
  const SUBS = {
    "₀": "0", "₁": "1", "₂": "2", "₃": "3", "₄": "4",
    "₅": "5", "₆": "6", "₇": "7", "₈": "8", "₉": "9",
    "ₓ": "x", "ᵧ": "y",
  };

  // Un nivel interior para signos y fracciones, sin cruzar el cierre de la fórmula.
  const GROUP = String.raw`\((?:[^()\n]|\([^()\n]*\))+\)`;
  const NORM = String.raw`(?:‖[^‖\n]+‖|\|\|[^|\n]+\|\|)`;
  const ROOT = String.raw`[⁰¹²³⁴⁵⁶⁷⁸⁹]*√(?:${GROUP}|\d+|[a-zA-Z])`;
  const ARC = String.raw`arc(?:tan|cos)${GROUP}`;
  const FRACTION_TERM = String.raw`(?:\\sqrt(?:\[\d+\])?\{[^}]+\}|${NORM}|\([^()]+\)|\d*π|[A-Za-z0-9²³⁴]+)`;

  function toLatex(expr) {
    let s = expr.trim();
    // 1. Escapar llaves literales de conjuntos ANTES de emitir comandos LaTeX.
    s = s.replace(/\{/g, "\\{").replace(/\}/g, "\\}");
    // 2. Normalizar decimales con coma dentro de números: 0,25 -> 0{,}25 (sin tocar pares (1, 2)).
    s = s.replace(/(\d),(\d)/g, "$1{,}$2");
    // 3. Raíces antes de fracciones para no romper radicandos.
    s = s.replace(new RegExp(ROOT, "g"), (root) => {
      const pos = root.indexOf("√");
      const index = root.slice(0, pos);
      const radicand = root.slice(pos + 1);
      const n = [...index].map((c) => SUPERS[c]).join("");
      const body = radicand.startsWith("(") ? radicand.slice(1, -1) : radicand;
      return `\\sqrt${n ? "[" + n + "]" : ""}{${body}}`;
    });
    // 4. Fracciones con signo en el denominador, incluida la normalización v / ‖v‖.
    s = s.replace(
      new RegExp(String.raw`(${FRACTION_TERM})\s*\/\s*([−-]?${FRACTION_TERM})`, "g"),
      (_, num, den) => {
        const clean = (part) => part.startsWith("(") && part.endsWith(")") ? part.slice(1, -1) : part;
        return `\\dfrac{${clean(num)}}{${clean(den)}}`;
      },
    );
    // 5. Operadores y funciones con nombre en español
    s = s.replace(/\bproy_([A-Za-z0-9]+)\(([^)]+)\)/g, "\\operatorname{proy}_{$1}($2)");
    s = s.replace(/\b(Dom|Ran)\(/g, "\\operatorname{$1}(");
    s = s.replace(/\bsen\b/g, "\\operatorname{sen}");
    s = s.replace(/\bcos\b/g, "\\cos");
    s = s.replace(/(?<!\|)\|(arc(?:tan|cos)\([^()]+\))\|(?!\|)/g, "\\left|$1\\right|");
    s = s.replace(/\b(arc(?:tan|cos))\(([^()]+)\)/g, "\\$1\\left($2\\right)");
    // 6. Normas
    s = s.replace(/‖([^‖]+)‖/g, "\\|$1\\|");
    s = s.replace(/\|\|([^|]+)\|\|/g, "\\|$1\\|");
    // 7. Conjuntos, superíndices y subíndices
    s = s.replace(/ℝ([²³])?/g, (_, p) => (p ? `\\mathbb{R}^{${SUPERS[p]}}` : "\\mathbb{R}"));
    s = s.replace(/ℚ([⁺⁻])?/g, (_, p) => (p ? `\\mathbb{Q}^{${SUPERS[p]}}` : "\\mathbb{Q}"));
    s = s.replace(/([A-Za-z])_([A-Za-z0-9]+)/g, "$1_{$2}");
    s = s.replace(/([A-Za-z0-9)\]}])([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+)/g, (_, base, sup) =>
      `${base}^{${[...sup].map((c) => SUPERS[c] || c).join("")}}`);
    s = s.replace(/([A-Za-z)\]}])([₀₁₂₃₄₅₆₇₈₉ₓᵧ]+)/g, (_, base, sub) =>
      `${base}_{${[...sub].map((c) => SUBS[c] || c).join("")}}`);
    // 8. Operadores Unicode -> LaTeX
    s = s
      .replace(/−/g, "-")
      .replace(/·/g, "\\cdot ")
      .replace(/×/g, "\\times ")
      .replace(/≤/g, "\\le ")
      .replace(/≥/g, "\\ge ")
      .replace(/≠/g, "\\ne ")
      .replace(/∈/g, "\\in ")
      .replace(/∪/g, "\\cup ")
      .replace(/∩/g, "\\cap ")
      .replace(/⇒/g, "\\implies ")
      .replace(/⇔/g, "\\iff ")
      .replace(/→/g, "\\to ")
      .replace(/∞/g, "\\infty ")
      .replace(/θ/g, "\\theta ")
      .replace(/π/g, "\\pi ")
      .replace(/λ/g, "\\lambda ")
      .replace(/φ/g, "\\varphi ")
      .replace(/α/g, "\\alpha ")
      .replace(/⊥/g, "^\\perp ")
      .replace(/û/g, "\\hat{u}")
      .replace(/°/g, "^\\circ ")
      .replace(/⟨/g, "\\langle ")
      .replace(/⟩/g, "\\rangle ");
    return s;
  }

  function renderKatexSpan(latex, displayMode = false) {
    const span = document.createElement(displayMode ? "div" : "span");
    if (displayMode) span.className = "math-display";
    if (typeof window.katex?.render === "function") {
      try {
        window.katex.render(latex, span, {
          displayMode,
          trust: false,
          throwOnError: true,
          output: "htmlAndMathml",
        });
        return span;
      } catch {
        // Fallback a texto plano si la expresión no compila en KaTeX.
      }
    }
    span.textContent = latex;
    return span;
  }

  // El mismo vocabulario sirve para términos sueltos y para cada tramo de una igualdad.
  const SHORT_TERM = [
    String.raw`\d+√\d+`, ROOT, NORM,
    String.raw`\|${ARC}\|`, ARC,
    String.raw`(?:sen|cos)${GROUP}`,
    String.raw`${GROUP}[ij]?`,
    String.raw`\{[^}]+\}`,
    String.raw`[\[⟨][^\]⟩)]+[\]⟩)]`,
    String.raw`\d+(?:,\d+)?(?:[A-Za-z]{1,2}|π)[²³⁴₀₁₂₃₄₅₆₇₈₉]?°?`,
    String.raw`\d+(?:,\d+)?°?`,
    String.raw`[A-Z]{1,2}[₀₁₂₃₄₅₆₇₈₉²³⁴⊥]?(?:\([−-]?\d+(?:,\d+)?\))?`,
    String.raw`[a-zθπαû][₀₁₂₃₄₅₆₇₈₉²³⁴⊥]?(?:\([0-9a-zA-Z.,−+-]+\))?`,
    `∞`,
  ].join("|");
  const TERM = String.raw`(?:${SHORT_TERM})(?!\p{L})`;
  const RHS = String.raw`(?:[−+-]\s*)?${TERM}(?:\s*(?:[+−·×/∪-]|(?<=\d)(?=\())\s*${TERM})*`;
  const LHS = String.raw`(?:(?:Dom|Ran)\([a-zA-Z]\)|${NORM}|[a-zA-Z]²\s*[+−-]\s*[a-zA-Z]²|[a-zA-Zθαû][₀₁₂₃₄₅₆₇₈₉⊥]?(?:\([a-zA-Z0-9., ]+\))?)`;

  const FORMULA_RE = new RegExp(
    [
      // Desigualdades encadenadas: −1 ≤ x < 3, 0 ≤ r ≤ 0,5, 90° < θ < 180°
      `[−-]?\\d+(?:,\\d+)?°?\\s*[≤<≥>]\\s*[a-zA-Zθ]\\s*[≤<≥>]\\s*[−-]?\\d+(?:,\\d+)?°?`,
      // Ecuaciones / asignaciones / pertenencia: f(x) = ..., V(r) = 18500(0,25 − r²), θ ∈ [0°, 360°)
      `(?<!\\p{L})${LHS}\\s*(?:=|≤|≥|≠|<|>|∈)\\s*${RHS}(?:\\s*=\\s*${RHS}){0,3}`,
      // Proyecciones, normas, raíces y ángulos sueltos
      `proy_[a-zA-Z0-9]+\\([^)]+\\)`,
      NORM, ROOT, ARC,
      String.raw`(?<!\p{L})[ûαθ](?!\p{L})|\d+°`,
      // Intervalos sueltos: [0, π], [−3; 4⟩ ∪ ⟨4; 9]
      `[\\[⟨][−-]?[0-9∞π°.,;\\s]+[\\]⟩)](?:\\s*∪\\s*[\\[⟨][−-]?[0-9∞π°.,;\\s]+[\\]⟩)])?`,
      // Sumas/productos vectoriales: AG + BG + CG, A · B, P × Q, a + b + f(11)
      `(?<![A-Za-z])[A-Z]{2}\\s*[+−-]\\s*[A-Z]{2}(?:\\s*[+−-]\\s*[A-Z]{2})*(?![A-Za-z])`,
      `(?<![A-Za-z])[A-Za-z][₀₁₂₃₄₅₆₇₈₉]?\\s*[·×]\\s*[A-Za-z][₀₁₂₃₄₅₆₇₈₉]?(?![A-Za-z])`,
      `(?<![A-Za-z])[a-z]\\s*[+−-]\\s*[a-z]\\s*[+−-]\\s*[a-z]\\(\\d+\\)`,
      // Puntos y evaluaciones: A(−1, 2), P(√3, 1), V(0,5), C(100), f(11)
      `(?<![A-Za-zÁÉÍÓÚáéíóúñÑ])[A-Za-z]\\((?:[−-]?\\d+(?:,\\d+)?|√\\d+)(?:[,;]\\s*(?:[−-]?\\d+(?:,\\d+)?|√\\d+))*\\)`,
      // Conjuntos y símbolos con subíndice
      `ℝ[²³]?|ℚ[⁺⁻]?|\\bD_[ABC]\\b|(?<![A-Za-z])[a-zA-Z][₀₁₂₃₄₅₆₇₈₉]+(?![A-Za-z])`,
    ].join("|"),
    "gu",
  );

  function splitExplicitDollar(text) {
    if (!text.includes("$")) return [{ type: "text", value: text }];
    const out = [];
    const re = /\$([^$\n]+?)\$/g;
    let last = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      const inner = m[1];
      const looksLikeCurrency = /^\d+(?:[.,]\d+)?(?:\s+\p{L}|[.,;:]\s)/u.test(inner);
      if (looksLikeCurrency) {
        // El segundo dólar puede abrir una fórmula tras el precio.
        re.lastIndex = m.index + 1;
        continue;
      }
      if (m.index > last) out.push({ type: "text", value: text.slice(last, m.index) });
      out.push({ type: "latex", value: inner });
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push({ type: "text", value: text.slice(last) });
    return out;
  }

  function appendPlainWithMath(target, chunk) {
    let last = 0;
    FORMULA_RE.lastIndex = 0;
    let m;
    while ((m = FORMULA_RE.exec(chunk)) !== null) {
      let raw = m[0];
      // Si la captura termina con ')' huérfano que cierra un paréntesis de la prosa (ej. "(r = 0)"), recortarlo.
      while (raw.endsWith(")") && (raw.match(/\(/g)?.length || 0) < (raw.match(/\)/g)?.length || 0) && !/^\[/.test(raw) && !/^θ\s*∈\s*\[/.test(raw)) {
        raw = raw.slice(0, -1);
      }
      if (!/[=≤≥≠<>∈·×√ℝℚ²³⁴₀₁₂₃₄₅₆₇₈₉θπαû°‖|()/_]/.test(raw)) continue;
      if (m.index > last) target.append(chunk.slice(last, m.index));
      const latex = toLatex(raw);
      const rendered = renderKatexSpan(latex, false);
      if (!rendered.querySelector(".katex")) rendered.textContent = raw;
      target.append(rendered);
      last = m.index + raw.length;
    }
    if (last < chunk.length) target.append(chunk.slice(last));
  }

  function appendInlineWithMath(target, chunk) {
    for (const part of splitExplicitDollar(String(chunk))) {
      if (part.type === "latex") target.append(renderKatexSpan(part.value, false));
      else appendPlainWithMath(target, part.value);
    }
  }

  function renderMathInto(container, text) {
    container.replaceChildren();
    if (!text) return container;
    const segments = String(text).split(/\*\*([^*]+)\*\*/g);
    for (let j = 0; j < segments.length; j++) {
      const seg = segments[j];
      if (!seg) continue;
      if (j % 2 === 1) {
        const strong = document.createElement("strong");
        appendInlineWithMath(strong, seg);
        container.append(strong);
      } else {
        appendInlineWithMath(container, seg);
      }
    }
    return container;
  }

  function renderSymmetricLine(name, equation) {
    const parts = equation.split(" = ").map((fraction) => {
      const [top, bottom] = fraction.split("/");
      const clean = (s) => s.trim().replace(/^\((.+)\)$/, "$1").replace(/−/g, "-");
      return `\\dfrac{${clean(top)}}{${clean(bottom)}}`;
    });
    const label = name.replace(/₁/g, "_1").replace(/₂/g, "_2");
    return renderKatexSpan(`${label}:\\; ${parts.join(" = ")}`, true);
  }

  window.renderMathInto = renderMathInto;
  window.renderSymmetricLine = renderSymmetricLine;
  window.renderKatexSpan = renderKatexSpan;
})();
