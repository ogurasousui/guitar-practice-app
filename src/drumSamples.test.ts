import { describe, expect, it } from "vitest";
import { DRUM_SAMPLE_FILES } from "./drumSamples";

describe("drum sample manifest", () => {
  it("contains unique WAV files for every required articulation", () => {
    const fileNames = Object.values(DRUM_SAMPLE_FILES);

    expect(fileNames).toHaveLength(7);
    expect(new Set(fileNames).size).toBe(fileNames.length);
    expect(fileNames.every((fileName) => fileName.endsWith(".wav"))).toBe(true);
  });
});
