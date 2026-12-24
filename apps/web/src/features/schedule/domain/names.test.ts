import { describe, expect, it } from "vitest";
import { crests } from "@/features/matches/crests";
import { sampleBookings } from "../api/samples";
import { fromPitchBooking, fromTicketOrder } from "./derive";
import { detailLine, placeLine, teamsOf, textOf, whereabouts } from "./names";

const now = Date.parse("2026-12-23T11:20:00Z");
const { ticketOrders, pitchBookings } = sampleBookings(now);
const matches = ticketOrders.map((order) => fromTicketOrder(order, now));
const pitches = pitchBookings.map((booking) => fromPitchBooking(booking, now));

describe("texts of the schedule", () => {
  it("write their numbers like the rest of the site", () => {
    expect(textOf({ ar: "دوري الواحات الثماني · الجولة ٦", en: "Eight Oases League · Round 6" }, "ar")).toBe(
      "دوري الواحات الثماني · الجولة 6",
    );
    const shown = [...matches, ...pitches].flatMap((item) => [
      textOf(item.title, "ar"),
      detailLine(item, "ar"),
      placeLine(item, "ar"),
    ]);
    expect(shown.join("")).toMatch(/الجولة \d/);
    expect(shown.join("")).not.toMatch(/[٠-٩]/);
  });

  it("say the venue once", () => {
    const venue = { ar: "ملاعب النخيل", en: "Nakheel Pitches" };
    const place = { name: venue, city: { ar: "حي النخيل", en: "Nakheel" } };
    const pitch = { title: venue, subtitle: { ar: "بادل · ملاعب النخيل", en: "Padel · Nakheel Pitches" }, place };
    expect(detailLine(pitch, "ar")).toBe("بادل");
    expect(detailLine(pitch, "en")).toBe("Padel");
    expect(whereabouts(pitch, "ar")).toBe("حي النخيل");
    expect(whereabouts({ ...pitch, title: { ar: "ملعب 2", en: "Pitch 2" } }, "ar")).toBe("ملاعب النخيل، حي النخيل");
    expect(detailLine(matches[0]!, "en")).toBe(matches[0]!.subtitle.en);
  });
});

describe("the teams of a match", () => {
  it("are read from its title, each with its crest", () => {
    expect(matches.length).toBeGreaterThan(0);
    for (const [index, item] of matches.entries()) {
      const { home, away } = ticketOrders[index]!.match;
      const teams = teamsOf(item);
      expect(teams?.map((team) => team.slug)).toEqual([home.slug, away.slug]);
      expect(teams?.map((team) => team.name)).toEqual([home.name, away.name]);
      expect(teams?.every((team) => team.slug in crests)).toBe(true);
    }
  });

  it("are not looked for in anything else", () => {
    expect(teamsOf(pitches[0]!)).toBeNull();
    expect(teamsOf({ kind: "match", title: { ar: "نهائي الكأس", en: "Cup final" } })).toBeNull();
  });
});
