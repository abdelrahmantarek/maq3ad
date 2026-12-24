import { describe, expect, it } from "vitest";
import { readOptions } from "../src/options";

describe("readOptions", () => {
  it("reads options given one by one, from a list and from a fragment", () => {
    const more = ["b", "c"].map((value) => (
      <option key={value} value={value}>
        {value.toUpperCase()}
      </option>
    ));
    expect(
      readOptions(
        <>
          <option value="">Any</option>
          {more}
          <>
            <option value="d">D</option>
          </>
          {null}
          {false}
        </>,
      ),
    ).toEqual([
      { value: "", label: "Any" },
      { value: "b", label: "B" },
      { value: "c", label: "C" },
      { value: "d", label: "D" },
    ]);
  });

  it("uses the text as the value when none is given, and numbers as text", () => {
    expect(
      readOptions([
        <option key="a">Football</option>,
        <option key="b" value={5}>
          {5} players
        </option>,
      ]),
    ).toEqual([
      { value: "Football", label: "Football" },
      { value: "5", label: "5 players" },
    ]);
  });

  it("keeps what cannot be chosen, and the language of a label", () => {
    expect(
      readOptions(
        <>
          <option value="a" disabled>
            A
          </option>
          <optgroup label="Group" disabled>
            <option value="b">B</option>
          </optgroup>
          <option value="en" lang="en">
            English
          </option>
        </>,
      ),
    ).toEqual([
      { value: "a", label: "A", disabled: true },
      { value: "b", label: "B", disabled: true },
      { value: "en", label: "English", lang: "en" },
    ]);
  });
});
