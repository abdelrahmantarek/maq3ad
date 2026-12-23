import { expect, it } from "vitest";
import { parseDraft } from "./contact-draft";

it("reads a saved draft and refuses anything else", () => {
  expect(parseDraft('{"name":"A","phone":"1","extra":true}')).toEqual({ name: "A", phone: "1" });
  expect(parseDraft('{"name":1}')).toBeNull();
  expect(parseDraft("not json")).toBeNull();
  expect(parseDraft(null)).toBeNull();
});
