import { describe, expect, it } from "vitest";
import { getDrumHits, getGrooveStep } from "./groove";

describe("two-bar drum grooves", () => {
  it("alternates bars when a one-bar phrase loops", () => {
    expect(getGrooveStep(0, 16, 0)).toBe(0);
    expect(getGrooveStep(0, 16, 1)).toBe(16);
    expect(getGrooveStep(0, 16, 2)).toBe(0);
  });

  it("uses the phrase position for a two-bar phrase", () => {
    expect(getGrooveStep(20, 32, 0)).toBe(20);
    expect(getGrooveStep(20, 32, 3)).toBe(20);
  });

  it("provides accented, ghosted, and open-hat articulations", () => {
    expect(getDrumHits("straight-rock", 0)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ instrument: "kick", velocity: 1 }),
      ]),
    );
    expect(getDrumHits("straight-rock", 11)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ instrument: "snare", velocity: 0.24 }),
      ]),
    );
    expect(getDrumHits("straight-rock", 30)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ instrument: "hihat-open" }),
      ]),
    );
  });
});
