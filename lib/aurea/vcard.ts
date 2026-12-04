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
const MONTH_NAMES = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export function parseBirthday(raw: string, params = ""): { month: number; day: number; year?: number } | null {
  const value = raw.trim().replace(/[T ]\d{1,2}:?\d{2}.*$/, "").replace(/T.*$/, "").trim();
  let year: number | undefined;
  let month = 0;
  let day = 0;
  let match: RegExpMatchArray | null;
  if ((match = value.match(/^(\d{4})(\d{2})(\d{2})$/)) || (match = value.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) {
    year = Number(match[1]); month = Number(match[2]); day = Number(match[3]);
  } else if ((match = value.match(/^--(\d{2})-?(\d{2})$/)) || (match = value.match(/^--(\d{1,2})-(\d{1,2})$/))) {
    month = Number(match[1]); day = Number(match[2]);
  } else if ((match = value.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/))) {
    // US style month/day/year
    month = Number(match[1]); day = Number(match[2]); year = match[3] ? Number(match[3]) : undefined;
  } else if ((match = value.match(/^(\d{1,2})\.(\d{1,2})\.(?:(\d{4}))?$/)) || (match = value.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/))) {
    day = Number(match[1]); month = Number(match[2]); year = match[3] ? Number(match[3]) : undefined;
  } else {
    // Text such as "April 15", "15 April 1990", "Apr 15, 1990"
    const text = value.toLowerCase().replace(/,/g, " ");
    const monthIndex = MONTH_NAMES.findIndex((name) => new RegExp(`\\b${name}[a-z]*\\b`).test(text));
    const numbers = text.match(/\d+/g)?.map(Number) ?? [];
    if (monthIndex < 0) return null;
    month = monthIndex + 1;
    day = numbers.find((number) => number >= 1 && number <= 31) ?? 0;
    year = numbers.find((number) => number > 31);
  }
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const omitted = params.match(/X-APPLE-OMIT-YEAR=(\d{4})/i);
  if (year != null && ((omitted && Number(omitted[1]) === year) || year <= 1604)) year = undefined;
  return { month, day, year };
}

/** Any date saved on a contact: birthday, anniversary, or another labelled date. */
export type VcardDate = { name: string; kind: "birthday" | "anniversary" | "other"; label: string; month: number; day: number; year?: number };

/** Apple wraps its built-in labels like "_$!<Anniversary>!$_". */
function cleanLabel(raw: string) {
  const value = unescape(raw).replace(/^_\$!<(.+)>!\$_$/, "$1").trim();
  return value;
}

export function parseVcardDates(text: string): { dates: VcardDate[]; contacts: number; unread: { name: string; value: string }[] } {
  const dates: VcardDate[] = [];
  const unread: { name: string; value: string }[] = [];
  let contacts = 0;
  for (const card of unfold(text).split(/BEGIN:VCARD/i).slice(1)) {
    contacts += 1;
    let fn = "";
    let n = "";
    let org = "";
    let nickname = "";
    let email = "";
    const failed: string[] = [];
    const labels = new Map<string, string>();
    const found: { group?: string; kind: VcardDate["kind"]; label?: string; date: { month: number; day: number; year?: number } }[] = [];
    for (const line of card.split("\n")) {
      const colon = line.indexOf(":");
      if (colon < 0) continue;
      const rawHead = line.slice(0, colon);
      const value = line.slice(colon + 1);
      const groupMatch = rawHead.match(/^([^.;:]+)\.(.*)$/);
      const group = groupMatch?.[1];
      const head = groupMatch ? groupMatch[2] : rawHead;
      const [property, ...params] = head.split(";");
      const paramText = params.join(";");
      const typeLabel = paramText.match(/TYPE=([^;]+)/i)?.[1];
      switch (property.toUpperCase()) {
        case "FN": fn = unescape(value); break;
        case "N": n = unescape(value.split(";").slice(0, 2).reverse().filter(Boolean).join(" ")); break;
        case "ORG": org = unescape(value.split(";")[0]); break;
        case "X-ABLABEL": if (group) labels.set(group, cleanLabel(value)); break;
        case "NICKNAME": nickname = unescape(value.split(",")[0]); break;
        case "EMAIL": if (!email) email = value.trim(); break;
        case "BDAY": case "X-BIRTHDAY": { const date = parseBirthday(value, paramText); if (date) found.push({ group, kind: "birthday", date }); else if (value.trim()) failed.push(value.trim()); break; }
        case "ANNIVERSARY": case "X-ANNIVERSARY": case "X-MS-ANNIVERSARY": case "X-EVOLUTION-ANNIVERSARY": case "X-KADDRESSBOOK-X-ANNIVERSARY": {
          const date = parseBirthday(value, paramText); if (date) found.push({ group, kind: "anniversary", date }); else if (value.trim()) failed.push(value.trim()); break;
        }
        case "X-ABDATE": case "X-DATE": case "X-EVENT": {
          const date = parseBirthday(value, paramText); if (date) found.push({ group, kind: "other", label: typeLabel ? cleanLabel(typeLabel) : undefined, date }); else if (value.trim()) failed.push(value.trim()); break;
        }
        case "X-ANDROID-CUSTOM": {
          // vnd.android.cursor.item/contact_event;DATE;TYPE;LABEL  (1 anniversary, 2 other, 3 birthday)
          const parts = value.split(";");
          if (/contact_event/i.test(parts[0] ?? "")) {
            const date = parseBirthday(parts[1] ?? "");
            const type = parts[2];
            if (date) found.push({ group, kind: type === "3" ? "birthday" : type === "1" ? "anniversary" : "other", label: parts[3] ? unescape(parts[3]) : undefined, date });
            else if (parts[1]) failed.push(parts[1]);
          }
          break;
        }
      }
    }
    const name = fn || n || org || nickname || email;
    failed.forEach((value) => unread.push({ name: name || "A contact with no name", value }));
    if (!name) { found.forEach((item) => unread.push({ name: "A contact with no name", value: `${item.date.month}/${item.date.day}` })); continue; }
    const seen = new Set<string>();
    for (const item of found) {
      let kind = item.kind;
      let label = (item.group ? labels.get(item.group) : undefined) ?? (item.label && !/^pref$/i.test(item.label) ? item.label : "");
      if (kind === "other" && /anniversary/i.test(label)) kind = "anniversary";
      if (kind === "other" && /birthday/i.test(label)) kind = "birthday";
      if (kind !== "other") label = kind === "birthday" ? "Birthday" : "Anniversary";
      else if (!label || /^other$/i.test(label)) label = "Date";
      const key = `${kind}|${label}|${item.date.month}|${item.date.day}`;
      if (seen.has(key)) continue;
      seen.add(key);
      dates.push({ name, kind, label, ...item.date });
    }
  }
  return { dates, contacts, unread };
}

/** "Mia Lee's birthday", "Mia Lee's anniversary", "Mia Lee · First day at work". */
export function vcardDateTitle(item: VcardDate) {
  if (item.kind === "birthday") return `${item.name}’s birthday`;
  if (item.kind === "anniversary") return `${item.name}’s anniversary`;
  return `${item.name} · ${item.label}`;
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
