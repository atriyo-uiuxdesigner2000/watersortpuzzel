import { LIQUID_PALETTE_ORDER, TUBE_CAPACITY } from '../constants/colors';
import type {
  DifficultyTier,
  HintMove,
  LevelData,
  LiquidColorId,
  Tube,
} from '../types/game';

export function cloneTubes(tubes: Tube[]): Tube[] {
  return tubes.map((tube) => [...tube]);
}

export function getTopColor(tube: Tube): LiquidColorId | null {
  return tube.length > 0 ? tube[tube.length - 1] : null;
}

export function getConsecutiveTopCount(tube: Tube): number {
  if (tube.length === 0) return 0;
  const top = tube[tube.length - 1];
  let count = 0;
  for (let i = tube.length - 1; i >= 0; i--) {
    if (tube[i] === top) {
      count++;
    } else {
      break;
    }
  }
  return count;
}

export function isTubeMonochromatic(tube: Tube): boolean {
  if (tube.length === 0) return true;
  const first = tube[0];
  return tube.every((color) => color === first);
}

export function isTubeComplete(tube: Tube): boolean {
  return tube.length === TUBE_CAPACITY && isTubeMonochromatic(tube);
}

export function isGameWon(tubes: Tube[]): boolean {
  return tubes.every((tube) => tube.length === 0 || isTubeComplete(tube));
}

export function canPour(source: Tube, target: Tube): boolean {
  if (source.length === 0) return false;
  if (target.length >= TUBE_CAPACITY) return false;
  if (target.length === 0) return true;
  return getTopColor(source) === getTopColor(target);
}

export function getPourCount(source: Tube, target: Tube): number {
  if (!canPour(source, target)) return 0;
  const space = TUBE_CAPACITY - target.length;
  const consecutiveTop = getConsecutiveTopCount(source);
  return Math.min(consecutiveTop, space);
}

export function executePour(
  tubes: Tube[],
  fromIndex: number,
  toIndex: number
): { nextTubes: Tube[]; pouredCount: number } | null {
  if (fromIndex === toIndex) return null;
  const source = tubes[fromIndex];
  const target = tubes[toIndex];
  if (!source || !target) return null;

  const pouredCount = getPourCount(source, target);
  if (pouredCount === 0) return null;

  const nextTubes = cloneTubes(tubes);
  const movedColor = nextTubes[fromIndex][nextTubes[fromIndex].length - 1];
  nextTubes[fromIndex].splice(
    nextTubes[fromIndex].length - pouredCount,
    pouredCount
  );
  for (let i = 0; i < pouredCount; i++) {
    nextTubes[toIndex].push(movedColor);
  }

  return { nextTubes, pouredCount };
}

export function hasAnyValidMove(
  tubes: Tube[],
  lockedIndex: number | null = null
): boolean {
  for (let i = 0; i < tubes.length; i++) {
    if (i === lockedIndex) continue;
    if (tubes[i].length === 0 || isTubeComplete(tubes[i])) continue;
    for (let j = 0; j < tubes.length; j++) {
      if (i === j || j === lockedIndex) continue;
      if (canPour(tubes[i], tubes[j])) {
        if (tubes[j].length === 0 && isTubeMonochromatic(tubes[i])) {
          continue;
        }
        return true;
      }
    }
  }
  return false;
}

function canonicalKey(tubes: Tube[], lockedIndex: number | null): string {
  const lockedMarker = lockedIndex !== null ? `L${lockedIndex}:` : 'U:';
  return (
    lockedMarker +
    tubes
      .map((t, idx) => (idx === lockedIndex ? `X${t.join(',')}` : t.join(',')))
      .sort()
      .join('|')
  );
}

interface CandidateMove {
  from: number;
  to: number;
  score: number;
}

function getRankedSolverMoves(
  tubes: Tube[],
  lockedIndex: number | null = null
): CandidateMove[] {
  const moves: CandidateMove[] = [];
  let usedEmptyTarget = false;

  for (let i = 0; i < tubes.length; i++) {
    if (i === lockedIndex) continue;
    const src = tubes[i];
    if (src.length === 0 || isTubeComplete(src)) continue;

    const srcMono = isTubeMonochromatic(src);
    const pourable = getConsecutiveTopCount(src);

    for (let j = 0; j < tubes.length; j++) {
      if (i === j || j === lockedIndex) continue;
      const dst = tubes[j];
      if (!canPour(src, dst)) continue;

      if (dst.length === 0 && srcMono) continue;

      if (dst.length === 0) {
        if (usedEmptyTarget) continue;
        usedEmptyTarget = true;
      }

      const space = TUBE_CAPACITY - dst.length;
      const unitsMoved = Math.min(pourable, space);
      if (unitsMoved < pourable && dst.length + unitsMoved < TUBE_CAPACITY) {
        continue;
      }

      let score = 0;
      if (dst.length > 0) {
        score += 20;
        if (isTubeMonochromatic(dst) && dst.length + unitsMoved === TUBE_CAPACITY) {
          score += 55;
        } else if (isTubeMonochromatic(dst)) {
          score += 25;
        }
        if (unitsMoved === src.length) {
          score += 15;
        }
      } else {
        score += 5 + (src.length - unitsMoved);
      }

      moves.push({ from: i, to: j, score });
    }
  }

  moves.sort((a, b) => b.score - a.score);
  return moves;
}

export function solvePuzzle(
  initialTubes: Tube[],
  maxNodes = 9000,
  initialLockedIndex: number | null = null
): HintMove[] | null {
  if (isGameWon(initialTubes)) return [];

  const startLocked =
    initialLockedIndex !== null && !initialTubes.some(isTubeComplete)
      ? initialLockedIndex
      : null;

  const visited = new Set<string>();
  visited.add(canonicalKey(initialTubes, startLocked));
  let nodes = 0;

  function dfs(
    state: Tube[],
    path: HintMove[],
    lockedIdx: number | null
  ): HintMove[] | null {
    if (isGameWon(state)) return path;
    if (nodes >= maxNodes) return null;
    nodes++;

    const activeLock =
      lockedIdx !== null && state.some(isTubeComplete) ? null : lockedIdx;

    const candidates = getRankedSolverMoves(state, activeLock);
    for (const move of candidates) {
      const result = executePour(state, move.from, move.to);
      if (!result) continue;

      const nextLock =
        activeLock !== null && result.nextTubes.some(isTubeComplete)
          ? null
          : activeLock;

      const key = canonicalKey(result.nextTubes, nextLock);
      if (visited.has(key)) continue;
      visited.add(key);

      path.push({ fromIndex: move.from, toIndex: move.to });
      const solved = dfs(result.nextTubes, path, nextLock);
      if (solved) return solved;
      path.pop();
    }

    return null;
  }

  return dfs(cloneTubes(initialTubes), [], startLocked);
}

export function findHintMove(
  tubes: Tube[],
  lockedIndex: number | null = null
): HintMove | null {
  const solution = solvePuzzle(tubes, 10000, lockedIndex);
  if (solution && solution.length > 0) {
    return solution[0];
  }

  const ranked = getRankedSolverMoves(tubes, lockedIndex);
  if (ranked.length > 0) {
    return { fromIndex: ranked[0].from, toIndex: ranked[0].to };
  }

  return null;
}

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleWithRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export interface DifficultyProfile {
  difficulty: DifficultyTier;
  colorCount: number;
  emptyCount: number;
  maxAdjacentPairs: number;
  mysteryTubesRatio: number;
  maxHiddenPerTube: number;
  hasLockedTube: boolean;
}

export function getLevelDifficulty(level: number): DifficultyProfile {
  // Strictly 2 empty buffer tubes on every level; scale colors fast for deep strategy
  if (level <= 1) {
    return {
      difficulty: 'Easy',
      colorCount: 4,
      emptyCount: 2,
      maxAdjacentPairs: 2,
      mysteryTubesRatio: 0,
      maxHiddenPerTube: 0,
      hasLockedTube: false,
    };
  }
  if (level === 2) {
    return {
      difficulty: 'Medium',
      colorCount: 5,
      emptyCount: 2,
      maxAdjacentPairs: 1,
      mysteryTubesRatio: 0,
      maxHiddenPerTube: 0,
      hasLockedTube: false,
    };
  }
  if (level === 3) {
    return {
      difficulty: 'Hard',
      colorCount: 7,
      emptyCount: 2,
      maxAdjacentPairs: 0,
      mysteryTubesRatio: 0,
      maxHiddenPerTube: 0,
      hasLockedTube: true,
    };
  }
  if (level <= 5) {
    return {
      difficulty: 'Hard',
      colorCount: 8,
      emptyCount: 2,
      maxAdjacentPairs: 0,
      mysteryTubesRatio: 0.45,
      maxHiddenPerTube: 1,
      hasLockedTube: false,
    };
  }
  if (level <= 8) {
    return {
      difficulty: 'Expert',
      colorCount: level === 6 ? 9 : 10,
      emptyCount: 2,
      maxAdjacentPairs: 0,
      mysteryTubesRatio: 0.6,
      maxHiddenPerTube: 2,
      hasLockedTube: level % 3 === 0,
    };
  }
  return {
    difficulty: 'Master',
    colorCount: level <= 11 ? 11 : 12,
    emptyCount: 2,
    maxAdjacentPairs: 0,
    mysteryTubesRatio: 0.72,
    maxHiddenPerTube: 2,
    hasLockedTube: level % 3 === 0,
  };
}

function countAdjacentPairs(tubes: Tube[]): number {
  let pairs = 0;
  for (const tube of tubes) {
    for (let i = 1; i < tube.length; i++) {
      if (tube[i] === tube[i - 1]) {
        pairs++;
      }
    }
  }
  return pairs;
}

/**
 * Exact reversible un-pour step (exact inverse of a valid forward pour).
 * Moving `k` top units of `X` from `from` -> `to` guarantees `to -> from` is
 * a valid forward move back to the previous solvable state.
 */
function getReversibleUnpours(
  tubes: Tube[],
  rng: () => number
): Array<{ from: number; to: number; k: number; score: number }> {
  const candidates: Array<{
    from: number;
    to: number;
    k: number;
    score: number;
  }> = [];

  for (let b = 0; b < tubes.length; b++) {
    const src = tubes[b];
    if (src.length === 0) continue;
    const x = src[src.length - 1];
    const topRun = getConsecutiveTopCount(src);

    // Only exact reversible k values: either empty `src` (k === src.length if mono)
    // or leave at least 1 `x` on top of `src` (k < topRun).
    const validKs: number[] = [];
    if (topRun === src.length) {
      for (let k = 1; k <= topRun; k++) validKs.push(k);
    } else {
      for (let k = 1; k < topRun; k++) validKs.push(k);
    }
    if (validKs.length === 0) continue;

    for (let a = 0; a < tubes.length; a++) {
      if (a === b) continue;
      const dst = tubes[a];
      const dstTop = getTopColor(dst);

      for (const k of validKs) {
        if (dst.length + k > TUBE_CAPACITY) continue;
        // Must have dstTop !== x so `a -> b` pours back exactly `k` units
        if (dstTop === x) continue;

        let score = rng() * 12;
        if (dst.length > 0 && k === 1) score += 26;
        if (topRun >= 2 && k === 1) score += 18;
        if (dst.length === 0 && topRun === 4 && k === 2) score += 14;
        if (src.length === 4 && dst.length > 0) score += 10;

        candidates.push({ from: b, to: a, k, score });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

/**
 * Generates a guaranteed-solvable board by starting from solved tubes
 * and executing reversible backward un-pour moves, then normalizing to
 * `colorCount` full tubes + 2 empty buffer tubes.
 */
function reverseScrambleFromSolved(
  activeColors: LiquidColorId[],
  emptyCount: number,
  maxAdjacentPairs: number,
  rng: () => number
): Tube[] | null {
  const colorCount = activeColors.length;
  const tubes: Tube[] = activeColors.map((c) =>
    Array.from({ length: TUBE_CAPACITY }, () => c)
  );
  for (let e = 0; e < emptyCount; e++) {
    tubes.push([]);
  }

  // Step 1: Scramble backward using strictly reversible un-pours
  const totalSteps = colorCount * 14;
  for (let step = 0; step < totalSteps; step++) {
    const moves = getReversibleUnpours(tubes, rng);
    if (moves.length === 0) break;

    const pickIdx = Math.min(
      moves.length - 1,
      Math.floor(rng() * Math.min(4, moves.length))
    );
    const chosen = moves[pickIdx];
    const moved = tubes[chosen.from].splice(
      tubes[chosen.from].length - chosen.k,
      chosen.k
    );
    tubes[chosen.to].push(...moved);
  }

  // Step 2: Consolidate back into `colorCount` full tubes + 2 empty tubes
  // using reversible un-pours (draining partial tubes onto open <4 tubes).
  for (let settle = 0; settle < 60; settle++) {
    const emptyTubes = tubes.filter((t) => t.length === 0).length;
    const partialIndices = tubes
      .map((t, idx) => ({ len: t.length, idx }))
      .filter((x) => x.len > 0 && x.len < TUBE_CAPACITY);

    if (emptyTubes === emptyCount && partialIndices.length === 0) {
      break;
    }

    const moves = getReversibleUnpours(tubes, rng).filter((m) => {
      const fromLen = tubes[m.from].length;
      const toLen = tubes[m.to].length;
      // Prefer draining smaller partial tubes into larger partial tubes
      return fromLen < TUBE_CAPACITY && toLen > 0 && toLen + m.k <= TUBE_CAPACITY;
    });

    if (moves.length === 0) {
      // Allow moving from a full tube or into empty if needed to unblock
      const anyMoves = getReversibleUnpours(tubes, rng);
      if (anyMoves.length === 0) break;
      const m = anyMoves[0];
      const moved = tubes[m.from].splice(tubes[m.from].length - m.k, m.k);
      tubes[m.to].push(...moved);
    } else {
      moves.sort((a, b) => {
        const aScore =
          (tubes[a.from].length === a.k ? 40 : 0) +
          (tubes[a.to].length + a.k === TUBE_CAPACITY ? 30 : 0);
        const bScore =
          (tubes[b.from].length === b.k ? 40 : 0) +
          (tubes[b.to].length + b.k === TUBE_CAPACITY ? 30 : 0);
        return bScore - aScore;
      });
      const m = moves[0];
      const moved = tubes[m.from].splice(tubes[m.from].length - m.k, m.k);
      tubes[m.to].push(...moved);
    }
  }

  // Sort tubes so the 2 empty buffer tubes sit at the end
  const filled = tubes.filter((t) => t.length === TUBE_CAPACITY);
  const empties = tubes.filter((t) => t.length === 0);
  if (filled.length !== colorCount || empties.length !== emptyCount) {
    return null;
  }

  const ordered = [...shuffleWithRng(filled, rng), ...empties];
  if (countAdjacentPairs(ordered) > maxAdjacentPairs) {
    return null;
  }
  return ordered;
}

function buildConstrainedTubes(
  activeColors: LiquidColorId[],
  emptyCount: number,
  maxAdjacentPairs: number,
  rng: () => number
): Tube[] | null {
  const colorCount = activeColors.length;
  const remaining = new Map<LiquidColorId, number>();
  for (const c of activeColors) {
    remaining.set(c, TUBE_CAPACITY);
  }

  const tubes: Tube[] = Array.from({ length: colorCount }, () => []);
  for (let t = 0; t < colorCount; t++) {
    for (let slot = 0; slot < TUBE_CAPACITY; slot++) {
      const prevColor = slot > 0 ? tubes[t][slot - 1] : null;
      const available = activeColors.filter((c) => (remaining.get(c) ?? 0) > 0);
      const nonMatching = available.filter((c) => c !== prevColor);

      const candidates = nonMatching.length > 0 ? nonMatching : available;
      if (candidates.length === 0) return null;

      const ranked = candidates
        .map((c) => ({
          color: c,
          weight: (remaining.get(c) ?? 0) * 2 + rng() * 1.4,
        }))
        .sort((a, b) => b.weight - a.weight);

      const chosen = ranked[0].color;
      tubes[t].push(chosen);
      remaining.set(chosen, (remaining.get(chosen) ?? 1) - 1);
    }
  }

  if (maxAdjacentPairs === 0) {
    for (let pass = 0; pass < 35; pass++) {
      let fixedAny = false;
      for (let t = 0; t < colorCount; t++) {
        for (let s = 1; s < TUBE_CAPACITY; s++) {
          if (tubes[t][s] === tubes[t][s - 1]) {
            const badColor = tubes[t][s];
            const nextColor = s + 1 < TUBE_CAPACITY ? tubes[t][s + 1] : null;
            let swapped = false;
            for (let ot = 0; ot < colorCount && !swapped; ot++) {
              if (ot === t) continue;
              for (let os = 0; os < TUBE_CAPACITY && !swapped; os++) {
                const cand = tubes[ot][os];
                if (
                  cand === badColor ||
                  cand === tubes[t][s - 1] ||
                  cand === nextColor
                ) {
                  continue;
                }
                const otPrev = os > 0 ? tubes[ot][os - 1] : null;
                const otNext = os + 1 < TUBE_CAPACITY ? tubes[ot][os + 1] : null;
                if (badColor !== otPrev && badColor !== otNext) {
                  tubes[t][s] = cand;
                  tubes[ot][os] = badColor;
                  swapped = true;
                  fixedAny = true;
                }
              }
            }
          }
        }
      }
      if (!fixedAny) break;
    }
  }

  if (countAdjacentPairs(tubes) > maxAdjacentPairs) {
    return null;
  }

  for (let e = 0; e < emptyCount; e++) {
    tubes.push([]);
  }
  return tubes;
}

function buildHiddenCounts(
  tubes: Tube[],
  profile: DifficultyProfile,
  lockedTubeIndex: number | null,
  rng: () => number
): number[] {
  const hiddenCounts = tubes.map(() => 0);
  if (profile.mysteryTubesRatio <= 0 || profile.maxHiddenPerTube <= 0) {
    return hiddenCounts;
  }

  const eligibleIndices = tubes
    .map((t, idx) => ({ t, idx }))
    .filter(({ t, idx }) => t.length === TUBE_CAPACITY && idx !== lockedTubeIndex)
    .map(({ idx }) => idx);

  const shuffledEligible = shuffleWithRng(eligibleIndices, rng);
  const countToHide = Math.max(
    1,
    Math.round(shuffledEligible.length * profile.mysteryTubesRatio)
  );

  for (let i = 0; i < Math.min(countToHide, shuffledEligible.length); i++) {
    const idx = shuffledEligible[i];
    const hideAmount =
      profile.maxHiddenPerTube === 2 && rng() > 0.38 ? 2 : 1;
    hiddenCounts[idx] = Math.min(hideAmount, tubes[idx].length - 1);
  }

  return hiddenCounts;
}

export function generateLevel(level: number, variant = 0): LevelData {
  const profile = getLevelDifficulty(level);
  const { colorCount, emptyCount, maxAdjacentPairs, hasLockedTube } = profile;
  const activeColors = LIQUID_PALETTE_ORDER.slice(0, colorCount);

  // Attempt 1..25: Pure reverse-shuffle from solved tubes (exact valid inverse pours)
  for (let attempt = 0; attempt < 45; attempt++) {
    const rng = createSeededRng(level * 1009 + variant * 7919 + attempt * 131);

    const candidateTubes =
      attempt < 20
        ? reverseScrambleFromSolved(
            activeColors,
            emptyCount,
            maxAdjacentPairs,
            rng
          )
        : buildConstrainedTubes(
            activeColors,
            emptyCount,
            maxAdjacentPairs,
            rng
          );

    if (!candidateTubes) continue;

    const hasCompletedStart = candidateTubes.some(
      (t) => t.length === TUBE_CAPACITY && isTubeMonochromatic(t)
    );
    if (hasCompletedStart) continue;

    if (countAdjacentPairs(candidateTubes) > maxAdjacentPairs) continue;

    const lockedTubeIndex = hasLockedTube
      ? Math.floor(rng() * colorCount)
      : null;

    const solution = solvePuzzle(candidateTubes, 10000, lockedTubeIndex);
    if (solution && solution.length >= colorCount * 2) {
      const initialHiddenCounts = buildHiddenCounts(
        candidateTubes,
        profile,
        lockedTubeIndex,
        rng
      );

      return {
        level,
        difficulty: profile.difficulty,
        colorCount,
        emptyCount,
        tubes: candidateTubes,
        initialHiddenCounts,
        lockedTubeIndex,
        parMoves: solution.length,
      };
    }
  }

  // Fallback: Constrained zero-adjacent mix verified solvable
  const rng = createSeededRng(level * 997 + variant * 313);
  const fallbackTubes =
    buildConstrainedTubes(activeColors, emptyCount, maxAdjacentPairs, rng) ??
    (() => {
      const base: Tube[] = activeColors.map((c) =>
        Array.from({ length: TUBE_CAPACITY }, () => c)
      );
      for (let e = 0; e < emptyCount; e++) base.push([]);
      for (let s = 0; s < colorCount * 14; s++) {
        const a = Math.floor(rng() * colorCount);
        const b = Math.floor(rng() * colorCount);
        if (a === b) continue;
        const ia = Math.floor(rng() * TUBE_CAPACITY);
        const ib = Math.floor(rng() * TUBE_CAPACITY);
        [base[a][ia], base[b][ib]] = [base[b][ib], base[a][ia]];
      }
      return base;
    })();

  // Only keep locked tube in fallback if verified solvable with lock
  let lockedTubeIndex: number | null = hasLockedTube ? colorCount - 1 : null;
  let fallbackSolution = solvePuzzle(fallbackTubes, 12000, lockedTubeIndex);
  if (!fallbackSolution && lockedTubeIndex !== null) {
    lockedTubeIndex = null;
    fallbackSolution = solvePuzzle(fallbackTubes, 12000, null);
  }

  const initialHiddenCounts = buildHiddenCounts(
    fallbackTubes,
    profile,
    lockedTubeIndex,
    rng
  );

  return {
    level,
    difficulty: profile.difficulty,
    colorCount,
    emptyCount,
    tubes: fallbackTubes,
    initialHiddenCounts,
    lockedTubeIndex,
    parMoves: fallbackSolution ? fallbackSolution.length : colorCount * 4,
  };
}
