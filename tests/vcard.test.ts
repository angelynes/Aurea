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
