/* Úkoly: řádek s rychlými akcemi, detail, schvalování, urgence, hromadné změny */
import { h, ico, sheet, pole, vstup, vyber, tag, toast, prazdne } from "../ui.js";
import { App } from "../app.js";
import * as A from "../akce.js";
import { STAV_UKOLU, STAV_UKOLU_NAZEV, STAV_DOKUMENTU, STAV_DOKUMENTU_NAZEV, PRIORITY, UROVEN_NAZEV, FAZE_NAZEV, UROVNE } from "../logic/katalog.js";
import { fmt, fmtCas, relativne, pridejDny, posun } from "../logic/datum.js";
import { blokujici } from "../logic/checklist.js";

const TON = { hotovo: "green", ke_schvaleni: "orange", vraceno: "red", ceka_klient: "accent", ceka_banka: "accent", ceka_treti: "accent", ceka_hanka: "accent", ceka_lenka: "accent", nerelevantni: "", nezahajeno: "", pripraveno: "ink", probiha: "ink" };
export const stavTag = s => tag(STAV_UKOLU_NAZEV[s] || s, TON[s] || "");
export function terminTag(t, stav) {
  if (!t) return null;
  const d = App.dnes, hot = stav === "hotovo" || stav === "nerelevantni";
  const ton = hot ? "" : t < d ? "red" : t === d ? "orange" : t <= pridejDny(d, 3) ? "accent" : "";
  return tag(fmt(t) + (hot ? "" : " · " + relativne(t, d)), ton);
}
export const avatar = uid => { const j = App.jmeno(uid); return h("span", { class: "avatar" + ((App.clenove.find(c => c.uid === uid) || {}).role === "asistentka" ? " lenka" : ""), title: j, style: { width: "22px", height: "22px", fontSize: "11px" } }, (j || "?")[0]); };

/* stavy, které smí uživatel nastavit */
function povoleneStavy(u) {
  return STAV_UKOLU.filter(([k]) => App.admin || (k !== "nerelevantni" && !(k === "hotovo" && u.vyzadujeSchvaleni)));
}

/* jedno kliknutí na zaškrtávátko: hotovo / požádat o schválení / znovu otevřít */
async function rychleHotovo(u) {
  const c = App.ctx();
  if (u.stav === "hotovo") return App.exec(A.zmenitUkol(c, u, { stav: "probiha" }, "Znovu otevřeno"), "Úkol znovu otevřen");
  if (!App.admin && u.vyzadujeSchvaleni) return pozadatSheet(u);
  if (App.admin && u.stav === "ke_schvaleni") return App.exec(A.schvalit(c, u), "Schváleno");
  const zablok = blokujici(u, App.data.ukoly.filter(x => x.hypotekaId === u.hypotekaId));
  if (zablok.length) toast("Pozor: úkol závisí na nedokončeném – " + zablok.map(x => x.nazev).join(", "));
  return App.exec(A.zmenitUkol(c, u, { stav: "hotovo" }), "Hotovo ✓");
}

export function radekUkolu(u, opt = {}) {
  const hot = u.stav === "hotovo", appr = !App.admin && u.vyzadujeSchvaleni && !hot;
  const chk = h("button", { class: "chk" + (appr ? " appr" : ""), title: hot ? "Znovu otevřít" : appr ? "Požádat o schválení" : u.stav === "ke_schvaleni" && App.admin ? "Schválit" : "Označit jako hotovo",
    "aria-label": hot ? "Znovu otevřít" : appr ? "Požádat o schválení" : "Označit jako hotovo", onclick: e => { e.stopPropagation(); rychleHotovo(u); } }, ico("check"));
  const sel = opt.vyber ? h("input", { type: "checkbox", "aria-label": "Vybrat úkol", checked: opt.vyber.has(u.id), onchange: e => { e.target.checked ? opt.vyber.add(u.id) : opt.vyber.delete(u.id); opt.onvyber?.(); } }) : null;
  const stavSel = vyber(povoleneStavy(u), u.stav, { class: "field", style: { minHeight: "30px", width: "auto", fontSize: "13px", padding: "0 26px 0 8px" }, "aria-label": "Stav úkolu",
    onchange: e => zmenaStavu(u, e.target.value), onclick: e => e.stopPropagation() });
  const meta = h("div", { class: "meta" },
    opt.sHypotekou ? h("a", { href: "#/hypoteka/" + u.hypotekaId, onclick: e => e.stopPropagation() }, h("b", { class: "num" }, u.hypotekaId), " ", u.klientOznaceni) : null,
    stavTag(u.stav), terminTag(u.termin, u.stav), avatar(u.odpovedna),
    u.vyzadujeSchvaleni ? tag("vyžaduje schválení", "orange") : null, u.typ === "dokument" && u.dokStav ? tag(STAV_DOKUMENTU_NAZEV[u.dokStav]) : null,
    u.povinne ? null : tag("nepovinné"), u.navrh ? tag("návrh k ověření") : null, u.priorita === "vysoka" || u.priorita === "kriticka" ? tag(PRIORITY[u.priorita], "red") : null,
    u.stav === "ceka_klient" && u.dalsiUrgence ? tag("urgence " + fmt(u.dalsiUrgence), u.dalsiUrgence <= App.dnes ? "orange" : "") : null,
    u.stav === "vraceno" && u.schvaleni?.komentar ? h("span", { style: { color: "var(--red)" } }, "„" + u.schvaleni.komentar + "“") : null);
  const akce = h("div", { class: "act" },
    App.admin && u.stav === "ke_schvaleni" ? [h("button", { class: "btn btn--s btn--green", onclick: e => { e.stopPropagation(); App.exec(A.schvalit(App.ctx(), u), "Schváleno"); } }, "Schválit"),
      h("button", { class: "btn btn--s", onclick: e => { e.stopPropagation(); vratitSheet(u); } }, "Vrátit")] : null,
    hot ? null : stavSel,
    h("button", { class: "icon-btn", "aria-label": "Další akce", title: "Další akce", onclick: e => { e.stopPropagation(); akceSheet(u); } }, ico("more")));
  const r = h("div", { class: "task" + (hot ? " done" : "") + (opt.vyber?.has(u.id) ? " sel" : "") + (opt.kompakt ? " kompakt" : ""), "data-id": u.id },
    h("div", { class: "row", style: { gap: "10px", flexWrap: "nowrap" } }, sel, chk),
    h("div", { style: { minWidth: 0 } }, h("div", { class: "nm", role: "button", tabindex: "0", onclick: () => detailUkolu(u.id), onkeydown: e => e.key === "Enter" && detailUkolu(u.id) }, u.nazev), meta),
    akce);
  return r;
}

async function zmenaStavu(u, stav) {
  if (stav === u.stav) return;
  if (stav === "ke_schvaleni") return pozadatSheet(u);
  if (stav === "vraceno" && App.admin) return vratitSheet(u);
  if (stav === "ceka_klient") return urgovatSheet(u, true);
  if (stav === "hotovo" && App.admin && u.stav === "ke_schvaleni") return App.exec(A.schvalit(App.ctx(), u), "Schváleno");
  return App.exec(A.zmenitUkol(App.ctx(), u, { stav }), "Stav: " + STAV_UKOLU_NAZEV[stav]);
}

export function seznamUkolu(ukoly, opt = {}) {
  if (!ukoly.length) return prazdne(opt.prazdnyTitulek || "Žádné úkoly", opt.prazdnyText || "");
  return h("div", { class: "tasks" }, ukoly.map(u => radekUkolu(u, opt)));
}

/* ---------- akce ---------- */
export function akceSheet(u) {
  const c = App.ctx(), d = App.dnes, hanka = App.uidRole("admin"), lenka = App.uidRole("asistentka");
  const b = (t, i, fn, ok = true) => ok ? h("button", { type: "button", class: "btn", style: { justifyContent: "flex-start" }, onclick: async () => { dlg?._zavri(false); await fn(); } }, ico(i), t) : null;
  let dlg;
  const p = sheet(u.nazev, h("div", { class: "grid2" },
    b("Označit jako hotovo", "check", () => rychleHotovo(u), u.stav !== "hotovo" && (App.admin || !u.vyzadujeSchvaleni)),
    b("Požádat o schválení", "send", () => pozadatSheet(u), !App.admin && u.stav !== "ke_schvaleni" && u.stav !== "hotovo"),
    b("Schválit", "check", () => App.exec(A.schvalit(c, u), "Schváleno"), App.admin && u.stav === "ke_schvaleni"),
    b("Vrátit k dopracování", "undo", () => vratitSheet(u), App.admin && u.stav === "ke_schvaleni"),
    b("Předat Lence", "user", () => App.exec(A.predat(c, u, lenka), "Předáno Lence"), u.odpovedna !== lenka && !!lenka && App.admin),
    b("Předat Hance", "user", () => App.exec(A.predat(c, u, hanka), "Předáno Hance"), u.odpovedna !== hanka && !!hanka),
    b("Změnit termín", "cal", () => terminSheet(u)),
    b("Odložit kontrolu o 3 dny", "clock", () => App.exec(A.zmenitUkol(c, u, { dalsiKontrola: posun(d, 3, true) }, "Odložena kontrola"), "Kontrola odložena")),
    b("Urgovat klienta", "phone", () => urgovatSheet(u)),
    b("Přidat poznámku", "edit", () => poznamkaSheet(u)),
    b("Otevřít detail", "eye", () => detailUkolu(u.id)),
    b("Otevřít hypotéku", "folder", () => App.go("#/hypoteka/" + u.hypotekaId))), { paticka: false });
  dlg = document.querySelector("dialog.sheet:last-of-type");
  return p;
}

export function pozadatSheet(u) {
  const k = h("textarea", { class: "field", placeholder: "Co je připravené, na co se má Hanka podívat…" });
  return sheet("Požádat o schválení", [h("p", { class: "hint" }, `Úkol „${u.nazev}“ má úroveň ${UROVEN_NAZEV[u.uroven] || "Ke schválení"}. Hanka ho zkontroluje a schválí, nebo vrátí.`), pole("Komentář pro Hanku", k)],
    { ulozit: () => App.exec(A.pozadatOSchvaleni(App.ctx(), u, k.value.trim()), "Odesláno ke schválení"), ulozitText: "Odeslat ke schválení" });
}
export function vratitSheet(u) {
  const k = h("textarea", { class: "field", required: true, placeholder: "Co je potřeba dopracovat" });
  return sheet("Vrátit k dopracování", [pole("Důvod (uvidí ho Lenka)", k)], { ulozit: () => App.exec(A.vratit(App.ctx(), u, k.value.trim()), "Vráceno k dopracování"), ulozitText: "Vrátit" });
}
export function terminSheet(u) {
  const t = vstup({ type: "date", value: u.termin || "" }), kontrola = vstup({ type: "date", value: u.dalsiKontrola || "" });
  return sheet("Termín úkolu", [pole("Termín", t, u.terminPravidlo ? "Ručně změněný termín se při změně termínů hypotéky nepřepíše bez potvrzení." : null), pole("Datum další kontroly", kontrola)],
    { ulozit: () => App.exec(A.zmenitUkol(App.ctx(), u, { termin: t.value || null, terminRucne: true, dalsiKontrola: kontrola.value || null }, "Změna termínu na " + fmt(t.value)), "Termín uložen") });
}
export function urgovatSheet(u, jenStav) {
  const zp = vyber([["e-mail", "E-mail"], ["telefon", "Telefon"], ["sms", "SMS"], ["osobne", "Osobně"]], "e-mail");
  const dalsi = vstup({ type: "date", value: posun(App.dnes, App.kat.pravidla?.urgenceVychoziDni ?? 3, true) });
  const pozn = h("textarea", { class: "field", placeholder: "Co jsi klientovi napsala / řekla" });
  const hist = App.data.urgence.filter(g => g.ukolId === u.id).sort((a, b) => a.kdy < b.kdy ? 1 : -1);
  const navrh = `Dobrý den,\nprosím o doložení: ${u.nazev}${u.obdobi ? ` (za ${u.obdobi} měsíce/období)` : ""}.\nDěkuji.`;
  return sheet(jenStav ? "Čeká na klienta – urgence" : "Urgovat klienta", [
    h("p", { class: "hint" }, "Appka klientům nic sama neposílá. Zprávu odešli sama, tady se zapíše historie a datum další urgence."),
    h("div", { class: "grid2" }, pole("Způsob", zp), pole("Další urgence", dalsi)), pole("Poznámka", pozn),
    h("details", { class: "box" }, h("summary", {}, "Návrh zprávy ke kontrole"), h("div", { class: "inner" }, h("textarea", { class: "field", style: { minHeight: "110px" } }, navrh), h("p", { class: "hint" }, "Uprav a zkopíruj do e-mailu nebo SMS."))),
    hist.length ? h("div", {}, h("div", { class: "section-head" }, h("h2", {}, `Historie urgencí (${hist.length})`)), hist.map(g => h("div", { class: "small", style: { padding: "4px 0" } }, h("b", {}, fmtCas(g.kdy)), " · ", g.zpusob, " · ", App.jmeno(g.kdo), g.poznamka ? " – " + g.poznamka : ""))) : null
  ], { ulozit: () => App.exec(A.urgovat(App.ctx(), u, { zpusob: zp.value, poznamka: pozn.value.trim(), dalsi: dalsi.value || null }), "Urgence zapsána"), ulozitText: "Zapsat urgenci" });
}
export function poznamkaSheet(u) {
  const t = h("textarea", { class: "field", required: true });
  return sheet("Poznámka k úkolu", [pole(u.nazev, t)], { ulozit: () => App.exec(A.komentar(App.ctx(), u.hypotekaId, u.id, t.value.trim(), !!u.citlive), "Poznámka uložena") });
}

/* ---------- detail úkolu ---------- */
export async function detailUkolu(id) {
  const u = App.data.ukoly.find(x => x.id === id); if (!u) return toast("Úkol nenalezen (možná je v archivu).");
  const a = App.admin;
  const f = {
    nazev: vstup({ value: u.nazev, disabled: !a }), popis: h("textarea", { class: "field" }, u.popis || ""), instrukce: h("textarea", { class: "field", disabled: !a }, u.instrukce || ""),
    odpovedna: vyber(App.clenove.map(c => [c.uid, c.jmeno]), u.odpovedna), stav: vyber(povoleneStavy(u), u.stav), priorita: vyber(Object.entries(PRIORITY), u.priorita),
    termin: vstup({ type: "date", value: u.termin || "" }), kontrola: vstup({ type: "date", value: u.dalsiKontrola || "" }),
    dok: u.typ === "dokument" ? vyber(STAV_DOKUMENTU, u.dokStav || "nevyzadano") : null,
    uroven: a ? vyber([["", "—"], ...UROVNE.map(([k, n]) => [k, n])], u.uroven || "") : null,
    povinne: a ? h("input", { type: "checkbox", checked: u.povinne }) : null,
    zavislost: a ? vyber([["", "— bez závislosti —"], ...App.data.ukoly.filter(x => x.hypotekaId === u.hypotekaId && x.id !== u.id && x.klic).map(x => [x.klic, x.nazev])], (u.zavisiNa || [])[0] || "") : null
  };
  const audit = (await App.store.nactiAudit(u.hypotekaId)).filter(x => x.ukolId === u.id);
  const kom = App.data.komentare.filter(k => k.ukolId === u.id).sort((x, y) => x.kdy < y.kdy ? -1 : 1);
  const urg = App.data.urgence.filter(g => g.ukolId === u.id);
  const bl = blokujici(u, App.data.ukoly.filter(x => x.hypotekaId === u.hypotekaId));
  const obsah = [
    h("div", { class: "row" }, h("a", { href: "#/hypoteka/" + u.hypotekaId, onclick: () => document.querySelector("dialog[open]")?._zavri(false) }, h("b", {}, u.hypotekaId), " · ", u.klientOznaceni),
      tag(FAZE_NAZEV[u.faze] || u.faze), u.zdroj ? tag(u.zdroj) : null, u.navrh ? tag("návrh k ověření", "orange") : null, tag("ID " + u.id)),
    bl.length ? h("p", { class: "hint", style: { color: "var(--orange)" } }, "Čeká na: " + bl.map(x => x.nazev).join(", ")) : null,
    pole("Název", f.nazev),
    u.instrukce || a ? pole("Instrukce", f.instrukce) : null,
    pole("Popis / poznámka", f.popis),
    h("div", { class: "grid3" }, pole("Odpovědná", f.odpovedna), pole("Stav", f.stav), pole("Priorita", f.priorita)),
    h("div", { class: "grid3" }, pole("Termín", f.termin), pole("Další kontrola", f.kontrola), f.dok ? pole("Stav dokumentu", f.dok) : u.obdobi ? pole("Období", vstup({ value: u.obdobi + " měs.", disabled: true })) : h("div")),
    a ? h("div", { class: "grid3" }, pole("Úroveň samostatnosti Lenky", f.uroven), pole("Závisí na", f.zavislost), h("label", { class: "lbl inline", style: { alignSelf: "end" } }, f.povinne, "Povinný úkol")) :
      h("p", { class: "hint" }, `Úroveň samostatnosti: ${UROVEN_NAZEV[u.uroven] || "—"}${u.vyzadujeSchvaleni ? " – po dokončení požádej o schválení." : ""}`),
    u.schvaleni ? h("p", { class: "hint" }, `Schválení: ${u.schvaleni.stav} · ${App.jmeno(u.schvaleni.kdo)} · ${fmtCas(u.schvaleni.kdy)}${u.schvaleni.komentar ? " – „" + u.schvaleni.komentar + "“" : ""}`) : null,
    h("details", { class: "box", open: kom.length > 0 }, h("summary", {}, `Komentáře (${kom.length})`), h("div", { class: "inner stack" },
      kom.map(k => h("div", { class: "small" }, h("b", {}, App.jmeno(k.autor)), " · ", h("span", { class: "muted" }, fmtCas(k.kdy)), h("div", {}, k.text))),
      h("button", { type: "button", class: "btn btn--s", onclick: () => poznamkaSheet(u) }, ico("plus"), "Přidat komentář"))),
    urg.length ? h("details", { class: "box" }, h("summary", {}, `Urgence (${urg.length})`), h("div", { class: "inner" }, urg.map(g => h("div", { class: "small" }, fmtCas(g.kdy), " · ", g.zpusob, " · ", App.jmeno(g.kdo), g.poznamka ? " – " + g.poznamka : "")))) : null,
    h("details", { class: "box" }, h("summary", {}, `Historie změn (${audit.length})`), h("div", { class: "inner timeline" }, audit.map(x => h("div", { class: "it" }, h("span", { class: "muted" }, fmtCas(x.kdy)), h("span", {}, h("b", {}, App.jmeno(x.kdo)), " – ", x.text))))),
    h("p", { class: "hint" }, `Vytvořeno ${fmtCas(u.vytvoreno)} (${App.jmeno(u.vytvoril)}) · změněno ${fmtCas(u.zmeneno)} (${App.jmeno(u.zmenil)})${u.dokonceno ? " · dokončeno " + fmtCas(u.dokonceno) : ""}`)
  ];
  return sheet("Úkol", obsah, { siroky: true, ulozit: async () => {
    const patch = { popis: f.popis.value, odpovedna: f.odpovedna.value, priorita: f.priorita.value, termin: f.termin.value || null, dalsiKontrola: f.kontrola.value || null };
    if (patch.termin !== (u.termin || null)) patch.terminRucne = true;
    if (f.dok) patch.dokStav = f.dok.value;
    if (a) Object.assign(patch, { nazev: f.nazev.value.trim(), instrukce: f.instrukce.value, povinne: f.povinne.checked, zavisiNa: f.zavislost.value ? [f.zavislost.value] : [],
      uroven: f.uroven.value || null, vyzadujeSchvaleni: f.uroven.value === "zaskoleni" || f.uroven.value === "ke_schvaleni" });
    const stav = f.stav.value;
    if (stav !== u.stav && stav === "ke_schvaleni") { await App.exec(A.zmenitUkol(App.ctx(), u, patch)); return pozadatSheet({ ...u, ...patch }); }
    if (stav !== u.stav) patch.stav = stav;
    const { odpovedna, ...zbytek } = patch, c = App.ctx();
    const ops = odpovedna !== u.odpovedna ? [...A.predat(c, u, odpovedna), ...A.zmenitUkol(c, { ...u, odpovedna }, zbytek)] : A.zmenitUkol(c, u, patch);
    return App.exec(ops, "Uloženo");
  } });
}

/* ---------- hromadné změny ---------- */
export function hromadnaLista(vybrane, ukoly, onhotovo) {
  if (!vybrane.size) return null;
  const vyb = ukoly.filter(u => vybrane.has(u.id));
  const stav = vyber([["", "Změnit stav…"], ...STAV_UKOLU.filter(([k]) => App.admin || (k !== "nerelevantni" && k !== "hotovo"))], "");
  const komu = vyber([["", "Předat…"], ...App.clenove.map(c => [c.uid, c.jmeno])], "");
  const termin = vstup({ type: "date", "aria-label": "Nový termín", style: { width: "auto" } });
  const proved = async () => {
    const c = App.ctx(); let ops = [];
    for (const u of vyb) {
      const patch = {};
      if (stav.value) patch.stav = stav.value;
      if (termin.value) { patch.termin = termin.value; patch.terminRucne = true; }
      if (komu.value && komu.value !== u.odpovedna) ops = ops.concat(A.predat(c, u, komu.value));
      if (Object.keys(patch).length) ops = ops.concat(A.zmenitUkol(c, u, patch));
    }
    if (!ops.length) return toast("Vyber, co se má změnit.");
    if (await App.exec(ops, `Změněno ${vyb.length} úkolů`)) { vybrane.clear(); onhotovo(); }
  };
  return h("div", { class: "bulk" }, h("b", {}, `Vybráno: ${vyb.length}`), stav, komu, termin, h("button", { class: "btn btn--s btn--green", onclick: proved }, "Použít"), h("button", { class: "btn btn--s", onclick: () => { vybrane.clear(); onhotovo(); } }, "Zrušit výběr"));
}
