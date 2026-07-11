import type { RhythmPatternId } from "./audioEngine";
import { STEPS_PER_BAR } from "./practiceTiming";

export type DrumInstrument =
  | "kick"
  | "snare"
  | "hihat-closed"
  | "hihat-open";

export type DrumHit = {
  step: number;
  instrument: DrumInstrument;
  velocity: number;
  offsetMs?: number;
};

const TWO_BAR_STEPS = STEPS_PER_BAR * 2;

const STRAIGHT_ROCK: DrumHit[] = [
  ...hats([0, 2, 4, 6, 8, 10, 12], 0),
  { step: 14, instrument: "hihat-open", velocity: 0.72, offsetMs: 3 },
  ...hats([16, 18, 20, 22, 24, 26, 28], 16),
  { step: 30, instrument: "hihat-open", velocity: 0.82, offsetMs: 4 },
  { step: 0, instrument: "kick", velocity: 1 },
  { step: 6, instrument: "kick", velocity: 0.52 },
  { step: 8, instrument: "kick", velocity: 0.88 },
  { step: 16, instrument: "kick", velocity: 0.96 },
  { step: 22, instrument: "kick", velocity: 0.58 },
  { step: 24, instrument: "kick", velocity: 0.9 },
  { step: 30, instrument: "kick", velocity: 0.48 },
  { step: 4, instrument: "snare", velocity: 0.92, offsetMs: 5 },
  { step: 11, instrument: "snare", velocity: 0.24, offsetMs: 8 },
  { step: 12, instrument: "snare", velocity: 1, offsetMs: 5 },
  { step: 20, instrument: "snare", velocity: 0.94, offsetMs: 6 },
  { step: 27, instrument: "snare", velocity: 0.26, offsetMs: 9 },
  { step: 28, instrument: "snare", velocity: 1, offsetMs: 5 },
];

const HALF_TIME: DrumHit[] = [
  ...hats([0, 2, 4, 6, 8, 10, 12], 0, 0.48),
  { step: 14, instrument: "hihat-open", velocity: 0.62, offsetMs: 6 },
  ...hats([16, 18, 20, 22, 24, 26, 28], 16, 0.5),
  { step: 30, instrument: "hihat-open", velocity: 0.68, offsetMs: 7 },
  { step: 0, instrument: "kick", velocity: 1 },
  { step: 6, instrument: "kick", velocity: 0.55 },
  { step: 11, instrument: "kick", velocity: 0.42 },
  { step: 16, instrument: "kick", velocity: 0.96 },
  { step: 22, instrument: "kick", velocity: 0.5 },
  { step: 27, instrument: "kick", velocity: 0.46 },
  { step: 7, instrument: "snare", velocity: 0.22, offsetMs: 10 },
  { step: 8, instrument: "snare", velocity: 1, offsetMs: 8 },
  { step: 23, instrument: "snare", velocity: 0.24, offsetMs: 11 },
  { step: 24, instrument: "snare", velocity: 1, offsetMs: 8 },
];

const FUNK_EIGHTHS: DrumHit[] = [
  ...hats([0, 2, 3, 4, 6, 8, 10, 11, 12, 14], 0, 0.5),
  ...hats([16, 18, 19, 20, 22, 24, 26, 27, 28], 16, 0.52),
  { step: 30, instrument: "hihat-open", velocity: 0.76, offsetMs: 4 },
  { step: 0, instrument: "kick", velocity: 0.98 },
  { step: 3, instrument: "kick", velocity: 0.5 },
  { step: 10, instrument: "kick", velocity: 0.72 },
  { step: 16, instrument: "kick", velocity: 1 },
  { step: 19, instrument: "kick", velocity: 0.56 },
  { step: 26, instrument: "kick", velocity: 0.76 },
  { step: 4, instrument: "snare", velocity: 0.9, offsetMs: 4 },
  { step: 9, instrument: "snare", velocity: 0.22, offsetMs: 7 },
  { step: 12, instrument: "snare", velocity: 0.96, offsetMs: 4 },
  { step: 20, instrument: "snare", velocity: 0.92, offsetMs: 5 },
  { step: 25, instrument: "snare", velocity: 0.24, offsetMs: 8 },
  { step: 28, instrument: "snare", velocity: 1, offsetMs: 4 },
];

const GROOVES: Record<RhythmPatternId, DrumHit[]> = {
  "straight-rock": STRAIGHT_ROCK,
  "half-time": HALF_TIME,
  "funk-eighths": FUNK_EIGHTHS,
};

export function getGrooveStep(
  step: number,
  loopSteps: number,
  loopIteration: number,
) {
  if (loopSteps >= TWO_BAR_STEPS) {
    return step % TWO_BAR_STEPS;
  }

  return (step % STEPS_PER_BAR) + (loopIteration % 2) * STEPS_PER_BAR;
}

export function getDrumHits(pattern: RhythmPatternId, grooveStep: number) {
  return GROOVES[pattern].filter((hit) => hit.step === grooveStep);
}

function hats(
  steps: number[],
  barOffset: number,
  baseVelocity = 0.56,
): DrumHit[] {
  return steps.map((step, index) => ({
    step,
    instrument: "hihat-closed",
    velocity: Math.min(0.82, baseVelocity + (index % 2 === 0 ? 0.14 : 0)),
    offsetMs: index % 2 === 0 ? 0 : 3 + barOffset / 16,
  }));
}
