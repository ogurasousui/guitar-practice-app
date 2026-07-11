export const DRUM_SAMPLE_FILES = {
  kick: "kick-01.wav",
  snare1: "snare-01.wav",
  snare2: "snare-02.wav",
  snare3: "snare-03.wav",
  hihatClosed: "hihat-closed.wav",
  hihatOpen: "hihat-open.wav",
  crash: "crash-01.wav",
} as const;

export type DrumSampleId = keyof typeof DRUM_SAMPLE_FILES;
export type DrumSampleBuffers = Partial<Record<DrumSampleId, AudioBuffer>>;

const rawSamplePromises = new Map<DrumSampleId, Promise<ArrayBuffer>>();

export async function loadDrumSamples(
  audioContext: BaseAudioContext,
): Promise<DrumSampleBuffers> {
  const entries = await Promise.all(
    (Object.entries(DRUM_SAMPLE_FILES) as Array<
      [DrumSampleId, (typeof DRUM_SAMPLE_FILES)[DrumSampleId]]
    >).map(async ([id, fileName]) => {
      try {
        const rawSample = await getRawSample(id, fileName);
        const buffer = await audioContext.decodeAudioData(rawSample.slice(0));
        return [id, buffer] as const;
      } catch {
        return [id, null] as const;
      }
    }),
  );

  return Object.fromEntries(
    entries.filter((entry): entry is readonly [DrumSampleId, AudioBuffer] =>
      Boolean(entry[1]),
    ),
  );
}

function getRawSample(id: DrumSampleId, fileName: string) {
  const existingPromise = rawSamplePromises.get(id);

  if (existingPromise) {
    return existingPromise;
  }

  const sampleUrl = new URL(`audio/drums/${fileName}`, document.baseURI);
  const samplePromise = fetch(sampleUrl).then((response) => {
    if (!response.ok) {
      throw new Error(`Could not load drum sample: ${fileName}`);
    }

    return response.arrayBuffer();
  });
  rawSamplePromises.set(id, samplePromise);
  return samplePromise;
}
