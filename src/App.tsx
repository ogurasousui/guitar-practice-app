import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BackingTrackEngine,
  type AudioLevels,
  type MusicalKey,
  type RhythmPatternId,
  type ScaleMode,
} from "./audioEngine";
import { PhrasePreviewEngine } from "./phrasePreviewEngine";
import { phrases, type Difficulty } from "./phrases";
import { getCountInBeat, STEPS_PER_BAR } from "./practiceTiming";
import TabNotation, { type TabEvent } from "./TabNotation";

type DifficultyFilter = "all" | Difficulty;
type BarFilter = "all" | "1" | "2";
type SortMode = "library" | "title" | "difficulty" | "bars";
type ViewMode = "detail" | "compact";
type PracticeSettings = {
  bpm: number;
  countIn: boolean;
  tempoRamp: boolean;
  loopAccent: boolean;
  practiceKey: MusicalKey;
  scaleMode: ScaleMode;
  halfStepDown: boolean;
  rhythmPattern: RhythmPatternId;
  levels: AudioLevels;
  difficultyFilter: DifficultyFilter;
  barFilter: BarFilter;
  sortMode: SortMode;
  viewMode: ViewMode;
  selectedPhraseId: string;
};

const KEY_OPTIONS: MusicalKey[] = [
  "A",
  "A#",
  "B",
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
];

const KEY_OFFSETS: Record<MusicalKey, number> = {
  A: 0,
  "A#": 1,
  B: 2,
  C: 3,
  "C#": 4,
  D: 5,
  "D#": 6,
  E: 7,
  F: 8,
  "F#": 9,
  G: 10,
  "G#": 11,
};

const SCALE_MODES: Array<{
  id: ScaleMode;
  label: string;
}> = [
  { id: "minor", label: "Minor" },
  { id: "major", label: "Major" },
];

const RHYTHM_PATTERNS: Array<{
  id: RhythmPatternId;
  label: string;
}> = [
  { id: "straight-rock", label: "Straight Rock" },
  { id: "half-time", label: "Half Time" },
  { id: "funk-eighths", label: "Funk Eighths" },
];

const DIFFICULTY_FILTERS: Array<{
  id: DifficultyFilter;
  label: string;
}> = [
  { id: "all", label: "All" },
  { id: "Easy", label: "Easy" },
  { id: "Medium", label: "Medium" },
  { id: "Hard", label: "Hard" },
];

const BAR_FILTERS: Array<{
  id: BarFilter;
  label: string;
}> = [
  { id: "all", label: "All" },
  { id: "1", label: "1 bar" },
  { id: "2", label: "2 bars" },
];

const SORT_OPTIONS: Array<{
  id: SortMode;
  label: string;
}> = [
  { id: "library", label: "Library" },
  { id: "title", label: "Title" },
  { id: "difficulty", label: "Difficulty" },
  { id: "bars", label: "Bars" },
];

const VIEW_OPTIONS: Array<{
  id: ViewMode;
  label: string;
}> = [
  { id: "detail", label: "Detail" },
  { id: "compact", label: "Compact" },
];

const DIFFICULTY_RANK: Record<Difficulty, number> = {
  Easy: 0,
  Medium: 1,
  Hard: 2,
};

const FAVORITE_STORAGE_KEY = "guitar-practice-favorite-phrases";
const PRACTICE_SETTINGS_STORAGE_KEY = "guitar-practice-settings";
const DEFAULT_PRACTICE_SETTINGS: PracticeSettings = {
  bpm: 90,
  countIn: true,
  tempoRamp: false,
  loopAccent: true,
  practiceKey: "A",
  scaleMode: "minor",
  halfStepDown: false,
  rhythmPattern: "straight-rock",
  levels: {
    master: 0.72,
    drums: 0.9,
    bass: 0.85,
  },
  difficultyFilter: "all",
  barFilter: "all",
  sortMode: "library",
  viewMode: "detail",
  selectedPhraseId: phrases[0]?.id ?? "",
};

function App() {
  const [practiceSettings, setPracticeSettings] = useState<PracticeSettings>(
    getStoredPracticeSettings,
  );
  const [searchTerm, setSearchTerm] = useState("");
  const [favoritePhraseIds, setFavoritePhraseIds] = useState<string[]>(
    getStoredFavoritePhraseIds,
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [previewingPhraseId, setPreviewingPhraseId] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const engineRef = useRef<BackingTrackEngine | null>(null);
  const previewEngineRef = useRef<PhrasePreviewEngine | null>(null);
  const {
    bpm,
    countIn,
    tempoRamp,
    loopAccent,
    practiceKey,
    scaleMode,
    halfStepDown,
    rhythmPattern,
    levels,
    difficultyFilter,
    barFilter,
    sortMode,
    viewMode,
    selectedPhraseId,
  } = practiceSettings;
  const selectedPhrase =
    phrases.find((phrase) => phrase.id === selectedPhraseId) ?? phrases[0]!;

  useEffect(() => {
    engineRef.current?.setBpm(bpm);
  }, [bpm]);

  useEffect(() => {
    engineRef.current?.setKey(practiceKey);
  }, [practiceKey]);

  useEffect(() => {
    engineRef.current?.setScaleMode(scaleMode);
  }, [scaleMode]);

  useEffect(() => {
    engineRef.current?.setHalfStepDown(halfStepDown);
  }, [halfStepDown]);

  useEffect(() => {
    engineRef.current?.setRhythmPattern(rhythmPattern);
  }, [rhythmPattern]);

  useEffect(() => {
    engineRef.current?.setLevels(levels);
  }, [levels]);

  useEffect(() => {
    engineRef.current?.setLoopSteps(selectedPhrase.totalSteps);
  }, [selectedPhrase.totalSteps]);

  useEffect(() => {
    storePracticeSettings(practiceSettings);
  }, [practiceSettings]);

  useEffect(() => {
    storeFavoritePhraseIds(favoritePhraseIds);
  }, [favoritePhraseIds]);

  useEffect(() => {
    return () => {
      engineRef.current?.stop();
      previewEngineRef.current?.stop(false);
    };
  }, []);

  const favoritePhraseIdSet = useMemo(
    () => new Set(favoritePhraseIds),
    [favoritePhraseIds],
  );

  const visiblePhrases = useMemo(() => {
    const normalizedSearchTerm = searchTerm.trim().toLowerCase();

    return phrases
      .filter((phrase) => {
        const matchesDifficulty =
          difficultyFilter === "all" || phrase.difficulty === difficultyFilter;
        const matchesBars = barFilter === "all" || phrase.bars === Number(barFilter);
        const matchesSearch =
          normalizedSearchTerm.length === 0 ||
          phrase.title.toLowerCase().includes(normalizedSearchTerm) ||
          phrase.memo.toLowerCase().includes(normalizedSearchTerm);

        return matchesDifficulty && matchesBars && matchesSearch;
      })
      .sort((firstPhrase, secondPhrase) => {
        const firstFavorite = favoritePhraseIdSet.has(firstPhrase.id);
        const secondFavorite = favoritePhraseIdSet.has(secondPhrase.id);

        if (firstFavorite !== secondFavorite) {
          return firstFavorite ? -1 : 1;
        }

        switch (sortMode) {
          case "title":
            return firstPhrase.title.localeCompare(secondPhrase.title);
          case "difficulty": {
            const difficultyDifference =
              DIFFICULTY_RANK[firstPhrase.difficulty] -
              DIFFICULTY_RANK[secondPhrase.difficulty];
            return (
              difficultyDifference || firstPhrase.title.localeCompare(secondPhrase.title)
            );
          }
          case "bars":
            return (
              firstPhrase.bars - secondPhrase.bars ||
              firstPhrase.title.localeCompare(secondPhrase.title)
            );
          case "library":
          default:
            return 0;
        }
      });
  }, [barFilter, difficultyFilter, favoritePhraseIdSet, searchTerm, sortMode]);

  const handlePlay = useCallback(async () => {
    if (engineRef.current) {
      return;
    }

    setAudioError(null);
    previewEngineRef.current?.stop(false);
    previewEngineRef.current = null;
    setPreviewingPhraseId(null);

    const engine = new BackingTrackEngine(bpm, setCurrentStep, {
      key: practiceKey,
      scaleMode,
      halfStepDown,
      rhythmPattern,
      levels,
      loopSteps: selectedPhrase.totalSteps,
      countIn,
      loopAccent,
      tempoRamp: {
        enabled: tempoRamp,
        targetBpm: selectedPhrase.recommendedBpm,
        increment: 2,
      },
      onBpmChange: (nextBpm) => {
        setPracticeSettings((currentSettings) => ({
          ...currentSettings,
          bpm: nextBpm,
        }));
      },
    });
    engineRef.current = engine;

    try {
      const started = await engine.start();

      if (!started || engineRef.current !== engine) {
        return;
      }

      setIsPlaying(true);
    } catch (error) {
      if (engineRef.current !== engine) {
        return;
      }

      engine.stop();
      engineRef.current = null;
      setIsPlaying(false);
      setAudioError(
        error instanceof Error ? error.message : "Could not start audio.",
      );
    }
  }, [
    bpm,
    countIn,
    halfStepDown,
    levels,
    loopAccent,
    practiceKey,
    rhythmPattern,
    scaleMode,
    selectedPhrase.totalSteps,
    selectedPhrase.recommendedBpm,
    tempoRamp,
  ]);

  const handleStop = useCallback(() => {
    engineRef.current?.stop();
    engineRef.current = null;
    setIsPlaying(false);
    setCurrentStep(0);
  }, []);

  const handlePreview = useCallback(
    async (phraseId: string, events: TabEvent[], totalSteps: number) => {
      if (previewingPhraseId === phraseId) {
        previewEngineRef.current?.stop();
        previewEngineRef.current = null;
        return;
      }

      setAudioError(null);
      engineRef.current?.stop();
      engineRef.current = null;
      setIsPlaying(false);
      setCurrentStep(0);
      previewEngineRef.current?.stop(false);
      previewEngineRef.current = null;

      const previewEngine = new PhrasePreviewEngine({
        bpm,
        halfStepDown,
        events,
        totalSteps,
        onEnded: () => {
          previewEngineRef.current = null;
          setPreviewingPhraseId((currentPhraseId) =>
            currentPhraseId === phraseId ? null : currentPhraseId,
          );
        },
      });
      previewEngineRef.current = previewEngine;
      setPreviewingPhraseId(phraseId);

      try {
        await previewEngine.start();
      } catch (error) {
        previewEngine.stop(false);
        previewEngineRef.current = null;
        setPreviewingPhraseId(null);
        setAudioError(
          error instanceof Error ? error.message : "Could not preview phrase.",
        );
      }
    },
    [bpm, halfStepDown, previewingPhraseId],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.repeat || isKeyboardInputTarget(event.target)) {
        return;
      }

      event.preventDefault();

      if (engineRef.current) {
        handleStop();
      } else {
        void handlePlay();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handlePlay, handleStop]);

  const toggleFavoritePhrase = (phraseId: string) => {
    setFavoritePhraseIds((currentFavoritePhraseIds) => {
      if (currentFavoritePhraseIds.includes(phraseId)) {
        return currentFavoritePhraseIds.filter((id) => id !== phraseId);
      }

      return [phraseId, ...currentFavoritePhraseIds];
    });
  };

  const isCountingIn = isPlaying && currentStep < 0;
  const countInBeat = getCountInBeat(currentStep) ?? 1;
  const currentBar = Math.max(1, Math.floor(currentStep / STEPS_PER_BAR) + 1);
  const currentBeat = Math.max(
    1,
    Math.floor((currentStep % STEPS_PER_BAR) / 4) + 1,
  );
  const selectedPhraseBars = Math.max(selectedPhrase.bars, 1);
  const rhythmLabel =
    RHYTHM_PATTERNS.find((pattern) => pattern.id === rhythmPattern)?.label ??
    "Straight Rock";
  const keyOffset = KEY_OFFSETS[practiceKey] + getScaleOffset(scaleMode);
  const keyLabel = `${practiceKey} ${scaleMode}`;
  const tuningLabel = halfStepDown ? "Half step down" : "Standard";
  const selectedTransposedEvents = useMemo(
    () => transposeTabEvents(selectedPhrase.tabEvents, keyOffset),
    [keyOffset, selectedPhrase.tabEvents],
  );

  const updatePracticeSettings = (settings: Partial<PracticeSettings>) => {
    setPracticeSettings((currentSettings) => ({
      ...currentSettings,
      ...settings,
    }));
  };

  const updateLevel = (level: keyof AudioLevels, value: number) => {
    setPracticeSettings((currentSettings) => ({
      ...currentSettings,
      levels: {
        ...currentSettings.levels,
        [level]: value,
      },
    }));
  };

  const selectPhrase = (phraseId: string) => {
    handleStop();
    previewEngineRef.current?.stop(false);
    previewEngineRef.current = null;
    setPreviewingPhraseId(null);
    updatePracticeSettings({ selectedPhraseId: phraseId });
    setIsLibraryOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="brand-block">
          <p className="eyebrow">
            {keyLabel} pentatonic / {tuningLabel}
          </p>
          <h1>Guitar Practice</h1>
        </div>
        <button
          className="library-toggle"
          type="button"
          aria-expanded={isLibraryOpen}
          onClick={() => setIsLibraryOpen((current) => !current)}
        >
          {isLibraryOpen ? "Close library" : "Change phrase"}
        </button>
      </header>

      <section className="practice-stage" aria-label="Current practice phrase">
        <div className="practice-stage-header">
          <div>
            <p className="section-kicker">Now practicing</p>
            <h2>{selectedPhrase.title}</h2>
            <p className="practice-memo">{selectedPhrase.memo}</p>
          </div>
          <div className="practice-badges">
            <span className={`difficulty difficulty-${selectedPhrase.difficulty.toLowerCase()}`}>
              {selectedPhrase.difficulty}
            </span>
            <span>{selectedPhrase.bars} bar{selectedPhrase.bars > 1 ? "s" : ""}</span>
            <span>{selectedPhrase.recommendedBpm} BPM target</span>
          </div>
        </div>

        <TabNotation
          events={selectedTransposedEvents}
          totalSteps={selectedPhrase.totalSteps}
          title={selectedPhrase.title}
          currentStep={currentStep}
          isPlaying={isPlaying}
        />

        <div className="transport-panel" aria-label="Practice controls">
          <button
            className="transport-button"
            type="button"
            onClick={handlePlay}
            disabled={isPlaying}
          >
            Play
          </button>
          <button
            className="transport-button secondary"
            type="button"
            onClick={handleStop}
            disabled={!isPlaying}
          >
            Stop
          </button>
          <button
            className="preview-button stage-preview-button"
            type="button"
            aria-pressed={previewingPhraseId === selectedPhrase.id}
            onClick={() =>
              void handlePreview(
                selectedPhrase.id,
                selectedTransposedEvents,
                selectedPhrase.totalSteps,
              )
            }
          >
            {previewingPhraseId === selectedPhrase.id ? "Stop preview" : "Hear phrase"}
          </button>
          <div className="bpm-control">
            <span>BPM</span>
            <strong>{bpm}</strong>
            <input
              aria-label="BPM"
              type="range"
              min="60"
              max="160"
              value={bpm}
              onChange={(event) =>
                updatePracticeSettings({ bpm: Number(event.target.value) })
              }
            />
            <button
              className="recommended-bpm-button"
              type="button"
              onClick={() =>
                updatePracticeSettings({ bpm: selectedPhrase.recommendedBpm })
              }
            >
              Use target {selectedPhrase.recommendedBpm}
            </button>
          </div>
          <div className={isPlaying ? "loop-status loop-status-active" : "loop-status"}>
            <span>{isCountingIn ? "Count in" : isPlaying ? "Playing" : "Ready"}</span>
            <strong>
              {isCountingIn
                ? `Beat ${countInBeat}/4`
                : isPlaying
                ? `Bar ${currentBar}/${selectedPhraseBars} · Beat ${currentBeat}/4`
                : `${rhythmLabel} · ${bpm} BPM`}
            </strong>
          </div>
        </div>

        <div className="practice-secondary-actions">
          <label className="favorite-control">
            <input
              type="checkbox"
              checked={favoritePhraseIdSet.has(selectedPhrase.id)}
              onChange={() => toggleFavoritePhrase(selectedPhrase.id)}
            />
            <span>Favorite</span>
          </label>
          <span>{keyLabel}</span>
          <span>{tuningLabel}</span>
        </div>
      </section>

      {audioError ? <p className="audio-error" role="alert">{audioError}</p> : null}

      <details className="settings-disclosure">
        <summary>Sound and tuning settings</summary>
        <section className="settings-panel" aria-label="Practice settings">
        <label className="select-control">
          <span>Key</span>
          <select
            value={practiceKey}
            onChange={(event) =>
              updatePracticeSettings({
                practiceKey: event.target.value as MusicalKey,
              })
            }
          >
            {KEY_OPTIONS.map((key) => (
              <option key={key} value={key}>
                {key}
              </option>
            ))}
          </select>
        </label>
        <label className="select-control">
          <span>Scale</span>
          <select
            value={scaleMode}
            onChange={(event) =>
              updatePracticeSettings({
                scaleMode: event.target.value as ScaleMode,
              })
            }
          >
            {SCALE_MODES.map((mode) => (
              <option key={mode.id} value={mode.id}>
                {mode.label}
              </option>
            ))}
          </select>
        </label>
        <label className="toggle-control">
          <span>Count in</span>
          <input
            aria-label="Count-in before playback"
            checked={countIn}
            type="checkbox"
            onChange={(event) =>
              updatePracticeSettings({ countIn: event.target.checked })
            }
          />
          <strong>{countIn ? "1 bar" : "Off"}</strong>
        </label>
        <label className="toggle-control">
          <span>Tempo ramp</span>
          <input
            aria-label="Increase tempo after each loop"
            checked={tempoRamp}
            type="checkbox"
            onChange={(event) =>
              updatePracticeSettings({ tempoRamp: event.target.checked })
            }
          />
          <strong>{tempoRamp ? `+2 to ${selectedPhrase.recommendedBpm}` : "Off"}</strong>
        </label>
        <label className="toggle-control">
          <span>Loop accent</span>
          <input
            aria-label="Accent the start of each loop"
            checked={loopAccent}
            type="checkbox"
            onChange={(event) =>
              updatePracticeSettings({ loopAccent: event.target.checked })
            }
          />
          <strong>{loopAccent ? "On" : "Off"}</strong>
        </label>
        <label className="toggle-control">
          <span>Tuning</span>
          <input
            aria-label="Half step down tuning"
            checked={halfStepDown}
            type="checkbox"
            onChange={(event) =>
              updatePracticeSettings({ halfStepDown: event.target.checked })
            }
          />
          <strong>{halfStepDown ? "Half Down" : "Standard"}</strong>
        </label>
        <label className="select-control">
          <span>Rhythm</span>
          <select
            value={rhythmPattern}
            onChange={(event) =>
              updatePracticeSettings({
                rhythmPattern: event.target.value as RhythmPatternId,
              })
            }
          >
            {RHYTHM_PATTERNS.map((pattern) => (
              <option key={pattern.id} value={pattern.id}>
                {pattern.label}
              </option>
            ))}
          </select>
        </label>
        {(["master", "drums", "bass"] as Array<keyof AudioLevels>).map(
          (level) => (
            <label className="volume-control" key={level}>
              <span>{level}</span>
              <strong>{Math.round(levels[level] * 100)}</strong>
              <input
                aria-label={`${level} volume`}
                type="range"
                min="0"
                max="100"
                value={Math.round(levels[level] * 100)}
                onChange={(event) =>
                  updateLevel(level, Number(event.target.value) / 100)
                }
              />
            </label>
          ),
        )}
        </section>
      </details>

      {isLibraryOpen ? (
        <section className="library-panel" aria-label="Phrase library">
          <div className="library-heading">
            <div>
              <p className="section-kicker">Phrase library</p>
              <h2>Choose what to practice</h2>
            </div>
            <span>{visiblePhrases.length}/{phrases.length} phrases</span>
          </div>
          <div className="library-toolbar" aria-label="Phrase filters">
        <label className="search-control">
          <span>Search</span>
          <input
            type="search"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Phrase or memo"
          />
        </label>
        <label className="select-control">
          <span>Difficulty</span>
          <select
            value={difficultyFilter}
            onChange={(event) =>
              updatePracticeSettings({
                difficultyFilter: event.target.value as DifficultyFilter,
              })
            }
          >
            {DIFFICULTY_FILTERS.map((filter) => (
              <option key={filter.id} value={filter.id}>
                {filter.label}
              </option>
            ))}
          </select>
        </label>
        <label className="select-control">
          <span>Bars</span>
          <select
            value={barFilter}
            onChange={(event) =>
              updatePracticeSettings({ barFilter: event.target.value as BarFilter })
            }
          >
            {BAR_FILTERS.map((filter) => (
              <option key={filter.id} value={filter.id}>
                {filter.label}
              </option>
            ))}
          </select>
        </label>
        <label className="select-control">
          <span>Sort</span>
          <select
            value={sortMode}
            onChange={(event) =>
              updatePracticeSettings({ sortMode: event.target.value as SortMode })
            }
          >
            {SORT_OPTIONS.map((sortOption) => (
              <option key={sortOption.id} value={sortOption.id}>
                {sortOption.label}
              </option>
            ))}
          </select>
        </label>
          </div>

          <div className="phrase-list" aria-label="Practice phrases">
        {visiblePhrases.length > 0 ? (
          visiblePhrases.map((phrase) => {
            const isFavorite = favoritePhraseIdSet.has(phrase.id);
            const isSelected = phrase.id === selectedPhrase.id;
            const difficultyClass = phrase.difficulty.toLowerCase();

            return (
              <button
                className={`phrase-list-item ${isFavorite ? "phrase-list-item-favorite" : ""} ${
                  isSelected ? "phrase-list-item-selected" : ""
                }`}
                key={phrase.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => selectPhrase(phrase.id)}
              >
                <div>
                  <strong>{phrase.title}</strong>
                  <span>{phrase.memo}</span>
                </div>
                <span className={`difficulty difficulty-${difficultyClass}`}>
                  {phrase.difficulty}
                </span>
                <span className="phrase-list-bars">{phrase.bars} bar</span>
                {isFavorite ? <span aria-label="Favorite">★</span> : null}
              </button>
            );
          })
        ) : (
          <p className="empty-state">No phrases match the current filters.</p>
        )}
          </div>
        </section>
      ) : null}
    </main>
  );
}

function getStoredFavoritePhraseIds() {
  if (typeof window === "undefined") {
    return [];
  }

  try {
    const storedValue = window.localStorage.getItem(FAVORITE_STORAGE_KEY);
    const parsedValue: unknown = storedValue ? JSON.parse(storedValue) : [];

    return Array.isArray(parsedValue)
      ? parsedValue.filter((value): value is string => typeof value === "string")
      : [];
  } catch {
    return [];
  }
}

function getStoredPracticeSettings(): PracticeSettings {
  if (typeof window === "undefined") {
    return DEFAULT_PRACTICE_SETTINGS;
  }

  try {
    const storedValue = window.localStorage.getItem(PRACTICE_SETTINGS_STORAGE_KEY);
    const parsedValue: unknown = storedValue ? JSON.parse(storedValue) : null;

    if (!isRecord(parsedValue)) {
      return DEFAULT_PRACTICE_SETTINGS;
    }

    const levels = isRecord(parsedValue.levels) ? parsedValue.levels : {};

    return {
      bpm: normalizeNumber(parsedValue.bpm, 60, 160, DEFAULT_PRACTICE_SETTINGS.bpm),
      countIn:
        typeof parsedValue.countIn === "boolean"
          ? parsedValue.countIn
          : DEFAULT_PRACTICE_SETTINGS.countIn,
      tempoRamp:
        typeof parsedValue.tempoRamp === "boolean"
          ? parsedValue.tempoRamp
          : DEFAULT_PRACTICE_SETTINGS.tempoRamp,
      loopAccent:
        typeof parsedValue.loopAccent === "boolean"
          ? parsedValue.loopAccent
          : DEFAULT_PRACTICE_SETTINGS.loopAccent,
      practiceKey: isMusicalKey(parsedValue.practiceKey)
        ? parsedValue.practiceKey
        : DEFAULT_PRACTICE_SETTINGS.practiceKey,
      scaleMode: isScaleMode(parsedValue.scaleMode)
        ? parsedValue.scaleMode
        : DEFAULT_PRACTICE_SETTINGS.scaleMode,
      halfStepDown:
        typeof parsedValue.halfStepDown === "boolean"
          ? parsedValue.halfStepDown
          : DEFAULT_PRACTICE_SETTINGS.halfStepDown,
      rhythmPattern: isRhythmPatternId(parsedValue.rhythmPattern)
        ? parsedValue.rhythmPattern
        : DEFAULT_PRACTICE_SETTINGS.rhythmPattern,
      levels: {
        master: normalizeNumber(
          levels.master,
          0,
          1,
          DEFAULT_PRACTICE_SETTINGS.levels.master,
        ),
        drums: normalizeNumber(
          levels.drums,
          0,
          1,
          DEFAULT_PRACTICE_SETTINGS.levels.drums,
        ),
        bass: normalizeNumber(
          levels.bass,
          0,
          1,
          DEFAULT_PRACTICE_SETTINGS.levels.bass,
        ),
      },
      difficultyFilter: isDifficultyFilter(parsedValue.difficultyFilter)
        ? parsedValue.difficultyFilter
        : DEFAULT_PRACTICE_SETTINGS.difficultyFilter,
      barFilter: isBarFilter(parsedValue.barFilter)
        ? parsedValue.barFilter
        : DEFAULT_PRACTICE_SETTINGS.barFilter,
      sortMode: isSortMode(parsedValue.sortMode)
        ? parsedValue.sortMode
        : DEFAULT_PRACTICE_SETTINGS.sortMode,
      viewMode: isViewMode(parsedValue.viewMode)
        ? parsedValue.viewMode
        : DEFAULT_PRACTICE_SETTINGS.viewMode,
      selectedPhraseId: isPhraseId(parsedValue.selectedPhraseId)
        ? parsedValue.selectedPhraseId
        : DEFAULT_PRACTICE_SETTINGS.selectedPhraseId,
    };
  } catch {
    return DEFAULT_PRACTICE_SETTINGS;
  }
}

function storePracticeSettings(practiceSettings: PracticeSettings) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(
      PRACTICE_SETTINGS_STORAGE_KEY,
      JSON.stringify(practiceSettings),
    );
  } catch {
    // Practice settings are recoverable; ignore storage failures in private browsing modes.
  }
}

function storeFavoritePhraseIds(favoritePhraseIds: string[]) {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(
      FAVORITE_STORAGE_KEY,
      JSON.stringify(favoritePhraseIds),
    );
  } catch {
    // Favorites are optional; ignore storage failures in private browsing modes.
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function normalizeNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }

  return Math.min(Math.max(value, min), max);
}

function isMusicalKey(value: unknown): value is MusicalKey {
  return KEY_OPTIONS.includes(value as MusicalKey);
}

function isScaleMode(value: unknown): value is ScaleMode {
  return SCALE_MODES.some((mode) => mode.id === value);
}

function isRhythmPatternId(value: unknown): value is RhythmPatternId {
  return RHYTHM_PATTERNS.some((pattern) => pattern.id === value);
}

function isDifficultyFilter(value: unknown): value is DifficultyFilter {
  return DIFFICULTY_FILTERS.some((filter) => filter.id === value);
}

function isBarFilter(value: unknown): value is BarFilter {
  return BAR_FILTERS.some((filter) => filter.id === value);
}

function isSortMode(value: unknown): value is SortMode {
  return SORT_OPTIONS.some((sortOption) => sortOption.id === value);
}

function isViewMode(value: unknown): value is ViewMode {
  return VIEW_OPTIONS.some((viewOption) => viewOption.id === value);
}

function isPhraseId(value: unknown): value is string {
  return typeof value === "string" && phrases.some((phrase) => phrase.id === value);
}

function isKeyboardInputTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  const tagName = target.tagName.toLowerCase();
  return (
    target.isContentEditable ||
    tagName === "input" ||
    tagName === "select" ||
    tagName === "textarea" ||
    tagName === "button"
  );
}

function getScaleOffset(scaleMode: ScaleMode) {
  return scaleMode === "major" ? -3 : 0;
}

function transposeTabEvents(events: TabEvent[], semitones: number): TabEvent[] {
  if (semitones === 0) {
    return events;
  }

  return events.map((event) => ({
    ...event,
    technique: event.technique
      ? {
          ...event.technique,
          toFret: transposeFret(event.technique.toFret, semitones),
        }
      : undefined,
    notes: event.notes.map((note) => {
      return {
        ...note,
        fret: transposeFret(note.fret, semitones),
      };
    }),
  }));
}

function transposeFret(fretText: string, semitones: number) {
  const fret = Number(fretText);
  return Number.isFinite(fret) ? String(fret + semitones) : fretText;
}

export default App;
