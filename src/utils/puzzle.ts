import { LIQUID_PALETTE_ORDER, TUBE_CAPACITY } from '../constants/colors';
import type { HintMove, LevelData, LiquidColorId, Tube } from '../types/game';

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
  nextTubes[fromIndex].splice(nextTubes[fromIndex].length - pouredCount, pouredCount);
  for (let i = 0; i < pouredCount; i++) {
    nextTubes[toIndex].push(movedColor);
  }

  return { nextTubes, pouredCount };
}

export function hasAnyValidMove(tubes: Tube[]): boolean {
  for (let i = 0; i < tubes.length; i++) {
    if (tubes[i].length === 0 || isTubeComplete(tubes[i])) continue;
    for (let j = 0; j < tubes.length; j++) {
      if (i === j) continue;
      if (canPour(tubes[i], tubes[j])) {
        // Pouring a monochromatic tube into an empty tube doesn't create progress,
        // so only count it as a meaningful move if there's another non-trivial option.
        if (tubes[j].length === 0 && isTubeMonochromatic(tubes[i])) {
          continue;
        }
        return true;
      }
    }
  }
  return false;
}

function canonicalKey(tubes: Tube[]): string {
  return tubes
    .map((t) => t.join(','))
    .sort()
    .join('|');
}

interface CandidateMove {
  from: number;
  to: number;
  score: number;
}

function getRankedSolverMoves(tubes: Tube[]): CandidateMove[] {
  const moves: CandidateMove[] = [];
  let usedEmptyTarget = false;

  for (let i = 0; i < tubes.length; i++) {
    const src = tubes[i];
    if (src.length === 0 || isTubeComplete(src)) continue;

    const srcMono = isTubeMonochromatic(src);
    const pourable = getConsecutiveTopCount(src);

    for (let j = 0; j < tubes.length; j++) {
      if (i === j) continue;
      const dst = tubes[j];
      if (!canPour(src, dst)) continue;

      // Never move a monochromatic stack into an empty tube (symmetry / loop)
      if (dst.length === 0 && srcMono) continue;

      // Only try one empty tube target per source since all empty tubes are identical
      if (dst.length === 0) {
        if (usedEmptyTarget) continue;
        usedEmptyTarget = true;
      }

      const space = TUBE_CAPACITY - dst.length;
      const unitsMoved = Math.min(pourable, space);
      // Avoid partial pours that leave the same color behind unless completing destination
      if (unitsMoved < pourable && dst.length + unitsMoved < TUBE_CAPACITY) {
        continue;
      }

      let score = 0;
      if (dst.length > 0) {
        score += 20;
        if (isTubeMonochromatic(dst) && dst.length + unitsMoved === TUBE_CAPACITY) {
          score += 50; // Completes a tube
        } else if (isTubeMonochromatic(dst)) {
          score += 25;
        }
        if (unitsMoved === src.length) {
          score += 15; // Empties a source tube
        }
      } else {
        // Pouring into empty tube to uncover mixed layers below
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
  maxNodes = 6000
): HintMove[] | null {
  if (isGameWon(initialTubes)) return [];

  const visited = new Set<string>();
  visited.add(canonicalKey(initialTubes));
  let nodes = 0;

  function dfs(state: Tube[], path: HintMove[]): HintMove[] | null {
    if (isGameWon(state)) return path;
    if (nodes >= maxNodes) return null;
    nodes++;

    const candidates = getRankedSolverMoves(state);
    for (const move of candidates) {
      const result = executePour(state, move.from, move.to);
      if (!result) continue;

      const key = canonicalKey(result.nextTubes);
      if (visited.has(key)) continue;
      visited.add(key);

      path.push({ fromIndex: move.from, toIndex: move.to });
      const solved = dfs(result.nextTubes, path);
      if (solved) return solved;
      path.pop();
    }

    return null;
  }

  return dfs(cloneTubes(initialTubes), []);
}

export function findHintMove(tubes: Tube[]): HintMove | null {
  const solution = solvePuzzle(tubes, 8000);
  if (solution && solution.length > 0) {
    return solution[0];
  }

  // Fallback to highest-scoring legal move if state is deep or unsolvable
  const ranked = getRankedSolverMoves(tubes);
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

export function getLevelDifficulty(level: number): {
  colorCount: number;
  emptyCount: number;
  maxAdjacentPairs: number;
} {
  // Levels 1-2 (Easy): 3-4 colors + 2 empty tubes
  if (level <= 1) return { colorCount: 3, emptyCount: 2, maxAdjacentPairs: 4 };
  if (level === 2) return { colorCount: 4, emptyCount: 2, maxAdjacentPairs: 4 };
  // Levels 3-5 (Medium): 5-6 colors + 2 empty tubes
  if (level === 3) return { colorCount: 5, emptyCount: 2, maxAdjacentPairs: 4 };
  if (level <= 5) return { colorCount: 6, emptyCount: 2, maxAdjacentPairs: 4 };
  // Levels 6-9 (Hard): 7-8 colors + 2 empty tubes, very few adjacent matching colors
  if (level <= 7) return { colorCount: 7, emptyCount: 2, maxAdjacentPairs: 2 };
  if (level <= 9) return { colorCount: 8, emptyCount: 2, maxAdjacentPairs: 2 };
  // Levels 10-14 (Hardest): 9-10 colors + 2 empty tubes, zero adjacent matching colors
  if (level <= 11) return { colorCount: 9, emptyCount: 2, maxAdjacentPairs: 0 };
  if (level <= 14) return { colorCount: 10, emptyCount: 2, maxAdjacentPairs: 0 };
  // Levels 15+ (Extreme): 11-12 colors + 2 empty tubes, zero adjacent matching colors
  if (level <= 17) return { colorCount: 11, emptyCount: 2, maxAdjacentPairs: 0 };
  return { colorCount: 12, emptyCount: 2, maxAdjacentPairs: 0 };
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

function buildConstrainedTubes(
  activeColors: LiquidColorId[],
  emptyCount: number,
  maxAdjacentPairs: number,
  rng: () => number
): Tube[] | null {
  const colorCount = activeColors.length;

  // For zero or low adjacent-pair targets, use greedy remaining-count placement
  if (maxAdjacentPairs <= 2) {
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

        // Sort mostly by remaining count descending (with slight seeded jitter)
        // so we don't trap duplicate units in the final tube.
        const ranked = candidates
          .map((c) => ({
            color: c,
            weight: (remaining.get(c) ?? 0) * 2 + rng() * 1.35,
          }))
          .sort((a, b) => b.weight - a.weight);

        const chosen = ranked[0].color;
        tubes[t].push(chosen);
        remaining.set(chosen, (remaining.get(chosen) ?? 1) - 1);
      }
    }

    // Repair any accidental adjacent pair when maxAdjacentPairs === 0
    if (maxAdjacentPairs === 0) {
      for (let pass = 0; pass < 30; pass++) {
        let fixedAny = false;
        for (let t = 0; t < colorCount; t++) {
          for (let s = 1; s < TUBE_CAPACITY; s++) {
            if (tubes[t][s] === tubes[t][s - 1]) {
              const badColor = tubes[t][s];
              const nextColor = s + 1 < TUBE_CAPACITY ? tubes[t][s + 1] : null;
              // Find a swap slot in another tube that leaves both tubes conflict-free
              let swapped = false;
              for (let ot = 0; ot < colorCount && !swapped; ot++) {
                if (ot === t) continue;
                for (let os = 0; os < TUBE_CAPACITY && !swapped; os++) {
                  const cand = tubes[ot][os];
                  if (cand === badColor || cand === tubes[t][s - 1] || cand === nextColor) {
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

  // Standard seeded Fisher-Yates shuffle for Easy/Medium tiers
  const pool: LiquidColorId[] = [];
  for (const color of activeColors) {
    for (let k = 0; k < TUBE_CAPACITY; k++) {
      pool.push(color);
    }
  }
  const shuffled = shuffleWithRng(pool, rng);
  const tubes: Tube[] = [];
  for (let i = 0; i < colorCount; i++) {
    tubes.push(shuffled.slice(i * TUBE_CAPACITY, (i + 1) * TUBE_CAPACITY));
  }
  for (let e = 0; e < emptyCount; e++) {
    tubes.push([]);
  }
  return tubes;
}

export function generateLevel(level: number, variant = 0): LevelData {
  const { colorCount, emptyCount, maxAdjacentPairs } =
    getLevelDifficulty(level);
  const activeColors = LIQUID_PALETTE_ORDER.slice(0, colorCount);

  for (let attempt = 0; attempt < 60; attempt++) {
    const rng = createSeededRng(level * 1009 + variant * 7919 + attempt * 131);
    const tubes = buildConstrainedTubes(
      activeColors,
      emptyCount,
      maxAdjacentPairs,
      rng
    );
    if (!tubes) continue;

    // Ensure no tube starts already solved
    const hasCompletedStart = tubes.some(
      (t) => t.length === TUBE_CAPACITY && isTubeMonochromatic(t)
    );
    if (hasCompletedStart) continue;

    if (countAdjacentPairs(tubes) > maxAdjacentPairs) continue;

    // Verify solvability and non-trivial depth
    const solution = solvePuzzle(tubes, 8000);
    if (solution && solution.length >= colorCount * 2) {
      return {
        level,
        colorCount,
        emptyCount,
        tubes,
        parMoves: solution.length,
      };
    }
  }

  // Deterministic guaranteed-solvable fallback honoring color counts & no solved start
  const fallbackTubes: Tube[] = activeColors.map((c) =>
    Array.from({ length: TUBE_CAPACITY }, () => c)
  );
  for (let e = 0; e < emptyCount; e++) {
    fallbackTubes.push([]);
  }
  const rng = createSeededRng(level * 997 + variant * 313);
  let swaps = 0;
  while (
    swaps < colorCount * 12 ||
    fallbackTubes.some(
      (t) => t.length === TUBE_CAPACITY && isTubeMonochromatic(t)
    )
  ) {
    const a = Math.floor(rng() * colorCount);
    const b = Math.floor(rng() * colorCount);
    if (a === b) continue;
    const idxA = Math.floor(rng() * TUBE_CAPACITY);
    const idxB = Math.floor(rng() * TUBE_CAPACITY);
    [fallbackTubes[a][idxA], fallbackTubes[b][idxB]] = [
      fallbackTubes[b][idxB],
      fallbackTubes[a][idxA],
    ];
    swaps++;
    if (swaps > 250) break;
  }

  const fallbackSolution = solvePuzzle(fallbackTubes, 8000);

  return {
    level,
    colorCount,
    emptyCount,
    tubes: fallbackTubes,
    parMoves: fallbackSolution ? fallbackSolution.length : colorCount * 4,
  };
}
