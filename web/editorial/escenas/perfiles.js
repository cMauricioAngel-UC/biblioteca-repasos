// Perfiles visuales declarativos por curso · Del conjunto al detalle.
// Cualquier curso futuro resuelve un perfil automático según su arquetipo.

export const PERFILES_PLIEGO = {
  plano: {
    id: "plano",
    etiqueta: "Plano matemático",
    etiquetaVolver: "Ver plano completo",
    etiquetaDetalle: "Acercar detalle",
  },
  geometria: {
    id: "geometria",
    etiqueta: "Mesa de geometría",
    etiquetaVolver: "Ver figura completa",
    etiquetaDetalle: "Acercar detalle",
  },
  manuscrito: {
    id: "manuscrito",
    etiqueta: "Página ilustrada",
    etiquetaVolver: "Volver al párrafo completo",
    etiquetaDetalle: "Acercar detalle",
  },
  procesos: {
    id: "procesos",
    etiqueta: "Escena de proceso",
    etiquetaVolver: "Ver el recorrido completo",
    etiquetaDetalle: "Acercar traspaso",
  },
  archivo: {
    id: "archivo",
    etiqueta: "Mesa de archivo",
    etiquetaVolver: "Volver al expediente completo",
    etiquetaDetalle: "Examinar pieza",
  },
};

export function resolverPerfilCurso(course) {
  const codigo = String(course?.code || "").toUpperCase();
  const id = String(course?.id || "").toLowerCase();
  if (codigo === "MS" || id.startsWith("ms-")) return PERFILES_PLIEGO.plano;
  if (codigo === "ALGA" || id.startsWith("alga-")) return PERFILES_PLIEGO.geometria;
  if (codigo === "CPT2" || id === "cpt2" || course?.archetype === "lectura_escritura") return PERFILES_PLIEGO.manuscrito;
  if (codigo === "MN" || id === "modelado-negocios") return PERFILES_PLIEGO.procesos;
  if (codigo === "GIA" || id === "gia" || course?.archetype === "casos_analisis") return PERFILES_PLIEGO.archivo;
  return PERFILES_PLIEGO.plano;
}
