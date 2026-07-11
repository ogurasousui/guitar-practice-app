export const STEPS_PER_BAR = 16;

export type PlaybackAdvance = {
  step: number;
  completedLoop: boolean;
};

export function normalizeLoopSteps(loopSteps: number) {
  if (!Number.isFinite(loopSteps)) {
    return STEPS_PER_BAR;
  }

  return Math.max(
    STEPS_PER_BAR,
    Math.round(loopSteps / STEPS_PER_BAR) * STEPS_PER_BAR,
  );
}

export function getInitialPlaybackStep(countIn: boolean) {
  return countIn ? -STEPS_PER_BAR : 0;
}

export function advancePlaybackStep(
  currentStep: number,
  loopSteps: number,
): PlaybackAdvance {
  const normalizedLoopSteps = normalizeLoopSteps(loopSteps);
  const nextStep = currentStep + 1;

  if (nextStep >= normalizedLoopSteps) {
    return { step: 0, completedLoop: true };
  }

  return { step: nextStep, completedLoop: false };
}

export function getCountInBeat(step: number) {
  if (step >= 0) {
    return null;
  }

  return Math.min(
    4,
    Math.max(1, Math.floor((step + STEPS_PER_BAR) / 4) + 1),
  );
}

export function getRampedBpm(
  currentBpm: number,
  targetBpm: number,
  increment = 2,
) {
  if (currentBpm >= targetBpm || increment <= 0) {
    return currentBpm;
  }

  return Math.min(targetBpm, currentBpm + increment);
}
