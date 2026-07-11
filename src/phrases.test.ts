import { describe, expect, it } from "vitest";
import { phrases } from "./phrases";

describe("phrase practice metadata", () => {
  it("defines a usable recommended tempo for every phrase", () => {
    expect(phrases.length).toBeGreaterThan(0);

    phrases.forEach((phrase) => {
      expect(phrase.recommendedBpm, phrase.id).toBeGreaterThanOrEqual(60);
      expect(phrase.recommendedBpm, phrase.id).toBeLessThanOrEqual(160);
    });
  });
});
