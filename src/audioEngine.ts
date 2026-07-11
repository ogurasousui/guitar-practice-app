import {
  advancePlaybackStep,
  getInitialPlaybackStep,
  getRampedBpm,
  normalizeLoopSteps,
  STEPS_PER_BAR,
} from "./practiceTiming";
import {
  loadDrumSamples,
  type DrumSampleBuffers,
  type DrumSampleId,
} from "./drumSamples";
import { getDrumHits, getGrooveStep, type DrumHit } from "./groove";

type StepListener = (step: number) => void;

export type MusicalKey =
  | "A"
  | "A#"
  | "B"
  | "C"
  | "C#"
  | "D"
  | "D#"
  | "E"
  | "F"
  | "F#"
  | "G"
  | "G#";

export type RhythmPatternId = "straight-rock" | "half-time" | "funk-eighths";

export type ScaleMode = "minor" | "major";

export type AudioLevels = {
  master: number;
  drums: number;
  bass: number;
};

export type BackingTrackOptions = {
  key: MusicalKey;
  scaleMode: ScaleMode;
  halfStepDown: boolean;
  rhythmPattern: RhythmPatternId;
  levels: AudioLevels;
  loopSteps: number;
  countIn: boolean;
  loopAccent: boolean;
  tempoRamp: {
    enabled: boolean;
    targetBpm: number;
    increment: number;
  };
  onBpmChange?: (bpm: number) => void;
};

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

const SCHEDULE_AHEAD_SECONDS = 0.12;
const LOOKAHEAD_MS = 25;

const KEY_ROOT_FREQUENCIES: Record<MusicalKey, number> = {
  A: 110,
  "A#": 116.54,
  B: 123.47,
  C: 130.81,
  "C#": 138.59,
  D: 146.83,
  "D#": 155.56,
  E: 164.81,
  F: 174.61,
  "F#": 185,
  G: 196,
  "G#": 207.65,
};

export class BackingTrackEngine {
  private audioContext: AudioContext | null = null;
  private master: GainNode | null = null;
  private drums: GainNode | null = null;
  private bass: GainNode | null = null;
  private timerId: number | null = null;
  private stepTimeoutIds: number[] = [];
  private nextStepTime = 0;
  private step = 0;
  private loopIteration = 0;
  private loopSteps: number;
  private bpm: number;
  private key: MusicalKey;
  private scaleMode: ScaleMode;
  private halfStepDown: boolean;
  private rhythmPattern: RhythmPatternId;
  private levels: AudioLevels;
  private readonly countIn: boolean;
  private readonly loopAccent: boolean;
  private readonly tempoRamp: BackingTrackOptions["tempoRamp"];
  private readonly onBpmChange: ((bpm: number) => void) | undefined;
  private readonly onStep: StepListener;
  private drumSamples: DrumSampleBuffers = {};
  private openHatSources: AudioBufferSourceNode[] = [];

  constructor(
    bpm: number,
    onStep: StepListener,
    options: BackingTrackOptions,
  ) {
    this.bpm = bpm;
    this.onStep = onStep;
    this.key = options.key;
    this.scaleMode = options.scaleMode;
    this.halfStepDown = options.halfStepDown;
    this.rhythmPattern = options.rhythmPattern;
    this.levels = options.levels;
    this.loopSteps = normalizeLoopSteps(options.loopSteps);
    this.countIn = options.countIn;
    this.loopAccent = options.loopAccent;
    this.tempoRamp = options.tempoRamp;
    this.onBpmChange = options.onBpmChange;
  }

  async start() {
    if (this.timerId !== null) {
      return;
    }

    const AudioContextConstructor =
      window.AudioContext ?? window.webkitAudioContext;

    if (!AudioContextConstructor) {
      throw new Error("This browser does not support Web Audio API.");
    }

    const audioContext = new AudioContextConstructor();
    this.audioContext = audioContext;
    this.master = audioContext.createGain();
    this.drums = audioContext.createGain();
    this.bass = audioContext.createGain();
    const drumEq = audioContext.createBiquadFilter();
    const drumCompressor = audioContext.createDynamicsCompressor();
    const drumRoom = audioContext.createConvolver();
    const drumRoomLevel = audioContext.createGain();
    const bassDrive = audioContext.createWaveShaper();
    const bassEq = audioContext.createBiquadFilter();
    const bassCompressor = audioContext.createDynamicsCompressor();
    const limiter = audioContext.createDynamicsCompressor();

    drumEq.type = "lowshelf";
    drumEq.frequency.value = 110;
    drumEq.gain.value = 2.5;
    setCompressor(drumCompressor, -20, 16, 4, 0.004, 0.16);
    drumRoom.buffer = createRoomImpulse(audioContext, 0.38, 2.4);
    drumRoomLevel.gain.value = 0.1;

    bassDrive.curve = createSoftClipCurve(1.8);
    bassDrive.oversample = "2x";
    bassEq.type = "peaking";
    bassEq.frequency.value = 180;
    bassEq.Q.value = 0.8;
    bassEq.gain.value = 2.2;
    setCompressor(bassCompressor, -22, 12, 3.5, 0.008, 0.18);
    setCompressor(limiter, -8, 4, 12, 0.002, 0.12);

    this.applyLevels();
    this.drums.connect(drumEq).connect(drumCompressor).connect(this.master);
    this.drums.connect(drumRoom).connect(drumRoomLevel).connect(this.master);
    this.bass
      .connect(bassDrive)
      .connect(bassEq)
      .connect(bassCompressor)
      .connect(this.master);
    this.master.connect(limiter).connect(audioContext.destination);

    if (audioContext.state === "suspended") {
      await audioContext.resume();
    }

    const drumSamples = await loadDrumSamples(audioContext);

    if (this.audioContext !== audioContext || audioContext.state === "closed") {
      return false;
    }

    this.drumSamples = drumSamples;

    this.step = getInitialPlaybackStep(this.countIn);
    this.loopIteration = 0;
    this.nextStepTime = this.audioContext.currentTime + 0.05;
    this.onStep(this.step);
    this.scheduler();
    this.timerId = window.setInterval(() => this.scheduler(), LOOKAHEAD_MS);
    return true;
  }

  stop() {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }

    this.stepTimeoutIds.forEach((timeoutId) => window.clearTimeout(timeoutId));
    this.stepTimeoutIds = [];
    this.openHatSources = [];
    this.onStep(0);

    const context = this.audioContext;
    this.audioContext = null;
    this.master = null;
    this.drums = null;
    this.bass = null;

    if (context && context.state !== "closed") {
      void context.close();
    }
  }

  setBpm(bpm: number) {
    this.bpm = bpm;
  }

  setKey(key: MusicalKey) {
    this.key = key;
  }

  setScaleMode(scaleMode: ScaleMode) {
    this.scaleMode = scaleMode;
  }

  setHalfStepDown(halfStepDown: boolean) {
    this.halfStepDown = halfStepDown;
  }

  setRhythmPattern(rhythmPattern: RhythmPatternId) {
    this.rhythmPattern = rhythmPattern;
  }

  setLevels(levels: AudioLevels) {
    this.levels = levels;
    this.applyLevels();
  }

  setLoopSteps(loopSteps: number) {
    this.loopSteps = normalizeLoopSteps(loopSteps);
    if (this.step >= 0) {
      this.step %= this.loopSteps;
    }
  }

  private applyLevels() {
    if (!this.audioContext || !this.master || !this.drums || !this.bass) {
      return;
    }

    const now = this.audioContext.currentTime;
    this.master.gain.setTargetAtTime(this.levels.master, now, 0.01);
    this.drums.gain.setTargetAtTime(this.levels.drums, now, 0.01);
    this.bass.gain.setTargetAtTime(this.levels.bass, now, 0.01);
  }

  private scheduler() {
    if (!this.audioContext) {
      return;
    }

    while (
      this.nextStepTime <
      this.audioContext.currentTime + SCHEDULE_AHEAD_SECONDS
    ) {
      this.scheduleStep(this.step, this.nextStepTime);
      this.queueStepUpdate(this.step, this.nextStepTime);
      this.nextStepTime += this.getStepDuration();
      const advance = advancePlaybackStep(this.step, this.loopSteps);
      this.step = advance.step;

      if (advance.completedLoop) {
        this.loopIteration += 1;
      }

      if (advance.completedLoop && this.tempoRamp.enabled) {
        const nextBpm = getRampedBpm(
          this.bpm,
          this.tempoRamp.targetBpm,
          this.tempoRamp.increment,
        );

        if (nextBpm !== this.bpm) {
          this.bpm = nextBpm;
          this.onBpmChange?.(nextBpm);
        }
      }
    }
  }

  private scheduleStep(step: number, time: number) {
    if (step < 0) {
      if ((step + STEPS_PER_BAR) % 4 === 0) {
        this.scheduleCountInClick(time, step === -STEPS_PER_BAR);
      }
      return;
    }

    const grooveStep = getGrooveStep(step, this.loopSteps, this.loopIteration);

    if (this.loopAccent && step === 0) {
      this.scheduleCrash(time);
    }

    getDrumHits(this.rhythmPattern, grooveStep).forEach((hit) =>
      this.scheduleDrumHit(hit, time, grooveStep),
    );

    const bassIndex = this.getBassSteps().indexOf(grooveStep % STEPS_PER_BAR);
    if (bassIndex >= 0) {
      this.scheduleBass(grooveStep, time, bassIndex);
    }
  }

  private queueStepUpdate(step: number, time: number) {
    if (!this.audioContext) {
      return;
    }

    const delay = Math.max(0, (time - this.audioContext.currentTime) * 1000);
    const timeoutId = window.setTimeout(() => {
      this.onStep(step);
      this.stepTimeoutIds = this.stepTimeoutIds.filter(
        (currentTimeoutId) => currentTimeoutId !== timeoutId,
      );
    }, delay);
    this.stepTimeoutIds.push(timeoutId);
  }

  private getStepDuration() {
    return 60 / this.bpm / 4;
  }

  private getBassSteps() {
    switch (this.rhythmPattern) {
      case "half-time":
        return [0, 6, 8, 12];
      case "funk-eighths":
        return [0, 3, 6, 10, 14];
      case "straight-rock":
      default:
        return [0, 4, 8, 12];
    }
  }

  private scheduleDrumHit(hit: DrumHit, time: number, grooveStep: number) {
    const hitTime = time + (hit.offsetMs ?? 0) / 1000;

    switch (hit.instrument) {
      case "kick":
        if (!this.scheduleSample("kick", hitTime, hit.velocity, grooveStep)) {
          this.scheduleKick(hitTime, hit.velocity);
        }
        break;
      case "snare": {
        const snareId = (["snare1", "snare2", "snare3"] as const)[
          (grooveStep + this.loopIteration) % 3
        ];
        if (!this.scheduleSample(snareId, hitTime, hit.velocity, grooveStep)) {
          this.scheduleSnare(hitTime, hit.velocity);
        }
        break;
      }
      case "hihat-open":
        if (!this.scheduleSample("hihatOpen", hitTime, hit.velocity, grooveStep)) {
          this.scheduleHiHat(hitTime, hit.velocity * 0.25, true);
        }
        break;
      case "hihat-closed":
        this.chokeOpenHat(hitTime);
        if (!this.scheduleSample("hihatClosed", hitTime, hit.velocity, grooveStep)) {
          this.scheduleHiHat(hitTime, hit.velocity * 0.22, false);
        }
        break;
    }
  }

  private scheduleSample(
    sampleId: DrumSampleId,
    time: number,
    velocity: number,
    variationSeed: number,
  ) {
    const buffer = this.drumSamples[sampleId];

    if (!buffer || !this.audioContext || !this.drums) {
      return false;
    }

    const source = this.audioContext.createBufferSource();
    const gain = this.audioContext.createGain();
    const calibration = sampleId.startsWith("hihat") ? 0.72 : 0.9;

    source.buffer = buffer;
    source.playbackRate.setValueAtTime(
      1 + ((variationSeed % 5) - 2) * 0.006,
      time,
    );
    gain.gain.setValueAtTime(Math.max(0.02, velocity * calibration), time);
    source.connect(gain).connect(this.drums);
    source.start(time);

    if (sampleId === "hihatOpen") {
      this.openHatSources.push(source);
      source.addEventListener("ended", () => {
        this.openHatSources = this.openHatSources.filter(
          (openHatSource) => openHatSource !== source,
        );
      });
    }

    return true;
  }

  private chokeOpenHat(time: number) {
    this.openHatSources.forEach((source) => {
      try {
        source.stop(time);
      } catch {
        // A source that already ended does not need to be stopped again.
      }
    });
    this.openHatSources = [];
  }

  private scheduleKick(time: number, velocity = 1) {
    if (!this.audioContext || !this.drums) {
      return;
    }

    const oscillator = this.audioContext.createOscillator();
    const gain = this.audioContext.createGain();

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(120, time);
    oscillator.frequency.exponentialRampToValueAtTime(45, time + 0.12);

    gain.gain.setValueAtTime(0.9 * velocity, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

    oscillator.connect(gain).connect(this.drums);
    oscillator.start(time);
    oscillator.stop(time + 0.18);
  }

  private scheduleSnare(time: number, velocity = 1) {
    if (!this.audioContext || !this.drums) {
      return;
    }

    const noise = this.createNoiseSource();
    const filter = this.audioContext.createBiquadFilter();
    const gain = this.audioContext.createGain();

    filter.type = "highpass";
    filter.frequency.setValueAtTime(900, time);

    gain.gain.setValueAtTime(0.38 * velocity, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);

    noise.connect(filter).connect(gain).connect(this.drums);
    noise.start(time);
    noise.stop(time + 0.13);
  }

  private scheduleHiHat(time: number, level: number, open: boolean) {
    if (!this.audioContext || !this.drums) {
      return;
    }

    const noise = this.createNoiseSource();
    const filter = this.audioContext.createBiquadFilter();
    const gain = this.audioContext.createGain();

    filter.type = "highpass";
    filter.frequency.setValueAtTime(6000, time);

    gain.gain.setValueAtTime(level, time);
    const duration = open ? 0.16 : 0.045;
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    noise.connect(filter).connect(gain).connect(this.drums);
    noise.start(time);
    noise.stop(time + duration + 0.01);
  }

  private scheduleCountInClick(time: number, accented: boolean) {
    if (!this.audioContext || !this.drums) {
      return;
    }

    const oscillator = this.audioContext.createOscillator();
    const gain = this.audioContext.createGain();

    oscillator.type = "square";
    oscillator.frequency.setValueAtTime(accented ? 1320 : 880, time);
    gain.gain.setValueAtTime(accented ? 0.3 : 0.2, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);

    oscillator.connect(gain).connect(this.drums);
    oscillator.start(time);
    oscillator.stop(time + 0.06);
  }

  private scheduleCrash(time: number) {
    if (!this.audioContext || !this.drums) {
      return;
    }

    if (this.scheduleSample("crash", time, 0.86, this.loopIteration)) {
      return;
    }

    const noise = this.createNoiseSource(0.42);
    const filter = this.audioContext.createBiquadFilter();
    const gain = this.audioContext.createGain();

    filter.type = "highpass";
    filter.frequency.setValueAtTime(3400, time);
    gain.gain.setValueAtTime(0.16, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.38);

    noise.connect(filter).connect(gain).connect(this.drums);
    noise.start(time);
    noise.stop(time + 0.4);
  }

  private scheduleBass(step: number, time: number, bassIndex: number) {
    if (!this.audioContext || !this.bass) {
      return;
    }

    const root =
      KEY_ROOT_FREQUENCIES[this.key] * (this.halfStepDown ? 2 ** (-1 / 12) : 1);
    const bar = Math.floor(step / STEPS_PER_BAR);
    const barRoot = bar % 2 === 0 ? 1 : 4 / 3;
    const movement = [1, 3 / 2, 2, 3 / 2];
    const modeColor =
      this.scaleMode === "minor" && bassIndex % 4 === 2 ? 6 / 5 : 1;
    const interval = barRoot * movement[bassIndex % movement.length] * modeColor;
    const note = root * interval;
    const oscillator = this.audioContext.createOscillator();
    const filter = this.audioContext.createBiquadFilter();
    const gain = this.audioContext.createGain();
    const duration = this.getStepDuration() * 3.4;

    oscillator.type = "sawtooth";
    oscillator.frequency.setValueAtTime(note, time);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(420, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.exponentialRampToValueAtTime(0.34, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, time + duration);

    oscillator.connect(filter).connect(gain).connect(this.bass);
    oscillator.start(time);
    oscillator.stop(time + duration + 0.02);
  }

  private createNoiseSource(duration = 0.18) {
    if (!this.audioContext) {
      throw new Error("Audio context is not ready.");
    }

    const bufferSize = this.audioContext.sampleRate * duration;
    const buffer = this.audioContext.createBuffer(
      1,
      bufferSize,
      this.audioContext.sampleRate,
    );
    const output = buffer.getChannelData(0);

    for (let index = 0; index < bufferSize; index += 1) {
      output[index] = Math.random() * 2 - 1;
    }

    const source = this.audioContext.createBufferSource();
    source.buffer = buffer;
    return source;
  }
}

function setCompressor(
  compressor: DynamicsCompressorNode,
  threshold: number,
  knee: number,
  ratio: number,
  attack: number,
  release: number,
) {
  compressor.threshold.value = threshold;
  compressor.knee.value = knee;
  compressor.ratio.value = ratio;
  compressor.attack.value = attack;
  compressor.release.value = release;
}

function createRoomImpulse(
  audioContext: BaseAudioContext,
  duration: number,
  decay: number,
) {
  const frameCount = Math.round(audioContext.sampleRate * duration);
  const impulse = audioContext.createBuffer(
    2,
    frameCount,
    audioContext.sampleRate,
  );

  for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
    const output = impulse.getChannelData(channel);

    for (let frame = 0; frame < frameCount; frame += 1) {
      const envelope = (1 - frame / frameCount) ** decay;
      output[frame] = (Math.random() * 2 - 1) * envelope;
    }
  }

  return impulse;
}

function createSoftClipCurve(amount: number) {
  const sampleCount = 512;
  const curve = new Float32Array(sampleCount);

  for (let index = 0; index < sampleCount; index += 1) {
    const x = (index * 2) / sampleCount - 1;
    curve[index] = ((1 + amount) * x) / (1 + amount * Math.abs(x));
  }

  return curve;
}
