/* HYPOTEČNÍ HUB – start, přihlášení, kostra, router, vyhledávání */
import { h, ico, toast, chyba, sheet } from "./ui.js";
import { FIREBASE, ORG, FIREBASE_SDK } from "./config.js";
import { LocalBackend, FirestoreBackend, prijmoutPozvanku } from "./store.js";
import { dnes as dnesPraha } from "./logic/datum.js";
import { index, ukazatele } from "./logic/prehled.js";
import { FAZE_NAZEV } from "./logic/katalog.js";
import * as VP from "./v/prehled.js";
import * as VH from "./v/hypoteky.js";
import * as VD from "./v/dalsi.js";

export const App = {
  store: null, fb: null, route: { cesta: "", parametry: {} }, zmeneno: false,
  get data() { return this.store.data; }, get kat() { return this.store.kat; }, get uid() { return this.store.uid; }, get role() { return this.store.role; },
  get admin() { return this.store.role === "admin"; }, get clenove() { return this.store.clenove; }, get dnes() { return dnesPraha(); },
  ctx() { return { uid: this.uid, role: this.role, clenove: this.clenove, kat: this.kat, dnes: this.dnes, ted: new Date().toISOString(), data: this.data }; },
  idx() { const k = this.data; if (this._ik !== k || this._iv !== this._ver) { this._ic = index(k, this.kat, this.dnes); this._ik = k; this._iv = this._ver; } return this._ic; },
  ukaz(uid = this.uid) { return ukazatele(this.data, this.kat, this.dnes, uid, this.idx(), this.clenove); },
  jmeno(uid) { return (this.clenove.find(c => c.uid === uid) || {}).jmeno || "—"; },
  uidRole(r) { return (this.clenove.find(c => c.role === r) || {}).uid; },
  banka(id) { return ((this.kat.banky || []).find(b => b.id === id) || {}).nazev || id || "—"; },
  ucel(k) { return ((this.kat.ucely || []).find(u => u.klic === k) || {}).nazev || k; },
  hyp(id) { return this.data.hypoteky.find(x => x.id === id); },
  async exec(ops, ok) { try { await this.store.exec(ops.filter(Boolean)); if (ok) toast(ok); return true; } catch (e) { chyba(e); return false; } },
  go(hash) { if (location.hash === hash) render(); else location.hash = hash; },
  _ver: 0
};
window.App = App; /* pro ladění a e2e testy */

const NAV = [
  ["", "Dashboard", "home"], ["hypoteky", "Hypotéky", "folder"], ["moje", "Moje práce", "check"], ["tym", "Týmové úkoly", "users"],
  ["kalendar", "Kalendář", "cal"], ["cerpani", "Čerpání", "coins"], ["fixace", "Fixace", "clock"], ["archiv", "Archiv", "archive"],
  ["knihovna", "Knihovna postupů", "book"], ["notifikace", "Notifikace", "bell"], ["nastaveni", "Nastavení", "gear"]
];
const VIEWS = {
  "": VP.dashboard, prehled: VP.seznamUkazatele, moje: VP.mojePrace, tym: VP.tymoveUkoly, notifikace: VP.notifikace,
  hypoteky: VH.seznam, hypoteka: VH.detail, archiv: VH.archiv, cerpani: VH.cerpaniPrehled, nova: VH.novaRoute,
  kalendar: VD.kalendar, fixace: VD.fixace, knihovna: VD.knihovna, nastaveni: VD.nastaveni
};

function parse() {
  const [p, q] = location.hash.replace(/^#\/?/, "").split("?");
  const [cesta, ...zbytek] = p.split("/");
  return { cesta: decodeURIComponent(cesta || ""), arg: zbytek.map(decodeURIComponent).join("/"), parametry: Object.fromEntries(new URLSearchParams(q || "")) };
}

/* ---------- téma ---------- */
export function nastavTema(t) {
  try { localStorage.setItem("hub-tema", t); } catch (e) { /* soukromý režim */ }
  const tmave = t === "dark" || (t === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = tmave ? "dark" : "light";
}
nastavTema((() => { try { return localStorage.getItem("hub-tema") || "auto"; } catch (e) { return "auto"; } })());

/* ---------- kostra ---------- */
let shell, contentEl, sideEl, navEl, bellEl;
function postavShell() {
  const root = document.getElementById("app"); root.innerHTML = "";
  navEl = h("nav", { class: "nav", "aria-label": "Hlavní navigace" });
  sideEl = h("aside", { class: "side" },
    h("div", { class: "brand" }, h("div", { class: "logo" }, ico("home")), h("div", {}, "HYPOTEČNÍ HUB", h("small", {}, App.store.rezim === "ostry" ? "Hypoteční obchody" : "Demo režim"))),
    navEl, h("div", { class: "spacer" }),
    h("div", { class: "me" }, h("div", { class: "avatar" }, (App.jmeno(App.uid) || "?")[0]), h("div", {}, h("div", { style: { fontWeight: 600 } }, App.jmeno(App.uid)), h("div", { style: { color: "var(--side-ink-2)" } }, App.admin ? "Hypoteční specialistka" : "Asistentka")),
      App.store.rezim === "ostry" ? h("button", { class: "icon-btn", style: { marginLeft: "auto", color: "var(--side-ink-2)" }, title: "Odhlásit", "aria-label": "Odhlásit", onclick: odhlasit }, ico("lock")) : null));
  const search = hledani();
  bellEl = h("a", { class: "icon-btn", href: "#/notifikace", "aria-label": "Notifikace" }, ico("bell"));
  const top = h("header", { class: "top" },
    h("button", { class: "icon-btn menu-btn", "aria-label": "Menu", onclick: () => sideEl.classList.toggle("open") }, ico("menu")),
    search,
    App.admin ? h("button", { class: "btn btn--primary qbtn", onclick: () => App.go("#/nova") }, ico("plus"), h("span", {}, "Hypotéka")) : null,
    h("button", { class: "btn qbtn", onclick: () => VP.novyUkolSheet() }, ico("plus"), h("span", {}, "Úkol")),
    bellEl);
  contentEl = h("main", { class: "content", id: "obsah", tabindex: "-1" });
  const demo = App.store.rezim === "demo" ? h("div", { class: "demo-bar" }, "Demo – fiktivní data uložená jen v tomto prohlížeči. Přihlášena:",
    h("div", { class: "seg" }, App.clenove.map(c => h("button", { "aria-pressed": String(c.uid === App.uid), onclick: () => { App.store.prepnout(c.uid); postavShell(); render(); } }, c.jmeno))),
    h("span", { style: { fontWeight: 500 } }, "Tip: otevři druhou záložku jako Lenka – změny se projeví okamžitě.")) : null;
  shell = h("div", { class: "app" }, sideEl, h("div", { class: "main" }, demo, top, contentEl));
  root.append(shell);
  document.addEventListener("click", e => { if (!e.target.closest(".side") && !e.target.closest(".menu-btn")) sideEl.classList.remove("open"); });
}

function aktualizujNav() {
  const u = App.ukaz(), nep = App.data.notifikace.filter(n => !n.precteno).length;
  const pocty = { moje: u.moje.ids.length, notifikace: nep, hypoteky: u.aktivni.ids.length };
  const hot = { moje: u.poTerminu.ids.length > 0, notifikace: nep > 0 };
  navEl.innerHTML = "";
  for (const [k, t, i] of NAV) {
    navEl.append(h("a", { href: "#/" + k, "aria-current": App.route.cesta === k || (k === "hypoteky" && App.route.cesta === "hypoteka") ? "page" : null },
      ico(i), t, pocty[k] ? h("span", { class: "cnt" + (hot[k] ? " hot" : "") }, pocty[k]) : null));
  }
  bellEl.querySelector(".badge")?.remove();
  if (nep) bellEl.append(h("span", { class: "badge" }, nep > 99 ? "99+" : nep));
}

/* ---------- globální vyhledávání (klient, ID, Mango ID, banka, úkol) ---------- */
function hledani() {
  const inp = h("input", { type: "search", placeholder: "Hledat klienta, ID hypotéky, Mango ID, banku, úkol…", "aria-label": "Globální vyhledávání", autocomplete: "off" });
  const box = h("div", { class: "sres", hidden: true, role: "listbox" });
  let vyber = -1;
  const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const kresli = () => {
    const q = norm(inp.value.trim()); box.innerHTML = ""; vyber = -1;
    if (q.length < 2) { box.hidden = true; return; }
    const hyp = App.data.hypoteky.filter(x => [x.id, x.klientOznaceni, x.mangoId, App.banka(x.bankaId), ...(x.ucely || []).map(u => App.ucel(u)), FAZE_NAZEV[x.faze]].some(v => norm(v).includes(q))).slice(0, 8);
    const uk = App.data.ukoly.filter(u => norm(u.nazev).includes(q) || norm(u.klientOznaceni).includes(q) || norm(u.id).includes(q)).slice(0, 8);
    const fx = App.data.fixace.filter(f => norm(f.klientOznaceni).includes(q)).slice(0, 4);
    if (hyp.length) box.append(h("h4", {}, "Hypotéky"), ...hyp.map(x => h("a", { href: "#/hypoteka/" + x.id, role: "option" }, h("b", { class: "num" }, x.id), x.klientOznaceni, h("span", { class: "muted small", style: { marginLeft: "auto" } }, App.banka(x.bankaId) + " · " + (x.stav === "aktivni" ? FAZE_NAZEV[x.faze] : x.stav)))));
    if (uk.length) box.append(h("h4", {}, "Úkoly"), ...uk.map(u => h("a", { href: `#/hypoteka/${u.hypotekaId}?ukol=${u.id}`, role: "option" }, u.nazev, h("span", { class: "muted small", style: { marginLeft: "auto" } }, u.hypotekaId + " · " + u.klientOznaceni))));
    if (fx.length) box.append(h("h4", {}, "Fixace"), ...fx.map(f => h("a", { href: "#/fixace?id=" + f.id, role: "option" }, f.klientOznaceni, h("span", { class: "muted small", style: { marginLeft: "auto" } }, f.konecFixace))));
    if (!box.children.length) box.append(h("div", { class: "empty" }, "Nic nenalezeno"));
    box.hidden = false;
  };
  inp.addEventListener("input", kresli);
  inp.addEventListener("keydown", e => {
    const items = [...box.querySelectorAll("a")];
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); vyber = Math.max(0, Math.min(items.length - 1, vyber + (e.key === "ArrowDown" ? 1 : -1))); items.forEach((a, i) => a.classList.toggle("on", i === vyber)); }
    else if (e.key === "Enter" && items.length) { e.preventDefault(); (items[vyber] || items[0]).click(); }
    else if (e.key === "Escape") { inp.value = ""; box.hidden = true; }
  });
  box.addEventListener("click", () => { box.hidden = true; inp.value = ""; });
  document.addEventListener("keydown", e => { if ((e.key === "/" || (e.key === "k" && (e.ctrlKey || e.metaKey))) && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); inp.focus(); } });
  document.addEventListener("click", e => { if (!e.target.closest(".search")) box.hidden = true; });
  return h("div", { class: "search" }, h("label", { class: "field field--search" }, ico("search"), inp, h("kbd", {}, "/")), box);
}

/* ---------- render ---------- */
export function render() {
  if (!App.store) return;
  if (document.querySelector("dialog[open]")) { App.zmeneno = true; return; }
  App._ver++;
  const r = parse(); const zmenaStranky = r.cesta !== App.route.cesta || r.arg !== App.route.arg;
  /* rozpracovaný průvodce se kvůli změnám dat od kolegyně nepřekresluje (ztratil by se fokus a rozepsaný text) */
  if (!zmenaStranky && r.cesta === "nova" && contentEl.childElementCount) { aktualizujNav(); return; }
  App.route = r;
  sideEl?.classList.remove("open");
  aktualizujNav();
  const v = VIEWS[r.cesta] || VP.dashboard;
  const scroll = zmenaStranky ? 0 : window.scrollY;
  contentEl.innerHTML = "";
  try { contentEl.append(v(r)); } catch (e) { console.error(e); contentEl.append(h("div", { class: "card" }, h("b", {}, "Obrazovku se nepodařilo zobrazit."), h("pre", { class: "small muted" }, String(e && e.stack || e)))); }
  if (zmenaStranky) { window.scrollTo(0, 0); document.title = (NAV.find(n => n[0] === r.cesta) || [0, "HUB"])[1] + " · Hypoteční HUB"; }
  else window.scrollTo(0, scroll);
}
/* po zavření dialogu dokreslit změny, které mezitím přišly */
new MutationObserver(() => { if (App.zmeneno && !document.querySelector("dialog[open]")) { App.zmeneno = false; render(); } }).observe(document.body, { childList: true });
addEventListener("hashchange", render);

/* ---------- start ---------- */
async function spustitDemo() {
  try { sessionStorage.setItem("hub-rezim", "demo"); } catch (e) { /* nic */ }
  App.store = await new LocalBackend().start();
  App.store.on(() => render());
  postavShell(); render();
}

async function nactiFirebase() {
  const [app, auth, fs] = await Promise.all(["firebase-app.js", "firebase-auth.js", "firebase-firestore.js"].map(f => import(FIREBASE_SDK + f)));
  const fa = app.initializeApp(FIREBASE);
  const db = fs.initializeFirestore(fa, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
  return { app, auth, fs, fa, db, au: auth.getAuth(fa) };
}

function brana(obsah) {
  const root = document.getElementById("app"); root.innerHTML = "";
  root.append(h("div", { class: "gate" }, h("div", { class: "card" }, h("div", { class: "brand", style: { justifyContent: "center", padding: 0 } }, h("div", { class: "logo" }, ico("home"))), h("h1", {}, "Hypoteční HUB"), obsah)));
}

async function odhlasit() { App.store.stop?.(); await App.fb.auth.signOut(App.fb.au); location.reload(); }

async function start() {
  const p = new URLSearchParams(location.search);
  let demo = !FIREBASE || p.has("demo");
  try { if (sessionStorage.getItem("hub-rezim") === "demo") demo = true; } catch (e) { /* nic */ }
  if (demo) return spustitDemo();
  brana(h("div", { class: "loading" }, "Načítám…"));
  try { App.fb = await nactiFirebase(); } catch (e) { brana(h("p", {}, "Nepodařilo se načíst přihlášení. Zkontroluj připojení k internetu.")); return; }
  const { auth, au, fs, db } = App.fb;
  auth.onAuthStateChanged(au, async user => {
    if (!user) {
      return brana(h("div", { class: "stack" }, h("p", { class: "muted" }, "Přihlášení je jen pro pozvané členky týmu."),
        h("button", { class: "btn btn--primary", onclick: () => auth.signInWithPopup(au, new auth.GoogleAuthProvider()).catch(chyba) }, "Přihlásit přes Google"),
        h("button", { class: "btn", onclick: spustitDemo }, "Vyzkoušet demo (fiktivní data)")));
    }
    try {
      try { App.store = await new FirestoreBackend(fs, db, ORG, user.uid).start(); }
      catch (e) {
        if (e.kod !== "neclen" && !/permission/i.test(e.code || "")) throw e;
        if (!(await prijmoutPozvanku(fs, db, ORG, user))) return brana(h("div", { class: "stack" }, h("p", {}, `Účet ${user.email} nemá pozvánku. Požádej Hanku o pozvání.`), h("button", { class: "btn", onclick: () => auth.signOut(au) }, "Odhlásit")));
        App.store = await new FirestoreBackend(fs, db, ORG, user.uid).start();
      }
      App.store.on(() => render());
      postavShell(); render();
    } catch (e) { console.error(e); brana(h("div", { class: "stack" }, h("p", {}, "Chyba při načítání dat: " + (e.message || e)), h("button", { class: "btn", onclick: () => auth.signOut(au) }, "Odhlásit"))); }
  });
}
start();
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
export { sheet };
