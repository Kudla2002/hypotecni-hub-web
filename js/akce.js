/* Obchodní akce. Každá vrací seznam zápisů (ops), které backend provede ATOMICKY (jedna dávka / transakce):
   změna + auditní záznam + notifikace + aktivace navazujících úkolů. Nic se nepíše „napůl“. */
import { kAktivaci } from "./logic/checklist.js";
import { prepocet } from "./logic/terminy.js";
import { blokace } from "./logic/uzavreni.js";
import { vyzadujeSchvaleni, STAV_UKOLU_NAZEV, FAZE_NAZEV, urovenPro } from "./logic/katalog.js";
import { noveId, ukolyZNavrhu, vychoziCerpani, fixaceZHypoteky } from "./logic/model.js";
import { fmt } from "./logic/datum.js";

const set = (kol, id, data) => ({ op: "set", kol, id, data });
const upd = (kol, id, data) => ({ op: "update", kol, id, data });
const del = (kol, id) => ({ op: "delete", kol, id });

export function audit(c, hypotekaId, akce, text, extra = {}) {
  const id = noveId("a");
  return set("audit", id, { id, hypotekaId, kdy: c.ted, kdo: c.uid, akce, text, citlive: false, ukolId: null, ...extra });
}
export function notifikace(c, prijemce, typ, titulek, text, odkaz) {
  if (!prijemce || prijemce === c.uid) return null;
  const id = noveId("n");
  return set("notifikace", id, { id, prijemce, typ, titulek, text, odkaz, precteno: false, vytvoril: c.uid, vytvoreno: c.ted, den: c.dnes });
}
const jmeno = (c, uid) => (c.clenove.find(m => m.uid === uid) || {}).jmeno || "—";
const uidRole = (c, r) => (c.clenove.find(m => m.role === r) || {}).uid;
const touch = (c, hypotekaId) => upd("hypoteky", hypotekaId, { aktualizovano: c.ted, aktualizoval: c.uid });
const ozn = (c, hypotekaId) => { const h = c.data.hypoteky.find(x => x.id === hypotekaId); return h ? `${h.id} · ${h.klientOznaceni}` : hypotekaId; };

/* aktivace úkolů, které se uzavřením jiného úkolu nebo změnou fáze uvolnily */
function aktivace(c, hypotekaId, faze, zmenene = {}) {
  const uk = c.data.ukoly.filter(u => u.hypotekaId === hypotekaId).map(u => zmenene[u.id] ? { ...u, ...zmenene[u.id] } : u);
  const ops = [];
  for (const u of kAktivaci(uk, faze)) {
    ops.push(upd("ukoly", u.id, { stav: "pripraveno", zmeneno: c.ted, zmenil: c.uid }));
    ops.push(notifikace(c, u.odpovedna, "pripraveno", "Úkol připravený k řešení", `${ozn(c, hypotekaId)} – ${u.nazev}`, `#/hypoteka/${hypotekaId}?ukol=${u.id}`));
  }
  return ops;
}

/* ---------- hypotéky ---------- */
export function zalozitHypoteku(c, id, form, prijmy, navrhy) {
  const ops = [];
  let klientId = form.klientId;
  if (!klientId) { klientId = noveId("k"); ops.push(set("klienti", klientId, { id: klientId, mangoId: form.mangoId || "", oznaceni: form.klientOznaceni })); }
  const h = {
    id, klientId, klientOznaceni: form.klientOznaceni, mangoId: form.mangoId || "", bankaId: form.bankaId, ucely: form.ucely,
    faze: form.faze || "prvni_kontakt", stav: "aktivni", typCerpani: form.typCerpani, oceneni: form.oceneni || null, typNemovitosti: form.typNemovitosti || null,
    odpovedna: c.uid, datumKontaktu: form.datumKontaktu || c.dnes, datumSchuzky: form.datumSchuzky || null, datumZadosti: null, oceneniObjednano: null,
    oceneniDokonceno: null, predanoKeSchvaleni: null, datumSchvaleni: null, podpisPlan: form.podpisPlan || null, podpisSkutecny: null,
    idealniCerpani: form.idealniCerpani || null, smluvniCerpani: form.smluvniCerpani || null, interniBezpecny: null, interniKrajni: null, rucne: {},
    vycerpanoDne: null, podminkyPoSplneny: null, konecFixace: null, poznamky: form.poznamky || "", rizika: "", zastavaPozadovana: true,
    cerpaniUkonceno: false, castka: form.castka ?? null, puvodniHypotekaId: form.puvodniHypotekaId || null,
    vytvoreno: c.ted, vytvorenoDne: c.dnes, vytvoril: c.uid, aktualizovano: c.ted, aktualizoval: c.uid, uzavreno: null, uzavrel: null, archiv: false
  };
  ops.push(set("hypoteky", id, h));
  ops.push(set("interni", id, { prijmy, poznamky: "" })); /* citlivé: typy příjmů vidí jen Hanka */
  const ukoly = ukolyZNavrhu(navrhy, h, r => uidRole(c, r), c.uid, c.ted);
  for (const u of ukoly) ops.push(set("ukoly", u.id, u));
  for (const ce of vychoziCerpani(h, c.ted)) ops.push(set("cerpani", ce.id, ce));
  ops.push(audit(c, id, "zalozeni", `Hypotéka založena (${ukoly.length} úkolů)`));
  const lenka = uidRole(c, "asistentka"), proL = ukoly.filter(u => u.odpovedna === lenka && u.stav !== "nerelevantni");
  if (proL.length) ops.push(notifikace(c, lenka, "prirazeno", "Nová hypotéka – úkoly pro tebe", `${id} · ${h.klientOznaceni}: ${proL.length} úkolů`, "#/hypoteka/" + id));
  return { ops: ops.filter(Boolean), h, ukoly };
}

const DATUMOVA = ["podpisPlan", "idealniCerpani", "smluvniCerpani", "interniBezpecny", "interniKrajni"];
/* úprava hypotéky; vrací i návrh přepočtu termínů úkolů (ručně upravené čekají na potvrzení) */
export function upravitHypoteku(c, h, patch, potvrzeneRucne = []) {
  const novy = { ...h, ...patch }, ops = [upd("hypoteky", h.id, { ...patch, aktualizovano: c.ted, aktualizoval: c.uid })];
  const zmenyDat = DATUMOVA.filter(k => k in patch && (patch[k] || null) !== (h[k] || null));
  let navrh = { auto: [], rucne: [] };
  if (zmenyDat.length) {
    navrh = prepocet(c.data.ukoly.filter(u => u.hypotekaId === h.id), novy, c.kat);
    for (const z of navrh.auto) ops.push(upd("ukoly", z.id, { termin: z.novy, zmeneno: c.ted, zmenil: c.uid }));
    for (const z of navrh.rucne.filter(z => potvrzeneRucne.includes(z.id))) ops.push(upd("ukoly", z.id, { termin: z.novy, terminRucne: false, zmeneno: c.ted, zmenil: c.uid }));
    const popis = zmenyDat.map(k => `${k}: ${fmt(h[k])} → ${fmt(patch[k])}`).join(", ");
    ops.push(audit(c, h.id, "terminy", "Změna termínů – " + popis));
    for (const m of c.clenove) ops.push(notifikace(c, m.uid, "termin", "Změna důležitého termínu", `${h.id} · ${h.klientOznaceni}: ${popis}`, "#/hypoteka/" + h.id));
  } else ops.push(audit(c, h.id, "uprava", "Upraveny údaje hypotéky: " + Object.keys(patch).join(", ")));
  if (patch.konecFixace && patch.konecFixace !== h.konecFixace) {
    const f = c.data.fixace.find(x => x.hypotekaId === h.id);
    if (f) ops.push(upd("fixace", f.id, { konecFixace: patch.konecFixace, zmeneno: c.ted }));
    else ops.push(set("fixace", "F-" + h.id, fixaceZHypoteky(novy, c.ted)));
  }
  return { ops: ops.filter(Boolean), navrh };
}

export function zmenitFazi(c, h, faze) {
  const ops = [upd("hypoteky", h.id, { faze, aktualizovano: c.ted, aktualizoval: c.uid }), audit(c, h.id, "faze", `Fáze: ${FAZE_NAZEV[h.faze]} → ${FAZE_NAZEV[faze]}`)];
  ops.push(...aktivace(c, h.id, faze));
  return ops.filter(Boolean);
}
export function zmenitStavHypoteky(c, h, stav, duvod) {
  return [upd("hypoteky", h.id, { stav, aktualizovano: c.ted, aktualizoval: c.uid }), audit(c, h.id, "stav", `Stav hypotéky: ${stav}${duvod ? " – " + duvod : ""}`)];
}

export function doplnitUkoly(c, h, navrhy) {
  const uk = ukolyZNavrhu(navrhy, h, r => uidRole(c, r), c.uid, c.ted);
  return [...uk.map(u => set("ukoly", u.id, u)), audit(c, h.id, "doplneni", `Doplněno ${uk.length} úkolů: ` + uk.map(u => u.nazev).join(", ")), touch(c, h.id)];
}

export function uzavrit(c, h) {
  const uk = c.data.ukoly.filter(u => u.hypotekaId === h.id), ce = c.data.cerpani.filter(x => x.hypotekaId === h.id), po = c.data.podminky.filter(x => x.hypotekaId === h.id);
  const b = blokace(h, uk, ce, po);
  if (b.length) throw new Error("Hypotéku nelze uzavřít: " + b.map(x => x.text).join(" "));
  const ops = [upd("hypoteky", h.id, { stav: "dokonceno", faze: "dokonceno", archiv: true, uzavreno: c.dnes, uzavrel: c.uid, aktualizovano: c.ted, aktualizoval: c.uid })];
  for (const u of uk) ops.push(upd("ukoly", u.id, { archiv: true, ...(u.klic === "uzavreni" && u.stav !== "hotovo" ? { stav: "hotovo", dokonceno: c.ted } : {}), zmeneno: c.ted, zmenil: c.uid }));
  if (h.konecFixace && !c.data.fixace.some(f => f.hypotekaId === h.id)) ops.push(set("fixace", "F-" + h.id, fixaceZHypoteky(h, c.ted)));
  ops.push(audit(c, h.id, "uzavreni", "Hypotéka uzavřena a přesunuta do archivu"));
  return ops;
}

/* bezpečné odstranění (retence): smaže hypotéku a vše navázané */
export function smazatHypoteku(c, h, ukolyArchiv = []) {
  const ops = [del("hypoteky", h.id), del("interni", h.id)];
  const uk = [...c.data.ukoly, ...ukolyArchiv].filter(u => u.hypotekaId === h.id);
  for (const k of ["cerpani", "podminky", "fixace", "urgence", "komentare", "audit"]) for (const x of (c.data[k] || []).filter(x => x.hypotekaId === h.id)) ops.push(del(k, x.id));
  for (const u of uk) ops.push(del("ukoly", u.id));
  return ops;
}

/* ---------- úkoly ---------- */
export function zmenitUkol(c, u, patch, popis) {
  const novy = { ...u, ...patch, zmeneno: c.ted, zmenil: c.uid };
  if (patch.stav === "hotovo" && !u.dokonceno) novy.dokonceno = c.ted;
  if (patch.stav && patch.stav !== "hotovo") novy.dokonceno = null;
  const diff = Object.fromEntries(Object.keys(novy).filter(k => JSON.stringify(novy[k]) !== JSON.stringify(u[k])).map(k => [k, novy[k]]));
  const ops = [upd("ukoly", u.id, diff), touch(c, u.hypotekaId)];
  ops.push(audit(c, u.hypotekaId, "ukol", `${u.nazev}: ${popis || (patch.stav ? STAV_UKOLU_NAZEV[patch.stav] : Object.keys(patch).join(", "))}`, { ukolId: u.id, citlive: !!u.citlive }));
  if (patch.odpovedna && patch.odpovedna !== u.odpovedna)
    ops.push(notifikace(c, patch.odpovedna, "prirazeno", "Nový přidělený úkol", `${ozn(c, u.hypotekaId)} – ${u.nazev} (od ${jmeno(c, c.uid)})`, `#/hypoteka/${u.hypotekaId}?ukol=${u.id}`));
  if (patch.stav === "hotovo" && c.role === "asistentka" && u.uroven === "samostatne")
    ops.push(notifikace(c, uidRole(c, "admin"), "info", "Lenka dokončila úkol", `${ozn(c, u.hypotekaId)} – ${u.nazev}`, `#/hypoteka/${u.hypotekaId}?ukol=${u.id}`));
  if (patch.stav === "hotovo" || patch.stav === "nerelevantni") {
    const h = c.data.hypoteky.find(x => x.id === u.hypotekaId);
    if (h) ops.push(...aktivace(c, u.hypotekaId, h.faze, { [u.id]: { stav: patch.stav } }));
  }
  return ops.filter(Boolean);
}

export const pozadatOSchvaleni = (c, u, komentar = "") => [
  ...zmenitUkol(c, u, { stav: "ke_schvaleni", schvaleni: { stav: "ceka", kdo: c.uid, kdy: c.ted, komentar } }, "Požádáno o schválení" + (komentar ? ": " + komentar : "")),
  notifikace(c, uidRole(c, "admin"), "schvaleni", "Požadavek na schválení", `${ozn(c, u.hypotekaId)} – ${u.nazev}${komentar ? " · " + komentar : ""}`, `#/hypoteka/${u.hypotekaId}?ukol=${u.id}`)
].filter(Boolean);

export const schvalit = (c, u, komentar = "") => [
  ...zmenitUkol(c, u, { stav: "hotovo", schvaleni: { stav: "schvaleno", kdo: c.uid, kdy: c.ted, komentar } }, "Schváleno" + (komentar ? ": " + komentar : "")),
  notifikace(c, u.odpovedna, "schvaleno", "Úkol schválen", `${ozn(c, u.hypotekaId)} – ${u.nazev}`, `#/hypoteka/${u.hypotekaId}?ukol=${u.id}`)
].filter(Boolean);

export const vratit = (c, u, komentar) => [
  ...zmenitUkol(c, u, { stav: "vraceno", schvaleni: { stav: "vraceno", kdo: c.uid, kdy: c.ted, komentar } }, "Vráceno k dopracování: " + komentar),
  notifikace(c, u.odpovedna, "vraceno", "Úkol vrácen k dopracování", `${ozn(c, u.hypotekaId)} – ${u.nazev}: ${komentar}`, `#/hypoteka/${u.hypotekaId}?ukol=${u.id}`)
].filter(Boolean);

export function predat(c, u, komu) {
  const komuRole = (c.clenove.find(m => m.uid === komu) || {}).role;
  const patch = { odpovedna: komu };
  if (!["nezahajeno", "hotovo", "nerelevantni"].includes(u.stav)) patch.stav = "pripraveno";
  /* při předání Lence se úroveň samostatnosti převezme z katalogu */
  if (komuRole === "asistentka" && c.role === "admin") { const ur = urovenPro(c.kat, u.klic || "_"); Object.assign(patch, { uroven: ur, vyzadujeSchvaleni: vyzadujeSchvaleni(ur), role: "asistentka" }); }
  if (komuRole === "admin" && c.role === "admin") Object.assign(patch, { uroven: null, vyzadujeSchvaleni: false, role: "admin" });
  return zmenitUkol(c, u, patch, "Předáno: " + jmeno(c, komu));
}

export function urgovat(c, u, { zpusob, poznamka, dalsi }) {
  const id = noveId("g");
  return [set("urgence", id, { id, ukolId: u.id, hypotekaId: u.hypotekaId, kdy: c.ted, kdo: c.uid, zpusob, poznamka: poznamka || "", dalsi: dalsi || null, citlive: !!u.citlive }),
    ...zmenitUkol(c, u, { stav: "ceka_klient", dalsiUrgence: dalsi || null, urgenceCount: (u.urgenceCount || 0) + 1 }, `Urgence (${zpusob})${dalsi ? ", další " + fmt(dalsi) : ""}`)];
}

export function novyUkol(c, hypotekaId, d) {
  const id = noveId("u"), h = c.data.hypoteky.find(x => x.id === hypotekaId) || {};
  const komuRole = (c.clenove.find(m => m.uid === d.odpovedna) || {}).role;
  const ur = komuRole === "asistentka" ? (d.uroven || c.kat.urovenVychozi) : null;
  const u = { id, hypotekaId, klientOznaceni: h.klientOznaceni || "", klic: null, nazev: d.nazev, popis: d.popis || "", instrukce: d.instrukce || "", typ: d.typ || "ukol",
    faze: h.faze || "podklady", zdroj: "Ruční", odpovedna: d.odpovedna || c.uid, role: komuRole || "admin", stav: "pripraveno", priorita: d.priorita || "normalni",
    termin: d.termin || null, terminPravidlo: null, terminRucne: !!d.termin, dalsiKontrola: null, zavisiNa: d.zavisiNa || [], uroven: ur,
    vyzadujeSchvaleni: c.role === "admin" ? !!(ur && vyzadujeSchvaleni(ur)) : false, povinne: c.role === "admin" ? !!d.povinne : false, obdobi: null, navrh: false, metodika: null, uzavreni: null,
    citlive: false, dokStav: d.typ === "dokument" ? "nevyzadano" : null, dalsiUrgence: null, urgenceCount: 0, sablonaVerze: null, archiv: false,
    vytvoreno: c.ted, vytvoril: c.uid, zmeneno: c.ted, zmenil: c.uid, dokonceno: null, schvaleni: null };
  return [set("ukoly", id, u), audit(c, hypotekaId, "ukol", "Nový úkol: " + u.nazev, { ukolId: id }),
    notifikace(c, u.odpovedna, "prirazeno", "Nový přidělený úkol", `${ozn(c, hypotekaId)} – ${u.nazev}`, `#/hypoteka/${hypotekaId}?ukol=${id}`), touch(c, hypotekaId)].filter(Boolean);
}

export const komentar = (c, hypotekaId, ukolId, text, citlive = false) => { const id = noveId("m"); return [set("komentare", id, { id, hypotekaId, ukolId: ukolId || null, text, autor: c.uid, kdy: c.ted, citlive })]; };

/* ---------- čerpání a podmínky ---------- */
export function pridatCerpani(c, h, d) {
  const id = noveId("c"), poradi = Math.max(0, ...c.data.cerpani.filter(x => x.hypotekaId === h.id).map(x => x.poradi)) + 1;
  return [set("cerpani", id, { id, hypotekaId: h.id, poradi, planovany: d.planovany || null, idealni: d.idealni || null, skutecny: null, castka: d.castka ?? null, stav: "planovano", podminky: d.podminky || "", poznamky: "", vytvoreno: c.ted }),
    audit(c, h.id, "cerpani", `Přidáno čerpání č. ${poradi}`), touch(c, h.id)];
}
export function upravitCerpani(c, ce, patch) {
  const ops = [upd("cerpani", ce.id, { ...patch, zmeneno: c.ted, zmenil: c.uid }), audit(c, ce.hypotekaId, "cerpani", `Čerpání č. ${ce.poradi}: ${Object.entries(patch).map(([k, v]) => k + " → " + v).join(", ")}`), touch(c, ce.hypotekaId)];
  if (patch.stav === "vycerpano") {
    const vse = c.data.cerpani.filter(x => x.hypotekaId === ce.hypotekaId && x.stav !== "zruseno").every(x => x.id === ce.id || x.stav === "vycerpano");
    if (vse) ops.push(upd("hypoteky", ce.hypotekaId, { vycerpanoDne: patch.skutecny || c.dnes }));
  }
  return ops;
}
export function pridatPodminku(c, h, d) {
  const id = noveId("p");
  return [set("podminky", id, { id, hypotekaId: h.id, typ: d.typ, text: d.text, typPodminky: d.typPodminky || "smluvni", termin: d.termin || null, odpovedna: d.odpovedna || c.uid,
    stav: "otevrena", podklady: d.podklady || "", splnenoDne: null, vyzadujeDolozeni: !!d.vyzadujeDolozeni, dolozenoBance: false, vyzadujeAkceptaci: !!d.vyzadujeAkceptaci, akceptovano: false, poznamka: "", vytvoreno: c.ted }),
    audit(c, h.id, "podminka", "Nová podmínka: " + d.text), touch(c, h.id)];
}
export function upravitPodminku(c, p, patch) {
  if (patch.stav === "splneno" && !p.splnenoDne) patch.splnenoDne = c.dnes;
  return [upd("podminky", p.id, patch), audit(c, p.hypotekaId, "podminka", `${p.text}: ${Object.keys(patch).join(", ")}`), touch(c, p.hypotekaId)];
}

/* ---------- fixace ---------- */
export function zmenitPeci(c, f, stavPece, kontakt) {
  const ops = [upd("fixace", f.id, { stavPece, zmeneno: c.ted, ...(kontakt ? { kontakty: [...(f.kontakty || []), { kdy: c.ted, kdo: c.uid, ...kontakt }] } : {}) })];
  if (f.hypotekaId) ops.push(audit(c, f.hypotekaId, "fixace", "Péče o fixaci: " + stavPece));
  return ops;
}
export function novaFixace(c, f, novyKonec, poznamka) {
  return [upd("fixace", f.id, { konecFixace: novyKonec, stavPece: "planovano", historie: [...(f.historie || []), { konec: f.konecFixace, nahrazeno: c.dnes, poznamka: poznamka || "Nová fixace u stávající banky" }], zmeneno: c.ted }),
    ...(f.hypotekaId ? [upd("hypoteky", f.hypotekaId, { konecFixace: novyKonec }), audit(c, f.hypotekaId, "fixace", `Nová fixace do ${fmt(novyKonec)}`)] : [])];
}

/* ---------- katalog ---------- */
export function ulozitKatalog(c, kat, popis) {
  const verze = (c.kat.verze || 1) + 1, novy = { ...kat, verze, zmeneno: c.ted, zmenil: c.uid, popisZmeny: popis || "" };
  /* existující úkoly se NEMĚNÍ – nese si sablonaVerze; doplnění nabídne detail hypotéky */
  return [set("meta", "katalog", novy), set("katalogVerze", String(verze), { verze, kat: JSON.stringify(novy), kdy: c.ted, kdo: c.uid, popis: popis || "" })];
}
export function prenestUroven(c, klic, uroven) {
  const lenka = uidRole(c, "asistentka");
  return c.data.ukoly.filter(u => u.klic === klic && u.odpovedna === lenka && !["hotovo", "nerelevantni", "ke_schvaleni"].includes(u.stav))
    .map(u => upd("ukoly", u.id, { uroven, vyzadujeSchvaleni: vyzadujeSchvaleni(uroven), zmeneno: c.ted, zmenil: c.uid }));
}
