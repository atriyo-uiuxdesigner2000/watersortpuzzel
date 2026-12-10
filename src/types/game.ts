export type LiquidColorId =
  | 'coral'
  | 'ocean'
  | 'amber'
  | 'emerald'
  | 'plum'
  | 'teal'
  | 'terracotta'
  | 'pink'
  | 'lime'
  | 'cyan'
  | 'wine'
  | 'slate';

export type DifficultyTier = 'Easy' | 'Medium' | 'Hard' | 'Expert' | 'Master';

export interface LiquidConfig {
  id: LiquidColorId;
  name: string;
  fill: string;
  highlight: string;
  deep: string;
  symbol: string;
  symbolColor: string;
}

/** Array of liquid units ordered from bottom (index 0) to top (last index). */
export type Tube = LiquidColorId[];

export interface MoveRecord {
  tubes: Tube[];
  hiddenCounts: number[];
  corkUnlocked: boolean;
  moves: number;
}

export interface HintMove {
  fromIndex: number;
  toIndex: number;
}

export interface LevelData {
  level: number;
  difficulty: DifficultyTier;
  colorCount: number;
  emptyCount: number;
  tubes: Tube[];
  initialHiddenCounts: number[];
  lockedTubeIndex: number | null;
  parMoves: number;
}
