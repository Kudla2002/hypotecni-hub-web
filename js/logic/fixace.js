/* Fixace a dlouhodobá péče */
import { pridejMesice, rozdilDni } from "./datum.js";

export function milniky(konec, kat) {
  return ((kat.fixace && kat.fixace.milniky) || []).map(m => ({ ...m, datum: pridejMesice(konec, -m.mesicu) })).sort((a, b) => a.datum < b.datum ? -1 : 1);
}
/* poslední milník, který už nastal (nebo null) */
export function aktualniMilnik(konec, kat, dnes) {
  if (!konec || dnes > konec) return null;
  const ms = milniky(konec, kat).filter(m => m.datum <= dnes);
  return ms.length ? ms[ms.length - 1] : null;
}
export const mesicuDo = (konec, dnes) => konec ? Math.floor(rozdilDni(dnes, konec) / 30.44) : null;
export const vHorizontu = (konec, dnes, mesicu) => !!konec && konec >= dnes && konec <= pridejMesice(dnes, mesicu);
export const UZAVRENA_PECE = new Set(["nova_fixace", "refinancovani", "nezajem", "vyreseno"]);
