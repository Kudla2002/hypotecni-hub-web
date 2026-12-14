/* Hypotéky: seznam (tabulka/kanban), detail, průvodce založením, čerpání, archiv */
import { h, ico, sheet, pole, vstup, vyber, seg, tag, prazdne, toast, potvrdit, chyba } from "../ui.js";
import { App, render } from "../app.js";
import * as A from "../akce.js";
import { FAZE, FAZE_NAZEV, FAZE_PORADI, STAV_HYPOTEKY, STAV_CERPANI, STAV_PODMINKY, UZAVRENE_STAVY, STAV_PECE } from "../logic/katalog.js";
import { sestav, doplnek, postup } from "../logic/checklist.js";
import { odvozene, riziko, RIZIKO_NAZEV, UROVEN_RIZIKA, rizikoCerpani } from "../logic/terminy.js";
import { blokace } from "../logic/uzavreni.js";
import { fmt, fmtCas, fmtKc, relativne, rozdilDni } from "../logic/datum.js";
import { seznamUkolu, radekUkolu, detailUkolu, hromadnaLista, avatar } from "./ukoly.js";
import { novyUkolSheet } from "./prehled.js";

const RTON = { zadne: "", ok: "green", splneno: "green", upozorneni: "accent", pozor: "orange", kriticke: "red", propadle: "red" };
export const rizikoTag = (ur, pre = "") => ur && ur !== "zadne" ? tag(pre + RIZIKO_NAZEV[ur], RTON[ur]) : null;
const lsJ = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
const lsS = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* nic */ } };

function hlavicka(titulek, popis, ...akce) { return h("div", { class: "page-head" }, h("div", {}, h("h1", {}, titulek), popis ? h("p", {}, popis) : null), h("div", { class: "row" }, akce)); }

export function radekHypoteky(x) {
  const i = App.idx().get(x.id) || {}, r = i.riziko || {};
  return h("tr", { onclick: () => App.go("#/hypoteka/" + x.id), tabindex: "0", onkeydown: e => e.key === "Enter" && App.go("#/hypoteka/" + x.id) },
    h("td", { class: "id" }, x.id), h("td", {}, h("div", { class: "t" }, x.klientOznaceni), h("div", { class: "s" }, (x.ucely || []).map(u => App.ucel(u)).join(" + "), x.mangoId ? " · Mango " + x.mangoId : "")),
    h("td", { class: "hide-m" }, App.banka(x.bankaId)),
    h("td", {}, x.stav === "aktivni" ? tag(FAZE_NAZEV[x.faze], "accent") : tag(STAV_HYPOTEKY[x.stav], x.stav === "dokonceno" ? "green" : "")),
    h("td", { class: "hide-m" }, i.dalsi ? h("div", {}, h("div", { class: "small" }, i.dalsi.nazev), h("div", { class: "s" }, App.jmeno(i.dalsi.odpovedna), i.dalsi.termin ? " · " + fmt(i.dalsi.termin) : "")) : x.stav === "aktivni" ? tag("bez dalšího kroku", "orange") : "—"),
    h("td", {}, h("div", { class: "row", style: { gap: "4px" } }, rizikoTag(r.smluvniUroven, "S: "), rizikoTag(r.klientUroven, "K: "), r.konflikt ? tag("konflikt termínů", "red") : null, !r.smluvni && !r.klient ? h("span", { class: "s" }, "—") : null)),
    h("td", { class: "num" }, (i.otevrene || []).length));
}

/* ---------- seznam ---------- */
export function seznam(r) {
  const p = r.parametry, zobrazeni = p.v || lsJ("hub-hyp-v", "tabulka");
  const nastav = (k, v) => { const q = new URLSearchParams(p); v ? q.set(k, v) : q.delete(k); App.go("#/hypoteky?" + q); };
  let list = App.data.hypoteky.filter(x => p.stav ? x.stav === p.stav : x.stav === "aktivni" || x.stav === "pozastaveno");
  if (p.faze) list = list.filter(x => x.faze === p.faze);
  if (p.banka) list = list.filter(x => x.bankaId === p.banka);
  if (p.ucel) list = list.filter(x => (x.ucely || []).includes(p.ucel));
  if (p.riziko) list = list.filter(x => { const i = App.idx().get(x.id); return UROVEN_RIZIKA[i.riziko.smluvniUroven] >= 3 || UROVEN_RIZIKA[i.riziko.klientUroven] >= 3; });
  if (p.q) { const q = p.q.toLowerCase(); list = list.filter(x => [x.id, x.klientOznaceni, x.mangoId, App.banka(x.bankaId)].join(" ").toLowerCase().includes(q)); }
  const RAZ = { id: x => x.id, klient: x => x.klientOznaceni, faze: x => FAZE_PORADI[x.faze], cerpani: x => x.idealniCerpani || x.smluvniCerpani || "9999", aktualizovano: x => x.aktualizovano || "" };
  const raz = p.raz || "id", sm = p.sm === "asc" ? 1 : -1;
  list.sort((a, b) => { const va = RAZ[raz](a), vb = RAZ[raz](b); return (va < vb ? -1 : va > vb ? 1 : 0) * (raz === "id" || raz === "aktualizovano" ? sm : -sm); });
  const pohledy = lsJ("hub-pohledy-" + App.uid, []);
  const ulozPohled = async () => {
    const n = vstup({ required: true, placeholder: "Např. Výstavby u KB" });
    await sheet("Uložit pohled", [pole("Název pohledu", n)], { ulozit: () => { pohledy.push({ nazev: n.value.trim(), hash: location.hash }); lsS("hub-pohledy-" + App.uid, pohledy); render(); } });
  };
  const filtry = h("div", { class: "row" },
    vstup({ type: "search", placeholder: "Hledat v seznamu…", value: p.q || "", style: { maxWidth: "220px" }, onchange: e => nastav("q", e.target.value), "aria-label": "Hledat" }),
    vyber([["", "Všechny fáze"], ...FAZE], p.faze || "", { style: { width: "auto" }, onchange: e => nastav("faze", e.target.value), "aria-label": "Fáze" }),
    vyber([["", "Všechny banky"], ...App.kat.banky.map(b => [b.id, b.nazev])], p.banka || "", { style: { width: "auto" }, onchange: e => nastav("banka", e.target.value), "aria-label": "Banka" }),
    vyber([["", "Všechny účely"], ...App.kat.ucely.map(u => [u.klic, u.nazev])], p.ucel || "", { style: { width: "auto" }, onchange: e => nastav("ucel", e.target.value), "aria-label": "Účel" }),
    vyber([["", "Aktivní a pozastavené"], ["aktivni", "Jen aktivní"], ["pozastaveno", "Pozastavené"], ["zruseno", "Zrušené"], ["dokonceno", "Dokončené"]], p.stav || "", { style: { width: "auto" }, onchange: e => nastav("stav", e.target.value), "aria-label": "Stav" }),
    h("button", { class: "chip", "aria-pressed": String(!!p.riziko), onclick: () => nastav("riziko", p.riziko ? "" : "1") }, ico("alert"), "Ohrožené termíny"),
    vyber([["id", "Řadit: ID"], ["klient", "Klient"], ["faze", "Fáze"], ["cerpani", "Termín čerpání"], ["aktualizovano", "Poslední změna"]], raz, { style: { width: "auto" }, onchange: e => nastav("raz", e.target.value), "aria-label": "Řazení" }),
    h("button", { class: "icon-btn", title: "Směr řazení", "aria-label": "Směr řazení", onclick: () => nastav("sm", p.sm === "asc" ? "desc" : "asc") }, p.sm === "asc" ? "↑" : "↓"));
  const pohl = h("div", { class: "row" }, pohledy.map((v, i) => h("span", { class: "chip" }, h("a", { href: v.hash, style: { color: "inherit", textDecoration: "none" } }, v.nazev),
    h("button", { "aria-label": "Smazat pohled", onclick: () => { pohledy.splice(i, 1); lsS("hub-pohledy-" + App.uid, pohledy); render(); } }, "×"))),
    h("button", { class: "btn btn--ghost btn--s", onclick: ulozPohled }, ico("plus"), "Uložit aktuální pohled"));
  const telo = !list.length ? h("div", { class: "card" }, prazdne("Žádné hypotéky", "Uprav filtr, nebo založ novou hypotéku.", App.admin ? h("a", { class: "btn btn--primary", href: "#/nova" }, ico("plus"), "Nová hypotéka") : null))
    : zobrazeni === "kanban" ? kanban(list) : h("div", { class: "card flush tbl-wrap" }, h("table", { class: "tbl" },
      h("thead", {}, h("tr", {}, [["ID", "id"], ["Klient", "klient"], ["Banka"], ["Fáze", "faze"], ["Další krok"], ["Termíny čerpání", "cerpani"], ["Úkoly"]].map(([t, k], i) =>
        h("th", { class: i === 2 || i === 4 ? "hide-m" : null, "aria-sort": k && raz === k ? (p.sm === "asc" ? "ascending" : "descending") : null }, k ? h("button", { onclick: () => { const q = new URLSearchParams(p); q.set("raz", k); q.set("sm", raz === k && p.sm !== "asc" ? "asc" : "desc"); App.go("#/hypoteky?" + q); } }, t) : t)))),
      h("tbody", {}, list.map(radekHypoteky))));
  return h("div", { class: "stack" }, hlavicka("Hypotéky", `${list.length} obchodů`,
    seg([["tabulka", "Tabulka"], ["kanban", "Kanban"]], zobrazeni, v => { lsS("hub-hyp-v", v); nastav("v", v); }),
    App.admin ? h("a", { class: "btn btn--primary", href: "#/nova" }, ico("plus"), "Nová hypotéka") : null), filtry, pohl, telo);
}

function kanban(list) {
  return h("div", { class: "kanban", role: "list" }, FAZE.filter(([k]) => k !== "dokonceno").map(([k, n]) => {
    const items = list.filter(x => x.faze === k);
    const col = h("div", { class: "kcol", role: "listitem", "aria-label": n,
      ondragover: e => { if (App.admin) { e.preventDefault(); col.classList.add("over"); } }, ondragleave: () => col.classList.remove("over"),
      ondrop: e => { col.classList.remove("over"); const id = e.dataTransfer.getData("text/plain"), x = App.hyp(id); if (x && x.faze !== k) App.exec(A.zmenitFazi(App.ctx(), x, k), `${id}: ${n}`); } },
      h("h3", {}, n, h("span", {}, items.length)),
      items.map(x => { const i = App.idx().get(x.id);
        return h("div", { class: "kcard", draggable: App.admin ? "true" : null, tabindex: "0", role: "button", ondragstart: e => e.dataTransfer.setData("text/plain", x.id), onclick: () => App.go("#/hypoteka/" + x.id), onkeydown: e => e.key === "Enter" && App.go("#/hypoteka/" + x.id) },
          h("div", { class: "row between" }, h("b", { class: "num small", style: { color: "var(--accent-text)" } }, x.id), x.stav === "pozastaveno" ? tag("pozastaveno") : null),
          h("div", { class: "t" }, x.klientOznaceni), h("div", { class: "xs muted" }, App.banka(x.bankaId) + " · " + (x.ucely || []).map(u => App.ucel(u)).join(" + ")),
          h("div", { class: "row", style: { gap: "4px" } }, rizikoTag(i.riziko.smluvniUroven, "S: "), rizikoTag(i.riziko.klientUroven, "K: "), h("span", { class: "xs muted" }, `${i.otevrene.length} otevřených`))); }));
    return col;
  }));
}

/* ---------- archiv ---------- */
export function archiv(r) {
  const q = (r.parametry.q || "").toLowerCase();
  const list = App.data.hypoteky.filter(x => x.stav === "dokonceno" || x.stav === "zruseno").filter(x => !q || [x.id, x.klientOznaceni, x.mangoId].join(" ").toLowerCase().includes(q)).sort((a, b) => (a.uzavreno || a.aktualizovano) < (b.uzavreno || b.aktualizovano) ? 1 : -1);
  return h("div", { class: "stack" }, hlavicka("Archiv", "Dokončené a zrušené obchody. Fixace dokončených hypoték se dál hlídají v modulu Fixace."),
    vstup({ type: "search", placeholder: "Hledat v archivu…", value: r.parametry.q || "", style: { maxWidth: "320px" }, onchange: e => App.go("#/archiv?q=" + encodeURIComponent(e.target.value)) }),
    list.length ? h("div", { class: "card flush tbl-wrap" }, h("table", { class: "tbl" }, h("thead", {}, h("tr", {}, ["ID", "Klient", "Banka", "Stav", "Uzavřeno", "Konec fixace"].map(t => h("th", {}, t)))),
      h("tbody", {}, list.map(x => h("tr", { onclick: () => App.go("#/hypoteka/" + x.id) }, h("td", { class: "id" }, x.id), h("td", { class: "t" }, x.klientOznaceni), h("td", {}, App.banka(x.bankaId)),
        h("td", {}, tag(STAV_HYPOTEKY[x.stav], x.stav === "dokonceno" ? "green" : "")), h("td", { class: "num" }, fmt(x.uzavreno)), h("td", { class: "num" }, fmt(x.konecFixace))))))) : h("div", { class: "card" }, prazdne("Archiv je prázdný")));
}

/* ---------- čerpání (přehled) ---------- */
export function cerpaniPrehled(r) {
  const akt = App.data.hypoteky.filter(x => x.stav === "aktivni" && (x.idealniCerpani || x.smluvniCerpani || FAZE_PORADI[x.faze] >= FAZE_PORADI.schvaleno));
  const rows = akt.map(x => ({ x, i: App.idx().get(x.id) })).sort((a, b) => Math.max(UROVEN_RIZIKA[b.i.riziko.smluvniUroven], UROVEN_RIZIKA[b.i.riziko.klientUroven]) - Math.max(UROVEN_RIZIKA[a.i.riziko.smluvniUroven], UROVEN_RIZIKA[a.i.riziko.klientUroven]) || ((a.i.riziko.planovaciCil || "9") < (b.i.riziko.planovaciCil || "9") ? -1 : 1));
  return h("div", { class: "stack" }, hlavicka("Čerpání", "Dvě nezávislé sady hlídání: cíl klienta (K) a smluvní termín (S). Interní rezervy jsou Hančina pravidla, ne lhůty bank."),
    rows.length ? h("div", { class: "card flush tbl-wrap" }, h("table", { class: "tbl" },
      h("thead", {}, h("tr", {}, ["ID", "Klient", "Ideální termín klienta", "Smluvní termín", "Interní bezpečný / krajní", "Čerpání", "Stav"].map(t => h("th", {}, t)))),
      h("tbody", {}, rows.map(({ x, i }) => { const rz = i.riziko;
        return h("tr", { onclick: () => App.go("#/hypoteka/" + x.id + "?tab=cerpani") }, h("td", { class: "id" }, x.id), h("td", { class: "t" }, x.klientOznaceni, h("div", { class: "s" }, x.typCerpani === "postupne" ? "Postupné čerpání" : "Jednorázové")),
          h("td", { class: "num" }, fmt(x.idealniCerpani), h("div", {}, rizikoTag(rz.klientUroven))), h("td", { class: "num" }, fmt(x.smluvniCerpani), h("div", {}, rizikoTag(rz.smluvniUroven))),
          h("td", { class: "num small" }, rz.smluvni ? `${fmt(rz.smluvni.bezpecny)} / ${fmt(rz.smluvni.krajni)}` : "—"),
          h("td", {}, i.cerpani.map(c => tag(`${c.poradi}. ${STAV_CERPANI[c.stav]}`, c.stav === "vycerpano" ? "green" : RTON[rizikoCerpani(c, App.kat, x.bankaId, App.dnes)] || ""))),
          h("td", {}, rz.konflikt ? tag("Klient chce po smluvním termínu", "red") : tag(FAZE_NAZEV[x.faze]))); })))) : h("div", { class: "card" }, prazdne("Žádná hypotéka zatím nemá termíny čerpání")));
}

/* ======================= DETAIL ======================= */
const TABY = [["ukoly", "Úkoly"], ["prijmy", "Příjmy a podklady"], ["oceneni", "Ocenění"], ["cerpani", "Čerpání"], ["podminky", "Podmínky"], ["komentare", "Komentáře"], ["historie", "Historie"], ["fixace", "Fixace"], ["uzavreni", "Uzavření"]];

export function detail(r) {
  const x = App.hyp(r.arg);
  if (!x) return h("div", { class: "card" }, prazdne("Hypotéka nenalezena", r.arg, h("a", { class: "btn", href: "#/hypoteky" }, "Zpět na seznam")));
  const tab = r.parametry.tab || "ukoly";
  const i = App.idx().get(x.id), rz = i.riziko, pr = postup(i.ukoly), a = App.admin, arch = x.stav === "dokonceno" || x.stav === "zruseno";
  if (r.parametry.ukol && !App._otevrenUkol) { App._otevrenUkol = r.parametry.ukol; setTimeout(() => { detailUkolu(r.parametry.ukol).finally(() => { App._otevrenUkol = null; history.replaceState(null, "", "#/hypoteka/" + x.id + (tab !== "ukoly" ? "?tab=" + tab : "")); }); }, 0); }
  const fazeSel = vyber(FAZE.filter(([k]) => k !== "dokonceno"), x.faze, { style: { width: "auto" }, "aria-label": "Fáze hypotéky", disabled: !a || x.stav !== "aktivni", onchange: e => App.exec(A.zmenitFazi(App.ctx(), x, e.target.value), "Fáze: " + FAZE_NAZEV[e.target.value]) });
  const head = h("div", { class: "dhead" },
    h("div", { class: "row" }, h("a", { href: arch ? "#/archiv" : "#/hypoteky", class: "btn btn--ghost btn--s" }, ico("chevL"), arch ? "Archiv" : "Hypotéky")),
    h("h1", {}, h("span", { class: "num", style: { color: "var(--accent-text)" } }, x.id), x.klientOznaceni, x.stav !== "aktivni" ? tag(STAV_HYPOTEKY[x.stav], x.stav === "dokonceno" ? "green" : "orange") : null),
    h("div", { class: "row" }, tag(App.banka(x.bankaId), "accent"), (x.ucely || []).map(u => tag(App.ucel(u))), x.mangoId ? tag("Mango " + x.mangoId) : null, tag(x.typCerpani === "postupne" ? "Postupné čerpání" : "Jednorázové čerpání"), avatar(x.odpovedna),
      h("span", { style: { flex: 1 } }), arch ? null : fazeSel,
      a && !arch ? h("button", { class: "btn", onclick: () => upravitSheet(x) }, ico("edit"), "Upravit") : null,
      !arch ? h("button", { class: "btn", onclick: () => novyUkolSheet(x.id) }, ico("plus"), "Úkol") : null,
      a ? h("button", { class: "icon-btn", "aria-label": "Stav hypotéky", title: "Pozastavit / zrušit / obnovit", onclick: () => stavSheet(x) }, ico("more")) : null),
    h("div", { class: "phasebar", "aria-label": "Průběh hypotéky" }, FAZE.map(([k, n]) => h("span", { class: FAZE_PORADI[k] < FAZE_PORADI[x.faze] ? "done" : k === x.faze ? "cur" : "" }, n))));
  const klicove = h("div", { class: "card" }, h("div", { class: "kv" }, [
    ["První kontakt", fmt(x.datumKontaktu)], ["Schůzka", fmt(x.datumSchuzky)], ["Podání žádosti", fmt(x.datumZadosti)], ["Ocenění objednáno", fmt(x.oceneniObjednano)], ["Ocenění dokončeno", fmt(x.oceneniDokonceno)],
    ["Předáno ke schválení", fmt(x.predanoKeSchvaleni)], ["Schváleno", fmt(x.datumSchvaleni)], ["Plánovaný podpis", fmt(x.podpisPlan)], ["Skutečný podpis", fmt(x.podpisSkutecny)],
    ["Úplné vyčerpání", fmt(x.vycerpanoDne)], ["Podmínky po čerpání splněny", fmt(x.podminkyPoSplneny)], ["Konec fixace", fmt(x.konecFixace)],
    App.kat.pravidla?.evidovatCastky ? ["Částka", fmtKc(x.castka)] : null, ["Poslední aktualizace", fmtCas(x.aktualizovano)]].filter(Boolean).map(([k, v]) => h("div", {}, h("span", { class: "k" }, k), h("span", { class: "v" }, v)))));
  const rCard = (nazev, ur, radky) => h("div", { class: "card " + (RTON[ur] || "") }, h("div", { class: "row between" }, h("b", {}, nazev), rizikoTag(ur)), h("div", { class: "kv", style: { marginTop: "8px" } }, radky.map(([k, v]) => h("div", {}, h("span", { class: "k" }, k), h("span", { class: "v" }, v)))));
  const rizika = h("div", { class: "risk" },
    rCard("Cíl klienta", rz.klientUroven, rz.klient ? [["Ideální termín", fmt(rz.klient.cil) + " (" + relativne(rz.klient.cil, App.dnes) + ")"], ["Začít hlídat", fmt(rz.klient.upozorneni)], ["Bezpečný termín", fmt(rz.klient.bezpecny)], ["Krajní termín", fmt(rz.klient.krajni)]] : [["Ideální termín", "nezadán"]]),
    rCard("Smluvní termín čerpání", rz.smluvniUroven, rz.smluvni ? [["Nejzazší termín", fmt(rz.smluvni.konec) + " (" + relativne(rz.smluvni.konec, App.dnes) + ")"], ["Upozornění", fmt(rz.smluvni.upozorneni)], ["Interní bezpečný", fmt(rz.smluvni.bezpecny) + (x.rucne?.interniBezpecny ? " ✎" : "")], ["Interní krajní", fmt(rz.smluvni.krajni) + (x.rucne?.interniKrajni ? " ✎" : "")]] : [["Smluvní termín", "zatím neznámý"]]));
  const dalsi = h("div", { class: "card" }, h("div", { class: "section-head" }, h("h2", {}, "Nejbližší další krok")),
    i.dalsi ? radekUkolu(i.dalsi, { kompakt: true }) : h("p", { class: "hint", style: { color: arch ? "" : "var(--orange)" } }, arch ? "Obchod je uzavřený." : "Žádný naplánovaný krok – přidej úkol."),
    h("div", { style: { marginTop: "12px" } }, h("div", { class: "row between small" }, h("span", {}, `Postup: ${pr.hotovo} z ${pr.celkem} relevantních úkolů`), h("b", {}, pr.procent + " %")),
      h("div", { class: "progress", role: "progressbar", "aria-valuenow": pr.procent, "aria-valuemin": 0, "aria-valuemax": 100 }, h("i", { style: { width: pr.procent + "%" } })),
      h("p", { class: "hint", style: { marginTop: "6px" } }, "Procento je orientační – o uzavření rozhoduje kontrola povinných podmínek (záložka Uzavření).")),
    x.rizika ? h("p", { class: "small", style: { color: "var(--red)", marginTop: "10px" } }, h("b", {}, "Rizika: "), x.rizika) : null,
    x.poznamky ? h("p", { class: "small", style: { marginTop: "6px" } }, h("b", {}, "Poznámky: "), x.poznamky) : null);
  const tabs = h("div", { class: "tabs", role: "tablist" }, TABY.filter(([k]) => a || k !== "prijmy").map(([k, n]) => h("button", { role: "tab", "aria-selected": String(k === tab), onclick: () => App.go(`#/hypoteka/${x.id}?tab=${k}`) }, n,
    k === "ukoly" ? ` (${i.otevrene.length})` : k === "uzavreni" && i.blokace && !i.blokace.length ? " ✓" : "")));
  const panel = h("div", { role: "tabpanel" });
  const T = { ukoly: tabUkoly, prijmy: tabPrijmy, oceneni: tabOceneni, cerpani: tabCerpani, podminky: tabPodminky, komentare: tabKomentare, historie: tabHistorie, fixace: tabFixace, uzavreni: tabUzavreni };
  const v = (T[tab] || tabUkoly)(x, i); panel.append(v);
  return h("div", { class: "stack", style: { gap: "18px" } }, head, rz.konflikt ? h("div", { class: "card", style: { borderColor: "var(--red)", color: "var(--red)" } }, ico("alert"), " Konflikt: klient chce čerpat ", h("b", {}, fmt(x.idealniCerpani)), ", ale smluvní termín je ", h("b", {}, fmt(x.smluvniCerpani)), ". Domluv s klientem nebo bankou.") : null,
    h("div", { class: "cols" }, h("div", { class: "stack" }, rizika, klicove), dalsi), tabs, panel);
}

function tabUkoly(x, i) {
  const vybr = App._vybrDet || (App._vybrDet = new Set());
  const box = h("div", { class: "stack" });
  const kresli = () => {
    box.innerHTML = "";
    const all = i.ukoly, ot = all.filter(u => !UZAVRENE_STAVY.has(u.stav)), hot = all.filter(u => UZAVRENE_STAVY.has(u.stav));
    const skup = FAZE.map(([k, n]) => [n, ot.filter(u => u.faze === k)]).filter(([, l]) => l.length);
    box.append(h("div", { class: "card flush" }, ot.length ? skup.map(([n, l]) => h("div", { class: "phase-group" }, h("div", { class: "ph" }, n, ` (${l.length})`), l.sort((a, b) => (a.termin || "9") < (b.termin || "9") ? -1 : 1).map(u => radekUkolu(u, { vyber: vybr, onvyber: kresli })))) : prazdne("Žádné otevřené úkoly")));
    box.append(h("details", { class: "box" }, h("summary", {}, `Dokončené a nerelevantní (${hot.length})`), h("div", { class: "tasks" }, hot.map(u => radekUkolu(u)))));
    if (App.store.role !== "admin" && App.store.rezim === "ostry") box.append(h("p", { class: "hint" }, "Úkoly k citlivým příjmům vidí jen Hanka."));
    const b = hromadnaLista(vybr, all, kresli); if (b) box.append(b);
  };
  kresli(); return box;
}

function tabPrijmy(x) {
  const box = h("div", { class: "stack" }, h("div", { class: "loading" }, "Načítám…"));
  App.store.nactiInterni(x.id).then(int => {
    box.innerHTML = "";
    const prijmy = new Set(int?.prijmy || []);
    const ucely = new Set(x.ucely || []);
    const chP = App.kat.prijmy.map(p => h("label", {}, h("input", { type: "checkbox", value: p.klic, checked: prijmy.has(p.klic) }), p.nazev, p.citlive ? tag("citlivé", "orange") : null));
    const chU = App.kat.ucely.map(u => h("label", {}, h("input", { type: "checkbox", value: u.klic, checked: ucely.has(u.klic) }), u.nazev));
    const podklady = App.idx().get(x.id).ukoly.filter(u => u.zdroj && u.zdroj.startsWith("Příjem:"));
    box.append(h("div", { class: "card stack" }, h("div", { class: "section-head" }, h("h2", {}, "Typy příjmů (vidí jen Hanka)")), h("div", { class: "checks" }, chP),
      h("div", { class: "section-head" }, h("h2", {}, "Účely hypotéky")), h("div", { class: "checks" }, chU),
      h("div", { class: "row" }, h("button", { class: "btn btn--primary", onclick: async () => {
        const np = chP.map(l => l.querySelector("input")).filter(c => c.checked).map(c => c.value), nu = chU.map(l => l.querySelector("input")).filter(c => c.checked).map(c => c.value);
        if (!nu.length) return toast("Vyber aspoň jeden účel.");
        await doplnitSheet(x, np, nu, x.oceneni);
      } }, "Uložit a doplnit chybějící úkoly"), h("span", { class: "hint" }, "Existující úkoly se nezmění, doplní se jen nové – bez duplicit a bez ztráty historie."))),
      h("div", { class: "card flush" }, h("div", { class: "section-head", style: { padding: "14px 14px 0" } }, h("h2", {}, "Podklady k příjmům")), seznamUkolu(podklady, { prazdnyTitulek: "Žádné podklady k příjmům" })));
  }).catch(chyba);
  return box;
}

async function doplnitSheet(x, prijmy, ucely, oceneni, typNemovitosti = x.typNemovitosti) {
  const nav = doplnek(App.idx().get(x.id).ukoly, sestav({ ...x, ucely, prijmy, oceneni, typNemovitosti }, App.kat, { dnes: App.dnes }));
  const chk = nav.map(n => h("label", { class: "lbl inline" }, h("input", { type: "checkbox", checked: true }), n.nazev, tag(n.zdroj), n.role === "asistentka" ? tag("Lenka", "green") : tag("Hanka", "accent")));
  return sheet("Doplnit úkoly", [nav.length ? h("p", { class: "hint" }, `Nové parametry přidají ${nav.length} úkolů. Odškrtni, co nechceš.`) : h("p", { class: "hint" }, "Žádné nové úkoly – uloží se jen změna parametrů."), h("div", { class: "stack", style: { gap: "6px" } }, chk)],
    { ulozit: async () => {
      const vybrane = nav.filter((n, k) => chk[k].querySelector("input").checked), c = App.ctx();
      const ops = [{ op: "set", kol: "interni", id: x.id, data: { prijmy, poznamky: "" } }, ...A.upravitHypoteku(c, x, { ucely, oceneni, typNemovitosti }).ops, ...(vybrane.length ? A.doplnitUkoly(c, x, vybrane) : [])];
      return App.exec(ops, vybrane.length ? `Doplněno ${vybrane.length} úkolů` : "Uloženo");
    }, ulozitText: "Uložit" });
}

function tabOceneni(x, i) {
  const oc = App.kat.oceneni.find(o => o.klic === x.oceneni);
  const met = (App.kat.metodiky || []).filter(m => m.bankaId === x.bankaId && m.oblast === "oceneni" && m.klic === x.oceneni);
  const uk = i.ukoly.filter(u => u.zdroj && u.zdroj.startsWith("Ocenění:"));
  const sel = vyber([["", "—"], ...App.kat.oceneni.map(o => [o.klic, o.nazev])], x.oceneni || ""), typ = vyber([["", "—"], ...(App.kat.typyNemovitosti || []).map(t => [t.klic, t.nazev])], x.typNemovitosti || "");
  return h("div", { class: "stack" },
    h("div", { class: "card stack" }, h("div", { class: "grid2" }, pole("Způsob ocenění", sel), pole("Typ nemovitosti", typ)),
      App.admin && x.stav === "aktivni" ? h("div", {}, h("button", { class: "btn", onclick: async () => doplnitSheet(x, (await App.store.nactiInterni(x.id)).prijmy || [], x.ucely, sel.value || null, typ.value || null) }, "Uložit a doplnit úkoly")) : null,
      oc?.fotky?.length ? h("p", { class: "small" }, h("b", {}, "Požadované fotografie: "), oc.fotky.join(", ")) : null,
      met.length ? met.map(m => h("p", { class: "small" }, h("b", {}, "Metodika banky: "), m.poznamka || m.klic, " ", m.overeno ? tag("ověřeno " + fmt(m.overenoDne), "green") : tag("návrh k ověření", "orange"), m.zdroj ? h("span", { class: "muted" }, " · zdroj: " + m.zdroj) : null))
        : h("p", { class: "hint" }, "Pro tuto banku a způsob ocenění není zadaná vlastní metodika – platí výchozí návrh (Knihovna postupů → Bankovní metodiky).")),
    h("div", { class: "card flush" }, seznamUkolu(uk, { prazdnyTitulek: "Žádné úkoly k ocenění" })));
}

function tabCerpani(x, i) {
  const a = App.admin, ev = App.kat.pravidla?.evidovatCastky, c = App.ctx();
  const radek = ce => {
    const st = vyber(Object.entries(STAV_CERPANI).filter(([k]) => a || ["planovano", "v_priprave", "podminky_splneny"].includes(k) || k === ce.stav), ce.stav, { style: { width: "auto" }, "aria-label": "Stav čerpání", disabled: !a && ["pozadavek_zadan", "vycerpano", "zruseno"].includes(ce.stav),
      onchange: e => App.exec(A.upravitCerpani(c, ce, { stav: e.target.value, ...(e.target.value === "vycerpano" ? { skutecny: ce.skutecny || App.dnes } : {}) }), "Čerpání: " + STAV_CERPANI[e.target.value]) });
    const ur = rizikoCerpani(ce, App.kat, x.bankaId, App.dnes);
    return h("tr", {}, h("td", { class: "num t" }, ce.poradi + "."), h("td", { class: "num" }, fmt(ce.planovany)), h("td", { class: "num" }, fmt(ce.idealni), " ", rizikoTag(ur)), h("td", { class: "num" }, fmt(ce.skutecny)),
      ev ? h("td", { class: "num" }, fmtKc(ce.castka)) : null, h("td", {}, st), h("td", { class: "small" }, ce.podminky || "—"),
      h("td", {}, h("button", { class: "icon-btn", "aria-label": "Upravit čerpání", onclick: () => cerpaniSheet(x, ce) }, ico("edit"))));
  };
  const soucet = i.cerpani.filter(c => c.stav === "vycerpano").reduce((s, c) => s + (Number(c.castka) || 0), 0), celkem = i.cerpani.filter(c => c.stav !== "zruseno").reduce((s, c) => s + (Number(c.castka) || 0), 0);
  return h("div", { class: "stack" },
    h("div", { class: "row" }, a && x.stav === "aktivni" ? h("button", { class: "btn btn--primary", onclick: () => cerpaniSheet(x) }, ico("plus"), "Přidat čerpání") : null,
      a && x.stav === "aktivni" && !x.cerpaniUkonceno ? h("button", { class: "btn", onclick: async () => { const d = h("textarea", { class: "field", required: true });
        await sheet("Čerpání definitivně ukončeno", [h("p", { class: "hint" }, "Použij, když zbytek úvěru už čerpán nebude (např. klient nedočerpal). Uzavření pak nebude čekat na zbylá čerpání."), pole("Důvod", d)],
          { ulozit: () => App.exec([...A.upravitHypoteku(App.ctx(), x, { cerpaniUkonceno: true, vycerpanoDne: x.vycerpanoDne || App.dnes }).ops, A.audit(App.ctx(), x.id, "cerpani", "Čerpání definitivně ukončeno: " + d.value)], "Uloženo") }); } }, "Čerpání definitivně ukončeno") : null,
      x.cerpaniUkonceno ? tag("Čerpání definitivně ukončeno", "green") : null, h("span", { class: "hint" }, "První čerpání hypotéku neuzavírá.")),
    h("div", { class: "card flush tbl-wrap" }, i.cerpani.length ? h("table", { class: "tbl" }, h("thead", {}, h("tr", {}, ["#", "Plánovaný", "Ideální (klient)", "Skutečný", ev ? "Částka" : null, "Stav", "Podmínky", ""].filter(t => t !== null).map(t => h("th", {}, t)))), h("tbody", {}, i.cerpani.map(radek))) : prazdne("Zatím žádné čerpání")),
    ev && celkem ? h("div", { class: "card" }, h("div", { class: "row between small" }, h("span", {}, "Finanční postup čerpání"), h("b", {}, `${fmtKc(soucet)} z ${fmtKc(celkem)}`)), h("div", { class: "progress" }, h("i", { style: { width: Math.round(soucet / celkem * 100) + "%" } }))) : null);
}

function cerpaniSheet(x, ce) {
  const f = { planovany: vstup({ type: "date", value: ce?.planovany || "" }), idealni: vstup({ type: "date", value: ce?.idealni || "" }), skutecny: vstup({ type: "date", value: ce?.skutecny || "" }),
    castka: vstup({ type: "number", min: 0, step: 1000, value: ce?.castka ?? "" }), podminky: h("textarea", { class: "field" }, ce?.podminky || ""), poznamky: h("textarea", { class: "field" }, ce?.poznamky || "") };
  const ev = App.kat.pravidla?.evidovatCastky, a = App.admin;
  if (!a) for (const k of ["planovany", "idealni", "skutecny", "castka"]) f[k].disabled = true;
  return sheet(ce ? `Čerpání č. ${ce.poradi}` : "Nové čerpání", [h("div", { class: "grid3" }, pole("Plánovaný termín", f.planovany), pole("Ideální termín klienta", f.idealni), pole("Skutečný termín", f.skutecny)),
    ev ? pole("Částka (Kč)", f.castka, "Eviduj jen pokud je to schválené z hlediska ochrany údajů.") : null, pole("Individuální podmínky čerpání", f.podminky), pole("Poznámky", f.poznamky)],
    { ulozit: () => {
      const d = a ? { planovany: f.planovany.value || null, idealni: f.idealni.value || null, skutecny: f.skutecny.value || null, castka: ev && f.castka.value !== "" ? Number(f.castka.value) : (ce?.castka ?? null), podminky: f.podminky.value, poznamky: f.poznamky.value } : { podminky: f.podminky.value, poznamky: f.poznamky.value };
      return App.exec(ce ? A.upravitCerpani(App.ctx(), ce, d) : A.pridatCerpani(App.ctx(), x, d), "Uloženo");
    } });
}

function tabPodminky(x, i) {
  const a = App.admin, c = App.ctx();
  const blok = (typ, titulek) => {
    const l = i.podminky.filter(p => p.typ === typ);
    return h("div", { class: "card flush" }, h("div", { class: "section-head", style: { padding: "14px 14px 0" } }, h("h2", {}, titulek + ` (${l.length})`), x.stav === "aktivni" ? h("button", { class: "btn btn--ghost btn--s", onclick: () => podminkaSheet(x, typ) }, ico("plus"), "Přidat") : null),
      l.length ? h("div", { class: "tasks" }, l.map(p => h("div", { class: "task" + (p.stav === "splneno" ? " done" : "") },
        h("button", { class: "chk", "aria-label": "Splněno", onclick: () => App.exec(A.upravitPodminku(c, p, { stav: p.stav === "splneno" ? "otevrena" : "splneno" }), "Uloženo") }, ico("check")),
        h("div", { style: { minWidth: 0 } }, h("div", { class: "nm", role: "button", tabindex: "0", onclick: () => podminkaSheet(x, typ, p) }, p.text),
          h("div", { class: "meta" }, tag(STAV_PODMINKY[p.stav], p.stav === "splneno" ? "green" : ""), p.termin ? tag(fmt(p.termin), p.termin < App.dnes && p.stav !== "splneno" ? "red" : "") : null, avatar(p.odpovedna),
            p.vyzadujeDolozeni ? tag(p.dolozenoBance ? "doloženo bance" : "nedoloženo bance", p.dolozenoBance ? "green" : "orange") : null,
            p.vyzadujeAkceptaci ? tag(p.akceptovano ? "akceptováno bankou" : "čeká na akceptaci", p.akceptovano ? "green" : "orange") : null, p.podklady ? h("span", {}, "Podklady: " + p.podklady) : null)),
        a ? h("div", { class: "act" }, p.vyzadujeDolozeni && !p.dolozenoBance ? h("button", { class: "btn btn--s", onclick: () => App.exec(A.upravitPodminku(c, p, { dolozenoBance: true }), "Doloženo bance") }, "Doloženo bance") : null,
          p.vyzadujeAkceptaci && !p.akceptovano && p.stav === "splneno" ? h("button", { class: "btn btn--s", onclick: () => App.exec(A.upravitPodminku(c, p, { akceptovano: true }), "Akceptováno") }, "Akceptováno") : null) : h("span")))) : prazdne("Žádné podmínky"));
  };
  return h("div", { class: "stack" }, h("p", { class: "hint" }, "Individuální podmínky z hypoteční smlouvy. Stačí zapsat znění podmínky – kompletní smlouvu sem nenahrávej (zůstává v Mangu)."),
    blok("cerpani", "Podmínky čerpání"), blok("po_cerpani", "Podmínky po čerpání"), blok("jina", "Ostatní podmínky"));
}
function podminkaSheet(x, typ, p) {
  const a = App.admin;
  const f = { text: h("textarea", { class: "field", required: true }, p?.text || ""), typP: vyber([["smluvni", "Smluvní"], ["pojisteni", "Pojištění"], ["katastr", "Katastr"], ["doklad", "Doklad"], ["jina", "Jiná"]], p?.typPodminky || "smluvni"),
    termin: vstup({ type: "date", value: p?.termin || "" }), komu: vyber(App.clenove.map(c => [c.uid, c.jmeno]), p?.odpovedna || App.uidRole("asistentka") || App.uid),
    stav: vyber(Object.entries(STAV_PODMINKY), p?.stav || "otevrena"), podklady: vstup({ value: p?.podklady || "", placeholder: "Co je potřeba doložit" }),
    dol: h("input", { type: "checkbox", checked: p ? p.vyzadujeDolozeni : true }), akc: h("input", { type: "checkbox", checked: p ? p.vyzadujeAkceptaci : false }), pozn: h("textarea", { class: "field" }, p?.poznamka || "") };
  return sheet(p ? "Podmínka" : "Nová podmínka", [pole("Text podmínky", f.text), h("div", { class: "grid3" }, pole("Typ", f.typP), pole("Termín", f.termin), pole("Odpovědná", f.komu)), h("div", { class: "grid2" }, pole("Stav", f.stav), pole("Potřebné podklady", f.podklady)),
    h("label", { class: "lbl inline" }, f.dol, "Vyžaduje doložení bance"), h("label", { class: "lbl inline" }, f.akc, "Vyžaduje akceptaci bankou (jen kde je skutečně potřeba)"), pole("Poznámka", f.pozn)],
    { ulozit: () => {
      const d = { text: f.text.value.trim(), typPodminky: f.typP.value, termin: f.termin.value || null, odpovedna: f.komu.value, podklady: f.podklady.value, vyzadujeDolozeni: f.dol.checked, vyzadujeAkceptaci: f.akc.checked, poznamka: f.pozn.value };
      if (!p) return App.exec(A.pridatPodminku(App.ctx(), x, { ...d, typ }), "Podmínka přidána");
      return App.exec(A.upravitPodminku(App.ctx(), p, { ...d, stav: f.stav.value }), "Uloženo");
    } });
}

function tabKomentare(x) {
  const l = App.data.komentare.filter(k => k.hypotekaId === x.id).sort((a, b) => a.kdy < b.kdy ? 1 : -1);
  const t = h("textarea", { class: "field", placeholder: "Napiš komentář…" });
  return h("div", { class: "stack" }, h("div", { class: "card stack" }, t, h("div", {}, h("button", { class: "btn btn--primary", onclick: () => t.value.trim() && App.exec(A.komentar(App.ctx(), x.id, null, t.value.trim()), "Komentář přidán") }, "Přidat komentář"))),
    h("div", { class: "card" }, l.length ? l.map(k => h("div", { style: { padding: "8px 0", borderBottom: "1px solid var(--line)" } }, h("div", { class: "small" }, h("b", {}, App.jmeno(k.autor)), h("span", { class: "muted" }, " · " + fmtCas(k.kdy)), k.ukolId ? h("span", { class: "muted" }, " · k úkolu") : null), h("div", {}, k.text))) : prazdne("Zatím žádné komentáře")));
}
function tabHistorie(x) {
  const box = h("div", { class: "card" }, h("div", { class: "skel" }));
  App.store.nactiAudit(x.id).then(l => { box.innerHTML = ""; box.append(l.length ? h("div", { class: "timeline" }, l.map(a => h("div", { class: "it" }, h("span", { class: "muted num" }, fmtCas(a.kdy)), h("span", {}, h("b", {}, App.jmeno(a.kdo)), " – ", a.text)))) : prazdne("Bez historie")); }).catch(chyba);
  return box;
}
function tabFixace(x) {
  const f = App.data.fixace.find(f => f.hypotekaId === x.id);
  return h("div", { class: "card stack" }, h("div", { class: "kv" }, h("div", {}, h("span", { class: "k" }, "Konec fixace podle smlouvy"), h("span", { class: "v" }, fmt(x.konecFixace))),
    f ? h("div", {}, h("span", { class: "k" }, "Stav péče"), h("span", { class: "v" }, STAV_PECE[f.stavPece])) : null, f && f.historie?.length ? h("div", {}, h("span", { class: "k" }, "Předchozí fixace"), h("span", { class: "v" }, f.historie.map(z => fmt(z.konec)).join(", "))) : null),
    !x.konecFixace ? h("p", { class: "hint" }, "Datum konce fixace zadej v úpravě hypotéky – hypotéka se tím zařadí do evidence fixací.") : null,
    h("div", { class: "row" }, App.admin && x.stav !== "zruseno" ? h("button", { class: "btn", onclick: () => upravitSheet(x) }, "Zadat / změnit konec fixace") : null, f ? h("a", { class: "btn", href: "#/fixace?id=" + f.id }, "Otevřít v modulu Fixace") : null));
}
function tabUzavreni(x, i) {
  if (x.stav === "dokonceno") return h("div", { class: "card" }, h("p", {}, "Hypotéka byla uzavřena ", h("b", {}, fmt(x.uzavreno)), " (", App.jmeno(x.uzavrel), "). Zůstává v archivu a evidenci fixací."));
  const b = blokace(x, i.ukoly, i.cerpani, i.podminky);
  return h("div", { class: "card stack" }, b.length ? [h("b", {}, "Uzavření zatím brání:"), h("ul", { class: "blockers" }, b.map(z => h("li", {}, z.text)))] : h("p", { style: { color: "var(--green)", fontWeight: 600 } }, "✓ Všechny podmínky pro uzavření jsou splněné."),
    h("p", { class: "hint" }, "Hypotéka je dokončená, jen když je vyčerpaná (nebo čerpání prokazatelně ukončeno), splněné jsou relevantní podmínky po čerpání, zástavní a vlastnické právo je zkontrolované a nejsou otevřené povinné úkoly. Finální uzavření potvrzuje Hanka."),
    App.admin ? h("div", {}, h("button", { class: "btn btn--green", disabled: b.length > 0, onclick: async () => { if (await potvrdit(`Uzavřít ${x.id} · ${x.klientOznaceni}? Zmizí z aktivního přehledu a přesune se do archivu.`, { ok: "Uzavřít hypotéku" })) { try { if (await App.exec(A.uzavrit(App.ctx(), x), "Hypotéka uzavřena")) App.go("#/archiv"); } catch (e) { chyba(e); } } } }, "Uzavřít hypotéku")) : h("p", { class: "hint" }, "Uzavření potvrzuje Hanka."));
}

function stavSheet(x) {
  const duvod = vstup({ placeholder: "Důvod (volitelný)" });
  const b = (t, stav, ton = "") => h("button", { type: "button", class: "btn " + ton, onclick: async () => { document.querySelector("dialog[open]")?._zavri(false); await App.exec(A.zmenitStavHypoteky(App.ctx(), x, stav, duvod.value), "Stav: " + STAV_HYPOTEKY[stav]); } }, t);
  return sheet("Stav hypotéky", [pole("Důvod", duvod), h("div", { class: "row" }, x.stav !== "aktivni" && x.stav !== "dokonceno" ? b("Obnovit (aktivní)", "aktivni", "btn--primary") : null, x.stav === "aktivni" ? b("Pozastavit", "pozastaveno") : null, x.stav !== "zruseno" && x.stav !== "dokonceno" ? b("Zrušit obchod", "zruseno", "btn--danger") : null)], { paticka: true });
}

/* úprava hypotéky; ručně upravené termíny úkolů se přepíšou jen s potvrzením */
async function upravitSheet(x) {
  const D = (k, t) => [k, t, vstup({ type: "date", value: x[k] || "" })];
  const data = [D("datumKontaktu", "První kontakt"), D("datumSchuzky", "Schůzka"), D("datumZadosti", "Podání žádosti"), D("oceneniObjednano", "Objednání ocenění"), D("oceneniDokonceno", "Dokončení ocenění"),
    D("predanoKeSchvaleni", "Předání ke schválení"), D("datumSchvaleni", "Schválení"), D("podpisPlan", "Plánovaný podpis"), D("podpisSkutecny", "Skutečný podpis"),
    D("idealniCerpani", "Ideální termín čerpání (klient)"), D("smluvniCerpani", "Smluvní nejzazší termín čerpání"), D("interniBezpecny", "Interní bezpečný termín (ručně)"), D("interniKrajni", "Interní krajní termín (ručně)"),
    D("vycerpanoDne", "Úplné vyčerpání"), D("podminkyPoSplneny", "Splnění podmínek po čerpání"), D("konecFixace", "Konec fixace")];
  const o = odvozene(x, App.kat);
  data.find(d => d[0] === "interniBezpecny")[2].placeholder = o.smluvni?.bezpecny || ""; data.find(d => d[0] === "interniKrajni")[2].placeholder = o.smluvni?.krajni || "";
  const f = { klient: vstup({ value: x.klientOznaceni, required: true }), mango: vstup({ value: x.mangoId || "" }), banka: vyber(App.kat.banky.filter(b => b.aktivni || b.id === x.bankaId).map(b => [b.id, b.nazev]), x.bankaId),
    typC: vyber([["jednorazove", "Jednorázové"], ["postupne", "Postupné"]], x.typCerpani), komu: vyber(App.clenove.map(c => [c.uid, c.jmeno]), x.odpovedna),
    pozn: h("textarea", { class: "field" }, x.poznamky || ""), riz: h("textarea", { class: "field" }, x.rizika || ""), castka: vstup({ type: "number", min: 0, step: 10000, value: x.castka ?? "" }),
    zast: h("input", { type: "checkbox", checked: x.zastavaPozadovana !== false }) };
  return sheet(`Upravit ${x.id}`, [h("div", { class: "grid3" }, pole("Klient (označení)", f.klient), pole("Mango ID", f.mango), pole("Banka", f.banka)),
    h("div", { class: "grid3" }, pole("Typ čerpání", f.typC), pole("Odpovědná osoba", f.komu), App.kat.pravidla?.evidovatCastky ? pole("Částka hypotéky (Kč)", f.castka) : h("div")),
    h("div", { class: "section-head" }, h("h2", {}, "Termíny")), h("div", { class: "grid3" }, data.map(([, t, el]) => pole(t, el))),
    h("p", { class: "hint" }, "Interní termíny se počítají automaticky z rezerv. Vyplň je jen, když chceš výpočet ručně přepsat."),
    h("label", { class: "lbl inline" }, f.zast, "Zápis zástavního práva je požadován"), pole("Poznámky", f.pozn), pole("Rizika", f.riz)],
    { siroky: true, ulozit: async () => {
      const patch = { klientOznaceni: f.klient.value.trim(), mangoId: f.mango.value.trim(), bankaId: f.banka.value, typCerpani: f.typC.value, odpovedna: f.komu.value, poznamky: f.pozn.value, rizika: f.riz.value, zastavaPozadovana: f.zast.checked };
      if (App.kat.pravidla?.evidovatCastky) patch.castka = f.castka.value === "" ? null : Number(f.castka.value);
      for (const [k, , el] of data) patch[k] = el.value || null;
      patch.rucne = { ...(x.rucne || {}), interniBezpecny: !!patch.interniBezpecny, interniKrajni: !!patch.interniKrajni };
      if (patch.idealniCerpani && patch.smluvniCerpani && patch.idealniCerpani > patch.smluvniCerpani) toast("Pozor: ideální termín klienta je po smluvním termínu.", { err: true });
      for (const k of Object.keys(patch)) if (JSON.stringify(patch[k] ?? null) === JSON.stringify(x[k] ?? null)) delete patch[k];
      if (!Object.keys(patch).length) return true;
      let r = A.upravitHypoteku(App.ctx(), x, patch);
      if (r.navrh.rucne.length) {
        const ch = r.navrh.rucne.map(z => h("label", { class: "lbl inline" }, h("input", { type: "checkbox", value: z.id }), `${z.nazev}: ${fmt(z.stary)} → ${fmt(z.novy)}`));
        const ok = await sheet("Ručně upravené termíny", [h("p", { class: "hint" }, "Tyto úkoly mají ručně upravený termín. Zaškrtni ty, které se mají přepočítat podle nových termínů hypotéky."), ch], { ulozit: () => true, ulozitText: "Pokračovat" });
        if (!ok) return false;
        r = A.upravitHypoteku(App.ctx(), x, patch, ch.map(l => l.querySelector("input")).filter(c => c.checked).map(c => c.value));
      }
      return App.exec(r.ops, r.navrh.auto.length ? `Uloženo · přepočítáno ${r.navrh.auto.length} termínů úkolů` : "Uloženo");
    } });
}

/* ======================= PRŮVODCE ======================= */
export function novaRoute(r) {
  if (!App.admin) return h("div", { class: "card" }, prazdne("Hypotéky zakládá Hanka"));
  const P = App._pruvodce && App._pruvodce.zdroj === location.hash ? App._pruvodce : (App._pruvodce = novyStav(r.parametry));
  return pruvodce(P);
}
function novyStav(p) {
  const puv = p.puvodni ? App.hyp(p.puvodni) : null;
  return { zdroj: location.hash, krok: 1, klientId: puv?.klientId || "", klientOznaceni: puv?.klientOznaceni || "", mangoId: puv?.mangoId || "", bankaId: App.kat.banky.find(b => b.aktivni)?.id || "",
    ucely: puv ? ["refinancovani"] : ["koupe"], typCerpani: "jednorazove", typRucne: false, prijmy: [], oceneni: App.kat.oceneni[0]?.klic || "", typNemovitosti: "byt",
    datumKontaktu: App.dnes, datumSchuzky: "", idealniCerpani: "", smluvniCerpani: "", podpisPlan: "", castka: "", poznamky: "", puvodniHypotekaId: puv?.id || null, navrhy: null };
}
function pruvodce(S) {
  const K = ["Základní údaje", "Příjmy", "Ocenění", "Termíny", "Checklist"];
  const wrap = h("div", { class: "stack", style: { maxWidth: "980px" } });
  const prekresli = () => { wrap.replaceWith(pruvodce(S)); };
  const bind = (el, k, map = v => v) => { el.addEventListener("input", () => { S[k] = map(el.type === "checkbox" ? el.checked : el.value); S.navrhy = null; }); return el; };
  wrap.append(h("div", { class: "page-head" }, h("div", {}, h("h1", {}, "Nová hypotéka"), h("p", {}, S.puvodniHypotekaId ? `Refinancování navazuje na ${S.puvodniHypotekaId}` : "Průvodce – zhruba dvě minuty.")),
    h("div", { class: "steps" }, K.map((n, i) => h("span", { class: i + 1 === S.krok ? "on" : i + 1 < S.krok ? "ok" : "" }, `${i + 1}. ${n}`)))));
  const card = h("div", { class: "card form" });
  if (S.krok === 1) {
    const klienti = App.data.klienti.slice().sort((a, b) => a.oznaceni.localeCompare(b.oznaceni, "cs"));
    const ks = vyber([["", "— nový klient —"], ...klienti.map(k => [k.id, `${k.oznaceni}${k.mangoId ? " · " + k.mangoId : ""}`])], S.klientId);
    ks.addEventListener("change", () => { S.klientId = ks.value; const k = klienti.find(x => x.id === ks.value); if (k) { S.klientOznaceni = k.oznaceni; S.mangoId = k.mangoId; } prekresli(); });
    const uc = App.kat.ucely.map(u => h("label", {}, h("input", { type: "checkbox", checked: S.ucely.includes(u.klic), onchange: e => {
      S.ucely = e.target.checked ? [...S.ucely, u.klic] : S.ucely.filter(x => x !== u.klic); S.navrhy = null;
      if (!S.typRucne) S.typCerpani = S.ucely.some(k => (App.kat.ucely.find(x => x.klic === k) || {}).cerpani === "postupne") ? "postupne" : "jednorazove"; prekresli(); } }), u.nazev));
    const typ = vyber([["jednorazove", "Jednorázové"], ["postupne", "Postupné"]], S.typCerpani); typ.addEventListener("change", () => { S.typCerpani = typ.value; S.typRucne = true; });
    card.append(h("div", { class: "grid2" }, pole("Existující klient (jeden klient může mít více obchodů)", ks), pole("Mango ID", bind(vstup({ value: S.mangoId, placeholder: "ID klienta v Mangu" }), "mangoId"))),
      pole("Zobrazované označení klienta", bind(vstup({ value: S.klientOznaceni, required: true, placeholder: "Např. Novákovi", autofocus: true }), "klientOznaceni"), "Jen označení – osobní údaje zůstávají v Mangu."),
      h("div", { class: "grid2" }, pole("Banka", bind(vyber(App.kat.banky.filter(b => b.aktivni).map(b => [b.id, b.nazev]), S.bankaId), "bankaId")), pole("Typ čerpání", typ)),
      h("div", {}, h("div", { class: "lbl", style: { marginBottom: "6px" } }, "Účel hypotéky (lze kombinovat)"), h("div", { class: "checks" }, uc)),
      h("div", { class: "grid3" }, pole("Datum prvního kontaktu", bind(vstup({ type: "date", value: S.datumKontaktu }), "datumKontaktu")), pole("Datum schůzky", bind(vstup({ type: "date", value: S.datumSchuzky }), "datumSchuzky")),
        App.kat.pravidla?.evidovatCastky ? pole("Částka (Kč)", bind(vstup({ type: "number", min: 0, step: 10000, value: S.castka }), "castka")) : h("div")));
  } else if (S.krok === 2) {
    card.append(h("p", { class: "hint" }, "Zaškrtni všechny příjmy klienta. Podklady jsou výchozí návrhy, ne ověřené požadavky bank. Typy příjmů uvidí jen Hanka."),
      h("div", { class: "checks" }, App.kat.prijmy.map(p => h("label", {}, h("input", { type: "checkbox", checked: S.prijmy.includes(p.klic), onchange: e => { S.prijmy = e.target.checked ? [...S.prijmy, p.klic] : S.prijmy.filter(x => x !== p.klic); S.navrhy = null; } }), p.nazev, p.citlive ? tag("citlivé", "orange") : null))));
  } else if (S.krok === 3) {
    const met = (App.kat.metodiky || []).filter(m => m.bankaId === S.bankaId && m.oblast === "oceneni");
    card.append(h("div", { class: "checks" }, App.kat.oceneni.map(o => h("label", {}, h("input", { type: "radio", name: "oc", checked: S.oceneni === o.klic, onchange: () => { S.oceneni = o.klic; S.navrhy = null; prekresli(); } }), o.nazev)),
      h("label", {}, h("input", { type: "radio", name: "oc", checked: !S.oceneni, onchange: () => { S.oceneni = ""; S.navrhy = null; } }), "Zatím neurčeno")),
      pole("Typ nemovitosti", bind(vyber((App.kat.typyNemovitosti || []).map(t => [t.klic, t.nazev]), S.typNemovitosti), "typNemovitosti")),
      (App.kat.oceneni.find(o => o.klic === S.oceneni)?.fotky || []).length ? h("p", { class: "small" }, h("b", {}, "Požadované fotografie: "), App.kat.oceneni.find(o => o.klic === S.oceneni).fotky.join(", ")) : null,
      met.length ? h("p", { class: "hint" }, `Pro ${App.banka(S.bankaId)} existují ${met.length} metodiky ocenění – projeví se v checklistu.`) : h("p", { class: "hint" }, `Pro ${App.banka(S.bankaId)} není zadaná vlastní metodika ocenění – použije se výchozí návrh.`));
  } else if (S.krok === 4) {
    const o = odvozene({ ...S }, App.kat);
    card.append(h("div", { class: "grid3" }, pole("Ideální termín čerpání (klient)", bind(vstup({ type: "date", value: S.idealniCerpani }), "idealniCerpani")),
      pole("Smluvní termín čerpání (pokud je znám)", bind(vstup({ type: "date", value: S.smluvniCerpani }), "smluvniCerpani")), pole("Plánovaný podpis (pokud je znám)", bind(vstup({ type: "date", value: S.podpisPlan }), "podpisPlan"))),
      h("button", { type: "button", class: "btn btn--s", onclick: prekresli }, "Přepočítat náhled"),
      h("div", { class: "risk" }, h("div", { class: "card" }, h("b", {}, "Cíl klienta"), o.klient ? h("p", { class: "small" }, `Hlídat od ${fmt(o.klient.upozorneni)} · bezpečný ${fmt(o.klient.bezpecny)} · krajní ${fmt(o.klient.krajni)}`) : h("p", { class: "hint" }, "Nezadán")),
        h("div", { class: "card" }, h("b", {}, "Smluvní termín"), o.smluvni ? h("p", { class: "small" }, `Upozornění ${fmt(o.smluvni.upozorneni)} · interní bezpečný ${fmt(o.smluvni.bezpecny)} · krajní ${fmt(o.smluvni.krajni)}`) : h("p", { class: "hint" }, "Zatím neznámý"))),
      o.konflikt ? h("p", { style: { color: "var(--red)", fontWeight: 600 } }, "Konflikt: klient chce čerpat až po smluvním termínu.") : null,
      o.planovaciCil ? h("p", { class: "hint" }, `Úkoly kolem čerpání se naplánují zpětně od ${fmt(o.planovaciCil)}.`) : null,
      pole("Poznámky", bind(h("textarea", { class: "field" }, S.poznamky), "poznamky")));
  } else {
    if (!S.navrhy) S.navrhy = sestav({ ...S }, App.kat, { dnes: App.dnes });
    const skup = [...new Set(S.navrhy.map(n => n.zdroj))];
    card.append(h("p", { class: "hint" }, `${S.navrhy.filter(n => n.relevantni !== false).length} úkolů. Uprav názvy, přiřazení a povinnost, nebo označ položku jako nerelevantní.`),
      ...skup.map(z => h("details", { class: "box", open: true }, h("summary", {}, z, h("span", { class: "tag" }, S.navrhy.filter(n => n.zdroj === z).length)), h("div", { class: "inner stack", style: { gap: "6px" } },
        S.navrhy.filter(n => n.zdroj === z).map(n => h("div", { class: "row", style: { flexWrap: "nowrap", opacity: n.relevantni === false ? .5 : 1 } },
          h("input", { type: "checkbox", checked: n.relevantni !== false, "aria-label": "Relevantní", title: "Relevantní", onchange: e => { n.relevantni = e.target.checked; prekresli(); } }),
          h("input", { class: "field", value: n.nazev, style: { minHeight: "34px" }, "aria-label": "Název úkolu", oninput: e => { n.nazev = e.target.value; } }),
          vyber([["admin", "Hanka"], ["asistentka", "Lenka"]], n.role, { style: { width: "110px", minHeight: "34px" }, "aria-label": "Odpovědná", onchange: e => { n.role = e.target.value; } }),
          h("label", { class: "lbl inline small", style: { whiteSpace: "nowrap" } }, h("input", { type: "checkbox", checked: n.povinne, onchange: e => { n.povinne = e.target.checked; } }), "povinné"),
          n.termin ? tag(fmt(n.termin)) : null, n.navrh ? tag("návrh", "orange") : null,
          h("button", { type: "button", class: "icon-btn", "aria-label": "Odebrat", title: "Odebrat úplně", onclick: () => { S.navrhy = S.navrhy.filter(x => x !== n); prekresli(); } }, ico("x"))))))),
      h("button", { type: "button", class: "btn", onclick: async () => { const t = vstup({ required: true }), komu = vyber([["admin", "Hanka"], ["asistentka", "Lenka"]], "admin");
        await sheet("Vlastní položka", [pole("Název", t), pole("Odpovědná", komu)], { ulozit: () => { S.navrhy.push({ klic: "vlastni_" + Date.now().toString(36), nazev: t.value.trim(), typ: "ukol", role: komu.value, faze: "podklady", povinne: true, zdroj: "Vlastní", zavisiNa: [], relevantni: true, instrukce: "" }); prekresli(); } }); } }, ico("plus"), "Přidat vlastní položku"));
  }
  const dalsi = async () => {
    if (S.krok === 1) { if (!S.klientOznaceni.trim()) return toast("Vyplň označení klienta.", { err: true }); if (!S.ucely.length) return toast("Vyber účel hypotéky.", { err: true }); if (!S.bankaId) return toast("Vyber banku.", { err: true }); }
    if (S.krok === 4 && S.idealniCerpani && S.smluvniCerpani && S.idealniCerpani > S.smluvniCerpani && !(await potvrdit("Ideální termín klienta je po smluvním termínu. Pokračovat?"))) return;
    if (S.krok < 5) { S.krok++; prekresli(); window.scrollTo(0, 0); return; }
    const rok = App.dnes.slice(0, 4), form = { ...S, castka: S.castka === "" ? null : Number(S.castka), faze: "prvni_kontakt" };
    for (const k of ["datumSchuzky", "idealniCerpani", "smluvniCerpani", "podpisPlan"]) form[k] = S[k] || null;
    try {
      const res = await App.store.zalozit(rok, id => A.zalozitHypoteku(App.ctx(), id, form, S.prijmy, S.navrhy));
      App._pruvodce = null; toast(`Založeno ${res.id} · ${res.ukoly.length} úkolů`); App.go("#/hypoteka/" + res.id);
    } catch (e) { chyba(e); }
  };
  wrap.append(card, h("div", { class: "row between" }, h("button", { class: "btn", disabled: S.krok === 1, onclick: () => { S.krok--; prekresli(); } }, ico("chevL"), "Zpět"),
    h("div", { class: "row" }, h("button", { class: "btn btn--ghost", onclick: () => { App._pruvodce = null; App.go("#/hypoteky"); } }, "Zrušit"),
      h("button", { class: "btn btn--primary", onclick: dalsi }, S.krok === 5 ? "Založit hypotéku a úkoly" : "Pokračovat", S.krok < 5 ? ico("chevR") : null))));
  return wrap;
}
export { rozdilDni };
