/* Fiktivní demo data – všechny termíny jsou RELATIVNÍ k dnešku, takže demo zůstane použitelné i za rok.
   Žádná skutečná klientská data: jména jsou smyšlená, Mango ID má prefix DEMO-. */
import { sestav } from "./checklist.js";
import { ukolyZNavrhu, vychoziCerpani, fixaceZHypoteky, formatIdHypoteky, noveId } from "./model.js";
import { FAZE_PORADI } from "./katalog.js";
import { pridejDny, pridejMesice } from "./datum.js";

export const DEMO_CLENOVE = [
  { uid: "u-hanka", role: "admin", jmeno: "Hanka", email: "hanka@demo.cz" },
  { uid: "u-lenka", role: "asistentka", jmeno: "Lenka", email: "lenka@demo.cz" }
];

/* [klient, účely, příjmy, ocenění, banka, fáze, extra] – offsety jsou ve dnech od dneška */
const PRIPADY = [
  ["Novákovi", ["koupe"], ["zamestnani", "pronajem"], "fotografie", "b1", "podklady", { vytvoreno: -10, idealni: 60, smluvni: 150, poTerminu: true }],
  ["Dvořákovi", ["vystavba"], ["osvc"], "mistni", "b3", "cerpani", { vytvoreno: -200, podpis: -120, smluvni: 120, cerpani: [["vycerpano", -60], ["v_priprave", 14], ["planovano", 75]], fixace: 5 }],
  ["Svobodová L.", ["rekonstrukce"], ["zamestnani", "rodicovsky"], "fotografie", "b4", "priprava_cerpani", { vytvoreno: -70, podpis: -20, smluvni: 4, idealni: 3, fixace: 5 }],
  ["Procházkovi", ["refinancovani"], ["zamestnani"], "fotografie", "b2", "schvalovani", { vytvoreno: -25, idealni: 45, keSchvaleni: ["pojisteni"] }],
  ["Černý P.", ["sjm_notar"], ["dpp", "zamestnani"], "mistni", "b7", "podklady", { vytvoreno: -14, cekaKlient: true, idealni: 70 }],
  ["Veselá M.", ["sjm_rozvod"], ["materska"], "mistni", "b5", "zadost_oceneni", { vytvoreno: -30, aktualizovano: -22, idealni: 50 }],
  ["Horákovi", ["koupe"], ["osvc", "sro"], "mistni", "b6", "schvaleno", { vytvoreno: -45, podpis: 2, idealni: 30, smluvni: 120, keSchvaleni: ["zastavni_smlouva"] }],
  ["Král M.", ["koupe"], ["zamestnani"], "fotografie", "b1", "priprava_cerpani", { vytvoreno: -50, podpis: -10, idealni: 6, smluvni: 90, fixace: 7 }],
  ["Pokorní", ["koupe"], ["invalidni", "zamestnani"], "mistni", "b3", "podepsano", { vytvoreno: -40, podpis: -3, idealni: 25, smluvni: 100, fixace: 5 }],
  ["Kučerovi", ["vystavba"], ["dpc", "zamestnani"], "mistni", "b2", "po_cerpani", { vytvoreno: -400, podpis: -330, smluvni: -30, cerpani: [["vycerpano", -300], ["vycerpano", -200], ["vycerpano", -40]], podminkaPo: -5, fixace: 4 }],
  ["Němcovi", ["koupe"], ["zamestnani"], "fotografie", "b4", "po_cerpani", { vytvoreno: -150, podpis: -100, smluvni: -60, cerpani: [["vycerpano", -80]], vseHotovo: true, fixace: 5 }],
  ["Fialová J.", ["refinancovani"], ["vysluhovy"], "fotografie", "b1", "dokonceno", { vytvoreno: -900, podpis: -850, cerpani: [["vycerpano", -840]], fixaceMes: 10 }],
  ["Růžička T.", ["koupe"], ["zamestnani"], "mistni", "b3", "dokonceno", { vytvoreno: -1200, podpis: -1150, cerpani: [["vycerpano", -1140]], fixaceMes: 20 }],
  ["Benešovi", ["rekonstrukce"], ["osvc"], "mistni", "b2", "dokonceno", { vytvoreno: -700, podpis: -650, cerpani: [["vycerpano", -600], ["vycerpano", -500]], fixaceMes: 50 }],
  ["Jelínek D.", ["koupe"], ["zamestnani"], "fotografie", "b5", "prvni_kontakt", { vytvoreno: 0, idealni: 90 }],
  ["Konečných", ["koupe"], ["zamestnani", "dpp"], "fotografie", "b6", "schvaleno", { vytvoreno: -35, podpis: 9, idealni: 130, smluvni: 110 }],
  ["Zelenka R.", ["koupe"], ["osvc"], "mistni", "b7", "podklady", { vytvoreno: -60, stav: "pozastaveno", aktualizovano: -40 }],
  ["Holubovi", ["koupe", "sjm_notar"], ["zamestnani", "osvc"], "mistni", "b1", "dokonceno", { vytvoreno: -1800, podpis: -1750, cerpani: [["vycerpano", -1740]], fixaceMes: 2, pece: "osloven" }]
];

export function demoData(kat, dnes) {
  const uidPro = r => (DEMO_CLENOVE.find(c => c.role === r) || DEMO_CLENOVE[0]).uid;
  const H = "u-hanka", L = "u-lenka", ted = new Date().toISOString();
  const rok = dnes.slice(0, 4);
  const d = n => n == null ? null : pridejDny(dnes, n);
  const out = { interni: {}, hypoteky: [], klienti: [], ukoly: [], cerpani: [], podminky: [], fixace: [], urgence: [], komentare: [], audit: [], notifikace: [] };
  PRIPADY.forEach(([klient, ucely, prijmy, oceneni, banka, faze, x], i) => {
    const id = formatIdHypoteky(rok, i + 1), klientId = "k" + (i + 1);
    const dok = faze === "dokonceno";
    const h = {
      id, klientId, klientOznaceni: klient, mangoId: "DEMO-" + (1000 + i), bankaId: banka, ucely, faze, stav: x.stav || (dok ? "dokonceno" : "aktivni"),
      typCerpani: ucely.some(u => u === "vystavba" || u === "rekonstrukce") ? "postupne" : "jednorazove",
      oceneni, typNemovitosti: ucely.includes("vystavba") ? "dum" : "byt", odpovedna: H,
      datumKontaktu: d(x.vytvoreno), datumSchuzky: d(x.vytvoreno + 3),
      datumZadosti: FAZE_PORADI[faze] >= FAZE_PORADI.zadost_oceneni ? d(x.vytvoreno + 12) : null,
      oceneniObjednano: FAZE_PORADI[faze] >= FAZE_PORADI.zadost_oceneni ? d(x.vytvoreno + 13) : null,
      oceneniDokonceno: FAZE_PORADI[faze] >= FAZE_PORADI.schvalovani ? d(x.vytvoreno + 20) : null,
      predanoKeSchvaleni: FAZE_PORADI[faze] >= FAZE_PORADI.schvalovani ? d(x.vytvoreno + 21) : null,
      datumSchvaleni: FAZE_PORADI[faze] >= FAZE_PORADI.schvaleno ? d(x.vytvoreno + 30) : null,
      podpisPlan: d(x.podpis), podpisSkutecny: x.podpis != null && x.podpis <= 0 ? d(x.podpis) : null,
      idealniCerpani: d(x.idealni), smluvniCerpani: d(x.smluvni), interniBezpecny: null, interniKrajni: null, rucne: {},
      vycerpanoDne: dok ? d(x.podpis + 20) : null, podminkyPoSplneny: dok ? d(x.podpis + 60) : null,
      konecFixace: x.fixaceMes ? pridejMesice(dnes, x.fixaceMes) : x.fixace ? pridejMesice(dnes, 12 * x.fixace) : null,
      poznamky: i === 2 ? "Klientka potřebuje peníze na fakturu stavební firmy." : "", rizika: i === 15 ? "Ideální termín klienta je po smluvním termínu – domluvit." : "",
      zastavaPozadovana: true, cerpaniUkonceno: false, castka: null,
      vytvoreno: d(x.vytvoreno) + "T08:00:00.000Z", vytvorenoDne: d(x.vytvoreno), vytvoril: H,
      aktualizovano: (x.aktualizovano != null ? d(x.aktualizovano) : d(Math.max(x.vytvoreno, -2))) + "T09:00:00.000Z", aktualizoval: H,
      uzavreno: dok ? d(x.podpis + 70) : null, uzavrel: dok ? H : null, archiv: dok, demo: true
    };
    out.hypoteky.push(h);
    out.interni[id] = { prijmy, poznamky: "" };
    out.klienti.push({ id: klientId, mangoId: h.mangoId, oznaceni: klient });
    const navrhy = sestav({ ucely, prijmy, oceneni, bankaId: banka, typNemovitosti: h.typNemovitosti, podpisPlan: h.podpisPlan, idealniCerpani: h.idealniCerpani, smluvniCerpani: h.smluvniCerpani }, kat, { dnes: h.vytvorenoDne });
    const ukoly = ukolyZNavrhu(navrhy, h, uidPro, H, ted);
    const fi = FAZE_PORADI[faze];
    for (const u of ukoly) {
      const ufi = FAZE_PORADI[u.faze];
      if (dok || x.vseHotovo || ufi < fi) {
        if (!u.povinne && ufi < fi && u.klic === "list_vlastnictvi") { u.stav = "nerelevantni"; continue; }
        if (u.klic === "uzavreni" && !dok) continue;
        u.stav = "hotovo"; u.dokonceno = d(x.vytvoreno + 5 * (ufi + 1)) + "T10:00:00.000Z"; u.zmenil = u.odpovedna;
        if (u.typ === "dokument") u.dokStav = "predano_bance";
        if (u.vyzadujeSchvaleni) u.schvaleni = { stav: "schvaleno", kdo: H, kdy: u.dokonceno, komentar: "" };
      } else if (ufi === fi && u.stav === "pripraveno") {
        if (!u.termin) u.termin = d(3 + (ukoly.indexOf(u) % 6));
        if (u.typ === "dokument") u.dokStav = "vyzadano";
      }
      if (dok) u.archiv = true;
    }
    const prvniOtevrene = ukoly.filter(u => u.stav === "pripraveno");
    if (x.poTerminu && prvniOtevrene[0]) { prvniOtevrene[0].termin = d(-3); prvniOtevrene[0].priorita = "vysoka"; }
    if (x.cekaKlient) for (const u of prvniOtevrene.filter(u => u.typ === "dokument").slice(0, 2)) {
      u.stav = "ceka_klient"; u.dalsiUrgence = dnes; u.urgenceCount = 1;
      out.urgence.push({ id: noveId("g"), ukolId: u.id, hypotekaId: id, kdy: d(-4) + "T09:30:00.000Z", kdo: H, zpusob: "e-mail", poznamka: "Vyžádány podklady.", dalsi: dnes });
    }
    for (const k of x.keSchvaleni || []) { const u = ukoly.find(u => u.klic === k); if (u) { u.stav = "ke_schvaleni"; u.zmenil = L; u.schvaleni = { stav: "ceka", kdo: L, kdy: ted, komentar: "Připraveno, prosím o kontrolu." }; } }
    out.ukoly.push(...ukoly);

    const cer = x.cerpani ? x.cerpani.map(([stav, off], j) => ({ id: noveId("c"), hypotekaId: id, poradi: j + 1, planovany: d(off), idealni: d(off), skutecny: stav === "vycerpano" ? d(off) : null, castka: null, stav, podminky: "", poznamky: "", vytvoreno: ted }))
      : FAZE_PORADI[faze] >= FAZE_PORADI.schvaleno ? vychoziCerpani(h, ted) : [];
    if (x.vseHotovo) for (const c of cer) c.stav = "vycerpano";
    out.cerpani.push(...cer);
    if (FAZE_PORADI[faze] >= FAZE_PORADI.podepsano) {
      const P = (typ, text, stav, termin, extra = {}) => out.podminky.push({ id: noveId("p"), hypotekaId: id, typ, text, typPodminky: "smluvni", termin, odpovedna: L, stav, podklady: "", splnenoDne: stav === "splneno" ? d(-10) : null, vyzadujeDolozeni: true, dolozenoBance: stav === "splneno", vyzadujeAkceptaci: false, akceptovano: false, poznamka: "", vytvoreno: ted, ...extra });
      P("cerpani", "Pojistná smlouva k nemovitosti s vinkulací", dok || x.vseHotovo || FAZE_PORADI[faze] >= FAZE_PORADI.cerpani ? "splneno" : "otevrena", d(x.smluvni != null ? x.smluvni - 15 : 10));
      P("cerpani", "Návrh na vklad zástavního práva s podacím razítkem", dok || x.vseHotovo || FAZE_PORADI[faze] >= FAZE_PORADI.cerpani ? "splneno" : "probiha", d(x.smluvni != null ? x.smluvni - 12 : 12));
      P("po_cerpani", "Výpis z KN se zapsaným zástavním právem", dok || x.vseHotovo ? "splneno" : "otevrena", d(x.podminkaPo ?? 60), { vyzadujeAkceptaci: true, akceptovano: dok || !!x.vseHotovo });
    }
    if (h.konecFixace) {
      const f = fixaceZHypoteky(h, ted);
      if (x.pece) { f.stavPece = x.pece; f.kontakty.push({ kdy: d(-6) + "T10:00:00.000Z", kdo: H, zpusob: "telefon", poznamka: "Klient zvažuje refinancování." }); }
      if (i === 11) f.historie.push({ konec: pridejMesice(dnes, 10 - 60), nahrazeno: d(-850), poznamka: "Původní fixace" });
      out.fixace.push(f);
    }
    out.audit.push({ id: noveId("a"), hypotekaId: id, kdy: h.vytvoreno, kdo: H, akce: "zalozeni", text: "Hypotéka založena", citlive: false });
  });
  return out;
}
