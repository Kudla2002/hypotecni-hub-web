/* Datová vrstva. Dva backendy se stejným rozhraním:
   • FirestoreBackend – ostrý provoz: data ve Firestore (EU region), realtime odběry, dávky a transakce, pravidla na serveru.
   • LocalBackend – demo bez serveru: data v prohlížeči, přepínání Hanka/Lenka, synchronizace mezi záložkami.
   Firebase SDK se předává zvenku (prohlížeč: gstatic CDN, testy: npm balíček). */
import { povoleno } from "./logic/prava.js";
import { formatIdHypoteky } from "./logic/model.js";
import { vychoziKatalog } from "./logic/katalog.js";
import { demoData, DEMO_CLENOVE } from "./logic/demo.js";
import { dnes as dnesPraha } from "./logic/datum.js";

export const KOLEKCE = ["hypoteky", "ukoly", "cerpani", "podminky", "fixace", "klienti", "urgence", "komentare", "notifikace", "audit"];
const prazdna = () => ({ ...Object.fromEntries(KOLEKCE.map(k => [k, []])), meta: { katalog: null, org: {} }, interni: {} });

class Base {
  constructor() { this.data = prazdna(); this.fns = new Set(); this.uid = null; this.role = null; this.clenove = []; }
  on(fn) { this.fns.add(fn); return () => this.fns.delete(fn); }
  emit(co) { clearTimeout(this._t); this._t = setTimeout(() => this.fns.forEach(f => f(co)), 30); }
  get kat() { return this.data.meta.katalog || vychoziKatalog(); }
  get ja() { return this.clenove.find(c => c.uid === this.uid) || { uid: this.uid, role: this.role, jmeno: "?" }; }
}

/* ======================= Firestore ======================= */
export class FirestoreBackend extends Base {
  /* fs = modul firebase/firestore, db = instance Firestore, org = "hub" | "demo" */
  constructor(fs, db, org, uid) { super(); Object.assign(this, { fs, db, org, uid }); this.unsubs = []; this.rezim = org === "demo" ? "demo-server" : "ostry"; }
  cesta(kol, id) {
    if (kol === "interni") return `orgs/${this.org}/hypoteky/${id}/interni/prijmy`;
    return `orgs/${this.org}/${kol}/${id}`;
  }
  ref(kol, id) { return this.fs.doc(this.db, this.cesta(kol, id)); }
  col(kol) { return this.fs.collection(this.db, `orgs/${this.org}/${kol}`); }

  async start() {
    const { getDoc, onSnapshot, query, where } = this.fs;
    const me = await getDoc(this.ref("clenove", this.uid));
    if (!me.exists() || me.data().aktivni !== true) throw Object.assign(new Error("Nejste členem týmu."), { kod: "neclen" });
    this.role = me.data().role;
    const L = this.role !== "admin";
    const sub = (kol, q, cil = kol) => this.unsubs.push(onSnapshot(q, s => {
      this.data[cil] = s.docs.map(d => ({ id: d.id, ...d.data() })); this.emit(cil);
    }, e => { console.error(kol, e); this.chyba = e; this.emit("chyba"); }));
    this.unsubs.push(onSnapshot(this.col("clenove"), s => { this.clenove = s.docs.map(d => ({ uid: d.id, ...d.data() })); this.emit("clenove"); }));
    this.unsubs.push(onSnapshot(this.col("meta"), s => {
      for (const d of s.docs) this.data.meta[d.id] = { id: d.id, ...d.data() };
      this.emit("meta");
    }));
    for (const k of ["hypoteky", "cerpani", "podminky", "fixace", "klienti"]) sub(k, this.col(k));
    sub("ukoly", L ? query(this.col("ukoly"), where("citlive", "==", false), where("archiv", "==", false)) : query(this.col("ukoly"), where("archiv", "==", false)));
    for (const k of ["urgence", "komentare"]) sub(k, L ? query(this.col(k), where("citlive", "==", false)) : this.col(k));
    /* bez orderBy → nepotřebuje složený index; řadí se v appce */
    sub("notifikace", query(this.col("notifikace"), where("prijemce", "==", this.uid)));
    return this;
  }
  stop() { this.unsubs.forEach(u => u()); this.unsubs = []; }

  async exec(ops) {
    const { writeBatch, serverTimestamp } = this.fs;
    for (let i = 0; i < ops.length; i += 450) {
      const b = writeBatch(this.db);
      for (const o of ops.slice(i, i + 450)) {
        const r = this.ref(o.kol, o.id);
        if (o.op === "set") b.set(r, o.data); else if (o.op === "update") b.update(r, o.data); else b.delete(r);
      }
      await b.commit();
    }
  }
  /* založení hypotéky: přidělení ID a zápis všeho v JEDNÉ transakci (žádné dvojí H-2026-007) */
  async zalozit(rok, sestav) {
    const { runTransaction } = this.fs;
    return runTransaction(this.db, async tx => {
      const cr = this.ref("meta", "citac"), c = await tx.get(cr);
      const st = c.exists() ? c.data() : {};
      let n = (st[rok] || 0) + 1, id = formatIdHypoteky(rok, n);
      /* pojistka: ID nikdy nepřepíše existující hypotéku (např. po obnově ze zálohy) */
      for (let pokus = 0; pokus < 50 && (await tx.get(this.ref("hypoteky", id))).exists(); pokus++) { n++; id = formatIdHypoteky(rok, n); }
      const vysl = sestav(id);
      if (vysl.ops.length > 480) throw new Error("Příliš mnoho položek najednou.");
      for (const o of vysl.ops) { const r = this.ref(o.kol, o.id); if (o.op === "set") tx.set(r, o.data); else if (o.op === "update") tx.update(r, o.data); else tx.delete(r); }
      tx.set(cr, { ...st, [rok]: n });
      return { id, ...vysl };
    });
  }
  async nactiInterni(id) { if (this.role !== "admin") return null; const s = await this.fs.getDoc(this.ref("interni", id)); return s.exists() ? s.data() : { prijmy: [] }; }
  async nactiAudit(hypotekaId) {
    const { getDocs, query, where } = this.fs;
    const q = this.role === "admin" ? query(this.col("audit"), where("hypotekaId", "==", hypotekaId)) : query(this.col("audit"), where("hypotekaId", "==", hypotekaId), where("citlive", "==", false));
    return (await getDocs(q)).docs.map(d => d.data()).sort((a, b) => a.kdy < b.kdy ? 1 : -1);
  }
  async nactiArchivUkoly(hypotekaId) {
    const { getDocs, query, where } = this.fs;
    const q = this.role === "admin" ? query(this.col("ukoly"), where("hypotekaId", "==", hypotekaId)) : query(this.col("ukoly"), where("hypotekaId", "==", hypotekaId), where("citlive", "==", false));
    return (await getDocs(q)).docs.map(d => ({ id: d.id, ...d.data() }));
  }
  async celaZaloha() {
    const { getDocs } = this.fs, out = { verze: 1, org: this.org, vytvoreno: new Date().toISOString() };
    for (const k of [...KOLEKCE, "meta", "clenove", "pozvanky", "katalogVerze"]) out[k] = (await getDocs(this.col(k))).docs.map(d => ({ id: d.id, ...d.data() }));
    out.interni = {};
    for (const h of out.hypoteky) { const s = await this.fs.getDoc(this.ref("interni", h.id)); if (s.exists()) out.interni[h.id] = s.data(); }
    return out;
  }
  async pozvat(email, role, jmeno) { await this.fs.setDoc(this.fs.doc(this.db, `orgs/${this.org}/pozvanky/${email.toLowerCase()}`), { role, jmeno, vytvoril: this.uid, kdy: new Date().toISOString() }); }
  async pozvanky() { return (await this.fs.getDocs(this.col("pozvanky"))).docs.map(d => ({ email: d.id, ...d.data() })); }
  emailRef() { return this.fs.doc(this.db, `orgs/${this.org}/uzivatel/${this.uid}/nastaveni/email`); }
  async nastaveniEmail() { const s = await this.fs.getDoc(this.emailRef()); return s.exists() ? s.data() : { ranniSouhrn: false }; }
  async ulozNastaveniEmail(d) { await this.fs.setDoc(this.emailRef(), d); }
}

/* přijetí pozvánky po prvním přihlášení */
export async function prijmoutPozvanku(fs, db, org, user) {
  const email = String(user.email || "").toLowerCase();
  const p = await fs.getDoc(fs.doc(db, `orgs/${org}/pozvanky/${email}`));
  if (!p.exists()) return false;
  await fs.setDoc(fs.doc(db, `orgs/${org}/clenove/${user.uid}`), { role: p.data().role, jmeno: p.data().jmeno || user.displayName || email, email, aktivni: true, pridano: new Date().toISOString() });
  await fs.deleteDoc(fs.doc(db, `orgs/${org}/pozvanky/${email}`));
  return true;
}

/* ======================= Lokální demo ======================= */
const KLIC = "hub-demo-v1";
/* úložiště, které nikdy nevyhodí výjimku (sandbox, soukromý režim) – jinak drží data jen v paměti */
function bezpecne(st) {
  const mem = new Map();
  try { const t = "__hub_t"; st.setItem(t, "1"); st.removeItem(t); return st; }
  catch (e) { return { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) }; }
}
export class LocalBackend extends Base {
  constructor(storage = globalThis.localStorage, session = globalThis.sessionStorage) {
    super(); this.st = bezpecne(storage); this.ss = bezpecne(session); this.rezim = "demo";
    /* synchronizace záložek: událost „storage“ chodí až PO zápisu (BroadcastChannel může předběhnout zápis do localStorage) */
    if (typeof addEventListener === "function") addEventListener("storage", e => { if (e.key === KLIC || e.key === null) { this.nacti(); this.emit("vse"); } });
  }
  nacti() {
    let raw = null; try { raw = JSON.parse(this.st.getItem(KLIC)); } catch (e) { raw = null; }
    if (!raw || !raw.hypoteky) raw = this.vytvorDemo();
    this.vse = raw; this.clenove = raw.clenove; this.promitni();
  }
  vytvorDemo() {
    const kat = vychoziKatalog(), d = demoData(kat, dnesPraha());
    const raw = { ...d, interni: d.interni, clenove: DEMO_CLENOVE, meta: { katalog: { id: "katalog", ...kat }, org: { id: "org", nazev: "Demo", posledniZaloha: null }, citac: { [dnesPraha().slice(0, 4)]: d.hypoteky.length } }, katalogVerze: [] };
    this.st.setItem(KLIC, JSON.stringify(raw));
    return raw;
  }
  /* pohled aktuálního uživatele: Lenka nevidí citlivé úkoly, cizí notifikace ani interní příjmy */
  promitni() {
    const v = this.vse, L = this.role !== "admin";
    for (const k of KOLEKCE) this.data[k] = (v[k] || []).filter(x => k === "notifikace" ? x.prijemce === this.uid : !(L && ["ukoly", "urgence", "komentare", "audit"].includes(k) && x.citlive));
    this.data.ukoly = this.data.ukoly.filter(u => !u.archiv);
    this.data.meta = { ...v.meta }; this.data.interni = L ? {} : v.interni;
  }
  async start(uid) {
    this.nacti();
    this.uid = uid || this.ss.getItem("hub-demo-uid") || "u-hanka";
    this.role = (this.clenove.find(c => c.uid === this.uid) || {}).role || "admin";
    this.promitni(); this.emit("vse"); return this;
  }
  prepnout(uid) { this.ss.setItem("hub-demo-uid", uid); this.uid = uid; this.role = this.clenove.find(c => c.uid === uid).role; this.promitni(); this.emit("vse"); }
  ulozit() { this.st.setItem(KLIC, JSON.stringify(this.vse)); this.promitni(); this.emit("vse"); }
  kolekce(kol) { if (kol === "meta" || kol === "interni") return null; if (!this.vse[kol]) this.vse[kol] = []; return this.vse[kol]; }
  najdi(kol, id) {
    if (kol === "meta") return this.vse.meta[id]; if (kol === "interni") return this.vse.interni[id];
    return this.kolekce(kol).find(x => x.id === id);
  }
  async exec(ops) {
    /* stejná kontrola jako pravidla na serveru – celá dávka projde, nebo nic */
    for (const o of ops) {
      const pred = this.najdi(o.kol, o.id), po = o.op === "update" ? { ...pred, ...o.data } : o.data;
      if (o.op === "update" && !pred) throw new Error(`Záznam neexistuje (${o.kol}/${o.id}).`);
      if (!povoleno(this.role, this.uid, o.op, o.kol, pred, po)) throw Object.assign(new Error("Na tuto změnu nemáš oprávnění."), { kod: "permission-denied" });
    }
    const zaloha = JSON.stringify(this.vse);
    try {
      for (const o of ops) {
        if (o.kol === "meta") { this.vse.meta[o.id] = o.op === "delete" ? undefined : o.op === "update" ? { ...this.vse.meta[o.id], ...o.data } : { id: o.id, ...o.data }; continue; }
        if (o.kol === "interni") { if (o.op === "delete") delete this.vse.interni[o.id]; else this.vse.interni[o.id] = { ...(o.op === "update" ? this.vse.interni[o.id] : {}), ...o.data }; continue; }
        const arr = this.kolekce(o.kol), i = arr.findIndex(x => x.id === o.id);
        if (o.op === "delete") { if (i >= 0) arr.splice(i, 1); }
        else if (o.op === "update") arr[i] = { ...arr[i], ...o.data };
        else if (i >= 0) arr[i] = { id: o.id, ...o.data }; else arr.push({ id: o.id, ...o.data });
      }
    } catch (e) { this.vse = JSON.parse(zaloha); throw e; }
    this.ulozit();
  }
  async zalozit(rok, sestav) {
    const c = this.vse.meta.citac || {}; let n = (c[rok] || 0) + 1, id = formatIdHypoteky(rok, n);
    while ((this.vse.hypoteky || []).some(x => x.id === id)) { n++; id = formatIdHypoteky(rok, n); }
    const vysl = sestav(id);
    await this.exec([...vysl.ops, { op: "set", kol: "meta", id: "citac", data: { ...c, [rok]: n } }]);
    return { id, ...vysl };
  }
  async nactiInterni(id) { return this.role === "admin" ? (this.vse.interni[id] || { prijmy: [] }) : null; }
  async nactiAudit(hypotekaId) { return (this.vse.audit || []).filter(a => a.hypotekaId === hypotekaId && (this.role === "admin" || !a.citlive)).sort((a, b) => a.kdy < b.kdy ? 1 : -1); }
  async nactiArchivUkoly(hypotekaId) { return (this.vse.ukoly || []).filter(u => u.hypotekaId === hypotekaId && (this.role === "admin" || !u.citlive)); }
  async celaZaloha() { return { verze: 1, org: "demo", vytvoreno: new Date().toISOString(), ...JSON.parse(JSON.stringify(this.vse)) }; }
  async pozvat() { throw new Error("V demu se nikdo nezve – použij přepínač Hanka/Lenka."); }
  async pozvanky() { return []; }
  async nastaveniEmail() { return (this.vse.nastaveniEmail || {})[this.uid] || { ranniSouhrn: false }; }
  async ulozNastaveniEmail(d) { this.vse.nastaveniEmail = { ...(this.vse.nastaveniEmail || {}), [this.uid]: d }; this.ulozit(); }
  resetDemo() { this.st.removeItem(KLIC); this.nacti(); this.promitni(); this.emit("vse"); }
}
