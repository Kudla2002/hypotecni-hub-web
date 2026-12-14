/* Service worker: appka funguje i při výpadku sítě (statické soubory z mezipaměti, data drží Firestore offline cache).
   Při změně souborů zvedni VERZE. */
const VERZE = "hub-v2";
const SOUBORY = ["./", "index.html", "css/ui.css", "icon.svg", "manifest.webmanifest", "js/app.js", "js/ui.js", "js/config.js", "js/store.js", "js/akce.js",
  "js/v/prehled.js", "js/v/hypoteky.js", "js/v/dalsi.js", "js/v/ukoly.js", "js/logic/datum.js", "js/logic/katalog.js", "js/logic/checklist.js", "js/logic/terminy.js",
  "js/logic/uzavreni.js", "js/logic/fixace.js", "js/logic/prehled.js", "js/logic/notif.js", "js/logic/model.js", "js/logic/demo.js", "js/logic/prava.js"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERZE).then(c => c.addAll(SOUBORY)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== VERZE).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  /* síť napřed (aktuální verze), mezipaměť jako záloha */
  e.respondWith(fetch(e.request).then(r => { const k = r.clone(); caches.open(VERZE).then(c => c.put(e.request, k)); return r; }).catch(() => caches.match(e.request)));
});
