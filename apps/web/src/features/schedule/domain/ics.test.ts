import { describe, expect, it } from "vitest";
import { googleCalendarUrl, icsFile, webcalUrl } from "./ics";

const entry = {
  uid: "match-1@maq3ad.example",
  title: "صقور الواحة × نجوم المرسى",
  location: "ملعب الواحة الكبير, مدينة الواحة",
  description: "كأس النخلة الفضية · نصف النهائي; تجريبي\nMQ-SMPL-AAA2",
  startsAt: "2026-12-26T18:00:00Z",
  endsAt: "2026-12-26T20:00:00Z",
};

describe("calendar files", () => {
  const file = icsFile([entry], "2026-12-23T12:00:00Z");

  it("writes UTC times and a stable id", () => {
    expect(file).toContain("DTSTART:20261226T180000Z\r\n");
    expect(file).toContain("DTEND:20261226T200000Z\r\n");
    expect(file).toContain("UID:match-1@maq3ad.example\r\n");
  });

  it("escapes text and folds long lines at 75 octets", () => {
    const lines = file.split("\r\n");
    for (const line of lines) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    const unfolded = file.replace(/\r\n /g, "");
    expect(unfolded).toContain("LOCATION:ملعب الواحة الكبير\\, مدينة الواحة");
    expect(unfolded).toContain("نصف النهائي\\; تجريبي\\nMQ-SMPL-AAA2");
  });

  it("builds a calendar link with nothing but the booking", () => {
    const url = new URL(googleCalendarUrl(entry));
    expect(url.searchParams.get("dates")).toBe("20261226T180000Z/20261226T200000Z");
    expect(url.searchParams.get("text")).toBe(entry.title);
    expect([...url.searchParams.keys()].sort()).toEqual(["action", "dates", "details", "location", "text"]);
  });

  it("turns the feed address into a subscription", () => {
    expect(webcalUrl("https://site.example/a.ics")).toBe("webcal://site.example/a.ics");
  });
});
