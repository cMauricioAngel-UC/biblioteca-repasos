// El pliego público resuelve todos los temas con su representación automática.
export const ESCENAS = Object.freeze(Object.create(null));

export function obtenerEscena(topic) {
  return ESCENAS[topic?.id] ?? null;
}
