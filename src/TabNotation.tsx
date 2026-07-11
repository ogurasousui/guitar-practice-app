import { useEffect, useRef, useState } from "react";
import { getCountInBeat, STEPS_PER_BAR } from "./practiceTiming";

export type TabDuration = "quarter" | "eighth" | "sixteenth";
export type TabTechnique = {
  type: "hammer-on" | "pull-off" | "slide";
  toFret: string;
};

export type TabEvent = {
  step: number;
  duration: TabDuration;
  notes: Array<{
    string: 1 | 2 | 3 | 4 | 5 | 6;
    fret: string;
  }>;
  technique?: TabTechnique;
};

type TabNotationProps = {
  events: TabEvent[];
  totalSteps: number;
  title: string;
  compact?: boolean;
  currentStep?: number;
  isPlaying?: boolean;
};

type VexFlowModule = typeof import("vexflow/core");
type VexFlowTickable =
  | InstanceType<typeof import("vexflow/core").TabNote>
  | InstanceType<typeof import("vexflow/core").GhostNote>;

const MIN_RENDER_WIDTH = 300;
const DEFAULT_RENDER_WIDTH = 560;

const TAB_DURATION_TO_STEPS: Record<TabDuration, number> = {
  quarter: 4,
  eighth: 2,
  sixteenth: 1,
};

const TAB_DURATION_TO_VEXFLOW: Record<TabDuration, string> = {
  quarter: "4",
  eighth: "8",
  sixteenth: "16",
};

let vexFlowModulePromise: Promise<VexFlowModule> | null = null;

function loadVexFlow() {
  vexFlowModulePromise ??= import("vexflow/core");
  return vexFlowModulePromise;
}

function getGapDurations(stepCount: number) {
  const durations: string[] = [];
  let remainingSteps = stepCount;

  while (remainingSteps >= 4) {
    durations.push("4");
    remainingSteps -= 4;
  }

  while (remainingSteps >= 2) {
    durations.push("8");
    remainingSteps -= 2;
  }

  while (remainingSteps > 0) {
    durations.push("16");
    remainingSteps -= 1;
  }

  return durations;
}

function buildTabNotes(
  vexFlow: VexFlowModule,
  events: TabEvent[],
  totalSteps: number,
  stepOffset = 0,
) {
  const sortedEvents = [...events].sort((a, b) => a.step - b.step);
  const tabNotes: VexFlowTickable[] = [];
  let cursor = 0;

  for (const event of sortedEvents) {
    const localStep = event.step - stepOffset;
    const gapSteps = Math.max(localStep - cursor, 0);

    for (const duration of getGapDurations(gapSteps)) {
      tabNotes.push(new vexFlow.GhostNote(duration));
    }

    const tabNote = new vexFlow.TabNote(
      {
        positions: event.notes.map((note, noteIndex) => ({
          str: note.string,
          fret: formatFretLabel(note.fret, event.technique, noteIndex),
        })),
        duration: TAB_DURATION_TO_VEXFLOW[event.duration],
      },
      false,
    );
    tabNote.setAttribute("data-step", String(event.step));
    tabNotes.push(tabNote);

    cursor = Math.max(
      cursor,
      localStep + TAB_DURATION_TO_STEPS[event.duration],
    );
  }

  const trailingSteps = Math.max(totalSteps - cursor, 0);

  for (const duration of getGapDurations(trailingSteps)) {
    tabNotes.push(new vexFlow.GhostNote(duration));
  }

  return tabNotes;
}

function formatFretLabel(
  fret: string,
  technique: TabTechnique | undefined,
  noteIndex: number,
) {
  if (!technique || noteIndex > 0) {
    return fret;
  }

  switch (technique.type) {
    case "hammer-on":
      return `${fret}h${technique.toFret}`;
    case "pull-off":
      return `${fret}p${technique.toFret}`;
    case "slide":
      return `${fret}/${technique.toFret}`;
  }
}

function TabNotation({
  events,
  totalSteps,
  title,
  compact,
  currentStep = 0,
  isPlaying = false,
}: TabNotationProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const barCount = Math.max(1, Math.ceil(totalSteps / STEPS_PER_BAR));
  const height = (compact ? 120 : 142) * barCount + 12;
  const activeEventStep =
    isPlaying && currentStep >= 0
      ? events.find((event) => {
          const duration = TAB_DURATION_TO_STEPS[event.duration];
          return currentStep >= event.step && currentStep < event.step + duration;
        })?.step
      : undefined;

  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    let isMounted = true;
    let resizeObserver: ResizeObserver | null = null;

    setStatus("loading");
    container.replaceChildren();

    loadVexFlow()
      .then((vexFlow) => {
        if (!isMounted) {
          return;
        }

        const render = () => {
          renderTabNotation(container, vexFlow, events, totalSteps, compact, height);
        };

        try {
          render();
          resizeObserver = new ResizeObserver(render);
          resizeObserver.observe(container);
          setStatus("ready");
        } catch {
          container.replaceChildren();
          setStatus("error");
        }
      })
      .catch(() => {
        if (isMounted) {
          setStatus("error");
        }
      });

    return () => {
      isMounted = false;
      resizeObserver?.disconnect();
      container.replaceChildren();
    };
  }, [compact, events, height, totalSteps]);

  useEffect(() => {
    const container = containerRef.current;

    if (!container) {
      return;
    }

    container
      .querySelectorAll(".tab-event-note-active")
      .forEach((element) => element.classList.remove("tab-event-note-active"));

    if (activeEventStep !== undefined) {
      container
        .querySelectorAll(`.tab-event-step-${activeEventStep}`)
        .forEach((element) => element.classList.add("tab-event-note-active"));
    }
  }, [activeEventStep, status]);

  const isCountingIn = isPlaying && currentStep < 0;
  const normalizedStep =
    ((currentStep % STEPS_PER_BAR) + STEPS_PER_BAR) % STEPS_PER_BAR;
  const countInBeat = getCountInBeat(currentStep) ?? 1;

  return (
    <div className="tab-notation" role="img" aria-label={`${title} tab notation`}>
      <div className="step-guide" aria-hidden="true">
        {Array.from({ length: 16 }, (_, step) => (
          <span
            className={`step-guide-cell ${step % 4 === 0 ? "step-guide-cell-beat" : ""} ${
              isPlaying && normalizedStep === step ? "step-guide-cell-active" : ""
            }`}
            key={step}
          />
        ))}
      </div>
      <div className="step-guide-label" aria-live="polite">
        <span>
          {isCountingIn
            ? "Count in"
            : isPlaying
              ? `Bar ${Math.floor(currentStep / STEPS_PER_BAR) + 1}`
              : "Loop guide"}
        </span>
        <span>
          {isCountingIn
            ? `Beat ${countInBeat}`
            : isPlaying
              ? `Beat ${Math.floor((currentStep % STEPS_PER_BAR) / 4) + 1}`
              : "1 · 2 · 3 · 4"}
        </span>
      </div>
      <div
        className="tab-notation-canvas"
        data-rendered-bars={barCount}
        ref={containerRef}
      />
      {status === "loading" ? <span>Loading tab...</span> : null}
      {status === "error" ? <span>Tab could not render.</span> : null}
    </div>
  );
}

function renderTabNotation(
  container: HTMLDivElement,
  vexFlow: VexFlowModule,
  events: TabEvent[],
  totalSteps: number,
  compact: boolean | undefined,
  height: number,
) {
  container.replaceChildren();

  const measuredWidth = container.clientWidth || DEFAULT_RENDER_WIDTH;
  const width = Math.max(measuredWidth, MIN_RENDER_WIDTH);
  const horizontalPadding = compact ? 8 : 12;
  const staveWidth = width - horizontalPadding * 2;
  const renderer = new vexFlow.Renderer(container, vexFlow.Renderer.Backends.SVG);
  renderer.resize(width, height);

  const context = renderer.getContext();
  const barCount = Math.max(1, Math.ceil(totalSteps / STEPS_PER_BAR));
  const barHeight = (height - 12) / barCount;

  for (let bar = 0; bar < barCount; bar += 1) {
    const stepOffset = bar * STEPS_PER_BAR;
    const barEvents = events.filter(
      (event) =>
        event.step >= stepOffset && event.step < stepOffset + STEPS_PER_BAR,
    );
    const stave = new vexFlow.TabStave(
      horizontalPadding,
      10 + bar * barHeight,
      staveWidth,
    );
    const notes = buildTabNotes(
      vexFlow,
      barEvents,
      STEPS_PER_BAR,
      stepOffset,
    );
    const voice = new vexFlow.Voice({ numBeats: 4, beatValue: 4 });

    voice.setStrict(false);
    stave.setContext(context).draw();
    voice.addTickables(notes);
    new vexFlow.Formatter()
      .joinVoices([voice])
      .format([voice], staveWidth - 52, { context, stave });
    voice.draw(context, stave);

    notes.forEach((note) => {
      const eventStep = note.getAttribute("data-step");
      const svgElement = note.getSVGElement();

      if (eventStep && svgElement) {
        svgElement.classList.add("tab-event-note", `tab-event-step-${eventStep}`);
      }
    });
  }
}

export default TabNotation;
