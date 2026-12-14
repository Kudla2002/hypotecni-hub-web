/* Dashboard (osobní Hanka / Lenka + týmový), ranní souhrn, Moje práce, Týmové úkoly, Notifikace */
import { h, ico, sheet, pole, vstup, vyber, seg, tag, prazdne, toast } from "../ui.js";
import { App } from "../app.js";
import * as A from "../akce.js";
import { souhrn } from "../logic/prehled.js";
import { FAZE, FAZE_NAZEV, STAV_UKOLU } from "../logic/katalog.js";
import { RIZIKO_NAZEV } from "../logic/terminy.js";
import { casova, ranni } from "../logic/notif.js";
import { fmt, fmtCas, pridejDny, zacatekTydne, DNY } from "../logic/datum.js";
import { seznamUkolu, radekUkolu, hromadnaLista } from "./ukoly.js";
import { radekHypoteky } from "./hypoteky.js";

const lsGet = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* nic */ } };

function hlavicka(titulek, popis, ...akce) { return h("div", { class: "page-head" }, h("div", {}, h("h1", {}, titulek), popis ? h("p", {}, popis) : null), h("div", { class: "row" }, akce)); }

const DLAZDICE_OSOBNI = ["moje", "poTerminu", "dnes", "tyden", "keSchvaleni", "cekaKlient"];
const DLAZDICE_TYM = ["aktivni", "kritickeCerpani", "ohrozeneKlient", "podpisy", "podminkyPo", "kUzavreni", "cekaBanka", "cekaHanka", "cekaLenka", "fixace12", "fixace24", "bezKroku", "neaktualizovane"];

function dlazdice(u, k) {
  const t = u[k], n = t.ids.length;
  return h("button", { class: "tile " + (n ? { cervena: "red", oranzova: "orange", zelena: "green" }[t.ton] || "" : "zero"), onclick: () => App.go("#/prehled/" + k) },
    h("span", { class: "k" }, t.nazev), h("span", { class: "v" }, n), t.popis ? h("span", { class: "h" }, t.popis) : null);
}

export function dashboard() {
  const pohled = lsGet("hub-dash", "osobni"), u = App.ukaz(), s = souhrn(App.data, App.kat, App.dnes, App.uid, App.admin, App.idx());
  const den = new Date().getHours() < 11 ? "Dobré ráno" : "Dobrý den";
  const wrap = h("div", { class: "stack", style: { gap: "24px" } });
  wrap.append(hlavicka(`${den}, ${App.jmeno(App.uid)}`, `${DNY[new Date().getDay()]} ${fmt(App.dnes, "dlouhy")}`,
    seg([["osobni", App.admin ? "Můj přehled" : "Můj přehled"], ["tym", "Týmový přehled"]], pohled, v => { lsSet("hub-dash", v); App.go("#/"); })));

  /* ranní souhrn: co mám dnes udělat, co hoří, na koho čekám, co zkontrolovat */
  const sloupec = (titulek, ton, polozky, prazdnyText) => h("div", { class: "card", style: { borderTop: `3px solid var(--${ton})` } },
    h("div", { class: "section-head" }, h("h2", {}, titulek), h("span", { class: "tag " + (polozky.length ? ton : "") }, polozky.length)),
    polozky.length ? h("div", { class: "stack", style: { gap: "6px" } }, polozky.slice(0, 6), polozky.length > 6 ? h("span", { class: "hint" }, `a dalších ${polozky.length - 6}`) : null) : h("p", { class: "hint" }, prazdnyText));
  const mini = u => h("a", { href: `#/hypoteka/${u.hypotekaId}?ukol=${u.id}`, class: "small", style: { textDecoration: "none", color: "var(--ink)", display: "block" } }, h("b", {}, u.nazev), h("div", { class: "xs muted" }, `${u.hypotekaId} · ${u.klientOznaceni}${u.termin ? " · " + fmt(u.termin) : ""}`));
  wrap.append(h("section", { "aria-label": "Ranní souhrn" }, h("div", { class: "section-head" }, h("h2", {}, "Ranní souhrn")),
    h("div", { class: "cols3" },
      sloupec("Dnes udělat", "accent", s.udelat.map(mini).concat(s.urgence.map(x => h("div", { class: "small" }, "Urgovat: ", mini(x)))), "Na dnešek nic po termínu."),
      sloupec("Hoří", "red", s.hori.map(x => h("a", { href: "#/hypoteka/" + x.hypotekaId, class: "small", style: { display: "block", color: "var(--red)" } }, h("b", {}, x.hypotekaId), " – ", x.text)), "Nic kritického."),
      sloupec("Na koho čekám", "orange", s.cekam.map(mini), "Na nikoho nečekáš."),
      sloupec(App.admin ? "Ke kontrole a schválení" : "Vráceno k dopracování", "green", s.kontrola.map(mini), App.admin ? "Nic ke schválení." : "Nic vráceného."))));

  wrap.append(h("section", {}, h("div", { class: "section-head" }, h("h2", {}, pohled === "tym" ? "Tým" : "Moje úkoly")),
    h("div", { class: "tiles" }, (pohled === "tym" ? DLAZDICE_TYM : DLAZDICE_OSOBNI.concat(App.admin ? ["kritickeCerpani", "ohrozeneKlient", "podpisy", "kUzavreni", "fixace12", "bezKroku"] : ["kritickeCerpani", "ohrozeneKlient", "podminkyPo"])).map(k => dlazdice(u, k)))));

  /* rozpracovanost podle fází */
  const akt = App.data.hypoteky.filter(x => x.stav === "aktivni"), max = Math.max(1, ...FAZE.map(([k]) => akt.filter(x => x.faze === k).length));
  const graf = h("div", { class: "bars", role: "list" }, FAZE.filter(([k]) => k !== "dokonceno").map(([k, n]) => { const c = akt.filter(x => x.faze === k).length;
    return h("div", { class: "b", role: "listitem", tabindex: "0", onclick: () => App.go("#/hypoteky?faze=" + k), onkeydown: e => e.key === "Enter" && App.go("#/hypoteky?faze=" + k), title: `${n}: ${c}` }, h("span", {}, n), h("i", { style: { width: (c / max * 100) + "%" } }), h("b", { class: "num" }, c)); }));
  const moje = App.data.ukoly.filter(x => x.odpovedna === App.uid && !["hotovo", "nerelevantni", "nezahajeno"].includes(x.stav) && App.hyp(x.hypotekaId)?.stav === "aktivni")
    .sort((a, b) => (a.termin || "9999") < (b.termin || "9999") ? -1 : 1).slice(0, 8);
  wrap.append(h("div", { class: "cols" },
    h("section", { class: "card flush" }, h("div", { class: "section-head", style: { padding: "14px 14px 0" } }, h("h2", {}, "Nejbližší úkoly"), h("a", { class: "btn btn--ghost btn--s", href: "#/moje" }, "Vše")), seznamUkolu(moje, { sHypotekou: true, prazdnyTitulek: "Vše hotovo", prazdnyText: "Žádné otevřené úkoly." })),
    h("section", { class: "card" }, h("div", { class: "section-head" }, h("h2", {}, "Rozpracovanost podle fáze")), graf)));
  return wrap;
}

/* filtrovaný seznam z dlaždice */
export function seznamUkazatele(r) {
  const u = App.ukaz(), t = u[r.arg];
  if (!t) return prazdne("Neznámý ukazatel");
  const wrap = h("div", { class: "stack" }, hlavicka(t.nazev, t.popis, h("a", { class: "btn", href: "#/" }, ico("chevL"), "Dashboard")));
  if (t.typ === "ukoly") {
    const set = new Set(t.ids), vybr = new Set();
    const list = App.data.ukoly.filter(x => set.has(x.id)).sort((a, b) => (a.termin || "9999") < (b.termin || "9999") ? -1 : 1);
    const box = h("div");
    const kresli = () => { box.innerHTML = ""; box.append(h("div", { class: "card flush" }, seznamUkolu(list, { sHypotekou: true, vyber: vybr, onvyber: kresli })), hromadnaLista(vybr, list, kresli) || ""); };
    kresli(); wrap.append(box);
  } else if (t.typ === "hypoteky") {
    const set = new Set(t.ids), list = App.data.hypoteky.filter(x => set.has(x.id));
    wrap.append(list.length ? h("div", { class: "card flush tbl-wrap" }, tabulkaHyp(list)) : prazdne("Nic tu není", "Žádná hypotéka neodpovídá."));
  } else {
    const set = new Set(t.ids), list = App.data.fixace.filter(x => set.has(x.id)).sort((a, b) => a.konecFixace < b.konecFixace ? -1 : 1);
    wrap.append(h("div", { class: "card flush" }, list.length ? h("table", { class: "tbl" }, h("tbody", {}, list.map(f => h("tr", { onclick: () => App.go("#/fixace?id=" + f.id) }, h("td", { class: "t" }, f.klientOznaceni), h("td", {}, App.banka(f.bankaId)), h("td", { class: "num" }, fmt(f.konecFixace)))))) : prazdne("Nic tu není")));
  }
  return wrap;
}
export function tabulkaHyp(list) {
  return h("table", { class: "tbl" }, h("thead", {}, h("tr", {}, ["ID", "Klient", "Banka", "Fáze", "Další krok", "Čerpání (smlouva / klient)", "Úkoly"].map((t, i) => h("th", { class: i === 2 || i === 4 ? "hide-m" : null }, t)))),
    h("tbody", {}, list.map(x => radekHypoteky(x))));
}

/* ---------- Moje práce ---------- */
export function mojePrace() {
  const dnes = App.dnes, konecT = pridejDny(zacatekTydne(dnes), 6), vybr = App._vybrMoje || (App._vybrMoje = new Set());
  const akt = new Set(App.data.hypoteky.filter(x => x.stav === "aktivni" || x.stav === "pozastaveno").map(x => x.id));
  const moje = App.data.ukoly.filter(u => u.odpovedna === App.uid && akt.has(u.hypotekaId) && !["hotovo", "nerelevantni"].includes(u.stav));
  const cek = new Set(["ceka_klient", "ceka_banka", "ceka_treti", "ceka_hanka", "ceka_lenka", "ke_schvaleni"]);
  const aktivni = moje.filter(u => !cek.has(u.stav) && u.stav !== "nezahajeno");
  const skup = [
    ["Po termínu", aktivni.filter(u => u.termin && u.termin < dnes), "red"], ["Dnes", aktivni.filter(u => u.termin === dnes), "orange"],
    ["Tento týden", aktivni.filter(u => u.termin > dnes && u.termin <= konecT), "accent"], ["Později", aktivni.filter(u => u.termin > konecT), ""],
    ["Bez termínu", aktivni.filter(u => !u.termin), ""], ["Čekám na jiné", moje.filter(u => cek.has(u.stav)), ""], ["Naplánováno (ještě nezačalo)", moje.filter(u => u.stav === "nezahajeno"), ""]
  ];
  const wrap = h("div", { class: "stack" }, hlavicka("Moje práce", `${aktivni.length} k řešení · ${moje.length - aktivni.length} čeká nebo je naplánováno`));
  const box = h("div", { class: "stack" });
  const kresli = () => {
    box.innerHTML = "";
    for (const [t, l, ton] of skup) if (l.length) {
      const so = l.sort((a, b) => (a.termin || "9") < (b.termin || "9") ? -1 : 1);
      const el = h("details", { class: "box", open: t !== "Naplánováno (ještě nezačalo)" }, h("summary", {}, t, h("span", { class: "tag " + ton }, l.length)), h("div", { class: "tasks", style: { borderTop: "1px solid var(--line)" } }, so.map(u => radekUkolu(u, { sHypotekou: true, vyber: vybr, onvyber: kresli }))));
      box.append(el);
    }
    if (!moje.length) box.append(prazdne("Nemáš žádné otevřené úkoly", "Až ti někdo něco předá, objeví se to tady."));
    const b = hromadnaLista(vybr, moje, kresli); if (b) box.append(b);
  };
  kresli(); wrap.append(box); return wrap;
}

/* ---------- Týmové úkoly ---------- */
export function tymoveUkoly(r) {
  const p = r.parametry, vybr = App._vybrTym || (App._vybrTym = new Set());
  const akt = new Set(App.data.hypoteky.filter(x => x.stav === "aktivni").map(x => x.id));
  let list = App.data.ukoly.filter(u => akt.has(u.hypotekaId) && !["hotovo", "nerelevantni"].includes(u.stav));
  if (p.kdo) list = list.filter(u => u.odpovedna === p.kdo);
  if (p.stav) list = list.filter(u => u.stav === p.stav);
  if (p.q) { const q = p.q.toLowerCase(); list = list.filter(u => (u.nazev + u.klientOznaceni + u.hypotekaId).toLowerCase().includes(q)); }
  list.sort((a, b) => (a.termin || "9999") < (b.termin || "9999") ? -1 : 1);
  const nastav = (k, v) => { const q = new URLSearchParams(p); v ? q.set(k, v) : q.delete(k); App.go("#/tym?" + q); };
  const hledat = vstup({ type: "search", placeholder: "Filtrovat…", value: p.q || "", style: { maxWidth: "240px" }, onchange: e => nastav("q", e.target.value) });
  const box = h("div");
  const kresli = () => { box.innerHTML = ""; box.append(h("div", { class: "card flush" }, seznamUkolu(list, { sHypotekou: true, vyber: vybr, onvyber: kresli, prazdnyTitulek: "Žádné úkoly neodpovídají filtru" })), hromadnaLista(vybr, list, kresli) || ""); };
  kresli();
  return h("div", { class: "stack" }, hlavicka("Týmové úkoly", `${list.length} otevřených úkolů`),
    h("div", { class: "row" }, seg([["", "Všichni"], ...App.clenove.map(c => [c.uid, c.jmeno])], p.kdo || "", v => nastav("kdo", v)),
      vyber([["", "Všechny stavy"], ...STAV_UKOLU.filter(([k]) => !["hotovo", "nerelevantni"].includes(k))], p.stav || "", { style: { width: "auto" }, onchange: e => nastav("stav", e.target.value) }), hledat),
    box);
}

/* ---------- Notifikace ---------- */
export function notifikace(r) {
  const jen = r.parametry.vse ? null : "neprectene";
  const all = App.data.notifikace.slice().sort((a, b) => (a.vytvoreno || "") < (b.vytvoreno || "") ? 1 : -1);
  const list = jen ? all.filter(n => !n.precteno) : all;
  const prec = n => App.exec([{ op: "update", kol: "notifikace", id: n.id, data: { precteno: true } }]);
  const kontrola = async () => {
    /* ruční spuštění kontrol (jinak běží plánovaná úloha na serveru); zapíše jen vlastní chybějící upozornění */
    const ex = new Set(App.data.notifikace.map(n => n.id)), c = App.ctx();
    const nove = [...casova(App.data, App.kat, App.dnes, App.clenove), ...ranni(App.data, App.kat, App.dnes, App.clenove)].filter(n => n.prijemce === App.uid && !ex.has(n.id));
    if (!nove.length) return toast("Žádná nová upozornění.");
    await App.exec(nove.map(n => ({ op: "set", kol: "notifikace", id: n.id, data: { ...n, vytvoril: c.uid, vytvoreno: c.ted } })), `Nových upozornění: ${nove.length}`);
  };
  return h("div", { class: "stack" }, hlavicka("Notifikace", `${all.filter(n => !n.precteno).length} nepřečtených`,
    seg([["neprectene", "Nepřečtené"], ["vse", "Všechny"]], jen ? "neprectene" : "vse", v => App.go(v === "vse" ? "#/notifikace?vse=1" : "#/notifikace")),
    h("button", { class: "btn", onclick: kontrola, title: "Plánovaná úloha běží automaticky; tímto ji spustíš hned pro sebe" }, ico("clock"), "Zkontrolovat termíny teď"),
    list.some(n => !n.precteno) ? h("button", { class: "btn", onclick: () => App.exec(list.filter(n => !n.precteno).map(n => ({ op: "update", kol: "notifikace", id: n.id, data: { precteno: true } })), "Vše přečteno") }, ico("check"), "Označit vše jako přečtené") : null),
    h("div", { class: "card flush" }, list.length ? h("div", { class: "tasks" }, list.map(n => h("div", { class: "task" + (n.precteno ? " done" : "") },
      h("span", { class: "dot " + (n.precteno ? "" : /cerpani|vraceno/.test(n.typ) ? "red" : /schvaleni|urgence|bez_kroku|podminka/.test(n.typ) ? "orange" : "accent") }),
      h("div", { style: { minWidth: 0 } }, h("a", { class: "nm", href: n.odkaz || "#/", style: { textDecoration: "none", color: "inherit" }, onclick: () => !n.precteno && prec(n) }, n.titulek),
        h("div", { class: "meta" }, n.text, h("span", { class: "muted" }, " · " + (n.vytvoreno ? fmtCas(n.vytvoreno) : fmt(n.den))))),
      n.precteno ? h("span") : h("button", { class: "btn btn--s", onclick: () => prec(n) }, "Přečteno")))) : prazdne(jen ? "Žádné nepřečtené" : "Zatím žádné notifikace")));
}

/* ---------- rychlý nový úkol ---------- */
export function novyUkolSheet(hypotekaId) {
  const akt = App.data.hypoteky.filter(x => x.stav === "aktivni").sort((a, b) => a.id < b.id ? 1 : -1);
  if (!akt.length) return toast("Nejdřív založ hypotéku.");
  const hyp = vyber(akt.map(x => [x.id, `${x.id} · ${x.klientOznaceni}`]), hypotekaId || App.route.arg || akt[0].id);
  const nazev = vstup({ required: true, placeholder: "Např. Zavolat klientovi kvůli výpisům" }), komu = vyber(App.clenove.map(c => [c.uid, c.jmeno]), App.uid);
  const termin = vstup({ type: "date" }), typ = vyber([["ukol", "Úkol"], ["dokument", "Dokument"]], "ukol"), pri = vyber([["normalni", "Normální"], ["vysoka", "Vysoká"], ["kriticka", "Kritická"], ["nizka", "Nízká"]], "normalni"), popis = h("textarea", { class: "field" });
  return sheet("Nový úkol", [pole("Hypotéka", hyp), pole("Název", nazev), h("div", { class: "grid3" }, pole("Odpovědná", komu), pole("Termín", termin), pole("Typ", typ)), pole("Priorita", pri), pole("Popis", popis)],
    { ulozit: () => App.exec(A.novyUkol(App.ctx(), hyp.value, { nazev: nazev.value.trim(), odpovedna: komu.value, termin: termin.value || null, typ: typ.value, priorita: pri.value, popis: popis.value, povinne: false }), "Úkol vytvořen"), ulozitText: "Vytvořit úkol" });
}
export { RIZIKO_NAZEV, FAZE_NAZEV };
