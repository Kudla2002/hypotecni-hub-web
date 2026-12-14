/* Časová upozornění. Každé má deterministické id (typ + objekt + úroveň/den + příjemce) →
   zápis „jen pokud ještě neexistuje“ zabrání duplicitám, i když úloha běží vícekrát denně. */
import { index, souhrn } from "./prehled.js";
import { RIZIKO_NAZEV, UROVEN_RIZIKA } from "./terminy.js";
import { aktualniMilnik, UZAVRENA_PECE } from "./fixace.js";
import { fmt, pridejDny, rozdilDni } from "./datum.js";

const clean = s => String(s).replace(/[^A-Za-z0-9_-]/g, "_");
const N = (typ, objekt, klic, prijemce, titulek, text, odkaz, den) => ({
  id: clean(`${typ}~${objekt}~${klic}~${prijemce}`), typ, prijemce, titulek, text, odkaz, den, precteno: false
});

export function casova(data, kat, dnes, clenove) {
  const uidRole = r => (clenove.find(c => c.role === r) || {}).uid;
  const hanka = uidRole("admin"), lenka = uidRole("asistentka");
  const oba = [hanka, lenka].filter(Boolean);
  const idx = index(data, kat, dnes), out = [];
  const pr = kat.pravidla || {};
  for (const [id, i] of idx) {
    const h = i.h; if (h.stav !== "aktivni") continue;
    const ozn = `${h.id} · ${h.klientOznaceni || ""}`, odkaz = "#/hypoteka/" + h.id;
    const r = i.riziko;
    if (UROVEN_RIZIKA[r.smluvniUroven] >= UROVEN_RIZIKA.upozorneni)
      for (const u of oba) out.push(N("cerpani_smluvni", id, r.smluvniUroven, u, `Konec čerpání: ${RIZIKO_NAZEV[r.smluvniUroven]}`, `${ozn} – smluvní termín čerpání ${fmt(r.smluvni.konec)}.`, odkaz, dnes));
    if (UROVEN_RIZIKA[r.klientUroven] >= UROVEN_RIZIKA.pozor)
      for (const u of oba) out.push(N("cerpani_klient", id, r.klientUroven, u, "Ohrožený termín klienta", `${ozn} – klient chce čerpat ${fmt(r.klient.cil)}.`, odkaz, dnes));
    for (const c of i.cerpRizika) if (UROVEN_RIZIKA[c.uroven] >= UROVEN_RIZIKA.pozor)
      for (const u of oba) out.push(N("cerpani_dilci", c.id, c.uroven, u, "Ohrožený termín čerpání", `${ozn} – dílčí čerpání má ohrožený ideální termín.`, odkaz, dnes));
    if (h.podpisPlan && !h.podpisSkutecny) {
      const d = rozdilDni(dnes, h.podpisPlan);
      if (d >= 0 && d <= (pr.podpisPredemDni ?? 3)) out.push(N("podpis", id, h.podpisPlan, hanka, "Blíží se podpis", `${ozn} – podpis ${fmt(h.podpisPlan)}.`, odkaz, dnes));
    }
    for (const p of i.podminky) if (p.typ === "po_cerpani" && p.termin && p.termin <= dnes && p.stav !== "splneno" && p.stav !== "nerelevantni")
      out.push(N("podminka_po", p.id, p.termin, p.odpovedna || hanka, "Nesplněná podmínka po čerpání", `${ozn} – ${p.text}`, odkaz, dnes));
    if (!i.otevrene.some(u => u.termin && u.stav !== "nezahajeno"))
      out.push(N("bez_kroku", id, dnes.slice(0, 7), h.odpovedna || hanka, "Hypotéka bez dalšího kroku", `${ozn} nemá žádný naplánovaný krok.`, odkaz, dnes));
    if (h.aktualizovano && rozdilDni(h.aktualizovano.slice(0, 10), dnes) > (pr.neaktualizovanoDni ?? 14))
      out.push(N("neaktualizovano", id, h.aktualizovano.slice(0, 10), h.odpovedna || hanka, "Dlouho neaktualizovaný obchod", `${ozn} – poslední změna ${fmt(h.aktualizovano.slice(0, 10))}.`, odkaz, dnes));
    if (i.blokace && i.blokace.length === 0) out.push(N("k_uzavreni", id, "1", hanka, "Hypotéka připravená k uzavření", `${ozn} splňuje podmínky – potvrď uzavření.`, odkaz, dnes));
    for (const u of i.otevrene) if (u.stav === "ceka_klient" && u.dalsiUrgence && u.dalsiUrgence <= dnes)
      out.push(N("urgence", u.id, u.dalsiUrgence, u.odpovedna, "Naplánovaná urgence klienta", `${ozn} – ${u.nazev}`, "#/hypoteka/" + h.id + "?ukol=" + u.id, dnes));
  }
  for (const f of data.fixace || []) {
    if (UZAVRENA_PECE.has(f.stavPece)) continue;
    const m = aktualniMilnik(f.konecFixace, kat, dnes);
    if (m && m.mesicu <= 12) out.push(N("fixace", f.id, m.mesicu, hanka, `Fixace: ${m.nazev}`, `${f.klientOznaceni || ""} – konec fixace ${fmt(f.konecFixace)}.`, "#/fixace?id=" + f.id, dnes));
  }
  const posl = data.meta && data.meta.posledniZaloha;
  if (hanka && (!posl || rozdilDni(posl.slice(0, 10), dnes) > (pr.zalohaDni ?? 30)))
    out.push(N("zaloha", "org", dnes.slice(0, 7), hanka, "Čas na zálohu", "Stáhni zálohu dat v Nastavení → Data a zálohy.", "#/nastaveni", dnes));
  return out.filter(n => n.prijemce);
}

/* ranní souhrn jako notifikace (jedna denně pro každého člena) */
export function ranni(data, kat, dnes, clenove) {
  return clenove.map(c => {
    const s = souhrn(data, kat, dnes, c.uid, c.role === "admin");
    const radky = [`Udělat: ${s.udelat.length}`, `Hoří: ${s.hori.length}`, `Čekám na jiné: ${s.cekam.length}`, `Ke kontrole: ${s.kontrola.length}`];
    if (s.urgence.length) radky.push(`Urgence dnes: ${s.urgence.length}`);
    return N("ranni", "souhrn", dnes, c.uid, "Ranní souhrn", radky.join(" · "), "#/", dnes);
  });
}
export const zitra = d => pridejDny(d, 1);
