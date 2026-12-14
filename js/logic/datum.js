/* Datumy v Hypotečním HUBu.
   Termíny bez času (podpis, čerpání, fixace…) se ukládají jako text „YYYY-MM-DD“ v pražském čase –
   žádné posuny o den kvůli časovým pásmům. Časové razítko (vytvořeno, změněno) je ISO text v UTC. */

export const TZ = "Europe/Prague";

const pad = n => String(n).padStart(2, "0");
const toISO = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const fromISO = s => { const [y, m, d] = String(s).split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };

export const jeDatum = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && toISO(fromISO(s)) === s;

/* dnešek v Praze (volitelně „teď“ pro testy) */
export function dnes(ted = new Date()) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(ted);
  const g = t => p.find(x => x.type === t).value;
  return `${g("year")}-${g("month")}-${g("day")}`;
}

export function pridejDny(s, n) { const d = fromISO(s); d.setUTCDate(d.getUTCDate() + n); return toISO(d); }
export function pridejMesice(s, n) {
  const d = fromISO(s), den = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  const posl = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(den, posl));
  return toISO(d);
}
export const rozdilDni = (a, b) => Math.round((fromISO(b) - fromISO(a)) / 864e5); /* b − a */
export const denTydne = s => fromISO(s).getUTCDay(); /* 0 = neděle */

/* Velikonoční neděle (anonymní gregoriánský algoritmus) */
function velikonoce(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mes = Math.floor((h + l - 7 * m + 114) / 31), den = ((h + l - 7 * m + 114) % 31) + 1;
  return `${y}-${pad(mes)}-${pad(den)}`;
}
const svatkyCache = new Map();
export function svatky(y) {
  if (svatkyCache.has(y)) return svatkyCache.get(y);
  const v = velikonoce(y);
  const s = new Set(["01-01", "05-01", "05-08", "07-05", "07-06", "09-28", "10-28", "11-17", "12-24", "12-25", "12-26"].map(x => `${y}-${x}`));
  s.add(pridejDny(v, -2)); s.add(pridejDny(v, 1)); /* Velký pátek, Velikonoční pondělí */
  svatkyCache.set(y, s); return s;
}
export const jeSvatek = s => svatky(Number(s.slice(0, 4))).has(s);
export const jePracovni = s => { const w = denTydne(s); return w !== 0 && w !== 6 && !jeSvatek(s); };

/* posun o n dní; pracovni=true → počítají se jen pracovní dny (víkendy a české svátky se přeskočí) */
export function posun(s, n, pracovni = false) {
  if (!pracovni || n === 0) return pridejDny(s, n);
  let d = s, krok = n > 0 ? 1 : -1, zbyva = Math.abs(n);
  while (zbyva > 0) { d = pridejDny(d, krok); if (jePracovni(d)) zbyva--; }
  return d;
}
/* nejbližší pracovní den nejpozději v daný den (pro interní termíny – raději dřív než pozdě) */
export function predchoziPracovni(s) { let d = s; while (!jePracovni(d)) d = pridejDny(d, -1); return d; }

const MES = ["ledna", "února", "března", "dubna", "května", "června", "července", "srpna", "září", "října", "listopadu", "prosince"];
export const MESICE = ["leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec"];
export const DNY = ["neděle", "pondělí", "úterý", "středa", "čtvrtek", "pátek", "sobota"];
export const DNY_KR = ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"];

export function fmt(s, styl = "kratky") {
  if (!s) return "—";
  const d = fromISO(s);
  if (styl === "dlouhy") return `${d.getUTCDate()}. ${MES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  return `${d.getUTCDate()}. ${d.getUTCMonth() + 1}. ${d.getUTCFullYear()}`;
}
/* „dnes“, „zítra“, „za 5 dní“, „před 3 dny“ */
export function relativne(s, ref) {
  if (!s) return "";
  const n = rozdilDni(ref, s);
  if (n === 0) return "dnes";
  if (n === 1) return "zítra";
  if (n === -1) return "včera";
  const a = Math.abs(n), sl = a < 5 ? "dny" : "dní";
  return n > 0 ? `za ${a} ${a === 1 ? "den" : sl}` : `před ${a} ${a === 1 ? "dnem" : "dny"}`;
}
export const fmtCas = iso => iso ? new Intl.DateTimeFormat("cs-CZ", { timeZone: TZ, day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : "—";
export const fmtKc = n => n == null || n === "" ? "—" : new Intl.NumberFormat("cs-CZ", { style: "currency", currency: "CZK", maximumFractionDigits: 0 }).format(n);
export const zacatekTydne = s => pridejDny(s, -((denTydne(s) + 6) % 7));
export const mesicKlic = s => s.slice(0, 7);
