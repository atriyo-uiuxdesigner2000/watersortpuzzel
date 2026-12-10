import { ArrowRight, RotateCcw, Trophy } from 'lucide-react';

interface VictoryModalProps {
  level: number;
  moves: number;
  bestMoves: number | null;
  parMoves: number;
  onReplay: () => void;
  onNextLevel: () => void;
}

export function VictoryModal({
  level,
  moves,
  bestMoves,
  parMoves,
  onReplay,
  onNextLevel,
}: VictoryModalProps) {
  const isOptimal = moves <= parMoves;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="victory-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/80 bg-white shadow-2xl">
        {/* Vibrant rainbow accent ribbon */}
        <div
          aria-hidden="true"
          className="h-1.5 w-full bg-gradient-to-r from-rose-500 via-amber-400 via-emerald-400 to-sky-500"
        />

        <div className="flex flex-col items-center p-6 text-center">
          <div className="mb-3 flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-md">
            <Trophy className="h-6 w-6" />
          </div>

          <h2
            id="victory-title"
            className="text-2xl font-bold tracking-tight text-slate-900"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Level Complete!
          </h2>

          <p className="mt-1.5 text-sm text-slate-600">
            {isOptimal
              ? `Level ${level} solved within par moves.`
              : `Level ${level} sorted cleanly by color.`}
          </p>

          <div className="mt-5 grid w-full grid-cols-3 divide-x divide-slate-200 rounded-xl border border-slate-200 bg-gradient-to-r from-sky-50/70 via-violet-50/70 to-rose-50/70 py-3">
            <div className="flex flex-col items-center">
              <span className="text-xs font-medium text-sky-700">Moves</span>
              <span className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                {moves}
              </span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-xs font-medium text-violet-700">Par</span>
              <span className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                {parMoves}
              </span>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-xs font-medium text-rose-700">Best</span>
              <span className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                {bestMoves ?? moves}
              </span>
            </div>
          </div>

          <div className="mt-6 flex w-full items-center gap-3">
            <button
              type="button"
              onClick={onReplay}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Replay
            </button>
            <button
              type="button"
              onClick={onNextLevel}
              autoFocus
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-purple-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus:ring-offset-2 whitespace-nowrap cursor-pointer"
            >
              Next Level
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
