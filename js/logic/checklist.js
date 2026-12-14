/* Inteligentní checklist: z účelů, příjmů, ocenění, banky a společné knihovny sestaví úkoly hypotéky.
   Klíč položky (klic) je identita úkolu v rámci hypotéky → doplňování bez duplicit a bez ztráty historie. */
import { FAZE_PORADI, UZAVRENE_STAVY, urovenPro, vyzadujeSchvaleni } from "./katalog.js";
import { terminUkolu } from "./terminy.js";

const metodikySedi = (m, banka, oblast, klic, typ) => m.aktivni !== false && m.bankaId === banka && m.oblast === oblast && m.klic === klic && (!m.typNemovitosti || m.typNemovitosti === "*" || m.typNemovitosti === typ);

/* aplikuje bankovní metodiky (úpravy a doplňky položek) – jen ty, které Hanka zadala */
function sMetodikou(polozky, kat, param, oblast, klic) {
  const ms = (kat.metodiky || []).filter(m => metodikySedi(m, param.bankaId, oblast, klic, param.typNemovitosti));
  let out = polozky.map(x => ({ ...x }));
  for (const m of ms) {
    const info = { metodika: m.id, navrh: !m.overeno };
    out = out.filter(x => !(m.vyrazit || []).includes(x.klic)).map(x => m.upravy && m.upravy[x.klic] ? { ...x, ...m.upravy[x.klic], ...info } : x);
    for (const d of m.doplnit || []) out.push({ typ: "dokument", role: "admin", faze: "podklady", povinne: true, instrukce: "", ...d, ...info });
  }
  return out;
}

/* param: { ucely:[], prijmy:[], oceneni, typNemovitosti, bankaId, podpisPlan, idealniCerpani, smluvniCerpani }
   vrací seznam návrhů úkolů (ještě bez id) */
export function sestav(param, kat, opt = {}) {
  const sady = [];
  sady.push({ zdroj: "Společné", polozky: kat.spolecne || [] });
  for (const u of param.ucely || []) { const d = (kat.ucely || []).find(x => x.klic === u); if (d) sady.push({ zdroj: "Účel: " + d.nazev, polozky: d.polozky }); }
  for (const pk of param.prijmy || []) {
    const d = (kat.prijmy || []).find(x => x.klic === pk); if (!d) continue;
    sady.push({ zdroj: "Příjem: " + d.nazev, citlive: !!d.citlive, polozky: sMetodikou(d.polozky, kat, param, "prijem", pk) });
  }
  if (param.oceneni) {
    const d = (kat.oceneni || []).find(x => x.klic === param.oceneni);
    if (d) sady.push({ zdroj: "Ocenění: " + d.nazev, polozky: sMetodikou(d.polozky, kat, param, "oceneni", param.oceneni), fotky: d.fotky });
  }
  const mapa = new Map();
  for (const s of sady) for (const pol of s.polozky) {
    const ex = mapa.get(pol.klic);
    if (ex) { ex.povinne = ex.povinne || !!pol.povinne; ex.citlive = ex.citlive || !!s.citlive; continue; }
    const instr = pol.klic === "oc_foto" && s.fotky && s.fotky.length ? (pol.instrukce ? pol.instrukce + "\n" : "") + "Fotografie: " + s.fotky.join(", ") : (pol.instrukce || "");
    mapa.set(pol.klic, { ...pol, instrukce: instr, zdroj: s.zdroj, citlive: !!s.citlive, povinne: !!pol.povinne });
  }
  const h = { ...param, vytvorenoDne: opt.dnes };
  const klice = new Set(mapa.keys());
  return [...mapa.values()].map(pol => {
    const uroven = pol.role === "asistentka" ? urovenPro(kat, pol.klic) : null;
    return {
      klic: pol.klic, nazev: pol.nazev, typ: pol.typ || "ukol", role: pol.role || "admin", faze: pol.faze || "podklady",
      povinne: !!pol.povinne, instrukce: pol.instrukce || "", obdobi: pol.obdobi || null, zdroj: pol.zdroj,
      zavisiNa: (pol.zavisiNa || []).filter(k => klice.has(k)), navrh: pol.navrh !== false, metodika: pol.metodika || null,
      uzavreni: pol.uzavreni || null, citlive: !!pol.citlive,
      terminPravidlo: pol.termin || null, termin: terminUkolu(pol.termin, h, kat, opt.dnes),
      uroven, vyzadujeSchvaleni: !!uroven && vyzadujeSchvaleni(uroven),
      sablonaVerze: kat.verze || 1, relevantni: true
    };
  }).sort((a, b) => FAZE_PORADI[a.faze] - FAZE_PORADI[b.faze]);
}

/* doplnění po změně parametrů (např. přidaný příjem OSVČ): jen položky, jejichž klíč v hypotéce ještě není.
   Úkoly označené jako nerelevantní se znovu nezakládají, existující úkoly se nemění. */
export function doplnek(stavajici, navrhy) {
  const ma = new Set(stavajici.map(u => u.klic).filter(Boolean));
  return navrhy.filter(n => !ma.has(n.klic));
}

/* úkoly, které se mají při aktuální fázi aktivovat: nezahájené, jejich fáze už nastala a závislosti jsou uzavřené */
export function kAktivaci(ukoly, faze) {
  const stav = new Map(ukoly.map(u => [u.klic, u.stav]));
  const fi = FAZE_PORADI[faze] ?? 0;
  return ukoly.filter(u => u.stav === "nezahajeno" && (FAZE_PORADI[u.faze] ?? 0) <= fi &&
    (u.zavisiNa || []).every(k => !stav.has(k) || UZAVRENE_STAVY.has(stav.get(k))));
}

/* blokuje úkol jiný otevřený úkol? (pro zobrazení „čeká na …“) */
export function blokujici(u, ukoly) {
  const by = new Map(ukoly.map(x => [x.klic, x]));
  return (u.zavisiNa || []).map(k => by.get(k)).filter(x => x && !UZAVRENE_STAVY.has(x.stav));
}

/* postup bez nerelevantních úkolů */
export function postup(ukoly) {
  const rel = ukoly.filter(u => u.stav !== "nerelevantni");
  const hot = rel.filter(u => u.stav === "hotovo").length;
  return { hotovo: hot, celkem: rel.length, procent: rel.length ? Math.round((hot / rel.length) * 100) : 0 };
}
