/* Výchozí katalog postupů – Hanka ho celý upravuje v Knihovně postupů (bez programování).
   DŮLEŽITÉ: všechny podklady jsou jen VÝCHOZÍ NÁVRHY (navrh:true), ne ověřené požadavky bank.
   Konkrétní bankovní metodiky se nevymýšlejí – pole `metodiky` je prázdné, dokud je Hanka sama nezadá a neověří.

   Položka šablony:
   { klic, nazev, typ:"ukol"|"dokument", role:"admin"|"asistentka", faze, povinne, instrukce, obdobi (měsíce/období, volitelné),
     termin:{ od:"zalozeni"|"podpis"|"cerpani"|"smluvni", dni:-10, pracovni:false }, zavisiNa:[klic…], navrh:true,
     uzavreni:"zastava"|"vlastnictvi"|undefined  (podmínka pro uzavření hypotéky) } */

export const FAZE = [
  ["prvni_kontakt", "První kontakt"], ["podklady", "Příprava podkladů"], ["zadost_oceneni", "Žádost a ocenění"],
  ["schvalovani", "Schvalování"], ["schvaleno", "Schváleno – příprava podpisu"], ["podepsano", "Podepsáno"],
  ["priprava_cerpani", "Příprava čerpání"], ["cerpani", "Čerpání"], ["po_cerpani", "Podmínky po čerpání"], ["dokonceno", "Dokončeno"]
];
export const FAZE_NAZEV = Object.fromEntries(FAZE);
export const FAZE_PORADI = Object.fromEntries(FAZE.map(([k], i) => [k, i]));
export const STAV_HYPOTEKY = { aktivni: "Aktivní", pozastaveno: "Pozastaveno", zruseno: "Zrušeno", dokonceno: "Dokončeno" };

export const STAV_UKOLU = [
  ["nezahajeno", "Nezahájeno"], ["pripraveno", "Připraveno k řešení"], ["probiha", "Probíhá"],
  ["ceka_klient", "Čeká na klienta"], ["ceka_banka", "Čeká na banku"], ["ceka_treti", "Čeká na třetí stranu"],
  ["ceka_hanka", "Čeká na Hanku"], ["ceka_lenka", "Čeká na Lenku"], ["ke_schvaleni", "Ke schválení"],
  ["vraceno", "Vráceno k dopracování"], ["hotovo", "Hotovo"], ["nerelevantni", "Nerelevantní"]
];
export const STAV_UKOLU_NAZEV = Object.fromEntries(STAV_UKOLU);
export const UZAVRENE_STAVY = new Set(["hotovo", "nerelevantni"]);
export const STAV_DOKUMENTU = [
  ["nevyzadano", "Nevyžádáno"], ["vyzadano", "Vyžádáno"], ["obdrzeno", "Obdrženo"], ["zkontrolovano", "Zkontrolováno"],
  ["predano_bance", "Předáno bance"], ["akceptovano", "Akceptováno bankou"]
];
export const STAV_DOKUMENTU_NAZEV = Object.fromEntries(STAV_DOKUMENTU);
export const PRIORITY = { nizka: "Nízká", normalni: "Normální", vysoka: "Vysoká", kriticka: "Kritická" };

export const UROVNE = [
  ["zaskoleni", "Zaškolení", "Společně s Hankou – Hanka potvrzuje dokončení"],
  ["ke_schvaleni", "Ke schválení", "Lenka připraví, Hanka schválí"],
  ["samostatne", "Samostatně", "Lenka provede bez schválení, Hanka dostane informaci"],
  ["plna", "Plná odpovědnost", "Lenka sama zahajuje, řeší a kontroluje"]
];
export const UROVEN_NAZEV = Object.fromEntries(UROVNE.map(([k, n]) => [k, n]));
export const vyzadujeSchvaleni = uroven => uroven === "zaskoleni" || uroven === "ke_schvaleni";

export const STAV_CERPANI = { planovano: "Plánováno", v_priprave: "V přípravě", podminky_splneny: "Podmínky splněny", pozadavek_zadan: "Požadavek zadán", vycerpano: "Vyčerpáno", zruseno: "Zrušeno" };
export const STAV_PODMINKY = { otevrena: "Nesplněno", probiha: "Probíhá", splneno: "Splněno", nerelevantni: "Nerelevantní" };
export const STAV_PECE = { planovano: "Plánováno", k_osloveni: "K oslovení", osloven: "Osloven", jednani: "Probíhá jednání", nova_fixace: "Nová fixace", refinancovani: "Refinancování", nezajem: "Klient nemá zájem", vyreseno: "Vyřešeno" };

const p = (klic, nazev, o = {}) => ({ klic, nazev, typ: "ukol", role: "admin", faze: "podklady", povinne: true, instrukce: "", navrh: true, ...o });
const dok = (klic, nazev, o = {}) => p(klic, nazev, { typ: "dokument", ...o });

export function vychoziKatalog() {
  return {
    verze: 1,
    banky: ["Česká spořitelna", "ČSOB Hypoteční banka", "Komerční banka", "Raiffeisenbank", "UniCredit Bank", "mBank", "MONETA Money Bank", "Fio banka", "Oberbank"]
      .map((nazev, i) => ({ id: "b" + (i + 1), nazev, aktivni: true, poznamka: "" })),

    prijmy: [
      { klic: "zamestnani", nazev: "Příjem ze zaměstnání", citlive: false, polozky: [
        dok("zam_potvrzeni", "Potvrzení o příjmu"), dok("zam_vypisy", "Výpisy z účtu", { obdobi: 3 }),
        dok("zam_smlouva", "Pracovní smlouva"), dok("zam_dalsi", "Další doklady dle banky", { povinne: false })] },
      { klic: "osvc", nazev: "Příjem z podnikání – OSVČ", citlive: false, polozky: [
        dok("osvc_dp", "Daňová přiznání", { obdobi: 2, instrukce: "Počet období upřesni podle metodiky banky." }), dok("osvc_podani", "Potvrzení o podání"),
        dok("osvc_uhrada", "Doklad o úhradě daně"), dok("osvc_dalsi", "Další doklady dle banky", { povinne: false })] },
      { klic: "pronajem", nazev: "Příjem z pronájmu", citlive: false, polozky: [
        dok("pron_smlouva", "Nájemní smlouva"), dok("pron_doklady", "Doklady o příjmu z pronájmu"), dok("pron_dalsi", "Další doklady dle banky", { povinne: false })] },
      { klic: "rodicovsky", nazev: "Rodičovský příspěvek", citlive: false, polozky: [
        dok("rod_prizn", "Potvrzení o přiznání příspěvku"), dok("rod_vyplata", "Doklad o výplatě")] },
      { klic: "materska", nazev: "Mateřská – peněžitá pomoc v mateřství", citlive: false, polozky: [
        dok("ppm_potvrzeni", "Potvrzení o PPM"), dok("ppm_vyplata", "Doklad o výplatě")] },
      { klic: "dpc", nazev: "DPČ", citlive: false, polozky: [
        dok("dpc_dohoda", "Dohoda o pracovní činnosti"), dok("dpc_potvrzeni", "Potvrzení o příjmu"), dok("dpc_historie", "Historie výplat")] },
      { klic: "dpp", nazev: "DPP", citlive: false, polozky: [
        dok("dpp_dohoda", "Dohoda o provedení práce"), dok("dpp_potvrzeni", "Potvrzení o příjmu"), dok("dpp_historie", "Historie výplat")] },
      { klic: "vysluhovy", nazev: "Výsluhový příspěvek", citlive: false, polozky: [
        dok("vysl_prizn", "Potvrzení o přiznání příspěvku"), dok("vysl_vyplata", "Doklad o výplatě")] },
      { klic: "invalidni", nazev: "Invalidní důchod", citlive: true, polozky: [
        dok("inv_potvrzeni", "Potvrzení o důchodu"), dok("inv_vyplata", "Doklad o výplatě")] },
      { klic: "sro", nazev: "Příjmy z s.r.o.", citlive: false, polozky: [
        p("sro_zdroj", "Určení konkrétního zdroje příjmu", { instrukce: "Mzda jednatele, podíl na zisku, nebo jiný zdroj?" }),
        dok("sro_zaverka", "Účetní závěrka"), dok("sro_dp", "Daňové přiznání"), dok("sro_vyplaty", "Doklady o výplatě"),
        dok("sro_dalsi", "Další podklady dle metodiky banky", { povinne: false })] }
    ],

    oceneni: [
      { klic: "mistni", nazev: "Místní šetření", polozky: [
        p("oc_identifikace", "Identifikace nemovitosti", { faze: "zadost_oceneni" }),
        p("oc_kontakt", "Zajištění kontaktu pro odhadce", { faze: "zadost_oceneni" }),
        p("oc_objednani", "Objednání ocenění", { faze: "zadost_oceneni", zavisiNa: ["oc_identifikace"] }),
        dok("oc_indiv", "Případné individuální podklady", { faze: "zadost_oceneni", povinne: false }),
        p("oc_kontrola", "Kontrola výsledku ocenění", { faze: "zadost_oceneni", zavisiNa: ["oc_objednani"] })] },
      { klic: "fotografie", nazev: "Ocenění pomocí fotografií", fotky: ["Exteriér", "Kuchyň", "Koupelna", "Obytné místnosti", "Technický stav (kotel, rozvody, okna)"], polozky: [
        p("oc_identifikace", "Identifikace nemovitosti", { faze: "zadost_oceneni" }),
        dok("oc_foto", "Fotodokumentace dle banky", { faze: "zadost_oceneni", instrukce: "Požadované fotografie viz seznam u způsobu ocenění." }),
        dok("oc_dispozice", "Dispozice a výměra", { faze: "zadost_oceneni" }),
        dok("oc_dalsi", "Další požadované podklady", { faze: "zadost_oceneni", povinne: false }),
        p("oc_odeslani", "Odeslání podkladů k ocenění", { faze: "zadost_oceneni", zavisiNa: ["oc_foto", "oc_dispozice"] }),
        p("oc_kontrola", "Kontrola výsledku ocenění", { faze: "zadost_oceneni", zavisiNa: ["oc_odeslani"] })] }
    ],
    typyNemovitosti: [{ klic: "byt", nazev: "Byt" }, { klic: "dum", nazev: "Rodinný dům" }, { klic: "pozemek", nazev: "Pozemek" }, { klic: "jine", nazev: "Jiné" }],

    ucely: [
      { klic: "koupe", nazev: "Koupě", cerpani: "jednorazove", vlastnictvi: true, polozky: [
        dok("kupni_smlouva", "Kupní smlouva"), p("uschova", "Advokátní úschova", { povinne: false, instrukce: "Jen pokud se úschova používá." }),
        p("kontrola_prevodu", "Kontrola převodu vlastnického práva", { role: "asistentka", faze: "po_cerpani", uzavreni: "vlastnictvi" })] },
      { klic: "vystavba", nazev: "Výstavba", cerpani: "postupne", polozky: [
        dok("rozpocet", "Rozpočet"), dok("projektova_dok", "Projektová dokumentace"),
        dok("stavebni_povoleni", "Stavební povolení nebo odpovídající dokument", { povinne: false, instrukce: "Jen pokud je vyžadováno." }),
        p("podminky_vystavby", "Individuální podmínky výstavby", { faze: "podepsano", role: "asistentka" })] },
      { klic: "rekonstrukce", nazev: "Rekonstrukce", cerpani: "postupne", polozky: [
        dok("rozpocet", "Rozpočet"), dok("projektova_dok", "Projektová dokumentace", { povinne: false }),
        dok("stavebni_povoleni", "Stavební povolení nebo odpovídající dokument", { povinne: false })] },
      { klic: "refinancovani", nazev: "Refinancování", cerpani: "jednorazove", polozky: [
        dok("ref_dokumentace", "Dokumentace stávajícího úvěru"), dok("ref_vycisleni", "Vyčíslení zůstatku"),
        dok("ref_podminky", "Podmínky splacení původního úvěru"), dok("ref_indiv", "Individuální podklady", { povinne: false })] },
      { klic: "sjm_notar", nazev: "Vypořádání SJM – notářský zápis", cerpani: "jednorazove", polozky: [
        dok("sjm_nz", "Notářský zápis o změně, zúžení nebo zrušení režimu SJM"), dok("sjm_dohoda", "Dohoda o majetkovém vypořádání"),
        p("kontrola_prevodu", "Kontrola převodu vlastnického práva", { role: "asistentka", faze: "po_cerpani", uzavreni: "vlastnictvi", povinne: false })] },
      { klic: "sjm_rozvod", nazev: "Vypořádání SJM po rozvodu", cerpani: "jednorazove", polozky: [
        dok("sjm_rozsudek", "Rozsudek o rozvodu manželství s doložkou právní moci"), dok("sjm_dohoda_rozvod", "Dohoda o vypořádání SJM po rozvodu"),
        p("kontrola_prevodu", "Kontrola převodu vlastnického práva", { role: "asistentka", faze: "po_cerpani", uzavreni: "vlastnictvi", povinne: false })] }
    ],

    /* společné úkoly každé hypotéky – rozdělené podle kompetencí (Lenka nekomunikuje s bankou, odhadcem ani právníkem) */
    spolecne: [
      p("zaznam_zprostredkovani", "Příprava záznamu o zprostředkování", { role: "asistentka", faze: "prvni_kontakt" }),
      p("posouzeni_prijmu", "Podklady k příjmům – posouzení", { faze: "podklady" }),
      p("podani_zadosti", "Podání žádosti", { faze: "zadost_oceneni", zavisiNa: ["posouzeni_prijmu"] }),
      p("schvaleni", "Schválení hypotéky", { faze: "schvalovani", zavisiNa: ["podani_zadosti"] }),
      p("pojisteni", "Koordinace pojištění nemovitosti", { role: "asistentka", faze: "schvalovani", instrukce: "Domluv s kolegyní pojištění. Řeš už během schvalování." }),
      p("priprava_podpisu", "Příprava podpisu", { faze: "schvaleno", termin: { od: "podpis", dni: -3, pracovni: true } }),
      p("zastavni_smlouva", "Zástavní smlouva – administrativa", { role: "asistentka", faze: "schvaleno", termin: { od: "podpis", dni: -2, pracovni: true } }),
      p("podpis_hs", "Podpis hypoteční smlouvy", { faze: "schvaleno", termin: { od: "podpis", dni: 0 }, zavisiNa: ["priprava_podpisu"] }),
      p("evidence_podminek", "Evidence individuálních podmínek hypoteční smlouvy", { role: "asistentka", faze: "podepsano", zavisiNa: ["podpis_hs"] }),
      p("mango", "Administrativa v Mangu", { faze: "podepsano" }),
      p("prevzeti_dokumentu", "Převzetí podepsaných dokumentů", { role: "asistentka", faze: "podepsano", zavisiNa: ["podpis_hs"] }),
      p("navrh_na_vklad", "Návrh na vklad", { role: "asistentka", faze: "podepsano", zavisiNa: ["zastavni_smlouva"] }),
      p("konverze", "Příprava podkladů ke konverzi", { role: "asistentka", faze: "podepsano", zavisiNa: ["prevzeti_dokumentu"] }),
      p("podani_katastr", "Podání na katastr oprávněnou osobou", { faze: "podepsano", zavisiNa: ["navrh_na_vklad", "konverze"], instrukce: "Aplikace nic na katastr neodesílá. Podává oprávněná osoba." }),
      p("kontrola_prijeti", "Kontrola přijetí návrhu na katastru", { role: "asistentka", faze: "podepsano", zavisiNa: ["podani_katastr"] }),
      p("uhrada_poplatku", "Úhrada poplatku – koordinace", { role: "asistentka", faze: "podepsano" }),
      p("proplaceni_poplatku", "Proplacení poplatku klientem", { role: "asistentka", faze: "podepsano", zavisiNa: ["uhrada_poplatku"] }),
      p("kontrola_podminek_cerpani", "Kontrola podmínek čerpání", { role: "asistentka", faze: "priprava_cerpani", termin: { od: "cerpani", dni: -5, pracovni: true } }),
      p("dolozeni_bance", "Doložení podkladů bance", { faze: "priprava_cerpani", zavisiNa: ["kontrola_podminek_cerpani"], termin: { od: "cerpani", dni: -2, pracovni: true } }),
      p("pozadavek_cerpani", "Zadání požadavku na čerpání", { faze: "priprava_cerpani", zavisiNa: ["dolozeni_bance"], termin: { od: "cerpani", dni: 0 } }),
      p("kontrola_zapisu_zastavy", "Kontrola zápisu zástavního práva", { role: "asistentka", faze: "cerpani", uzavreni: "zastava" }),
      p("list_vlastnictvi", "Získání listu vlastnictví", { role: "asistentka", faze: "cerpani", povinne: false, instrukce: "Jen pokud ho banka požaduje." }),
      p("kontrola_podminek_po", "Kontrola podmínek po čerpání", { role: "asistentka", faze: "po_cerpani" }),
      p("evidence_fixace", "Evidence konce fixace", { faze: "po_cerpani" }),
      p("uzavreni", "Uzavření hypotéky", { faze: "po_cerpani", zavisiNa: ["kontrola_podminek_po", "kontrola_zapisu_zastavy"] })
    ],

    /* matice banka × oblast (příjem / ocenění) × typ nemovitosti – zadává a ověřuje Hanka. Výchozí stav: prázdné. */
    metodiky: [],

    /* úroveň samostatnosti Lenky podle typu úkolu (klíč položky); co tu není → `urovenVychozi` */
    urovenVychozi: "ke_schvaleni",
    urovne: { zaznam_zprostredkovani: "ke_schvaleni", pojisteni: "ke_schvaleni", zastavni_smlouva: "ke_schvaleni", navrh_na_vklad: "ke_schvaleni",
      konverze: "ke_schvaleni", kontrola_prijeti: "samostatne", uhrada_poplatku: "samostatne", proplaceni_poplatku: "samostatne",
      kontrola_podminek_cerpani: "ke_schvaleni", kontrola_zapisu_zastavy: "samostatne", list_vlastnictvi: "samostatne", kontrola_podminek_po: "ke_schvaleni",
      prevzeti_dokumentu: "samostatne", evidence_podminek: "ke_schvaleni", kontrola_prevodu: "samostatne", podminky_vystavby: "zaskoleni" },

    /* Hančina interní pravidla (ne lhůty bank). jednotka: "dny" | "pracovni" | "mesice" */
    rezervy: {
      smluvni: { upozorneni: { hodnota: 1, jednotka: "mesice" }, bezpecny: { hodnota: 10, jednotka: "dny" }, krajni: { hodnota: 5, jednotka: "dny" } },
      klient: { upozorneni: { hodnota: 21, jednotka: "dny" }, bezpecny: { hodnota: 10, jednotka: "dny" }, krajni: { hodnota: 5, jednotka: "dny" } },
      banky: {} /* bankaId → { smluvni:{…} } individuální lhůty banky (přepisují výchozí) */
    },
    fixace: { milniky: [{ mesicu: 24, nazev: "Dlouhodobý výhled" }, { mesicu: 12, nazev: "Upozornění Hance" }, { mesicu: 6, nazev: "Kontrola situace klienta" }, { mesicu: 3, nazev: "Aktivní řešení" }, { mesicu: 1, nazev: "Kontrola výsledku" }] },
    pravidla: { neaktualizovanoDni: 14, podpisPredemDni: 3, urgenceVychoziDni: 3, evidovatCastky: false, retenceLet: 10, zalohaDni: 30 },
    navody: [
      { id: "n1", nazev: "Jak urgovat klienta", text: "1. Zkontroluj, co přesně chybí.\n2. Napiš klientovi krátce a konkrétně: co, do kdy a proč.\n3. V HUBu klikni Urgovat, zapiš způsob a nastav datum další urgence.\n4. Když klient nereaguje ani na třetí urgenci, předej úkol Hance." },
      { id: "n2", nazev: "Kontrola podmínek čerpání", text: "Projdi podmínky čerpání v detailu hypotéky. U každé ověř, že je doklad k dispozici. Bance nic neposílej – připravené podklady předej Hance." }
    ]
  };
}

/* úroveň samostatnosti pro klíč úkolu */
export const urovenPro = (kat, klic) => (kat.urovne && kat.urovne[klic]) || kat.urovenVychozi || "ke_schvaleni";
