/* Sestavení dokumentů (hypotéka, úkoly, čerpání, fixace) – sdílí průvodce, import i demo data. */
import { FAZE_PORADI } from "./katalog.js";
import { kAktivaci } from "./checklist.js";

export const noveId = (pre = "") => pre + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 7);
export const formatIdHypoteky = (rok, n) => `H-${rok}-${String(n).padStart(3, "0")}`;

/* návrhy z checklistu → dokumenty úkolů */
export function ukolZNavrhu(n, h, uidPro, kdo, ted) {
  const rel = n.relevantni !== false;
  return {
    id: noveId("u"), hypotekaId: h.id, klientOznaceni: h.klientOznaceni || "",
    klic: n.klic, nazev: n.nazev, popis: "", instrukce: n.instrukce || "", typ: n.typ || "ukol", faze: n.faze || "podklady", zdroj: n.zdroj || "",
    odpovedna: uidPro(n.role) || kdo, role: n.role || "admin", stav: rel ? "nezahajeno" : "nerelevantni", priorita: n.priorita || "normalni",
    termin: rel ? n.termin || null : null, terminPravidlo: rel ? n.terminPravidlo || null : null, terminRucne: false, dalsiKontrola: null,
    zavisiNa: n.zavisiNa || [], uroven: n.role === "asistentka" ? n.uroven || null : null,
    vyzadujeSchvaleni: n.role === "asistentka" ? !!n.vyzadujeSchvaleni : false,
    povinne: !!n.povinne, obdobi: n.obdobi || null, navrh: !!n.navrh, metodika: n.metodika || null, uzavreni: n.uzavreni || null,
    citlive: !!n.citlive, dokStav: n.typ === "dokument" ? "nevyzadano" : null, dalsiUrgence: null, urgenceCount: 0,
    sablonaVerze: n.sablonaVerze || 1, archiv: false,
    vytvoreno: ted, vytvoril: kdo, zmeneno: ted, zmenil: kdo, dokonceno: null, schvaleni: null
  };
}

/* návrhy z checklistu → dokumenty úkolů. Nerelevantní položky se uloží jako „nerelevantní“,
   aby je pozdější doplnění znovu nezakládalo. */
export function ukolyZNavrhu(navrhy, h, uidPro, kdo, ted) {
  const docs = navrhy.map(n => ukolZNavrhu(n, h, uidPro, kdo, ted));
  aktivuj(docs, h.faze);
  return docs;
}

/* nastaví „připraveno k řešení“ úkolům, jejichž čas nastal; vrací změněné */
export function aktivuj(ukoly, faze) {
  const zm = kAktivaci(ukoly, faze);
  for (const u of zm) u.stav = "pripraveno";
  return zm;
}

export const jePredFazi = (a, b) => (FAZE_PORADI[a] ?? 0) < (FAZE_PORADI[b] ?? 0);

/* výchozí čerpání podle typu čerpání */
export function vychoziCerpani(h, ted) {
  return [{ id: noveId("c"), hypotekaId: h.id, poradi: 1, planovany: h.idealniCerpani || h.smluvniCerpani || null, idealni: h.idealniCerpani || null,
    skutecny: null, castka: null, stav: "planovano", podminky: "", poznamky: "", vytvoreno: ted }];
}

export function fixaceZHypoteky(h, ted) {
  return { id: "F-" + h.id, hypotekaId: h.id, klientId: h.klientId || null, klientOznaceni: h.klientOznaceni || "", mangoId: h.mangoId || "",
    bankaId: h.bankaId, konecFixace: h.konecFixace, stavPece: "planovano", historie: [], kontakty: [], vytvoreno: ted, zmeneno: ted };
}
