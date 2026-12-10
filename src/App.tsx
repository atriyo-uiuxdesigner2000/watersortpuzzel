import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Lightbulb,
  Plus,
  RotateCcw,
  Shuffle,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GlassTube, type PourFlightTransform } from './components/GlassTube';
import { VictoryModal } from './components/VictoryModal';
import { LIQUID_COLORS, TUBE_CAPACITY } from './constants/colors';
import type {
  DifficultyTier,
  HintMove,
  LiquidColorId,
  MoveRecord,
  Tube,
} from './types/game';
import {
  canPour,
  cloneTubes,
  executePour,
  findHintMove,
  generateLevel,
  hasAnyValidMove,
  isGameWon,
  isTubeComplete,
} from './utils/puzzle';
import { soundFx } from './utils/sound';

const STORAGE_KEY_LEVEL = 'water_sort_level_v1';
const STORAGE_KEY_BEST = 'water_sort_best_v1';
const STORAGE_KEY_SOUND = 'water_sort_sound_v1';
const STORAGE_KEY_SYMBOLS = 'water_sort_symbols_v1';
const MAX_UNDOS_PER_LEVEL = 5;

function readStoredNumber(key: string, fallback: number): number {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function readStoredBoolean(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw === 'true';
  } catch {
    return fallback;
  }
}

function readStoredBestMap(): Record<number, number> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_BEST);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

const DIFFICULTY_BADGE_CLASSES: Record<DifficultyTier, string> = {
  Easy: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  Medium: 'border-sky-200 bg-sky-50 text-sky-700',
  Hard: 'border-amber-200 bg-amber-50 text-amber-800',
  Expert: 'border-rose-200 bg-rose-50 text-rose-700',
  Master: 'border-violet-200 bg-violet-50 text-violet-700',
};

export default function App() {
  const [level, setLevel] = useState<number>(() =>
    readStoredNumber(STORAGE_KEY_LEVEL, 1)
  );
  const [variant, setVariant] = useState<number>(0);
  const [levelData, setLevelData] = useState(() =>
    generateLevel(readStoredNumber(STORAGE_KEY_LEVEL, 1), 0)
  );
  const [tubes, setTubes] = useState<Tube[]>(() => cloneTubes(levelData.tubes));
  const [hiddenCounts, setHiddenCounts] = useState<number[]>(() => [
    ...levelData.initialHiddenCounts,
  ]);
  const [corkUnlocked, setCorkUnlocked] = useState<boolean>(false);
  const [history, setHistory] = useState<MoveRecord[]>([]);
  const [moves, setMoves] = useState<number>(0);
  const [undosRemaining, setUndosRemaining] = useState<number>(
    MAX_UNDOS_PER_LEVEL
  );
  const [extraTubeUsed, setExtraTubeUsed] = useState<boolean>(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [shakingIndex, setShakingIndex] = useState<number | null>(null);
  const [recentPour, setRecentPour] = useState<{
    index: number;
    count: number;
  } | null>(null);
  const [activePour, setActivePour] = useState<{
    sourceIndex: number;
    targetIndex: number;
    color: LiquidColorId;
    pouredCount: number;
    phase: 'flying' | 'pouring' | 'returning';
    animateLevels: boolean;
    flight: PourFlightTransform;
    stream: {
      left: number;
      top: number;
      height: number;
    };
  } | null>(null);
  const [hint, setHint] = useState<HintMove | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() =>
    readStoredBoolean(STORAGE_KEY_SOUND, true)
  );
  const [showSymbols, setShowSymbols] = useState<boolean>(() =>
    readStoredBoolean(STORAGE_KEY_SYMBOLS, false)
  );
  const [bestMovesMap, setBestMovesMap] = useState<Record<number, number>>(() =>
    readStoredBestMap()
  );

  const isPouring = activePour !== null;
  const tubeAnchorRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const shakeTimerRef = useRef<number | null>(null);
  const pourTimerRef = useRef<number | null>(null);
  const flightTimersRef = useRef<number[]>([]);

  const clearFlightTimers = useCallback(() => {
    for (const id of flightTimersRef.current) {
      window.clearTimeout(id);
    }
    flightTimersRef.current = [];
  }, []);

  useEffect(() => {
    soundFx.setEnabled(soundEnabled);
    try {
      localStorage.setItem(STORAGE_KEY_SOUND, String(soundEnabled));
    } catch {
      // Ignore storage errors
    }
  }, [soundEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SYMBOLS, String(showSymbols));
    } catch {
      // Ignore storage errors
    }
  }, [showSymbols]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_LEVEL, String(level));
    } catch {
      // Ignore storage errors
    }
  }, [level]);

  const [isShortLandscape, setIsShortLandscape] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.innerHeight <= 540 && window.innerWidth >= 600
      : false
  );

  useEffect(() => {
    const updateViewport = () => {
      setIsShortLandscape(
        window.innerHeight <= 540 && window.innerWidth >= 600
      );
    };
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    return () => {
      if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
      if (pourTimerRef.current) window.clearTimeout(pourTimerRef.current);
      clearFlightTimers();
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
    };
  }, [clearFlightTimers]);

  const activeLockedIndex =
    levelData.lockedTubeIndex !== null && !corkUnlocked
      ? levelData.lockedTubeIndex
      : null;

  const won = useMemo(() => isGameWon(tubes), [tubes]);
  const deadlocked = useMemo(
    () => !won && !hasAnyValidMove(tubes, activeLockedIndex),
    [won, tubes, activeLockedIndex]
  );

  const loadLevel = useCallback(
    (nextLevel: number, nextVariant = 0) => {
      if (isPouring) return;
      clearFlightTimers();
      const safeLevel = Math.max(1, nextLevel);
      const data = generateLevel(safeLevel, nextVariant);
      setLevel(safeLevel);
      setVariant(nextVariant);
      setLevelData(data);
      setTubes(cloneTubes(data.tubes));
      setHiddenCounts([...data.initialHiddenCounts]);
      setCorkUnlocked(false);
      setHistory([]);
      setMoves(0);
      setUndosRemaining(MAX_UNDOS_PER_LEVEL);
      setExtraTubeUsed(false);
      setSelectedIndex(null);
      setShakingIndex(null);
      setRecentPour(null);
      setActivePour(null);
      setHint(null);
    },
    [isPouring, clearFlightTimers]
  );

  const triggerShake = useCallback((index: number) => {
    if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    // Reset briefly if already shaking the same tube so animation replays cleanly
    setShakingIndex(null);
    window.requestAnimationFrame(() => {
      setShakingIndex(index);
    });
    soundFx.playInvalid();
    shakeTimerRef.current = window.setTimeout(() => {
      setShakingIndex(null);
    }, 340);
  }, []);

  const recordWinBest = useCallback(
    (finalMoves: number) => {
      setBestMovesMap((prev) => {
        const existing = prev[level];
        if (existing !== undefined && existing <= finalMoves) {
          return prev;
        }
        const next = { ...prev, [level]: finalMoves };
        try {
          localStorage.setItem(STORAGE_KEY_BEST, JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
        return next;
      });
    },
    [level]
  );

  const handleTubeClick = useCallback(
    (index: number) => {
      if (won || isPouring) return;

      // Clear active hint highlight once user interacts
      if (hint) {
        setHint(null);
      }

      // Locked / corked tube cannot be selected or poured into until unlocked
      if (activeLockedIndex === index) {
        triggerShake(index);
        if (selectedIndex !== null) {
          setSelectedIndex(null);
        }
        return;
      }

      // Case 1: Nothing selected yet
      if (selectedIndex === null) {
        if (tubes[index].length === 0) {
          triggerShake(index);
          return;
        }
        setSelectedIndex(index);
        soundFx.playSelect();
        return;
      }

      // Case 2: Clicking the already selected tube deselects it
      if (selectedIndex === index) {
        setSelectedIndex(null);
        soundFx.playDeselect();
        return;
      }

      // Case 3: Attempt pour from selectedIndex -> index
      const fromIndex = selectedIndex;
      const toIndex = index;
      const result = executePour(tubes, fromIndex, toIndex);
      if (!result) {
        triggerShake(toIndex);
        setSelectedIndex(null);
        return;
      }

      const nextMoves = moves + 1;
      const prevTubesSnapshot = cloneTubes(tubes);
      const prevHiddenSnapshot = [...hiddenCounts];
      const prevCorkSnapshot = corkUnlocked;
      const prevMovesSnapshot = moves;

      const nextHidden = [...prevHiddenSnapshot];
      if (result.nextTubes[fromIndex].length <= nextHidden[fromIndex]) {
        nextHidden[fromIndex] = Math.max(
          0,
          result.nextTubes[fromIndex].length - 1
        );
      }
      const nextCorkUnlocked =
        prevCorkSnapshot ||
        (levelData.lockedTubeIndex !== null &&
          result.nextTubes.some(isTubeComplete));

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const srcAnchor = tubeAnchorRefs.current[fromIndex];
      const dstAnchor = tubeAnchorRefs.current[toIndex];

      if (prefersReducedMotion || !srcAnchor || !dstAnchor) {
        setHistory((prev) => [
          ...prev,
          {
            tubes: prevTubesSnapshot,
            hiddenCounts: prevHiddenSnapshot,
            corkUnlocked: prevCorkSnapshot,
            moves: prevMovesSnapshot,
          },
        ]);
        setTubes(result.nextTubes);
        setHiddenCounts(nextHidden);
        setCorkUnlocked(nextCorkUnlocked);
        setMoves(nextMoves);
        setSelectedIndex(null);

        if (pourTimerRef.current) window.clearTimeout(pourTimerRef.current);
        setRecentPour({ index: toIndex, count: result.pouredCount });
        pourTimerRef.current = window.setTimeout(() => {
          setRecentPour(null);
        }, 220);

        const solvedNow = isGameWon(result.nextTubes);
        if (solvedNow) {
          soundFx.playWin();
          recordWinBest(nextMoves);
        } else if (
          isTubeComplete(result.nextTubes[toIndex]) ||
          (!prevCorkSnapshot && nextCorkUnlocked)
        ) {
          soundFx.playTubeComplete();
        } else {
          soundFx.playPour(result.pouredCount);
        }
        return;
      }

      // Compute flight + tilt trajectory so source tube mouth hovers above target rim
      const srcRect = srcAnchor.getBoundingClientRect();
      const dstRect = dstAnchor.getBoundingClientRect();
      const srcCenterX = srcRect.left + srcRect.width / 2;
      const srcCenterY = srcRect.top + srcRect.height / 2;
      const targetRimX = dstRect.left + dstRect.width / 2;
      const targetRimY = dstRect.top;

      const dxCenter = targetRimX - srcCenterX;
      const direction =
        Math.abs(dxCenter) > 8
          ? dxCenter > 0
            ? 1
            : -1
          : srcCenterX > window.innerWidth / 2
            ? -1
            : 1;
      const rotateDeg = direction * 60;
      const rad = (rotateDeg * Math.PI) / 180;
      const halfH = srcRect.height / 2;
      const mouthRotX = halfH * Math.sin(rad);
      const mouthRotY = -halfH * Math.cos(rad);

      const movedColor = tubes[fromIndex][tubes[fromIndex].length - 1];
      const targetExistingCount = tubes[toIndex].length;
      const desiredMouthX = targetRimX - direction * 4;
      const desiredMouthY = targetRimY - 12;

      const tx = desiredMouthX - srcCenterX - mouthRotX;
      const ty = desiredMouthY - srcCenterY - mouthRotY;

      const bodyHeight = Math.max(40, dstRect.height - 10);
      const existingLiquidTopY =
        dstRect.bottom - 2 - (targetExistingCount / TUBE_CAPACITY) * bodyHeight;
      const streamTop = desiredMouthY + 1;
      const streamHeight = Math.max(24, existingLiquidTopY - streamTop);

      clearFlightTimers();
      setSelectedIndex(null);
      setActivePour({
        sourceIndex: fromIndex,
        targetIndex: toIndex,
        color: movedColor,
        pouredCount: result.pouredCount,
        phase: 'flying',
        animateLevels: false,
        flight: { tx, ty, rotateDeg, phase: 'flying' },
        stream: {
          left: desiredMouthX,
          top: streamTop,
          height: streamHeight,
        },
      });

      // Phase 2 (~250ms): Start pouring stream + water-pour sound
      const pourStartTimer = window.setTimeout(() => {
        setActivePour((prev) =>
          prev
            ? {
                ...prev,
                phase: 'pouring',
                flight: { ...prev.flight, phase: 'pouring' },
              }
            : null
        );
        soundFx.playPour(result.pouredCount);
      }, 250);

      // Phase 2b (~275ms): Trigger smooth 350ms height shrink (source) + rise (target)
      const levelAnimTimer = window.setTimeout(() => {
        setActivePour((prev) =>
          prev ? { ...prev, animateLevels: true } : null
        );
      }, 275);

      // Phase 3 (~635ms): Commit transferred liquid, hide stream, glide tube back
      const returnTimer = window.setTimeout(() => {
        setHistory((prev) => [
          ...prev,
          {
            tubes: prevTubesSnapshot,
            hiddenCounts: prevHiddenSnapshot,
            corkUnlocked: prevCorkSnapshot,
            moves: prevMovesSnapshot,
          },
        ]);
        setTubes(result.nextTubes);
        setHiddenCounts(nextHidden);
        setCorkUnlocked(nextCorkUnlocked);
        setMoves(nextMoves);

        const solvedNow = isGameWon(result.nextTubes);
        if (solvedNow) {
          soundFx.playWin();
          recordWinBest(nextMoves);
        } else if (
          isTubeComplete(result.nextTubes[toIndex]) ||
          (!prevCorkSnapshot && nextCorkUnlocked)
        ) {
          soundFx.playTubeComplete();
        }

        setActivePour((prev) =>
          prev
            ? {
                ...prev,
                phase: 'returning',
                animateLevels: false,
                flight: { ...prev.flight, phase: 'returning' },
              }
            : null
        );
      }, 635);

      // Phase 4 (~945ms): End flight after return glide completes and unlock input
      const finishTimer = window.setTimeout(() => {
        setActivePour(null);
        setRecentPour(null);
        flightTimersRef.current = [];
      }, 945);

      flightTimersRef.current = [
        pourStartTimer,
        levelAnimTimer,
        returnTimer,
        finishTimer,
      ];
    },
    [
      won,
      isPouring,
      hint,
      activeLockedIndex,
      selectedIndex,
      tubes,
      hiddenCounts,
      corkUnlocked,
      levelData.lockedTubeIndex,
      moves,
      triggerShake,
      recordWinBest,
      clearFlightTimers,
    ]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0 || undosRemaining <= 0 || won || isPouring) return;
    const last = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setTubes(cloneTubes(last.tubes));
    setHiddenCounts([...last.hiddenCounts]);
    setCorkUnlocked(last.corkUnlocked);
    setMoves(last.moves);
    setUndosRemaining((prev) => Math.max(0, prev - 1));
    setSelectedIndex(null);
    setHint(null);
    soundFx.playDeselect();
  }, [history, undosRemaining, won, isPouring]);

  const handleRestart = useCallback(() => {
    if (isPouring) return;
    clearFlightTimers();
    setTubes(cloneTubes(levelData.tubes));
    setHiddenCounts([...levelData.initialHiddenCounts]);
    setCorkUnlocked(false);
    setHistory([]);
    setMoves(0);
    setUndosRemaining(MAX_UNDOS_PER_LEVEL);
    setExtraTubeUsed(false);
    setSelectedIndex(null);
    setShakingIndex(null);
    setRecentPour(null);
    setActivePour(null);
    setHint(null);
    soundFx.playDeselect();
  }, [isPouring, clearFlightTimers, levelData]);

  const handleAddTube = useCallback(() => {
    if (extraTubeUsed || won || isPouring) return;
    setTubes((prev) => [...prev, []]);
    setHiddenCounts((prev) => [...prev, 0]);
    setHistory((prev) =>
      prev.map((entry) => ({
        ...entry,
        tubes: [...cloneTubes(entry.tubes), []],
        hiddenCounts: [...entry.hiddenCounts, 0],
      }))
    );
    setExtraTubeUsed(true);
    setHint(null);
    soundFx.playSelect();
  }, [extraTubeUsed, won, isPouring]);

  const handleHint = useCallback(() => {
    if (won || isPouring) return;
    const suggested = findHintMove(tubes, activeLockedIndex);
    if (!suggested) {
      soundFx.playInvalid();
      return;
    }
    setHint(suggested);
    setSelectedIndex(suggested.fromIndex);
    soundFx.playSelect();
  }, [won, isPouring, tubes, activeLockedIndex]);

  // Keyboard shortcuts: 1-9 & 0 for tubes, Z/Backspace for undo, R for restart, H for hint, Esc to deselect
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (won || isPouring) return;
      if (e.key === 'Escape') {
        if (selectedIndex !== null) {
          setSelectedIndex(null);
          soundFx.playDeselect();
        }
        return;
      }

      if (e.key >= '1' && e.key <= '9') {
        const idx = Number.parseInt(e.key, 10) - 1;
        if (idx < tubes.length) handleTubeClick(idx);
      } else if (e.key === '0' && tubes.length >= 10) {
        handleTubeClick(9);
      } else if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') {
        e.preventDefault();
        handleUndo();
      } else if (e.key === 'r' || e.key === 'R') {
        handleRestart();
      } else if (e.key === 'h' || e.key === 'H') {
        handleHint();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    tubes.length,
    selectedIndex,
    won,
    isPouring,
    handleTubeClick,
    handleUndo,
    handleRestart,
    handleHint,
  ]);

  // Split tubes into balanced rows for clean single-screen fit on any viewport
  const topRowCount =
    tubes.length <= 5 || (isShortLandscape && tubes.length <= 10)
      ? tubes.length
      : Math.ceil(tubes.length / 2);
  const topRow = tubes.slice(0, topRowCount);
  const bottomRow = tubes.slice(topRowCount);
  const isCompact = tubes.length > 6;
  const isExtraCompact = tubes.length > 10;
  const isDense = tubes.length > 10;

  return (
    <div className="relative h-[100dvh] max-h-[100dvh] w-full overflow-hidden flex flex-col justify-between bg-gradient-to-br from-sky-50 via-[#F8FAFC] to-rose-50/90 text-slate-900 overscroll-none touch-manipulation select-none pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      {/* Subtle Ambient Color Blooms behind glass tubes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full bg-sky-200/35 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/3 -right-24 h-80 w-80 rounded-full bg-violet-200/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-amber-200/30 blur-3xl"
      />

      {/* Compact Top HUD */}
      <header className="relative w-full h-12 sm:h-14 border-b border-slate-200/80 bg-white/80 backdrop-blur-xs px-3 sm:px-6 flex items-center shrink-0 z-20">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-2 sm:gap-4">
          {/* Left: Colorful Gradient Brand + Unboxed Tabular Level/Move Metadata */}
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-3 min-w-0">
            <h1
              className="text-sm sm:text-xl font-bold tracking-tight bg-gradient-to-r from-sky-600 via-violet-600 to-rose-500 bg-clip-text text-transparent whitespace-nowrap shrink-0 leading-none sm:leading-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Water Sort
            </h1>
            <div className="flex items-center gap-1.5 text-xs sm:text-sm text-slate-500 tabular-nums whitespace-nowrap">
              <div className="inline-flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => loadLevel(level - 1, 0)}
                  disabled={level <= 1}
                  aria-label="Previous level"
                  title="Previous level"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-sky-50 hover:text-sky-700 disabled:opacity-35 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="font-semibold text-indigo-700">
                  Level {level}
                </span>
                <button
                  type="button"
                  onClick={() => loadLevel(level + 1, 0)}
                  aria-label="Next level"
                  title="Next level"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-sky-50 hover:text-sky-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
              <span
                className={[
                  'inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] sm:text-xs font-semibold leading-none',
                  DIFFICULTY_BADGE_CLASSES[levelData.difficulty],
                ].join(' ')}
              >
                {levelData.difficulty}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-600">Moves: {moves}</span>
              {bestMovesMap[level] !== undefined && (
                <>
                  <span aria-hidden="true" className="hidden md:inline">
                    ·
                  </span>
                  <span className="hidden md:inline text-emerald-700 font-medium">
                    Best {bestMovesMap[level]}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Right: Utility Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => loadLevel(level, variant + 1)}
              title="Generate a fresh shuffle for this level"
              aria-label="New shuffle"
              className="inline-flex h-9 sm:h-10 items-center justify-center gap-1.5 rounded-lg border border-sky-200/80 bg-sky-50/70 px-2.5 sm:px-3 text-xs sm:text-sm font-medium text-sky-800 transition-colors hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 whitespace-nowrap cursor-pointer"
            >
              <Shuffle className="h-4 w-4 text-sky-600" />
              <span className="hidden md:inline">Shuffle</span>
            </button>

            <button
              type="button"
              onClick={handleHint}
              disabled={won || deadlocked}
              title="Show hint (H)"
              aria-label="Show hint"
              className="inline-flex h-9 sm:h-10 items-center justify-center gap-1.5 rounded-lg border border-amber-200/90 bg-amber-50/80 px-2.5 sm:px-3 text-xs sm:text-sm font-medium text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-40 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 whitespace-nowrap cursor-pointer"
            >
              <Lightbulb className="h-4 w-4 text-amber-500" />
              <span className="hidden sm:inline">Hint</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSymbols((s) => !s)}
              aria-pressed={showSymbols}
              title="Toggle colorblind symbols"
              aria-label="Toggle color symbols"
              className={[
                'inline-flex h-9 sm:h-10 items-center justify-center gap-1.5 rounded-lg border px-2.5 sm:px-3 text-xs sm:text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 whitespace-nowrap cursor-pointer',
                showSymbols
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : 'border-violet-200/80 bg-violet-50/70 text-violet-900 hover:bg-violet-100',
              ].join(' ')}
            >
              <Eye className="h-4 w-4" />
              <span className="hidden lg:inline">Symbols</span>
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              aria-pressed={soundEnabled}
              title={soundEnabled ? 'Sound On — click to mute' : 'Sound Off — click to unmute'}
              aria-label={soundEnabled ? 'Sound On' : 'Sound Off'}
              className={[
                'inline-flex h-9 sm:h-10 items-center justify-center gap-1.5 rounded-lg border px-2.5 sm:px-3 text-xs sm:text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 whitespace-nowrap cursor-pointer',
                soundEnabled
                  ? 'border-emerald-200/80 bg-emerald-50/75 text-emerald-900 hover:bg-emerald-100'
                  : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50',
              ].join(' ')}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span className="hidden sm:inline">Sound On</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="hidden sm:inline text-slate-500">Sound Off</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Glass Tube Stage */}
      <main
        className={[
          'relative z-10 flex-1 min-h-0 flex flex-col items-center justify-center pt-6 pb-2 px-2 sm:px-6 overflow-visible',
          isPouring ? 'pointer-events-none' : '',
        ].join(' ')}
      >
        <div
          className={[
            'mx-auto flex w-full sm:max-w-2xl lg:max-w-3xl flex-col items-center justify-center',
            isDense ? 'gap-3 sm:gap-5' : 'gap-4 sm:gap-7',
          ].join(' ')}
        >
          {/* Row 1 */}
          <div
            className={[
              'flex items-end justify-center',
              isDense
                ? 'gap-1.5 sm:gap-3.5 lg:gap-5'
                : 'gap-2.5 sm:gap-4 lg:gap-6',
            ].join(' ')}
          >
            {topRow.map((tube, idx) => {
              const validTarget =
                selectedIndex !== null &&
                selectedIndex !== idx &&
                activeLockedIndex !== idx &&
                canPour(tubes[selectedIndex], tube);
              const hintRole =
                hint?.fromIndex === idx
                  ? 'source'
                  : hint?.toIndex === idx
                    ? 'target'
                    : null;

              const isPourActive =
                activePour !== null &&
                (activePour.phase === 'flying' ||
                  activePour.phase === 'pouring');
              const isDrainingSource =
                isPourActive && activePour.sourceIndex === idx;
              const isFillingTarget =
                isPourActive && activePour.targetIndex === idx;

              return (
                <GlassTube
                  key={idx}
                  index={idx}
                  tube={tube}
                  hiddenCount={hiddenCounts[idx] ?? 0}
                  isLocked={activeLockedIndex === idx}
                  isSelected={selectedIndex === idx}
                  isShaking={shakingIndex === idx}
                  isValidTarget={validTarget}
                  hintRole={hintRole}
                  showSymbols={showSymbols}
                  compact={isCompact}
                  extraCompact={isExtraCompact}
                  dense={isDense}
                  recentlyPouredCount={
                    recentPour?.index === idx ? recentPour.count : 0
                  }
                  pourFlight={
                    activePour?.sourceIndex === idx ? activePour.flight : null
                  }
                  drainingCount={
                    isDrainingSource ? activePour.pouredCount : 0
                  }
                  drainingActive={
                    isDrainingSource && activePour.animateLevels
                  }
                  filling={
                    isFillingTarget
                      ? {
                          color: activePour.color,
                          count: activePour.pouredCount,
                          active: activePour.animateLevels,
                        }
                      : null
                  }
                  isPourLocked={isPouring}
                  anchorRef={(el) => {
                    tubeAnchorRefs.current[idx] = el;
                  }}
                  onClick={handleTubeClick}
                />
              );
            })}
          </div>

          {/* Row 2 (when 6+ tubes) */}
          {bottomRow.length > 0 && (
            <div
              className={[
                'flex items-end justify-center',
                isDense
                  ? 'gap-1.5 sm:gap-3.5 lg:gap-5'
                  : 'gap-2.5 sm:gap-4 lg:gap-6',
              ].join(' ')}
            >
              {bottomRow.map((tube, offsetIdx) => {
                const idx = topRowCount + offsetIdx;
                const validTarget =
                  selectedIndex !== null &&
                  selectedIndex !== idx &&
                  activeLockedIndex !== idx &&
                  canPour(tubes[selectedIndex], tube);
                const hintRole =
                  hint?.fromIndex === idx
                    ? 'source'
                    : hint?.toIndex === idx
                      ? 'target'
                      : null;
                const isPourActive =
                  activePour !== null &&
                  (activePour.phase === 'flying' ||
                    activePour.phase === 'pouring');
                const isDrainingSource =
                  isPourActive && activePour.sourceIndex === idx;
                const isFillingTarget =
                  isPourActive && activePour.targetIndex === idx;

                return (
                  <GlassTube
                    key={idx}
                    index={idx}
                    tube={tube}
                    hiddenCount={hiddenCounts[idx] ?? 0}
                    isLocked={activeLockedIndex === idx}
                    isSelected={selectedIndex === idx}
                    isShaking={shakingIndex === idx}
                    isValidTarget={validTarget}
                    hintRole={hintRole}
                    showSymbols={showSymbols}
                    compact={isCompact}
                    extraCompact={isExtraCompact}
                    dense={isDense}
                    recentlyPouredCount={
                      recentPour?.index === idx ? recentPour.count : 0
                    }
                    pourFlight={
                      activePour?.sourceIndex === idx ? activePour.flight : null
                    }
                    drainingCount={
                      isDrainingSource ? activePour.pouredCount : 0
                    }
                    drainingActive={
                      isDrainingSource && activePour.animateLevels
                    }
                    filling={
                      isFillingTarget
                        ? {
                            color: activePour.color,
                            count: activePour.pouredCount,
                            active: activePour.animateLevels,
                          }
                        : null
                    }
                    isPourLocked={isPouring}
                    anchorRef={(el) => {
                      tubeAnchorRefs.current[idx] = el;
                    }}
                    onClick={handleTubeClick}
                  />
                );
              })}
            </div>
          )}
        </div>

        {/* Pouring Liquid Stream from tilted mouth into target tube */}
        {activePour && activePour.phase === 'pouring' && (
          <div
            aria-hidden="true"
            style={{
              left: `${activePour.stream.left}px`,
              top: `${activePour.stream.top}px`,
              height: `${activePour.stream.height}px`,
              background: `linear-gradient(to bottom, ${LIQUID_COLORS[activePour.color].highlight}, ${LIQUID_COLORS[activePour.color].fill}, ${LIQUID_COLORS[activePour.color].deep})`,
            }}
            className="pointer-events-none fixed z-30 w-1.5 -translate-x-1/2 rounded-full shadow-xs"
          >
            <div
              style={{
                backgroundColor: LIQUID_COLORS[activePour.color].highlight,
              }}
              className="h-full w-0.5 rounded-full opacity-65"
            />
          </div>
        )}

        {/* Non-blocking deadlock or corked-tube notice */}
        {deadlocked ? (
          <p className="mt-2 text-xs sm:text-sm font-medium text-amber-700 text-center">
            No valid moves left — use Undo, Restart, or + Tube below.
          </p>
        ) : (
          activeLockedIndex !== null && (
            <p className="mt-1.5 text-[11px] sm:text-xs font-medium text-amber-700/90 text-center">
              Sort 1 full tube to uncork the locked tube
            </p>
          )
        )}
      </main>

      {/* Touch-Friendly Bottom Action Bar (44px+ button height) */}
      <footer className="relative w-full border-t border-slate-200/80 bg-white/85 backdrop-blur-xs px-3 py-2 sm:px-6 sm:py-2.5 shrink-0 z-20">
        <div className="mx-auto flex max-w-lg items-center justify-center gap-3">
          {/* 1. Undo (up to 5 per level) */}
          <button
            type="button"
            onClick={handleUndo}
            disabled={history.length === 0 || undosRemaining <= 0 || won}
            title={`Undo previous move (${undosRemaining} left, Z)`}
            aria-label={`Undo move (${undosRemaining} remaining)`}
            className="inline-flex min-h-[44px] min-w-[44px] h-11 sm:h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-sky-200 bg-sky-50/85 px-3 sm:px-4 text-sm font-semibold text-sky-900 shadow-2xs transition-colors hover:bg-sky-100 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 whitespace-nowrap cursor-pointer"
          >
            <Undo2 className="h-4 w-4 shrink-0 text-sky-600" />
            <span>Undo</span>
            <span className="text-xs font-medium text-sky-700 tabular-nums">
              ({undosRemaining})
            </span>
          </button>

          {/* 2. Restart */}
          <button
            type="button"
            onClick={handleRestart}
            disabled={moves === 0 && history.length === 0 && !extraTubeUsed}
            title="Restart level (R)"
            aria-label="Restart level"
            className="inline-flex min-h-[44px] min-w-[44px] h-11 sm:h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50/85 px-3 sm:px-4 text-sm font-semibold text-rose-900 shadow-2xs transition-colors hover:bg-rose-100 active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="h-4 w-4 shrink-0 text-rose-600" />
            <span>Restart</span>
          </button>

          {/* 3. +1 Tube (usable once per level) */}
          <button
            type="button"
            onClick={handleAddTube}
            disabled={extraTubeUsed || won}
            title={
              extraTubeUsed
                ? 'Extra tube already used this level'
                : 'Add 1 extra empty helper tube (once per level)'
            }
            aria-label={
              extraTubeUsed
                ? 'Extra tube already used'
                : 'Add 1 extra empty tube'
            }
            className={[
              'inline-flex min-h-[44px] min-w-[44px] h-11 sm:h-12 flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 sm:px-4 text-sm font-semibold shadow-2xs transition-all active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 whitespace-nowrap cursor-pointer',
              extraTubeUsed || won
                ? 'border-slate-200 bg-slate-100 text-slate-400 pointer-events-none'
                : 'border-transparent bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-500 text-white hover:brightness-105',
            ].join(' ')}
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Tube</span>
            <span
              className={[
                'text-xs font-medium tabular-nums',
                extraTubeUsed ? 'text-slate-400' : 'text-white/85',
              ].join(' ')}
            >
              ({extraTubeUsed ? 0 : 1})
            </span>
          </button>
        </div>
      </footer>

      {/* Level Complete Modal */}
      {won && !isPouring && (
        <VictoryModal
          level={level}
          moves={moves}
          bestMoves={bestMovesMap[level] ?? null}
          parMoves={levelData.parMoves}
          onReplay={handleRestart}
          onNextLevel={() => loadLevel(level + 1, 0)}
        />
      )}
    </div>
  );
}
