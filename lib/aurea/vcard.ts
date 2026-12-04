/** A birthday read from a contacts (.vcf) file. */
export type VcardBirthday = { name: string; month: number; day: number; year?: number };

/** Undo vCard line folding: a line that starts with a space or tab continues the one before. */
function unfold(text: string) {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n[ \t]/g, "");
}

function unescape(value: string) {
  return value.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim();
}

/**
 * Reads BDAY from each card. Handles 19900415, 1990-04-15, --0415, --04-15,
 * and Apple's "no year" form (X-APPLE-OMIT-YEAR / year 1604).
 */
export function parseBirthday(raw: string, params = ""): { month: number; day: number; year?: number } | null {
  const value = raw.trim().replace(/T.*$/, "");
  const match = value.match(/^(?:(\d{4})|--)-?(\d{2})-?(\d{2})$/);
  if (!match) return null;
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let year = match[1] ? Number(match[1]) : undefined;
  const omitted = params.match(/X-APPLE-OMIT-YEAR=(\d{4})/i);
  if (year != null && ((omitted && Number(omitted[1]) === year) || year <= 1604)) year = undefined;
  return { month, day, year };
}

export function parseVcardBirthdays(text: string): { birthdays: VcardBirthday[]; contacts: number } {
  const birthdays: VcardBirthday[] = [];
  let contacts = 0;
  for (const card of unfold(text).split(/BEGIN:VCARD/i).slice(1)) {
    contacts += 1;
    let fn = "";
    let n = "";
    let org = "";
    let bday: ReturnType<typeof parseBirthday> = null;
    for (const line of card.split("\n")) {
      const colon = line.indexOf(":");
      if (colon < 0) continue;
      // Drop an "item1." group prefix, keep parameters (after ;) separately.
      const head = line.slice(0, colon).replace(/^[^.;:]+\./, "");
      const value = line.slice(colon + 1);
      const [property, ...params] = head.split(";");
      switch (property.toUpperCase()) {
        case "FN": fn = unescape(value); break;
        case "N": n = unescape(value.split(";").slice(0, 2).reverse().filter(Boolean).join(" ")); break;
        case "ORG": org = unescape(value.split(";")[0]); break;
        case "BDAY": bday = parseBirthday(value, params.join(";")); break;
      }
    }
    const name = fn || n || org;
    if (bday && name) birthdays.push({ name, ...bday });
  }
  return { birthdays, contacts };
}
