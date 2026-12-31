import { MotorPDF } from "./pdf.js?v=nitidez-2";

export function VisorAdjunto({ url, nombre }) {
  const { createElement, useEffect, useRef, useState } = window.React;
  const superficie = useRef(null);
  const [motor, setMotor] = useState(null);
  const [pagina, setPagina] = useState(1);
  const [estado, setEstado] = useState("Abriendo PDF…");

  useEffect(() => {
    let vigente = true;
    let documento;
    MotorPDF.abrir(url).then((abierto) => {
      documento = abierto;
      if (vigente) setMotor(abierto);
      else abierto.cerrar().catch(() => {});
    }).catch(() => {
      if (vigente) setEstado("No se pudo abrir el PDF.");
    });
    return () => {
      vigente = false;
      documento?.cerrar().catch(() => {});
    };
  }, [url]);

  useEffect(() => {
    if (!motor) return;
    const destino = superficie.current;
    let vigente = true;
    let anchoAnterior = 0;
    const dibujar = () => {
      const ancho = destino.clientWidth;
      if (!ancho || ancho === anchoAnterior) return;
      anchoAnterior = ancho;
      motor.renderizar(pagina, destino, ancho).then(() => {
        if (!vigente) return;
        destino.scrollTop = 0;
        setEstado("");
      }).catch(() => {
        if (vigente) setEstado("No se pudo mostrar la página.");
      });
    };
    setEstado("Cargando página…");
    const observador = new ResizeObserver(dibujar);
    observador.observe(destino);
    return () => {
      vigente = false;
      observador.disconnect();
    };
  }, [motor, pagina]);

  return createElement("section", {
    className: "visor-pdf-adjunto", "aria-label": nombre, onWheel: (e) => e.stopPropagation(),
  },
  createElement("div", { className: "visor-pdf-adjunto-controles" },
    createElement("button", { type: "button", disabled: pagina <= 1, onClick: () => setPagina(pagina - 1) }, "Anterior"),
    createElement("span", { role: "status" }, estado || `Página ${pagina} de ${motor.paginas}`),
    createElement("button", {
      type: "button", disabled: !motor || pagina >= motor.paginas, onClick: () => setPagina(pagina + 1),
    }, "Siguiente")),
  createElement("div", { ref: superficie, className: "visor-pdf-adjunto-pagina" }));
}
