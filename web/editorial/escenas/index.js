import { ESCENAS_MS } from "./ms.js";
import { ESCENAS_ALGA } from "./alga.js";
import { ESCENAS_CPT2 } from "./cpt2.js";
import { ESCENAS_MN } from "./mn.js";
import { ESCENAS_GIA } from "./gia.js";

export const ESCENAS = {
  ...ESCENAS_MS,
  ...ESCENAS_ALGA,
  ...ESCENAS_CPT2,
  ...ESCENAS_MN,
  ...ESCENAS_GIA,
};

export function obtenerEscena(topic) {
  return ESCENAS[topic?.id] || null;
}
