"use strict";

// Una sola transición por elemento. La vista final ya está disponible en el DOM.
const movimientoReducido = matchMedia("(prefers-reduced-motion: reduce)");
function entrar(elemento, desde, duracion) {
  if (!elemento.animate) return;
  for (const animacion of elemento.getAnimations()) {
    if (animacion.id === "entrada-biblioteca") animacion.cancel();
  }
  if (movimientoReducido.matches) return;
  elemento.animate([desde, { opacity: 1, transform: "none" }], {
    id: "entrada-biblioteca",
    duration: duracion,
    easing: "cubic-bezier(0.22, 1, 0.36, 1)",
  });
}
