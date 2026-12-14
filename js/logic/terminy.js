/* Hlídání termínů čerpání – dvě NEZÁVISLÉ sady:
   • smluvní: smluvní nejzazší termín čerpání → upozornění / interní bezpečný / interní krajní termín
   • klient:  ideální termín klienta → kdy začít, bezpečný a krajní termín pro splnění jeho cíle
   Rezervy jsou Hančina interní pravidla (ne lhůty bank) a dají se nastavit, i zvlášť pro banku. */
import { posun, pridejMesice, predchoziPracovni, rozdilDni } from "./datum.js";

export const UROVEN_RIZIKA = { zadne: 0, ok: 1, splneno: 1, upozorneni: 2, pozor: 3, kriticke: 4, propadle: 5 };
export const RIZIKO_NAZEV = { zadne: "Bez termínu", ok: "V pořádku", splneno: "Splněno", upozorneni: "Blíží se", pozor: "Po bezpečném termínu", kriticke: "Kritické", propadle: "Termín propadl" };

function odecti(datum, r) {
  if (!datum || !r) return null;
  if (r.jednotka === "mesice") return predchoziPracovni(pridejMesice(datum, -r.hodnota));
  if (r.jednotka === "pracovni") return posun(datum, -r.hodnota, true);
  return predchoziPracovni(posun(datum, -r.hodnota, false)); /* interní termín nesmí padnout na víkend – raději dřív */
}

export function rezervyPro(kat, bankaId) {
  const z = kat.rezervy || {}, b = (z.banky && z.banky[bankaId]) || {};
  return { smluvni: { ...z.smluvni, ...(b.smluvni || {}) }, klient: { ...z.klient, ...(b.klient || {}) } };
}

/* odvozené termíny hypotéky; ručně upravené hodnoty (h.rucne[klic]=true) se nepřepisují */
export function odvozene(h, kat) {
  const r = rezervyPro(kat, h.bankaId), ruc = h.rucne || {};
  const sm = h.smluvniCerpani || null, kl = h.idealniCerpani || null;
  const pick = (klic, auto) => ruc[klic] && h[klic] ? h[klic] : auto;
  const smluvni = sm ? {
    konec: sm,
    upozorneni: odecti(sm, r.smluvni.upozorneni),
    bezpecny: pick("interniBezpecny", odecti(sm, r.smluvni.bezpecny)),
    krajni: pick("interniKrajni", odecti(sm, r.smluvni.krajni))
  } : null;
  const klient = kl ? { cil: kl, upozorneni: odecti(kl, r.klient.upozorneni), bezpecny: odecti(kl, r.klient.bezpecny), krajni: odecti(kl, r.klient.krajni) } : null;
  const konflikt = !!(sm && kl && kl > sm);
  /* plánovací cíl pro úkoly kolem čerpání: zpětně od dřívějšího z (klientův bezpečný, smluvní bezpečný) */
  const kandidati = [klient && !konflikt ? klient.bezpecny : null, smluvni && smluvni.bezpecny].filter(Boolean).sort();
  return { smluvni, klient, konflikt, planovaciCil: kandidati[0] || null };
}

const hotoveCerpani = c => c.stav === "pozadavek_zadan" || c.stav === "vycerpano";

function uroven(d, dnes, hotovo) {
  if (!d) return "zadne";
  if (hotovo) return "splneno";
  const konec = d.konec || d.cil;
  if (dnes > konec) return "propadle";
  if (d.krajni && dnes >= d.krajni) return "kriticke";
  if (d.bezpecny && dnes >= d.bezpecny) return "pozor";
  if (d.upozorneni && dnes >= d.upozorneni) return "upozorneni";
  return "ok";
}

/* riziko obou cílů. cerpani = čerpání hypotéky (bez zrušených se počítá).
   smluvní cíl je splněn, až jsou VŠECHNA čerpání zadaná/vyčerpaná (nebo je čerpání definitivně ukončeno);
   klientův cíl je splněn, když je zadané/vyčerpané první čerpání (klient chce peníze k danému datu). */
export function riziko(h, kat, cerpani, dnes) {
  const o = odvozene(h, kat), akt = (cerpani || []).filter(c => c.stav !== "zruseno");
  const smHotovo = !!h.cerpaniUkonceno || (akt.length > 0 && akt.every(hotoveCerpani));
  const klHotovo = akt.some(hotoveCerpani);
  const smluvni = uroven(o.smluvni, dnes, smHotovo), klient = uroven(o.klient, dnes, klHotovo);
  return {
    ...o, smluvniUroven: smluvni, klientUroven: klient,
    dniDoSmluvniho: o.smluvni ? rozdilDni(dnes, o.smluvni.konec) : null,
    dniDoKlienta: o.klient ? rozdilDni(dnes, o.klient.cil) : null
  };
}

/* riziko konkrétního čerpání podle jeho vlastního ideálního termínu klienta (postupné čerpání) */
export function rizikoCerpani(c, kat, bankaId, dnes) {
  if (!c.idealni || c.stav === "zruseno") return "zadne";
  const r = rezervyPro(kat, bankaId).klient;
  return uroven({ cil: c.idealni, upozorneni: odecti(c.idealni, r.upozorneni), bezpecny: odecti(c.idealni, r.bezpecny), krajni: odecti(c.idealni, r.krajni) }, dnes, hotoveCerpani(c));
}

/* termín úkolu podle pravidla šablony */
export function terminUkolu(pravidlo, h, kat, zalozeni) {
  if (!pravidlo) return null;
  let kotva = null;
  if (pravidlo.od === "zalozeni") kotva = zalozeni || h.vytvorenoDne;
  else if (pravidlo.od === "podpis") kotva = h.podpisPlan || null;
  else if (pravidlo.od === "smluvni") kotva = h.smluvniCerpani || null;
  else if (pravidlo.od === "cerpani") kotva = odvozene(h, kat).planovaciCil;
  if (!kotva) return null;
  const t = posun(kotva, pravidlo.dni || 0, !!pravidlo.pracovni);
  return pravidlo.pracovni ? predchoziPracovni(t) : t;
}

/* po změně termínů hypotéky: navrhne nové termíny úkolů.
   auto = můžou se rovnou uložit; rucne = uživatel je upravil ručně → jen s potvrzením */
export function prepocet(ukoly, h, kat) {
  const auto = [], rucne = [];
  for (const u of ukoly) {
    if (!u.terminPravidlo || u.stav === "hotovo" || u.stav === "nerelevantni") continue;
    const novy = terminUkolu(u.terminPravidlo, h, kat, h.vytvorenoDne);
    if ((novy || null) === (u.termin || null)) continue;
    (u.terminRucne ? rucne : auto).push({ id: u.id, nazev: u.nazev, stary: u.termin || null, novy });
  }
  return { auto, rucne };
}
