/* Výpočty pro dashboard a ranní souhrn – sdílí je appka i plánovaná úloha (worker). */
import { UZAVRENE_STAVY } from "./katalog.js";
import { riziko, rizikoCerpani, UROVEN_RIZIKA } from "./terminy.js";
import { blokace } from "./uzavreni.js";
import { vHorizontu, UZAVRENA_PECE } from "./fixace.js";
import { pridejDny, zacatekTydne, rozdilDni, fmt } from "./datum.js";

export const otevreny = u => !UZAVRENE_STAVY.has(u.stav);
const grp = (arr, k) => { const m = new Map(); for (const x of arr) { const v = x[k]; if (!m.has(v)) m.set(v, []); m.get(v).push(x); } return m; };

/* data: { hypoteky, ukoly, cerpani, podminky, fixace }  — vrací indexy, které se používají napříč obrazovkami */
export function index(data, kat, dnes) {
  const ukolyH = grp(data.ukoly || [], "hypotekaId"), cerpH = grp(data.cerpani || [], "hypotekaId"), podH = grp(data.podminky || [], "hypotekaId");
  const info = new Map();
  for (const h of data.hypoteky || []) {
    const uk = ukolyH.get(h.id) || [], ce = (cerpH.get(h.id) || []).sort((a, b) => a.poradi - b.poradi), po = podH.get(h.id) || [];
    const r = riziko(h, kat, ce, dnes);
    const otev = uk.filter(otevreny);
    const dalsi = otev.filter(u => u.termin).sort((a, b) => a.termin < b.termin ? -1 : 1)[0] || otev[0] || null;
    const bl = h.stav === "aktivni" && (h.faze === "po_cerpani" || h.faze === "cerpani") ? blokace(h, uk, ce, po) : null;
    const cerpRizika = ce.map(c => ({ id: c.id, uroven: rizikoCerpani(c, kat, h.bankaId, dnes) }));
    info.set(h.id, { h, ukoly: uk, otevrene: otev, cerpani: ce, podminky: po, riziko: r, dalsi, blokace: bl, cerpRizika });
  }
  return info;
}

const T = (nazev, typ, ids, ton = "neutral", popis = "") => ({ nazev, typ, ids, ton, popis });

/* ukazatele dashboardu; kazdy = {nazev, typ:"ukoly"|"hypoteky"|"fixace", ids, ton}; ids otevírají filtrovaný seznam */
export function ukazatele(data, kat, dnes, uid, idx = index(data, kat, dnes), clenove = []) {
  const aktivni = (data.hypoteky || []).filter(h => h.stav === "aktivni");
  const aktIds = new Set(aktivni.map(h => h.id));
  const uk = (data.ukoly || []).filter(u => otevreny(u) && aktIds.has(u.hypotekaId));
  const moje = uk.filter(u => u.odpovedna === uid && u.stav !== "nezahajeno"); /* naplánované úkoly budoucích fází nejsou práce na teď */
  const konecTydne = pridejDny(zacatekTydne(dnes), 6);
  const role = r => (clenove.find(c => c.role === r) || {}).uid;
  const hanka = role("admin"), lenka = role("asistentka");
  const ids = a => a.map(x => x.id);
  const neakt = kat.pravidla?.neaktualizovanoDni ?? 14;
  const rz = (h, k) => idx.get(h.id)?.riziko?.[k] || "zadne";
  const fx = (data.fixace || []).filter(f => !UZAVRENA_PECE.has(f.stavPece));
  return {
    aktivni: T("Aktivní hypotéky", "hypoteky", ids(aktivni)),
    moje: T("Moje otevřené úkoly", "ukoly", ids(moje)),
    poTerminu: T("Po termínu", "ukoly", ids(moje.filter(u => u.termin && u.termin < dnes)), "cervena"),
    dnes: T("Na dnešek", "ukoly", ids(moje.filter(u => u.termin === dnes)), "oranzova"),
    tyden: T("Tento týden", "ukoly", ids(moje.filter(u => u.termin && u.termin >= dnes && u.termin <= konecTydne))),
    cekaKlient: T("Čeká na klienta", "ukoly", ids(uk.filter(u => u.stav === "ceka_klient"))),
    cekaBanka: T("Čeká na banku", "ukoly", ids(uk.filter(u => u.stav === "ceka_banka"))),
    cekaHanka: T("Čeká na Hanku", "ukoly", ids(uk.filter(u => u.stav === "ceka_hanka" || (u.odpovedna === hanka && u.stav === "pripraveno")))),
    cekaLenka: T("Čeká na Lenku", "ukoly", ids(uk.filter(u => u.stav === "ceka_lenka" || (u.odpovedna === lenka && (u.stav === "pripraveno" || u.stav === "vraceno"))))),
    keSchvaleni: T("Ke schválení", "ukoly", ids(uk.filter(u => u.stav === "ke_schvaleni")), "oranzova"),
    kritickeCerpani: T("Kritické termíny čerpání", "hypoteky", ids(aktivni.filter(h => UROVEN_RIZIKA[rz(h, "smluvniUroven")] >= UROVEN_RIZIKA.pozor)), "cervena", "Smluvní termín"),
    ohrozeneKlient: T("Ohrožené klientské termíny", "hypoteky", ids(aktivni.filter(h => UROVEN_RIZIKA[rz(h, "klientUroven")] >= UROVEN_RIZIKA.pozor || (idx.get(h.id)?.cerpRizika || []).some(c => UROVEN_RIZIKA[c.uroven] >= UROVEN_RIZIKA.pozor))), "oranzova", "Ideální termín klienta"),
    podpisy: T("Nadcházející podpisy", "hypoteky", ids(aktivni.filter(h => h.podpisPlan && !h.podpisSkutecny && h.podpisPlan >= dnes && h.podpisPlan <= pridejDny(dnes, 14)))),
    podminkyPo: T("Nesplněné podmínky po čerpání", "hypoteky", ids(aktivni.filter(h => (idx.get(h.id)?.podminky || []).some(p => p.typ === "po_cerpani" && p.stav !== "splneno" && p.stav !== "nerelevantni" && (h.faze === "po_cerpani" || (p.termin && p.termin <= dnes))))), "oranzova"),
    kUzavreni: T("Připravené k uzavření", "hypoteky", ids(aktivni.filter(h => { const b = idx.get(h.id)?.blokace; return b && b.length === 0; })), "zelena"),
    fixace12: T("Fixace do 12 měsíců", "fixace", ids(fx.filter(f => vHorizontu(f.konecFixace, dnes, 12)))),
    fixace24: T("Fixace do 24 měsíců", "fixace", ids(fx.filter(f => vHorizontu(f.konecFixace, dnes, 24)))),
    bezKroku: T("Bez dalšího kroku", "hypoteky", ids(aktivni.filter(h => !(idx.get(h.id)?.otevrene || []).some(u => u.termin && u.stav !== "nezahajeno"))), "oranzova", "Žádný otevřený úkol s termínem"),
    neaktualizovane: T("Dlouho neaktualizované", "hypoteky", ids(aktivni.filter(h => h.aktualizovano && rozdilDni(h.aktualizovano.slice(0, 10), dnes) > neakt)), "neutral", `Víc než ${neakt} dní`)
  };
}

/* ranní souhrn: co mám dnes udělat, co hoří, na koho čekám, co potřebuji zkontrolovat */
export function souhrn(data, kat, dnes, uid, jeAdmin, idx = index(data, kat, dnes)) {
  const aktIds = new Set((data.hypoteky || []).filter(h => h.stav === "aktivni").map(h => h.id));
  const uk = (data.ukoly || []).filter(u => otevreny(u) && aktIds.has(u.hypotekaId));
  const moje = uk.filter(u => u.odpovedna === uid);
  const cekaci = new Set(["ceka_klient", "ceka_banka", "ceka_treti", "ceka_hanka", "ceka_lenka", "ke_schvaleni"]);
  const hori = [];
  for (const [, i] of idx) {
    if (i.h.stav !== "aktivni") continue;
    if (UROVEN_RIZIKA[i.riziko.smluvniUroven] >= UROVEN_RIZIKA.kriticke) hori.push({ hypotekaId: i.h.id, text: "Smluvní termín čerpání " + fmt(i.riziko.smluvni?.konec) });
    if (UROVEN_RIZIKA[i.riziko.klientUroven] >= UROVEN_RIZIKA.kriticke) hori.push({ hypotekaId: i.h.id, text: "Klient chce čerpat " + fmt(i.riziko.klient?.cil) });
  }
  return {
    udelat: moje.filter(u => !cekaci.has(u.stav) && u.stav !== "nezahajeno" && u.termin && u.termin <= dnes).sort((a, b) => a.termin < b.termin ? -1 : 1),
    hori,
    cekam: moje.filter(u => cekaci.has(u.stav)),
    kontrola: jeAdmin ? uk.filter(u => u.stav === "ke_schvaleni") : moje.filter(u => u.stav === "vraceno"),
    urgence: moje.filter(u => u.stav === "ceka_klient" && u.dalsiUrgence && u.dalsiUrgence <= dnes)
  };
}
