/* Zrcadlo pravidel firestore.rules pro rozhraní a lokální demo.
   SKUTEČNOU ochranu dělají pravidla na serveru – tohle jen schová akce, které by server odmítl,
   a v demo režimu (bez serveru) je vynucuje, aby demo Lenky odpovídalo ostrému provozu. */
const POLE_UKOL_L = new Set(["stav", "dokStav", "termin", "terminRucne", "dalsiKontrola", "dalsiUrgence", "urgenceCount", "odpovedna", "priorita", "popis", "zmeneno", "zmenil", "dokonceno", "schvaleni"]);
const POLE_CERP_L = new Set(["stav", "poznamky", "podminky", "zmeneno", "zmenil"]);

export function povoleno(role, uid, op, kol, pred, po) {
  if (role === "admin") return true;
  if (role !== "asistentka") return false;
  const zm = pred && po ? Object.keys(po).filter(k => JSON.stringify(po[k]) !== JSON.stringify(pred[k])) : [];
  const jen = set => zm.every(k => set.has(k));
  switch (kol) {
    case "audit": case "urgence": case "komentare":
      return op === "set" && !pred && (po.kdo === uid || po.autor === uid) && po.citlive === false;
    case "notifikace":
      return op === "set" ? po.vytvoril === uid && po.precteno === false : op === "update" && pred.prijemce === uid && jen(new Set(["precteno"]));
    case "hypoteky":
      return op === "update" && jen(new Set(["aktualizovano", "aktualizoval"])) && po.aktualizoval === uid;
    case "ukoly":
      if (op === "delete") return false;
      if (!pred) return op === "set" && po.citlive === false && po.klic == null && po.vytvoril === uid && !["hotovo", "nerelevantni"].includes(po.stav) && po.schvaleni == null;
      if (pred.citlive !== false || !jen(POLE_UKOL_L) || po.zmenil !== uid || po.stav === "nerelevantni") return false;
      if (pred.vyzadujeSchvaleni && po.stav === "hotovo") return false;
      if (zm.includes("schvaleni") && !(po.schvaleni && po.schvaleni.stav === "ceka" && po.schvaleni.kdo === uid)) return false;
      return true;
    case "cerpani":
      return op === "update" && jen(POLE_CERP_L) && ["planovano", "v_priprave", "podminky_splneny"].includes(po.stav) && !["pozadavek_zadan", "vycerpano", "zruseno"].includes(pred.stav);
    case "podminky":
      if (op === "delete") return false;
      if (!pred) return po.dolozenoBance === false && po.akceptovano === false;
      return !zm.includes("dolozenoBance") && !zm.includes("akceptovano") && !zm.includes("hypotekaId");
    default:
      return false; /* katalog, fixace, klienti, členové, interní příjmy */
  }
}

/* pomocníci pro rozhraní */
export const muzeSchvalovat = role => role === "admin";
export const muzeSpravovat = role => role === "admin";
export function muzeDokoncit(role, u) { return role === "admin" || !u.vyzadujeSchvaleni; }
