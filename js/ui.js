/* Drobné UI pomocníky: h() pro DOM, ikony, dialog (sheet), potvrzení, toast. Žádný framework. */
export function h(tag, a = {}, ...deti) {
  const el = document.createElementNS(tag === "svg" || tag === "path" || tag === "rect" || tag === "circle" || tag === "line" || tag === "polyline" ? "http://www.w3.org/2000/svg" : "http://www.w3.org/1999/xhtml", tag);
  for (const [k, v] of Object.entries(a || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.setAttribute("class", v);
    else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else if (k === "value" && "value" in el) el.value = v;
    else if (k === "checked" || k === "selected" || k === "disabled") el[k] = !!v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const d of deti.flat(Infinity)) if (d != null && d !== false) el.append(d instanceof Node ? d : document.createTextNode(String(d)));
  return el;
}
export const frag = (...d) => { const f = document.createDocumentFragment(); for (const x of d.flat(Infinity)) if (x != null && x !== false) f.append(x instanceof Node ? x : document.createTextNode(String(x))); return f; };

const P = {
  home: "M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z", folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  check: "M5 12.5l4.5 4.5L19 7.5", user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0", users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-4-6.3",
  cal: "M4 6h16v15H4zM4 10h16M9 3v5M15 3v5", bank: "M3 10h18L12 4zM5 10v8M9.7 10v8M14.3 10v8M19 10v8M3 21h18", clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  archive: "M3 5h18v4H3zM5 9v11h14V9M10 13h4", book: "M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 19V5M8 7h7", bell: "M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4", plus: "M12 5v14M5 12h14", x: "M6 6l12 12M18 6 6 18", more: "M5 12h.01M12 12h.01M19 12h.01",
  chevL: "M15 6l-6 6 6 6", chevR: "M9 6l6 6-6 6", menu: "M4 6h16M4 12h16M4 18h16", send: "M4 12 20 4l-6 16-3-7z", undo: "M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3",
  alert: "M12 3 2 20h20zM12 10v4M12 17h.01", flag: "M5 21V4h11l-2 4 2 4H5", phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z",
  download: "M12 4v11M7 10l5 5 5-5M4 20h16", upload: "M12 20V9M7 14l5-5 5 5M4 4h16", kanban: "M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v13h-4z", table: "M3 5h18v14H3zM3 10h18M9 5v14",
  moon: "M20 14.5A8 8 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z", lock: "M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3", eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  edit: "M4 20h4L19 9l-4-4L4 16zM14 6l4 4", trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3", coins: "M12 8c4 0 7-1.3 7-3s-3-3-7-3-7 1.3-7 3 3 3 7 3zM5 5v6c0 1.7 3 3 7 3s7-1.3 7-3V5M5 11v6c0 1.7 3 3 7 3s7-1.3 7-3v-6"
};
export const ico = n => { const s = h("svg", { class: "ico", viewBox: "0 0 24 24", "aria-hidden": "true" }); s.append(h("path", { d: P[n] || P.more })); return s; };

/* toast */
let tw;
export function toast(msg, opt = {}) {
  if (!tw) { tw = h("div", { class: "toast-wrap", role: "status", "aria-live": "polite" }); document.body.append(tw); }
  const t = h("div", { class: "toast" + (opt.err ? " err" : "") }, msg, opt.akce ? h("button", { class: "btn btn--s", onclick: () => { opt.akce[1](); t.remove(); } }, opt.akce[0]) : null);
  tw.append(t); setTimeout(() => t.remove(), opt.err ? 7000 : 3500);
}

/* dialog: sheet(titulek, obsah, {ulozit: async()=>bool|void, ulozitText, siroky}) → Promise (zavření) */
export function sheet(titulek, obsah, opt = {}) {
  return new Promise(res => {
    const d = h("dialog", { class: "sheet" + (opt.siroky ? " wide" : ""), "aria-label": titulek });
    const zavri = v => { d.close(); d.remove(); res(v); };
    const ulozBtn = opt.ulozit ? h("button", { class: "btn btn--primary" + (opt.nebezpecne ? " btn--danger" : ""), type: "submit" }, opt.ulozitText || "Uložit") : null;
    const form = h("form", { method: "dialog", onsubmit: async e => {
      e.preventDefault(); if (!opt.ulozit) return zavri(true);
      ulozBtn.disabled = true;
      try { const r = await opt.ulozit(); if (r !== false) zavri(r ?? true); } catch (err) { chyba(err); } finally { ulozBtn.disabled = false; }
    } },
      h("div", { class: "sbar" }, h("h2", {}, titulek), h("button", { type: "button", class: "icon-btn", "aria-label": "Zavřít", onclick: () => zavri(false) }, ico("x"))),
      h("div", { class: "sbody" }, obsah),
      opt.paticka === false ? null : h("div", { class: "sfoot" }, opt.extra || null, h("button", { type: "button", class: "btn", onclick: () => zavri(false) }, opt.ulozit ? "Zrušit" : "Zavřít"), ulozBtn));
    d.append(form); d.addEventListener("cancel", e => { e.preventDefault(); zavri(false); });
    document.body.append(d); d.showModal();
    const f = d.querySelector(".sbody input, .sbody select, .sbody textarea"); if (f && !opt.bezFokusu) f.focus();
    d._zavri = zavri;
  });
}
/* náhrada window.prompt (v sandboxu a na mobilu nefunguje dobře) */
export function zeptej(titulek, popisek) {
  const i = h("input", { class: "field", required: true });
  let v = null;
  return sheet(titulek, [pole(popisek, i)], { ulozit: () => { v = i.value.trim(); return !!v; }, ulozitText: "Přidat" }).then(() => v);
}
export const potvrdit = (text, opt = {}) => sheet(opt.titulek || "Potvrzení", h("p", { style: { margin: 0, whiteSpace: "pre-line" } }, text), { ulozit: () => true, ulozitText: opt.ok || "Potvrdit", nebezpecne: opt.nebezpecne, bezFokusu: true });

export function chyba(e) {
  console.error(e);
  const m = String(e && (e.code || e.kod || e.message) || e);
  toast(/permission/i.test(m) ? "Na tuto změnu nemáš oprávnění." : (e && e.message) || m, { err: true });
}

/* formulářové pomocníky */
export const pole = (label, input, napoveda) => h("label", { class: "lbl" }, label, input, napoveda ? h("span", { class: "hint" }, napoveda) : null);
export const vstup = (a = {}) => h("input", { class: "field", ...a });
export function vyber(moznosti, hodnota, a = {}) {
  const s = h("select", { class: "field", ...a });
  for (const m of moznosti) { const [v, t] = Array.isArray(m) ? m : [m.v ?? m.klic ?? m.id, m.t ?? m.nazev]; s.append(h("option", { value: v ?? "", selected: String(v ?? "") === String(hodnota ?? "") }, t)); }
  return s;
}
export const seg = (moznosti, hodnota, onzmena) => h("div", { class: "seg", role: "group" }, moznosti.map(([v, t]) => h("button", { type: "button", "aria-pressed": String(v === hodnota), onclick: () => onzmena(v) }, t)));
export const tag = (text, ton = "") => h("span", { class: "tag " + ton }, text);
export const prazdne = (titulek, text, akce) => h("div", { class: "empty" }, h("b", {}, titulek), text ? h("div", {}, text) : null, akce || null);
export function stahnout(nazev, obsah, typ = "text/plain") {
  const a = h("a", { href: URL.createObjectURL(new Blob([obsah], { type: typ + ";charset=utf-8" })), download: nazev });
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
export const csv = rows => "﻿" + rows.map(r => r.map(v => { const s = v == null ? "" : String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(";")).join("\r\n");
