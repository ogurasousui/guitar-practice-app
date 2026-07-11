import { describe, expect, it } from "vitest";
import {
  advancePlaybackStep,
  getCountInBeat,
  getInitialPlaybackStep,
  getRampedBpm,
  normalizeLoopSteps,
} from "./practiceTiming";

describe("practice timing", () => {
  it("starts one bar before the loop when count-in is enabled", () => {
    expect(getInitialPlaybackStep(true)).toBe(-16);
    expect(getInitialPlaybackStep(false)).toBe(0);
    expect(getCountInBeat(-16)).toBe(1);
    expect(getCountInBeat(-4)).toBe(4);
    expect(getCountInBeat(0)).toBeNull();
  });

  it("advances from count-in into the loop without marking a completed loop", () => {
    expect(advancePlaybackStep(-1, 32)).toEqual({
      step: 0,
      completedLoop: false,
    });
  });

  it("wraps at the selected phrase length", () => {
    expect(advancePlaybackStep(31, 32)).toEqual({
      step: 0,
      completedLoop: true,
    });
    expect(normalizeLoopSteps(30)).toBe(32);
    expect(normalizeLoopSteps(Number.NaN)).toBe(16);
  });

  it("ramps toward the target without overshooting it", () => {
    expect(getRampedBpm(90, 100)).toBe(92);
    expect(getRampedBpm(99, 100)).toBe(100);
    expect(getRampedBpm(100, 100)).toBe(100);
    expect(getRampedBpm(110, 100)).toBe(110);
  });
});
