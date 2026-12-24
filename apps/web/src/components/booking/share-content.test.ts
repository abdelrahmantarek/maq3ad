import { expect, it } from "vitest";
import { shareText } from "./share-content";

it("tells a booking in words, with the public page last", () => {
  const text = shareText(
    {
      title: "Pitch one",
      rows: [
        { label: "When", value: "Friday, 6 pm" },
        { label: "Seats", value: "Block 1, row 2, seat 3\nBlock 1, row 2, seat 4" },
        { label: "Reference", value: "ML-ABCD-EFGH", code: true },
      ],
      path: "/en/pitches/one",
      file: "one",
    },
    "https://example.test",
  );
  expect(text).toBe(
    [
      "Pitch one",
      "When: Friday, 6 pm",
      "Seats:",
      "Block 1, row 2, seat 3",
      "Block 1, row 2, seat 4",
      "Reference: ML-ABCD-EFGH",
      "",
      "https://example.test/en/pitches/one",
    ].join("\n"),
  );
});
