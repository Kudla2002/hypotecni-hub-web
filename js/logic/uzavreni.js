/* Co konkrétně brání uzavření hypotéky. Procento splnění NEnahrazuje tuto kontrolu. */
import { UZAVRENE_STAVY } from "./katalog.js";

export function blokace(h, ukoly, cerpani, podminky) {
  const b = [];
  if (h.stav !== "aktivni") b.push({ typ: "stav", text: "Hypotéka není aktivní (" + h.stav + ")." });
  const akt = (cerpani || []).filter(c => c.stav !== "zruseno");
  if (!h.cerpaniUkonceno) {
    if (!akt.length) b.push({ typ: "cerpani", text: "Není evidováno žádné čerpání." });
    for (const c of akt) if (c.stav !== "vycerpano") b.push({ typ: "cerpani", id: c.id, text: `Čerpání č. ${c.poradi} není vyčerpané.` });
  }
  for (const p of podminky || []) {
    if (p.typ !== "po_cerpani" || p.stav === "nerelevantni") continue;
    if (p.stav !== "splneno") b.push({ typ: "podminka", id: p.id, text: "Nesplněná podmínka po čerpání: " + p.text });
    else {
      if (p.vyzadujeDolozeni && !p.dolozenoBance) b.push({ typ: "podminka", id: p.id, text: "Podmínka není doložená bance: " + p.text });
      if (p.vyzadujeAkceptaci && !p.akceptovano) b.push({ typ: "podminka", id: p.id, text: "Chybí akceptace bankou: " + p.text });
    }
  }
  const zast = (ukoly || []).filter(u => u.uzavreni === "zastava");
  if (h.zastavaPozadovana !== false && zast.some(u => u.stav !== "hotovo")) b.push({ typ: "zastava", text: "Zápis zástavního práva není zkontrolovaný." });
  const vl = (ukoly || []).filter(u => u.uzavreni === "vlastnictvi" && u.stav !== "nerelevantni");
  if (vl.some(u => u.stav !== "hotovo")) b.push({ typ: "vlastnictvi", text: "Převod vlastnického práva není zkontrolovaný." });
  for (const u of ukoly || []) {
    if (u.klic === "uzavreni" || u.uzavreni || !u.povinne || UZAVRENE_STAVY.has(u.stav)) continue;
    b.push({ typ: "ukol", id: u.id, text: (u.typ === "dokument" ? "Nedoložený povinný dokument: " : "Otevřený povinný úkol: ") + u.nazev });
  }
  return b;
}
export const lzeUzavrit = (...a) => blokace(...a).length === 0;
