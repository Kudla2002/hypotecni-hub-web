/* Kalendář, Fixace, Knihovna postupů, Nastavení (tým, data, import/export, zálohy, retence) */
import { h, ico, sheet, pole, vstup, vyber, seg, tag, prazdne, toast, potvrdit, chyba, stahnout, csv, zeptej } from "../ui.js";
import { App, render, nastavTema } from "../app.js";
import * as A from "../akce.js";
import { FAZE, FAZE_NAZEV, STAV_UKOLU_NAZEV, STAV_PECE, UROVNE, UROVEN_NAZEV, STAV_CERPANI, urovenPro } from "../logic/katalog.js";
import { odvozene } from "../logic/terminy.js";
import { milniky, aktualniMilnik, vHorizontu, UZAVRENA_PECE, mesicuDo } from "../logic/fixace.js";
import { fmt, fmtCas, pridejDny, pridejMesice, zacatekTydne, DNY_KR, MESICE, jeSvatek, denTydne, rozdilDni, jeDatum } from "../logic/datum.js";
import { noveId } from "../logic/model.js";

const hlavicka = (t, p, ...a) => h("div", { class: "page-head" }, h("div", {}, h("h1", {}, t), p ? h("p", {}, p) : null), h("div", { class: "row" }, a));
const nastavQ = (base, p, k, v) => { const q = new URLSearchParams(p); v ? q.set(k, v) : q.delete(k); App.go(base + "?" + q); };

/* ======================= KALENDÁŘ ======================= */
const DRUHY = { schuzka: ["Schůzky", "ink"], podpis: ["Podpisy", "accent"], idealni: ["Ideální termín klienta", "green"], smluvni: ["Smluvní termín čerpání", "red"], bezpecny: ["Interní bezpečný termín", "orange"],
  cerpani: ["Čerpání", "accent"], ukol: ["Termíny úkolů", "ink"], urgence: ["Urgence klientů", "orange"], katastr: ["Kontroly katastru", "accent"], podminka: ["Podmínky po čerpání", "orange"], fixace: ["Konce fixací", "green"] };
export function udalosti(kdo) {
  const ev = [], akt = App.data.hypoteky.filter(x => x.stav === "aktivni");
  const E = (datum, druh, nazev, odkaz, vlastnik) => { if (datum && (!kdo || !vlastnik || vlastnik === kdo)) ev.push({ datum, druh, nazev, odkaz, ton: DRUHY[druh][1] }); };
  for (const x of akt) {
    const L = `${x.id} ${x.klientOznaceni}`, o = "#/hypoteka/" + x.id, own = x.odpovedna;
    E(x.datumSchuzky, "schuzka", "Schůzka: " + L, o, own);
    if (!x.podpisSkutecny) E(x.podpisPlan, "podpis", "Podpis: " + L, o, own);
    E(x.idealniCerpani, "idealni", "Klient chce čerpat: " + L, o + "?tab=cerpani", own);
    E(x.smluvniCerpani, "smluvni", "Konec čerpání: " + L, o + "?tab=cerpani", own);
    const od = odvozene(x, App.kat); if (od.smluvni) E(od.smluvni.bezpecny, "bezpecny", "Interní bezpečný: " + L, o + "?tab=cerpani", own);
  }
  const aktIds = new Set(akt.map(x => x.id));
  for (const c of App.data.cerpani) if (aktIds.has(c.hypotekaId) && !["vycerpano", "zruseno"].includes(c.stav)) E(c.planovany, "cerpani", `${c.poradi}. čerpání: ${c.hypotekaId}`, "#/hypoteka/" + c.hypotekaId + "?tab=cerpani", null);
  for (const u of App.data.ukoly) {
    if (!aktIds.has(u.hypotekaId) || ["hotovo", "nerelevantni"].includes(u.stav)) continue;
    const kat = /katastr|kontrola_prijeti|zapisu_zastavy|prevodu/.test(u.klic || "");
    E(u.termin, kat ? "katastr" : "ukol", u.nazev + " · " + u.hypotekaId, `#/hypoteka/${u.hypotekaId}?ukol=${u.id}`, u.odpovedna);
    if (kat && u.dalsiKontrola) E(u.dalsiKontrola, "katastr", "Kontrola: " + u.nazev, `#/hypoteka/${u.hypotekaId}?ukol=${u.id}`, u.odpovedna);
    if (u.stav === "ceka_klient") E(u.dalsiUrgence, "urgence", "Urgovat: " + u.nazev + " · " + u.klientOznaceni, `#/hypoteka/${u.hypotekaId}?ukol=${u.id}`, u.odpovedna);
  }
  for (const p of App.data.podminky) if (p.typ === "po_cerpani" && p.stav !== "splneno" && aktIds.has(p.hypotekaId)) E(p.termin, "podminka", p.text + " · " + p.hypotekaId, "#/hypoteka/" + p.hypotekaId + "?tab=podminky", p.odpovedna);
  for (const f of App.data.fixace) if (!UZAVRENA_PECE.has(f.stavPece)) E(f.konecFixace, "fixace", "Konec fixace: " + f.klientOznaceni, "#/fixace?id=" + f.id, null);
  return ev;
}
function ics(ev) {
  const d = s => s.replace(/-/g, ""), esc = t => String(t).replace(/[\\;,]/g, m => "\\" + m).replace(/\n/g, "\\n");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Hypotecni HUB//CS", "CALSCALE:GREGORIAN", "X-WR-TIMEZONE:Europe/Prague"];
  for (const e of ev) lines.push("BEGIN:VEVENT", `UID:${d(e.datum)}-${e.druh}-${Math.abs([...e.nazev].reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7))}@hub`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${d(e.datum)}`, `DTEND;VALUE=DATE:${d(pridejDny(e.datum, 1))}`, `SUMMARY:${esc(e.nazev)}`, `CATEGORIES:${esc(DRUHY[e.druh][0])}`, "END:VEVENT");
  return lines.concat("END:VCALENDAR").join("\r\n");
}
export function kalendar(r) {
  const p = r.parametry, pohled = p.p || "mesic", ref = jeDatum(p.d || "") ? p.d : App.dnes, kdo = p.kdo || "";
  const skryt = new Set((p.skryt || "").split(",").filter(Boolean));
  const ev = udalosti(kdo).filter(e => !skryt.has(e.druh));
  const podle = new Map(); for (const e of ev) { if (!podle.has(e.datum)) podle.set(e.datum, []); podle.get(e.datum).push(e); }
  const posun = n => pohled === "mesic" ? pridejMesice(ref.slice(0, 8) + "01", n) : pridejDny(ref, n * (pohled === "tyden" ? 7 : 1));
  const den = (d, out) => h("div", { class: "d" + (out ? " out" : "") + (d === App.dnes ? " today" : "") + (jeSvatek(d) ? " hol" : "") },
    h("span", { class: "n" }, Number(d.slice(8))), (podle.get(d) || []).slice(0, pohled === "mesic" ? 4 : 40).map(e => h("a", { class: "ev " + e.ton, href: e.odkaz, title: e.nazev }, e.nazev)),
    pohled === "mesic" && (podle.get(d) || []).length > 4 ? h("button", { class: "xs muted", onclick: () => nastavQ("#/kalendar", { ...p, p: "den", d }, "p", "den") }, `+${podle.get(d).length - 4} dalších`) : null);
  let telo;
  if (pohled === "den") {
    const l = podle.get(ref) || [];
    telo = h("div", { class: "card" }, h("h2", {}, fmt(ref, "dlouhy")), l.length ? l.map(e => h("a", { class: "ev " + e.ton, href: e.odkaz, style: { fontSize: "14px", padding: "8px 10px", marginBottom: "6px" } }, DRUHY[e.druh][0] + ": " + e.nazev)) : prazdne("Žádné události"));
  } else {
    const start = pohled === "tyden" ? zacatekTydne(ref) : zacatekTydne(ref.slice(0, 8) + "01");
    const dni = pohled === "tyden" ? 7 : 42, mes = ref.slice(0, 7);
    telo = h("div", { class: "cal" + (pohled === "tyden" ? " week" : "") }, DNY_KR.map(d => h("div", { class: "dh" }, d)), Array.from({ length: dni }, (_, i) => { const d = pridejDny(start, i); return den(d, pohled === "mesic" && d.slice(0, 7) !== mes); }));
  }
  const titul = pohled === "mesic" ? `${MESICE[Number(ref.slice(5, 7)) - 1]} ${ref.slice(0, 4)}` : pohled === "tyden" ? `Týden od ${fmt(zacatekTydne(ref))}` : fmt(ref, "dlouhy");
  return h("div", { class: "stack" }, hlavicka("Kalendář", titul,
    seg([["den", "Den"], ["tyden", "Týden"], ["mesic", "Měsíc"]], pohled, v => nastavQ("#/kalendar", p, "p", v)),
    h("button", { class: "icon-btn", "aria-label": "Předchozí", onclick: () => nastavQ("#/kalendar", p, "d", posun(-1)) }, ico("chevL")),
    h("button", { class: "btn btn--s", onclick: () => nastavQ("#/kalendar", p, "d", App.dnes) }, "Dnes"),
    h("button", { class: "icon-btn", "aria-label": "Další", onclick: () => nastavQ("#/kalendar", p, "d", posun(1)) }, ico("chevR")),
    h("button", { class: "btn", onclick: () => stahnout("hypotecni-hub.ics", ics(ev), "text/calendar") }, ico("download"), "Export ICS")),
    h("div", { class: "row" }, seg([["", "Všichni"], ...App.clenove.map(c => [c.uid, c.jmeno])], kdo, v => nastavQ("#/kalendar", p, "kdo", v)),
      Object.entries(DRUHY).map(([k, [n, t]]) => h("button", { class: "chip", "aria-pressed": String(!skryt.has(k)), onclick: () => { skryt.has(k) ? skryt.delete(k) : skryt.add(k); nastavQ("#/kalendar", p, "skryt", [...skryt].join(",")); } }, h("span", { class: "dot " + (t === "ink" ? "" : t) }), n))),
    telo, h("p", { class: "hint" }, "Export ICS lze importovat do Google Kalendáře. Přímé napojení na Google Kalendář se zapne až po schválení oprávnění."));
}

/* ======================= FIXACE ======================= */
export function fixace(r) {
  const p = r.parametry, dnes = App.dnes;
  if (p.id && !App._fixOtevrena) { App._fixOtevrena = true; setTimeout(() => { const f = App.data.fixace.find(x => x.id === p.id); (f ? fixaceSheet(f) : Promise.resolve()).finally(() => { App._fixOtevrena = false; const q = new URLSearchParams(p); q.delete("id"); history.replaceState(null, "", "#/fixace?" + q); }); }, 0); }
  let list = App.data.fixace.filter(f => f.konecFixace).slice().sort((a, b) => a.konecFixace < b.konecFixace ? -1 : 1);
  if (!p.vse) list = list.filter(f => f.konecFixace >= dnes);
  if (p.h) list = list.filter(f => vHorizontu(f.konecFixace, dnes, Number(p.h)));
  if (p.rok) list = list.filter(f => f.konecFixace.startsWith(p.rok));
  if (p.mes) list = list.filter(f => f.konecFixace.slice(5, 7) === p.mes);
  if (p.banka) list = list.filter(f => f.bankaId === p.banka);
  if (p.pece) list = list.filter(f => f.stavPece === p.pece);
  if (p.q) { const q = p.q.toLowerCase(); list = list.filter(f => (f.klientOznaceni + " " + f.mangoId + " " + (f.hypotekaId || "")).toLowerCase().includes(q)); }
  const roky = Array.from({ length: 7 }, (_, i) => String(Number(dnes.slice(0, 4)) + i));
  const vsechny = App.data.fixace.filter(f => f.konecFixace >= dnes), max = Math.max(1, ...roky.map(y => vsechny.filter(f => f.konecFixace.startsWith(y)).length));
  const graf = h("div", { class: "vbars", role: "list", "aria-label": "Budoucí fixace podle roku" }, roky.map(y => { const n = vsechny.filter(f => f.konecFixace.startsWith(y)).length;
    return h("div", { class: "c", role: "listitem", tabindex: "0", title: `${y}: ${n}`, onclick: () => nastavQ("#/fixace", { ...p, mes: "" }, "rok", p.rok === y ? "" : y), onkeydown: e => e.key === "Enter" && nastavQ("#/fixace", p, "rok", y) },
      h("b", {}, n), h("i", { style: { height: (n / max * 130) + "px", background: p.rok === y ? "var(--green)" : null } }), y); }));
  const exp = () => stahnout(`fixace-${dnes}.csv`, csv([["Klient", "Mango ID", "Hypotéka", "Banka", "Konec fixace", "Měsíců do konce", "Stav péče"], ...list.map(f => [f.klientOznaceni, f.mangoId, f.hypotekaId, App.banka(f.bankaId), fmt(f.konecFixace), mesicuDo(f.konecFixace, dnes), STAV_PECE[f.stavPece]])]), "text/csv");
  const skup = new Map(); for (const f of list) { const k = f.konecFixace.slice(0, 7); if (!skup.has(k)) skup.set(k, []); skup.get(k).push(f); }
  return h("div", { class: "stack" }, hlavicka("Fixace", "Dlouhodobá péče – hlídá i dokončené a archivované hypotéky.", h("button", { class: "btn", onclick: exp }, ico("download"), "Export filtru (CSV)")),
    h("div", { class: "cols" }, h("div", { class: "card" }, h("div", { class: "section-head" }, h("h2", {}, "Budoucí fixace podle roku")), graf),
      h("div", { class: "tiles", style: { gridTemplateColumns: "1fr 1fr" } },
        h("button", { class: "tile" + (p.h === "12" ? " orange" : ""), onclick: () => nastavQ("#/fixace", p, "h", p.h === "12" ? "" : "12") }, h("span", { class: "k" }, "Výhled 12 měsíců"), h("span", { class: "v" }, vsechny.filter(f => vHorizontu(f.konecFixace, dnes, 12)).length)),
        h("button", { class: "tile" + (p.h === "24" ? " orange" : ""), onclick: () => nastavQ("#/fixace", p, "h", p.h === "24" ? "" : "24") }, h("span", { class: "k" }, "Výhled 24 měsíců"), h("span", { class: "v" }, vsechny.filter(f => vHorizontu(f.konecFixace, dnes, 24)).length)),
        h("button", { class: "tile", onclick: () => nastavQ("#/fixace", p, "pece", p.pece === "k_osloveni" ? "" : "k_osloveni") }, h("span", { class: "k" }, "K oslovení"), h("span", { class: "v" }, vsechny.filter(f => f.stavPece === "k_osloveni").length)),
        h("button", { class: "tile", onclick: () => nastavQ("#/fixace", p, "pece", p.pece === "jednani" ? "" : "jednani") }, h("span", { class: "k" }, "Probíhá jednání"), h("span", { class: "v" }, vsechny.filter(f => f.stavPece === "jednani").length)))),
    h("div", { class: "row" }, vstup({ type: "search", placeholder: "Hledat klienta…", value: p.q || "", style: { maxWidth: "220px" }, onchange: e => nastavQ("#/fixace", p, "q", e.target.value) }),
      vyber([["", "Všechny roky"], ...roky.map(y => [y, y])], p.rok || "", { style: { width: "auto" }, onchange: e => nastavQ("#/fixace", p, "rok", e.target.value), "aria-label": "Rok" }),
      vyber([["", "Všechny měsíce"], ...MESICE.map((m, i) => [String(i + 1).padStart(2, "0"), m])], p.mes || "", { style: { width: "auto" }, onchange: e => nastavQ("#/fixace", p, "mes", e.target.value), "aria-label": "Měsíc" }),
      vyber([["", "Všechny banky"], ...App.kat.banky.map(b => [b.id, b.nazev])], p.banka || "", { style: { width: "auto" }, onchange: e => nastavQ("#/fixace", p, "banka", e.target.value), "aria-label": "Banka" }),
      vyber([["", "Všechny stavy péče"], ...Object.entries(STAV_PECE)], p.pece || "", { style: { width: "auto" }, onchange: e => nastavQ("#/fixace", p, "pece", e.target.value), "aria-label": "Stav péče" }),
      h("button", { class: "chip", "aria-pressed": String(!!p.vse), onclick: () => nastavQ("#/fixace", p, "vse", p.vse ? "" : "1") }, "Včetně minulých")),
    list.length ? [...skup].map(([m, l]) => h("div", { class: "card flush" }, h("div", { class: "section-head", style: { padding: "12px 14px 0" } }, h("h2", {}, `${MESICE[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`), tag(String(l.length))),
      h("table", { class: "tbl" }, h("tbody", {}, l.map(f => { const ms = aktualniMilnik(f.konecFixace, App.kat, dnes);
        return h("tr", { onclick: () => fixaceSheet(f) }, h("td", { class: "t" }, f.klientOznaceni, h("div", { class: "s" }, f.hypotekaId || "", f.mangoId ? " · Mango " + f.mangoId : "")), h("td", { class: "hide-m" }, App.banka(f.bankaId)),
          h("td", { class: "num" }, fmt(f.konecFixace), h("div", { class: "s" }, `za ${mesicuDo(f.konecFixace, dnes)} měs.`)), h("td", {}, ms ? tag(ms.nazev, ms.mesicu <= 3 ? "red" : ms.mesicu <= 6 ? "orange" : "accent") : null),
          h("td", {}, tag(STAV_PECE[f.stavPece], UZAVRENA_PECE.has(f.stavPece) ? "green" : ""))); }))))) : h("div", { class: "card" }, prazdne("Žádné fixace neodpovídají filtru")));
}
function fixaceSheet(f) {
  const a = App.admin, c = App.ctx();
  const st = vyber(Object.entries(STAV_PECE), f.stavPece, { disabled: !a }), zp = vyber([["telefon", "Telefon"], ["e-mail", "E-mail"], ["schuzka", "Schůzka"], ["sms", "SMS"]], "telefon"), pozn = vstup({ placeholder: "Výsledek kontaktu" });
  const novy = vstup({ type: "date" });
  const ms = milniky(f.konecFixace, App.kat);
  return sheet(`Fixace · ${f.klientOznaceni}`, [
    h("div", { class: "kv" }, [["Konec fixace", fmt(f.konecFixace)], ["Hypotéka", f.hypotekaId || "—"], ["Banka", App.banka(f.bankaId)], ["Mango ID", f.mangoId || "—"]].map(([k, v]) => h("div", {}, h("span", { class: "k" }, k), h("span", { class: "v" }, v)))),
    h("div", { class: "row" }, ms.map(m => tag(`${m.mesicu} m: ${fmt(m.datum)} – ${m.nazev}`, m.datum <= App.dnes ? "accent" : ""))),
    a ? h("div", { class: "grid3" }, pole("Stav péče", st), pole("Kontakt – způsob", zp), pole("Poznámka ke kontaktu", pozn)) : pole("Stav péče", st),
    h("details", { class: "box", open: (f.kontakty || []).length > 0 }, h("summary", {}, `Historie kontaktování (${(f.kontakty || []).length})`), h("div", { class: "inner" }, (f.kontakty || []).slice().reverse().map(k => h("div", { class: "small", style: { padding: "3px 0" } }, h("b", {}, fmtCas(k.kdy)), ` · ${k.zpusob} · ${App.jmeno(k.kdo)}${k.poznamka ? " – " + k.poznamka : ""}`)))),
    (f.historie || []).length ? h("details", { class: "box" }, h("summary", {}, `Předchozí fixace (${f.historie.length})`), h("div", { class: "inner" }, f.historie.map(z => h("div", { class: "small" }, `Konec ${fmt(z.konec)} – nahrazeno ${fmt(z.nahrazeno)}${z.poznamka ? " · " + z.poznamka : ""}`)))) : null,
    a ? h("div", { class: "card stack" }, h("b", {}, "Výsledek péče"), h("div", { class: "row" }, pole("Nová fixace u stávající banky – nový konec", novy),
      h("button", { type: "button", class: "btn", style: { alignSelf: "end" }, onclick: async () => { if (!novy.value) return toast("Zadej nové datum konce fixace."); if (await App.exec(A.novaFixace(c, f, novy.value), "Nová fixace uložena")) document.querySelector("dialog[open]")?._zavri(true); } }, "Uložit novou fixaci")),
      h("div", {}, h("button", { type: "button", class: "btn btn--primary", onclick: async () => { await App.exec(A.zmenitPeci(c, f, "refinancovani", { zpusob: "poznamka", poznamka: "Refinancování přes Hanku" })); document.querySelector("dialog[open]")?._zavri(true); App.go("#/nova?puvodni=" + (f.hypotekaId || "")); } }, "Refinancování přes Hanku – založit nový obchod"))) : null
  ], a ? { ulozit: () => App.exec(A.zmenitPeci(c, f, st.value, pozn.value.trim() ? { zpusob: zp.value, poznamka: pozn.value.trim() } : null), "Uloženo") } : {});
}

/* ======================= KNIHOVNA POSTUPŮ ======================= */
const KT = [["banky", "Banky"], ["prijmy", "Typy příjmů"], ["oceneni", "Ocenění"], ["ucely", "Účely"], ["spolecne", "Společné úkoly"], ["metodiky", "Bankovní metodiky"], ["urovne", "Samostatnost Lenky"], ["rezervy", "Termínové rezervy"], ["pravidla", "Pravidla a notifikace"], ["navody", "Pracovní návody"]];
const slug = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "polozka";
export function knihovna(r) {
  const a = App.admin, tab = r.parametry.t || (a ? "prijmy" : "navody");
  if (!App._kd || App._kdVerze !== App.kat.verze) { App._kd = JSON.parse(JSON.stringify(App.kat)); App._kdVerze = App.kat.verze; App._kdZmena = false; }
  const K = App._kd, zmena = () => { App._kdZmena = true; lista.hidden = false; };
  const lista = h("div", { class: "bulk", hidden: !App._kdZmena }, h("b", {}, "Neuložené změny šablon"), h("span", { class: "small" }, "Existující úkoly rozpracovaných hypoték se nezmění."),
    h("button", { class: "btn btn--s btn--green", onclick: async () => { const pop = vstup({ placeholder: "Co se změnilo (volitelné)" });
      await sheet("Uložit novou verzi šablon", [pole("Popis změny", pop)], { ulozit: async () => { if (await App.exec(A.ulozitKatalog(App.ctx(), K, pop.value), `Uložena verze ${(App.kat.verze || 1) + 1}`)) { App._kd = null; } } }); } }, "Uložit jako novou verzi"),
    h("button", { class: "btn btn--s", onclick: () => { App._kd = null; render(); } }, "Zahodit"));
  const dis = !a;
  const inp = (obj, k, at = {}) => { const el = vstup({ value: obj[k] ?? "", disabled: dis, ...at }); el.addEventListener("input", () => { obj[k] = at.type === "number" ? (el.value === "" ? null : Number(el.value)) : el.value; zmena(); }); return el; };
  const chk = (obj, k) => { const el = h("input", { type: "checkbox", checked: !!obj[k], disabled: dis }); el.addEventListener("change", () => { obj[k] = el.checked; zmena(); }); return el; };
  const sel = (obj, k, opts) => { const el = vyber(opts, obj[k] ?? "", { disabled: dis }); el.addEventListener("change", () => { obj[k] = el.value || null; zmena(); }); return el; };
  const editorPolozek = (polozky, prekresli) => h("div", { class: "tbl-wrap" }, h("table", { class: "tbl" },
    h("thead", {}, h("tr", {}, ["Název", "Typ", "Odpovědná", "Fáze", "Povinné", "Období (měs.)", "Termín (od / dní / prac.)", "Závisí na", "Neověřeno", "Instrukce", ""].map(t => h("th", {}, t)))),
    h("tbody", {}, polozky.map((p, i) => { p.termin = p.termin || null; const t = p.termin || {};
      const tod = vyber([["", "—"], ["zalozeni", "založení"], ["podpis", "podpis"], ["cerpani", "čerpání"], ["smluvni", "smluvní"]], t.od || "", { disabled: dis, style: { width: "100px" } });
      const tdn = vstup({ type: "number", value: t.dni ?? "", disabled: dis, style: { width: "70px" } }), tpr = h("input", { type: "checkbox", checked: !!t.pracovni, disabled: dis });
      const upT = () => { p.termin = tod.value ? { od: tod.value, dni: Number(tdn.value) || 0, pracovni: tpr.checked } : null; zmena(); };
      tod.onchange = upT; tdn.oninput = upT; tpr.onchange = upT;
      const zav = vstup({ value: (p.zavisiNa || []).join(", "), disabled: dis, style: { width: "150px" }, title: "Klíče položek, oddělené čárkou" }); zav.oninput = () => { p.zavisiNa = zav.value.split(",").map(s => s.trim()).filter(Boolean); zmena(); };
      return h("tr", { style: { cursor: "default" } }, h("td", {}, inp(p, "nazev", { style: { minWidth: "200px" } }), h("div", { class: "s" }, "klíč: " + p.klic)), h("td", {}, sel(p, "typ", [["ukol", "Úkol"], ["dokument", "Dokument"]])),
        h("td", {}, sel(p, "role", [["admin", "Hanka"], ["asistentka", "Lenka"]])), h("td", {}, sel(p, "faze", FAZE)), h("td", {}, chk(p, "povinne")), h("td", {}, inp(p, "obdobi", { type: "number", style: { width: "70px" } })),
        h("td", {}, h("div", { class: "row", style: { flexWrap: "nowrap", gap: "4px" } }, tod, tdn, tpr)), h("td", {}, zav), h("td", {}, chk(p, "navrh")), h("td", {}, inp(p, "instrukce", { style: { minWidth: "200px" } })),
        h("td", {}, a ? h("button", { class: "icon-btn", "aria-label": "Odebrat", onclick: () => { polozky.splice(i, 1); zmena(); prekresli(); } }, ico("trash")) : null)); }))),
    a ? h("button", { class: "btn btn--s", style: { margin: "10px" }, onclick: async () => { const n = await zeptej("Nová položka", "Název"); if (!n) return; polozky.push({ klic: slug(n) + "_" + Date.now().toString(36).slice(-3), nazev: n, typ: "dokument", role: "admin", faze: "podklady", povinne: true, instrukce: "", navrh: true }); zmena(); prekresli(); } }, ico("plus"), "Přidat položku") : null);
  const box = h("div", { class: "stack" }); const prekresli = () => { box.innerHTML = ""; box.append(sekce()); };
  const skupinovyEditor = (pole, extra) => h("div", { class: "stack" }, K[pole].map((g, gi) => h("details", { class: "box" }, h("summary", {}, g.nazev, g.citlive ? tag("citlivé", "orange") : null, h("span", { class: "tag" }, `${g.polozky.length} položek`)),
    h("div", { class: "inner stack" }, h("div", { class: "grid3" }, pole === "ucely" || pole === "prijmy" || pole === "oceneni" ? h("label", { class: "lbl" }, "Název", inp(g, "nazev")) : null, extra ? extra(g) : null,
      a ? h("button", { class: "btn btn--s btn--danger", style: { alignSelf: "end" }, onclick: async () => { if (await potvrdit(`Odebrat „${g.nazev}“ z šablon? Existující hypotéky to neovlivní.`, { nebezpecne: true })) { K[pole].splice(gi, 1); zmena(); prekresli(); } } }, "Odebrat") : null),
      editorPolozek(g.polozky, prekresli)))),
    a ? h("button", { class: "btn", onclick: async () => { const n = await zeptej("Přidat", "Název"); if (!n) return; K[pole].push({ klic: slug(n), nazev: n, polozky: [], ...(pole === "prijmy" ? { citlive: false } : {}), ...(pole === "ucely" ? { cerpani: "jednorazove" } : {}), ...(pole === "oceneni" ? { fotky: [] } : {}) }); zmena(); prekresli(); } }, ico("plus"), "Přidat") : null);
  const sekce = () => {
    switch (tab) {
      case "banky": return h("div", { class: "card flush" }, h("table", { class: "tbl" }, h("thead", {}, h("tr", {}, ["Banka", "Aktivní", "Poznámka"].map(t => h("th", {}, t)))),
        h("tbody", {}, K.banky.map(b => h("tr", { style: { cursor: "default" } }, h("td", {}, inp(b, "nazev")), h("td", {}, chk(b, "aktivni")), h("td", {}, inp(b, "poznamka")))))),
        a ? h("button", { class: "btn btn--s", style: { margin: "10px" }, onclick: async () => { const n = await zeptej("Nová banka", "Název banky"); if (n) { K.banky.push({ id: "b" + noveId(), nazev: n, aktivni: true, poznamka: "" }); zmena(); prekresli(); } } }, ico("plus"), "Přidat banku") : null);
      case "prijmy": return h("div", { class: "stack" }, h("p", { class: "hint" }, "Výchozí podklady jsou NÁVRHY, ne ověřené požadavky bank. Pravidla konkrétní banky zadej v Bankovních metodikách."), skupinovyEditor("prijmy", g => h("label", { class: "lbl inline", style: { alignSelf: "end" } }, chk(g, "citlive"), "Citlivý příjem (vidí jen Hanka)")));
      case "oceneni": return skupinovyEditor("oceneni", g => { const t = h("textarea", { class: "field", disabled: dis }, (g.fotky || []).join("\n")); t.oninput = () => { g.fotky = t.value.split("\n").map(s => s.trim()).filter(Boolean); zmena(); }; return h("label", { class: "lbl", style: { gridColumn: "span 2" } }, "Požadované fotografie (jedna na řádek)", t); });
      case "ucely": return skupinovyEditor("ucely", g => h("label", { class: "lbl" }, "Výchozí čerpání", sel(g, "cerpani", [["jednorazove", "Jednorázové"], ["postupne", "Postupné"]])));
      case "spolecne": return h("div", { class: "card flush" }, editorPolozek(K.spolecne, prekresli));
      case "metodiky": return metodikyEditor(K, a, zmena, prekresli, editorPolozek, inp, chk, sel);
      case "urovne": {
        const klice = new Map(); for (const s of [K.spolecne, ...K.ucely.map(u => u.polozky), ...K.prijmy.map(p => p.polozky), ...K.oceneni.map(o => o.polozky)]) for (const p of s) if (p.role === "asistentka") klice.set(p.klic, p.nazev);
        return h("div", { class: "stack" }, h("p", { class: "hint" }, "Úroveň určuje skutečný workflow: Zaškolení a Ke schválení = Lenka nemůže úkol dokončit, jen požádat o schválení (hlídá to server). Samostatně = dokončí sama, Hanka dostane informaci. Plná odpovědnost = bez informování."),
          h("div", { class: "card flush" }, h("table", { class: "tbl" }, h("thead", {}, h("tr", {}, ["Typ úkolu", "Úroveň", ""].map(t => h("th", {}, t)))), h("tbody", {}, [...klice].map(([k, n]) => {
            const s = vyber(UROVNE.map(([v, t]) => [v, t]), urovenPro(K, k), { disabled: dis }); s.onchange = () => { K.urovne[k] = s.value; zmena(); };
            return h("tr", { style: { cursor: "default" } }, h("td", { class: "t" }, n), h("td", {}, s), h("td", {}, a ? h("button", { class: "btn btn--s", title: "Přenést uloženou úroveň na otevřené úkoly Lenky", onclick: async () => { const ops = A.prenestUroven(App.ctx(), k, s.value); if (!ops.length) return toast("Žádné otevřené úkoly tohoto typu."); await App.exec(ops, `Upraveno ${ops.length} otevřených úkolů`); } }, "Použít na otevřené") : null));
          })))), h("label", { class: "lbl" }, "Výchozí úroveň pro ostatní úkoly Lenky", sel(K, "urovenVychozi", UROVNE.map(([v, t]) => [v, t]))));
      }
      case "rezervy": {
        const R = K.rezervy, J = [["dny", "kalendářní dny"], ["pracovni", "pracovní dny"], ["mesice", "měsíce"]];
        const radek = (o, k, t) => { o[k] = o[k] || { hodnota: 0, jednotka: "dny" }; return h("tr", { style: { cursor: "default" } }, h("td", {}, t), h("td", {}, inp(o[k], "hodnota", { type: "number", style: { width: "90px" } })), h("td", {}, sel(o[k], "jednotka", J))); };
        const tab2 = (o, titul) => h("div", { class: "card flush" }, h("div", { class: "section-head", style: { padding: "12px 14px 0" } }, h("h2", {}, titul)), h("table", { class: "tbl" }, h("tbody", {}, radek(o, "upozorneni", "Upozornění předem"), radek(o, "bezpecny", "Interní bezpečný termín"), radek(o, "krajni", "Interní krajní termín (kritické)"))));
        const bk = Object.keys(R.banky || {});
        return h("div", { class: "stack" }, h("p", { class: "hint" }, "Hančina interní pravidla – ne univerzální lhůty bank. Termín, který padne na víkend nebo svátek, se posune na předchozí pracovní den."),
          h("div", { class: "cols3" }, tab2(R.smluvni, "Ke smluvnímu termínu čerpání"), tab2(R.klient, "K ideálnímu termínu klienta")),
          h("div", { class: "card stack" }, h("b", {}, "Individuální lhůty bank"), bk.map(id => h("div", { class: "row" }, tag(App.banka(id), "accent"), tab2(R.banky[id].smluvni = R.banky[id].smluvni || {}, "Smluvní – " + App.banka(id)),
            a ? h("button", { class: "btn btn--s btn--danger", onclick: () => { delete R.banky[id]; zmena(); prekresli(); } }, "Odebrat") : null)),
            a ? h("div", { class: "row" }, (() => { const s = vyber(K.banky.filter(b => !bk.includes(b.id)).map(b => [b.id, b.nazev]), ""); return [s, h("button", { class: "btn btn--s", onclick: () => { R.banky = R.banky || {}; R.banky[s.value] = { smluvni: JSON.parse(JSON.stringify(R.smluvni)) }; zmena(); prekresli(); } }, ico("plus"), "Přidat lhůty banky")]; })()) : null));
      }
      case "pravidla": {
        const P = K.pravidla;
        return h("div", { class: "stack" }, h("div", { class: "card form" }, h("div", { class: "grid3" },
          h("label", { class: "lbl" }, "Dlouho neaktualizovaná hypotéka po (dnech)", inp(P, "neaktualizovanoDni", { type: "number" })), h("label", { class: "lbl" }, "Upozornit na podpis (dní předem)", inp(P, "podpisPredemDni", { type: "number" })),
          h("label", { class: "lbl" }, "Výchozí interval urgence (prac. dní)", inp(P, "urgenceVychoziDni", { type: "number" })), h("label", { class: "lbl" }, "Připomenout zálohu po (dnech)", inp(P, "zalohaDni", { type: "number" })),
          h("label", { class: "lbl" }, "Retenční lhůta archivu (roky)", inp(P, "retenceLet", { type: "number" }))),
          h("label", { class: "lbl inline" }, chk(P, "evidovatCastky"), "Evidovat částky hypotéky a čerpání (zapni jen po schválení z hlediska ochrany údajů)")),
          h("div", { class: "card flush" }, h("div", { class: "section-head", style: { padding: "12px 14px 0" } }, h("h2", {}, "Harmonogram péče o fixace")), h("table", { class: "tbl" }, h("tbody", {}, K.fixace.milniky.map((m, i) => h("tr", { style: { cursor: "default" } }, h("td", {}, inp(m, "mesicu", { type: "number", style: { width: "80px" } }), " měsíců předem"), h("td", {}, inp(m, "nazev")),
            h("td", {}, a ? h("button", { class: "icon-btn", "aria-label": "Odebrat", onclick: () => { K.fixace.milniky.splice(i, 1); zmena(); prekresli(); } }, ico("trash")) : null))))),
            a ? h("button", { class: "btn btn--s", style: { margin: "10px" }, onclick: () => { K.fixace.milniky.push({ mesicu: 2, nazev: "Nový milník" }); zmena(); prekresli(); } }, ico("plus"), "Přidat milník") : null),
          h("p", { class: "hint" }, "Notifikace: plánovaná úloha na serveru jednou denně vytvoří upozornění podle těchto pravidel (termíny čerpání, podpisy, podmínky po čerpání, urgence, fixace, obchody bez kroku, neaktualizované, připravené k uzavření, záloha) a ranní souhrn. Každé upozornění se vytvoří jen jednou."));
      }
      case "navody": return h("div", { class: "stack" }, K.navody.map((n, i) => h("details", { class: "box", open: !a }, h("summary", {}, n.nazev), h("div", { class: "inner stack" }, a ? inp(n, "nazev") : null,
        a ? (() => { const t = h("textarea", { class: "field", style: { minHeight: "140px" } }, n.text); t.oninput = () => { n.text = t.value; zmena(); }; return t; })() : h("div", { style: { whiteSpace: "pre-line" } }, n.text),
        a ? h("button", { class: "btn btn--s btn--danger", onclick: () => { K.navody.splice(i, 1); zmena(); prekresli(); } }, "Odebrat návod") : null))),
        a ? h("button", { class: "btn", onclick: () => { K.navody.push({ id: noveId("n"), nazev: "Nový návod", text: "" }); zmena(); prekresli(); } }, ico("plus"), "Přidat návod") : null);
    }
    return h("div");
  };
  prekresli();
  return h("div", { class: "stack" }, hlavicka("Knihovna postupů", `Verze šablon ${App.kat.verze || 1}${App.kat.zmeneno ? " · změněno " + fmtCas(App.kat.zmeneno) + " (" + App.jmeno(App.kat.zmenil) + ")" : ""}${a ? "" : " · jen pro čtení"}`),
    h("div", { class: "tabs" }, KT.filter(([k]) => a || ["navody", "urovne", "prijmy", "oceneni", "ucely", "spolecne", "metodiky"].includes(k)).map(([k, n]) => h("button", { "aria-selected": String(k === tab), onclick: () => App.go("#/knihovna?t=" + k) }, n))), box, lista);
}

function metodikyEditor(K, a, zmena, prekresli, editorPolozek, inp, chk, sel) {
  K.metodiky = K.metodiky || [];
  const klicePro = m => m.oblast === "oceneni" ? K.oceneni.map(o => [o.klic, o.nazev]) : K.prijmy.map(p => [p.klic, p.nazev]);
  return h("div", { class: "stack" }, h("p", { class: "hint" }, "Matice banka × oblast × způsob/typ příjmu × typ nemovitosti. Zadávej jen ověřené informace – neověřená pravidla zůstávají jako „návrh k ověření“. Žádné metodiky nejsou předvyplněné."),
    K.metodiky.length ? K.metodiky.map((m, i) => { m.upravy = m.upravy || {}; m.doplnit = m.doplnit || [];
      const zaklad = (m.oblast === "oceneni" ? K.oceneni : K.prijmy).find(x => x.klic === m.klic)?.polozky || [];
      return h("details", { class: "box" }, h("summary", {}, App.banka(m.bankaId), " · ", m.oblast === "oceneni" ? "Ocenění" : "Příjem", ": ", (klicePro(m).find(([k]) => k === m.klic) || [, m.klic])[1], m.typNemovitosti && m.typNemovitosti !== "*" ? " · " + m.typNemovitosti : "",
        m.overeno ? tag("ověřeno", "green") : tag("návrh k ověření", "orange"), m.aktivni === false ? tag("neaktivní") : null),
        h("div", { class: "inner stack" }, h("div", { class: "grid3" }, h("label", { class: "lbl" }, "Banka", sel(m, "bankaId", K.banky.map(b => [b.id, b.nazev]))), h("label", { class: "lbl" }, "Oblast", sel(m, "oblast", [["prijem", "Příjem"], ["oceneni", "Ocenění"]])),
          h("label", { class: "lbl" }, "Typ příjmu / způsob ocenění", sel(m, "klic", klicePro(m))), h("label", { class: "lbl" }, "Typ nemovitosti", sel(m, "typNemovitosti", [["*", "Všechny"], ...(K.typyNemovitosti || []).map(t => [t.klic, t.nazev])])),
          h("label", { class: "lbl" }, "Zdroj metodiky", inp(m, "zdroj", { placeholder: "Např. metodika banky v. 2026/3" })), h("label", { class: "lbl" }, "Platnost od", inp(m, "platnostOd", { type: "date" })),
          h("label", { class: "lbl" }, "Datum posledního ověření", inp(m, "overenoDne", { type: "date" })), h("label", { class: "lbl inline", style: { alignSelf: "end" } }, chk(m, "overeno"), "Ověřeno"), h("label", { class: "lbl inline", style: { alignSelf: "end" } }, chk(m, "aktivni"), "Aktivní")),
          h("label", { class: "lbl" }, "Specifické požadavky banky / poznámka", inp(m, "poznamka")),
          zaklad.length ? h("div", { class: "card flush" }, h("div", { class: "section-head", style: { padding: "10px 12px 0" } }, h("h2", {}, "Úpravy výchozích podkladů")), h("table", { class: "tbl" }, h("thead", {}, h("tr", {}, ["Podklad", "Vyřadit", "Povinné", "Období", "Instrukce banky"].map(t => h("th", {}, t)))),
            h("tbody", {}, zaklad.map(z => { const u = m.upravy[z.klic] = m.upravy[z.klic] || {}; m.vyrazit = m.vyrazit || [];
              const vy = h("input", { type: "checkbox", checked: m.vyrazit.includes(z.klic), disabled: !a }); vy.onchange = () => { m.vyrazit = vy.checked ? [...m.vyrazit, z.klic] : m.vyrazit.filter(k => k !== z.klic); zmena(); };
              const pv = vyber([["", "beze změny"], ["1", "ano"], ["0", "ne"]], u.povinne == null ? "" : u.povinne ? "1" : "0", { disabled: !a }); pv.onchange = () => { if (pv.value === "") delete u.povinne; else u.povinne = pv.value === "1"; zmena(); };
              return h("tr", { style: { cursor: "default" } }, h("td", {}, z.nazev), h("td", {}, vy), h("td", {}, pv), h("td", {}, inp(u, "obdobi", { type: "number", style: { width: "70px" }, placeholder: z.obdobi || "" })), h("td", {}, inp(u, "instrukce", { placeholder: z.instrukce || "" }))); })))) : null,
          h("div", { class: "card flush" }, h("div", { class: "section-head", style: { padding: "10px 12px 0" } }, h("h2", {}, "Další podklady banky")), editorPolozek(m.doplnit, prekresli)),
          a ? h("button", { class: "btn btn--s btn--danger", onclick: () => { K.metodiky.splice(i, 1); zmena(); prekresli(); } }, "Odebrat metodiku") : null)); }) : h("div", { class: "card" }, prazdne("Zatím žádné bankovní metodiky")),
    a ? h("button", { class: "btn", onclick: () => { K.metodiky.push({ id: noveId("m"), bankaId: K.banky[0].id, oblast: "prijem", klic: K.prijmy[0].klic, typNemovitosti: "*", upravy: {}, vyrazit: [], doplnit: [], overeno: false, aktivni: true, zdroj: "", overenoDne: null, platnostOd: null, poznamka: "" }); zmena(); prekresli(); } }, ico("plus"), "Přidat metodiku") : null);
}

/* ======================= NASTAVENÍ ======================= */
export function nastaveni() {
  const a = App.admin, demo = App.store.rezim !== "ostry";
  const tema = (() => { try { return localStorage.getItem("hub-tema") || "auto"; } catch (e) { return "auto"; } })();
  const sekce = (t, ...o) => h("section", { class: "card stack" }, h("h2", {}, t), ...o);
  const exp = {
    hypoteky: () => stahnout(`hypoteky-${App.dnes}.csv`, csv([["ID", "Klient", "Mango ID", "Banka", "Účel", "Fáze", "Stav", "Typ čerpání", "První kontakt", "Podání žádosti", "Schváleno", "Plánovaný podpis", "Skutečný podpis", "Ideální čerpání", "Smluvní čerpání", "Vyčerpáno", "Konec fixace", "Odpovědná", "Otevřené úkoly", "Aktualizováno"],
      ...App.data.hypoteky.map(x => [x.id, x.klientOznaceni, x.mangoId, App.banka(x.bankaId), (x.ucely || []).map(u => App.ucel(u)).join(" + "), FAZE_NAZEV[x.faze], x.stav, x.typCerpani, fmt(x.datumKontaktu), fmt(x.datumZadosti), fmt(x.datumSchvaleni), fmt(x.podpisPlan), fmt(x.podpisSkutecny), fmt(x.idealniCerpani), fmt(x.smluvniCerpani), fmt(x.vycerpanoDne), fmt(x.konecFixace), App.jmeno(x.odpovedna), App.idx().get(x.id)?.otevrene.length ?? "", fmtCas(x.aktualizovano)])]), "text/csv"),
    ukoly: () => stahnout(`ukoly-${App.dnes}.csv`, csv([["ID úkolu", "Hypotéka", "Klient", "Název", "Stav", "Odpovědná", "Termín", "Povinný", "Vyžaduje schválení", "Fáze", "Zdroj", "Dokončeno"],
      ...App.data.ukoly.map(u => [u.id, u.hypotekaId, u.klientOznaceni, u.nazev, STAV_UKOLU_NAZEV[u.stav], App.jmeno(u.odpovedna), fmt(u.termin), u.povinne ? "ano" : "ne", u.vyzadujeSchvaleni ? "ano" : "ne", FAZE_NAZEV[u.faze], u.zdroj, u.dokonceno ? fmtCas(u.dokonceno) : ""])]), "text/csv"),
    fixace: () => stahnout(`fixace-${App.dnes}.csv`, csv([["Klient", "Mango ID", "Hypotéka", "Banka", "Konec fixace", "Stav péče"], ...App.data.fixace.map(f => [f.klientOznaceni, f.mangoId, f.hypotekaId, App.banka(f.bankaId), fmt(f.konecFixace), STAV_PECE[f.stavPece]])]), "text/csv")
  };
  const zaloha = async () => { try { const z = await App.store.celaZaloha(); stahnout(`hub-zaloha-${App.dnes}.json`, JSON.stringify(z, null, 1), "application/json"); await App.exec([{ op: "set", kol: "meta", id: "org", data: { ...(App.data.meta.org || {}), posledniZaloha: new Date().toISOString() } }], "Záloha stažena – ulož ji na bezpečné místo"); } catch (e) { chyba(e); } };
  const obnova = () => { const f = h("input", { type: "file", accept: ".json,application/json" }); f.onchange = async () => {
    try { const z = JSON.parse(await f.files[0].text()); if (!z.hypoteky || !z.verze) throw new Error("Soubor není záloha HUBu.");
      if (!(await potvrdit(`Obnovit ze zálohy z ${fmtCas(z.vytvoreno)}?\n${z.hypoteky.length} hypoték, ${(z.ukoly || []).length} úkolů.\nZáznamy se stejným ID se přepíšou, ostatní zůstanou.`, { ok: "Obnovit", nebezpecne: true }))) return;
      const ops = []; for (const k of ["hypoteky", "ukoly", "cerpani", "podminky", "fixace", "klienti", "urgence", "komentare", "audit"]) for (const d of z[k] || []) ops.push({ op: "set", kol: k, id: d.id, data: ["urgence", "komentare", "audit"].includes(k) ? { ...d, obnoveno: true } : d });
      /* čítač ID: nikdy níž, než je nejvyšší obnovené ID (jinak by nová hypotéka přepsala obnovenou) */
      const citac = { ...(App.data.meta.citac || {}) };
      for (const x of z.hypoteky) { const m = /^H-(\d{4})-(\d+)$/.exec(x.id); if (m) citac[m[1]] = Math.max(citac[m[1]] || 0, Number(m[2])); }
      ops.push({ op: "set", kol: "meta", id: "citac", data: citac });
      for (const [id, d] of Object.entries(z.interni || {})) ops.push({ op: "set", kol: "interni", id, data: d });
      const kat = Array.isArray(z.meta) ? z.meta.find(m => m.id === "katalog") : z.meta?.katalog; if (kat) ops.push({ op: "set", kol: "meta", id: "katalog", data: kat });
      await App.exec(ops, `Obnoveno ${ops.length} záznamů`);
    } catch (e) { chyba(e); } }; f.click(); };
  const cast = h("div", { class: "stack" });
  /* tým */
  if (a && !demo) App.store.pozvanky().then(p => { cast.innerHTML = ""; cast.append(p.length ? h("div", {}, h("b", { class: "small" }, "Čekající pozvánky"), p.map(x => h("div", { class: "small" }, `${x.email} – ${x.role === "admin" ? "admin" : "asistentka"}`))) : ""); }).catch(() => {});
  const pozvat = async () => { const e = vstup({ type: "email", required: true, placeholder: "lenka@gmail.com" }), j = vstup({ required: true, placeholder: "Lenka" }), r = vyber([["asistentka", "Asistentka"], ["admin", "Administrátor"]], "asistentka");
    await sheet("Pozvat členku týmu", [h("p", { class: "hint" }, "Registrace je jen na pozvánku. Pozvaná se přihlásí Google účtem s tímto e-mailem a role se jí přidělí automaticky."), pole("E-mail Google účtu", e), h("div", { class: "grid2" }, pole("Jméno", j), pole("Role", r))],
      { ulozit: async () => { await App.store.pozvat(e.value.trim(), r.value, j.value.trim()); toast("Pozvánka vytvořena"); render(); }, ulozitText: "Pozvat" }); };
  const retence = App.kat.pravidla?.retenceLet ?? 10, poRetenci = App.data.hypoteky.filter(x => (x.stav === "dokonceno" || x.stav === "zruseno") && (x.uzavreno || x.aktualizovano) && rozdilDni((x.uzavreno || x.aktualizovano).slice(0, 10), App.dnes) > retence * 365);
  const smazat = async x => { const t = vstup({ required: true, placeholder: x.id });
    await sheet("Bezpečně odstranit", [h("p", {}, `Trvale smaže ${x.id} včetně úkolů, čerpání, podmínek, fixace, komentářů a historie. Nelze vrátit (kromě obnovy ze zálohy).`), pole(`Pro potvrzení napiš ${x.id}`, t)],
      { ulozit: async () => { if (t.value.trim() !== x.id) { toast("ID nesouhlasí.", { err: true }); return false; } const arch = await App.store.nactiArchivUkoly(x.id); return App.exec(A.smazatHypoteku(App.ctx(), x, arch), "Odstraněno"); }, ulozitText: "Trvale odstranit", nebezpecne: true }); };
  return h("div", { class: "stack", style: { maxWidth: "980px" } }, hlavicka("Nastavení"),
    sekce("Vzhled", seg([["auto", "Podle systému"], ["light", "Světlý"], ["dark", "Tmavý"]], tema, v => { nastavTema(v); render(); })),
    sekce("Tým", h("div", { class: "stack" }, App.clenove.map(c => h("div", { class: "row" }, h("span", { class: "avatar" + (c.role === "asistentka" ? " lenka" : "") }, (c.jmeno || "?")[0]), h("b", {}, c.jmeno), h("span", { class: "muted small" }, c.email), tag(c.role === "admin" ? "Administrátor" : "Asistentka", c.role === "admin" ? "accent" : "green"), c.aktivni === false ? tag("deaktivována", "red") : null,
      a && !demo && c.uid !== App.uid ? h("button", { class: "btn btn--s", onclick: () => App.exec([{ op: "update", kol: "clenove", id: c.uid, data: { aktivni: c.aktivni === false } }], "Uloženo").then(render) }, c.aktivni === false ? "Aktivovat" : "Deaktivovat") : null))),
      cast, a && !demo ? h("div", {}, h("button", { class: "btn", onclick: pozvat }, ico("plus"), "Pozvat")) : demo ? h("p", { class: "hint" }, "V demu jsou dvě fiktivní uživatelky – přepínáš je nahoře v oranžové liště.") : null),
    sekce("E-mailové notifikace", (() => { const sw = h("input", { type: "checkbox", "aria-label": "Ranní souhrn e-mailem" });
      App.store.nastaveniEmail().then(d => { sw.checked = !!d.ranniSouhrn; }).catch(() => {});
      sw.onchange = () => App.store.ulozNastaveniEmail({ ranniSouhrn: sw.checked }).then(() => toast(sw.checked ? "Ranní souhrn e-mailem zapnut" : "Vypnuto")).catch(chyba);
      return h("label", { class: "lbl inline" }, sw, "Posílat mi ranní souhrn e-mailem"); })(),
      h("p", { class: "hint" }, "Funguje jen po nastavení schváleného poskytovatele e-mailů na serveru (docs/AUTOMATIZACE.md). Klientům appka nikdy nic neposílá – návrhy urgencí jen připraví ke kontrole.")),
    sekce("Export", h("div", { class: "row" }, h("button", { class: "btn", onclick: exp.hypoteky }, ico("download"), "Hypotéky (CSV)"), h("button", { class: "btn", onclick: exp.ukoly }, ico("download"), "Úkoly (CSV)"), h("button", { class: "btn", onclick: exp.fixace }, ico("download"), "Fixace (CSV)")),
      h("p", { class: "hint" }, "CSV se středníkem a UTF-8 – otevře se správně v českém Excelu i Google Sheets.")),
    a ? sekce("Import z Google Sheets / Excelu", h("p", { class: "hint" }, "Nahraj CSV nebo XLSX se stávajícími hypotékami. Před uložením uvidíš náhled, namapuješ sloupce a appka zkontroluje povinné údaje, duplicity a termíny."), h("div", {}, h("button", { class: "btn", onclick: importSheet }, ico("upload"), "Importovat soubor"))) : null,
    a ? sekce("Zálohy a obnova", h("p", { class: "hint" }, `Poslední záloha: ${App.data.meta.org?.posledniZaloha ? fmtCas(App.data.meta.org.posledniZaloha) : "zatím žádná"}. Záloha obsahuje všechna data včetně citlivých – ulož ji jen na šifrované úložiště.`),
      h("div", { class: "row" }, h("button", { class: "btn btn--primary", onclick: zaloha }, ico("download"), "Stáhnout úplnou zálohu (JSON)"), h("button", { class: "btn", onclick: obnova }, ico("upload"), "Obnovit ze zálohy"))) : null,
    a ? sekce("Retence a bezpečné odstranění", h("p", { class: "hint" }, `Retenční lhůta: ${retence} let od uzavření (nastavíš v Knihovně postupů → Pravidla). Nic se nemaže automaticky.`),
      poRetenci.length ? poRetenci.map(x => h("div", { class: "row" }, h("b", {}, x.id), x.klientOznaceni, h("span", { class: "muted small" }, "uzavřeno " + fmt(x.uzavreno)), h("button", { class: "btn btn--s btn--danger", onclick: () => smazat(x) }, "Bezpečně odstranit"))) : h("p", { class: "small" }, "Žádné obchody po retenční lhůtě."),
      h("details", { class: "box" }, h("summary", {}, "Odstranit konkrétní obchod dřív"), h("div", { class: "inner" }, vyber([["", "— vyber —"], ...App.data.hypoteky.filter(x => x.stav !== "aktivni").map(x => [x.id, `${x.id} · ${x.klientOznaceni}`])], "", { onchange: e => { const x = App.hyp(e.target.value); if (x) smazat(x); } })))) : null,
    demo ? sekce("Demo", h("p", { class: "hint" }, "Demo běží jen v tomto prohlížeči s fiktivními daty. Ostrá data jsou oddělená (Firebase, /orgs/hub)."), h("div", {}, h("button", { class: "btn btn--danger", onclick: async () => { if (await potvrdit("Obnovit demo data do výchozího stavu? Smaže změny v demu.", { nebezpecne: true, ok: "Obnovit demo" })) { App.store.resetDemo(); App.go("#/"); } } }, "Resetovat demo data"),
      App.store.rezim === "demo" ? h("button", { class: "btn", style: { marginLeft: "8px" }, onclick: () => { try { sessionStorage.removeItem("hub-rezim"); } catch (e) { /* nic */ } location.href = location.pathname; } }, "Odejít z dema") : null)) : null,
    sekce("Ochrana údajů", h("p", { class: "small" }, "Mango zůstává hlavním systémem pro osobní údaje klientů. HUB eviduje jen Mango ID, ID hypotéky, označení klienta a údaje potřebné pro řízení práce. Neukládej rodná čísla, čísla dokladů, skeny, kompletní smlouvy, výpisy, přístupy do bank a datových schránek ani provize."),
      h("p", { class: "hint" }, "Appka sama nesplňuje GDPR – podklady pro posouzení jsou v docs/BEZPECNOST.md. Typy příjmů a podklady k citlivým příjmům vidí jen Hanka (vynuceno pravidly databáze)."),
      h("p", { class: "hint" }, `Režim: ${App.store.rezim === "ostry" ? "ostrý provoz" : App.store.rezim === "demo-server" ? "serverové demo" : "lokální demo"} · verze šablon ${App.kat.verze || 1}`)));
}

/* ---------- import CSV / XLSX ---------- */
export function parseCSV(text) {
  const t = text.replace(/^﻿/, ""), prvni = t.split(/\r?\n/)[0] || "", dl = (prvni.match(/;/g) || []).length >= (prvni.match(/,/g) || []).length ? ";" : (prvni.includes("\t") ? "\t" : ",");
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === dl) { row.push(cell); cell = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; } else cell += c; }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim()));
}
export function parseDatum(v) {
  if (v == null || v === "") return null;
  if (v instanceof Date) return isNaN(v) ? undefined : v.toISOString().slice(0, 10);
  const s = String(v).trim(); let m;
  if ((m = s.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})$/))) { const d = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; return jeDatum(d) ? d : undefined; }
  if ((m = s.match(/^(\d{4})-(\d{2})-(\d{2})/))) return jeDatum(m[0]) ? m[0] : undefined;
  if (/^\d{5}$/.test(s)) { const d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 864e5); return d.toISOString().slice(0, 10); } /* sériové číslo Excelu */
  return undefined;
}
const CILE = [["klientOznaceni", "Klient (označení) *"], ["mangoId", "Mango ID"], ["banka", "Banka *"], ["ucel", "Účel"], ["faze", "Fáze"], ["datumKontaktu", "První kontakt"], ["podpisPlan", "Plánovaný podpis"], ["podpisSkutecny", "Skutečný podpis"],
  ["idealniCerpani", "Ideální termín čerpání"], ["smluvniCerpani", "Smluvní termín čerpání"], ["konecFixace", "Konec fixace"], ["poznamky", "Poznámky"]];
const DATUMOVE = new Set(["datumKontaktu", "podpisPlan", "podpisSkutecny", "idealniCerpani", "smluvniCerpani", "konecFixace"]);
export function validujImport(rows, mapa, kat, existujici) {
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
  const out = [], seen = new Set();
  rows.forEach((r, i) => {
    const g = k => mapa[k] != null && mapa[k] !== "" ? r[Number(mapa[k])] : null, chyby = [], v = {};
    for (const [k] of CILE) v[k] = g(k);
    if (!String(v.klientOznaceni || "").trim()) chyby.push("chybí klient");
    const b = kat.banky.find(b => norm(b.nazev) === norm(v.banka) || norm(b.nazev).includes(norm(v.banka)) && norm(v.banka).length > 2);
    if (!b) chyby.push(`neznámá banka „${v.banka || ""}“`); else v.bankaId = b.id;
    const u = kat.ucely.find(u => norm(u.nazev) === norm(v.ucel) || u.klic === norm(v.ucel) || norm(u.nazev).startsWith(norm(v.ucel)) && norm(v.ucel).length > 2);
    v.ucely = [u ? u.klic : "koupe"]; if (v.ucel && !u) chyby.push(`neznámý účel „${v.ucel}“ (použije se Koupě)`);
    const f = FAZE.find(([k, n]) => norm(n) === norm(v.faze) || k === norm(v.faze));
    v.faze = f ? f[0] : "podklady"; if (v.faze === "dokonceno") v.faze = "po_cerpani";
    for (const k of DATUMOVE) { const d = parseDatum(v[k]); if (d === undefined) { chyby.push(`neplatné datum ${k}: „${v[k]}“`); v[k] = null; } else v[k] = d; }
    const klic = norm(v.mangoId || v.klientOznaceni) + "|" + v.ucely[0] + "|" + v.bankaId;
    if (seen.has(klic)) chyby.push("duplicita v souboru"); seen.add(klic);
    if (existujici.some(x => (v.mangoId && x.mangoId === v.mangoId || norm(x.klientOznaceni) === norm(v.klientOznaceni)) && x.bankaId === v.bankaId && (x.ucely || []).includes(v.ucely[0]))) chyby.push("pravděpodobně už v HUBu existuje");
    const tvrde = chyby.filter(c => !c.includes("použije se"));
    out.push({ radek: i + 2, data: v, chyby, ok: tvrde.length === 0 });
  });
  return out;
}
async function importSheet() {
  const f = h("input", { type: "file", accept: ".csv,.txt,.xlsx" }), krok = h("div", { class: "stack" });
  let rows = null, hlav = [];
  f.onchange = async () => {
    try {
      const soubor = f.files[0];
      if (/\.xlsx$/i.test(soubor.name)) { await new Promise((res, rej) => { if (window.readXlsxFile) return res(); const s = h("script", { src: "https://cdn.jsdelivr.net/npm/read-excel-file@5.8.0/bundle/read-excel-file.min.js", onload: res, onerror: () => rej(new Error("Knihovnu pro XLSX se nepodařilo načíst – ulož soubor jako CSV.")) }); document.head.append(s); }); rows = await window.readXlsxFile(soubor); }
      else rows = parseCSV(await soubor.text());
      if (rows.length < 2) throw new Error("Soubor nemá data.");
      hlav = rows[0].map(String); rows = rows.slice(1); mapovani();
    } catch (e) { chyba(e); }
  };
  const mapa = {};
  const mapovani = () => {
    const norm = s => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    for (const [k, n] of CILE) if (mapa[k] == null) { const i = hlav.findIndex(x => norm(x).includes(norm(n.replace(" *", "")).split(" ")[0])); mapa[k] = i >= 0 ? String(i) : ""; }
    krok.innerHTML = "";
    krok.append(h("p", { class: "hint" }, `${rows.length} řádků. Namapuj sloupce souboru (nevymýšlíme strukturu – co nesedí, nastav ručně).`),
      h("div", { class: "grid3" }, CILE.map(([k, n]) => { const s = vyber([["", "— nepoužít —"], ...hlav.map((x, i) => [String(i), x || `Sloupec ${i + 1}`])], mapa[k]); s.onchange = () => { mapa[k] = s.value; }; return pole(n, s); })),
      h("div", { class: "tbl-wrap" }, h("table", { class: "tbl" }, h("thead", {}, h("tr", {}, hlav.map(x => h("th", {}, x)))), h("tbody", {}, rows.slice(0, 5).map(r => h("tr", {}, r.map(c => h("td", { class: "small" }, String(c ?? "")))))))),
      h("button", { type: "button", class: "btn btn--primary", onclick: kontrola }, "Zkontrolovat"));
  };
  let vysl = [];
  const kontrola = () => {
    vysl = validujImport(rows, mapa, App.kat, App.data.hypoteky);
    const ok = vysl.filter(v => v.ok);
    krok.querySelector(".kontrola")?.remove();
    krok.append(h("div", { class: "card kontrola stack" }, h("b", {}, `Připraveno k importu: ${ok.length} z ${vysl.length}`),
      vysl.filter(v => v.chyby.length).length ? h("div", { class: "small", style: { maxHeight: "200px", overflow: "auto" } }, vysl.filter(v => v.chyby.length).map(v => h("div", { style: { color: v.ok ? "var(--orange)" : "var(--red)" } }, `Řádek ${v.radek} (${v.data.klientOznaceni || "?"}): ${v.chyby.join(", ")}${v.ok ? "" : " – přeskočí se"}`))) : h("p", { class: "small", style: { color: "var(--green)" } }, "Bez chyb."),
      h("p", { class: "hint" }, "Importují se hypotéky a fixace bez úkolů. Úkoly doplníš v detailu hypotéky (Příjmy a podklady → Uložit a doplnit).")));
  };
  return sheet("Import hypoték", [pole("Soubor CSV nebo XLSX", f), krok], { siroky: true, ulozitText: "Importovat", ulozit: async () => {
    if (!vysl.length) { kontrola(); if (!vysl.length) return false; }
    const ok = vysl.filter(v => v.ok); if (!ok.length) { toast("Nic k importu.", { err: true }); return false; }
    if (!(await potvrdit(`Uložit ${ok.length} hypoték do HUBu?`))) return false;
    let n = 0;
    for (const v of ok) {
      const d = v.data, form = { ...d, klientOznaceni: String(d.klientOznaceni).trim(), mangoId: String(d.mangoId || "").trim(), typCerpani: (App.kat.ucely.find(u => u.klic === d.ucely[0]) || {}).cerpani || "jednorazove", poznamky: String(d.poznamky || "") };
      await App.store.zalozit(App.dnes.slice(0, 4), id => { const r = A.zalozitHypoteku(App.ctx(), id, form, [], []);
        r.ops = r.ops.map(o => o.kol === "hypoteky" && o.op === "set" ? { ...o, data: { ...o.data, faze: d.faze, podpisSkutecny: d.podpisSkutecny, konecFixace: d.konecFixace, importovano: App.dnes } } : o);
        if (d.konecFixace) r.ops.push({ op: "set", kol: "fixace", id: "F-" + id, data: { id: "F-" + id, hypotekaId: id, klientOznaceni: form.klientOznaceni, mangoId: form.mangoId, bankaId: d.bankaId, konecFixace: d.konecFixace, stavPece: "planovano", historie: [], kontakty: [], vytvoreno: new Date().toISOString() } });
        return r; });
      n++;
    }
    toast(`Importováno ${n} hypoték`); return true;
  } });
}
export { STAV_CERPANI, UROVEN_NAZEV };
