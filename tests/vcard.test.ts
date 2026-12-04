import { describe, expect, it } from "vitest";
import { parseBirthday, parseVcardBirthdays } from "@/lib/aurea/vcard";

const SAMPLE = [
  "BEGIN:VCARD", "VERSION:3.0", "N:Lee;Mia;;;", "FN:Mia Lee", "BDAY:1994-03-21", "END:VCARD",
  "BEGIN:VCARD", "VERSION:3.0", "FN:Sam", "BDAY;X-APPLE-OMIT-YEAR=1604:1604-11-02", "END:VCARD",
  "BEGIN:VCARD", "VERSION:4.0", "N:Park;Jo", "item1.BDAY;VALUE=date:--0709", "END:VCARD",
  "BEGIN:VCARD", "VERSION:3.0", "FN:No Birthday", "TEL:555", "END:VCARD",
  "BEGIN:VCARD", "VERSION:3.0", "FN:Very Long Na", " me Folded", "BDAY:20000101", "END:VCARD",
].join("\r\n");

describe("vCard birthdays", () => {
  it("reads names and the common date forms", () => {
    const { birthdays, contacts } = parseVcardBirthdays(SAMPLE);
    expect(contacts).toBe(5);
    expect(birthdays).toEqual([
      { name: "Mia Lee", month: 3, day: 21, year: 1994 },
      { name: "Sam", month: 11, day: 2, year: undefined },
      { name: "Jo Park", month: 7, day: 9, year: undefined },
      { name: "Very Long Name Folded", month: 1, day: 1, year: 2000 },
    ]);
  });
  it("rejects nonsense dates", () => {
    expect(parseBirthday("1990-13-01")).toBeNull();
    expect(parseBirthday("hello")).toBeNull();
  });
});

import { parseVcardDates, vcardDateTitle } from "@/lib/aurea/vcard";

describe("vCard dates", () => {
  it("reads birthdays, anniversaries and labelled dates", () => {
    const text = [
      "BEGIN:VCARD", "FN:Mia Lee", "BDAY:1994-03-21",
      "item1.X-ABDATE:2019-06-20", "item1.X-ABLabel:_$!<Anniversary>!$_",
      "item2.X-ABDATE;type=pref:2021-09-01", "item2.X-ABLabel:First day at work",
      "ANNIVERSARY:20190620", "END:VCARD",
    ].join("\n");
    const { dates } = parseVcardDates(text);
    expect(dates.map(vcardDateTitle)).toEqual(["Mia Lee’s birthday", "Mia Lee’s anniversary", "Mia Lee · First day at work"]);
    expect(dates[1]).toMatchObject({ month: 6, day: 20, year: 2019 });
  });
});

describe("vCard dates from other apps", () => {
  it("reads Android, Outlook, text dates and nameless-but-emailed contacts", () => {
    const text = [
      "BEGIN:VCARD", "FN:Ana", "X-ANDROID-CUSTOM:vnd.android.cursor.item/contact_event;2015-06-20;1;;;;;;;;;;;;;", "END:VCARD",
      "BEGIN:VCARD", "FN:Ben", "X-MS-ANNIVERSARY:2012-5-3", "END:VCARD",
      "BEGIN:VCARD", "FN:Cy", "BDAY;VALUE=text:April 15", "END:VCARD",
      "BEGIN:VCARD", "EMAIL:dee@example.com", "BDAY:1990-04-15T00:00:00Z", "END:VCARD",
      "BEGIN:VCARD", "FN:Eve", "BDAY:someday", "END:VCARD",
    ].join("\n");
    const { dates, unread } = parseVcardDates(text);
    expect(dates.map(vcardDateTitle)).toEqual(["Ana’s anniversary", "Ben’s anniversary", "Cy’s birthday", "dee@example.com’s birthday"]);
    expect(dates[1]).toMatchObject({ month: 5, day: 3, year: 2012 });
    expect(dates[2]).toMatchObject({ month: 4, day: 15 });
    expect(unread).toEqual([{ name: "Eve", value: "someday" }]);
  });
});
