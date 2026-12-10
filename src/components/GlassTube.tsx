import { Check, Lock, Sparkles } from 'lucide-react';
import { LIQUID_COLORS, TUBE_CAPACITY } from '../constants/colors';
import type { LiquidColorId, Tube } from '../types/game';
import { isTubeComplete } from '../utils/puzzle';

export interface PourFlightTransform {
  tx: number;
  ty: number;
  rotateDeg: number;
  phase: 'flying' | 'pouring' | 'returning';
}

interface GlassTubeProps {
  index: number;
  tube: Tube;
  hiddenCount?: number;
  isLocked?: boolean;
  isSelected: boolean;
  isShaking: boolean;
  isValidTarget: boolean;
  hintRole: 'source' | 'target' | null;
  showSymbols: boolean;
  compact: boolean;
  extraCompact?: boolean;
  dense?: boolean;
  recentlyPouredCount: number;
  pourFlight?: PourFlightTransform | null;
  drainingCount?: number;
  filling?: {
    color: LiquidColorId;
    count: number;
    active: boolean;
  } | null;
  drainingActive?: boolean;
  isPourLocked?: boolean;
  anchorRef?: (el: HTMLDivElement | null) => void;
  onClick: (index: number) => void;
}

export function GlassTube({
  index,
  tube,
  hiddenCount = 0,
  isLocked = false,
  isSelected,
  isShaking,
  isValidTarget,
  hintRole,
  showSymbols,
  compact,
  extraCompact = false,
  dense = false,
  recentlyPouredCount,
  pourFlight = null,
  drainingCount = 0,
  drainingActive = false,
  filling = null,
  isPourLocked = false,
  anchorRef,
  onClick,
}: GlassTubeProps) {
  const completed = isTubeComplete(tube);

  const colorListDescription =
    tube.length === 0
      ? 'Empty'
      : tube
          .map((c, idx) =>
            idx < hiddenCount ? 'Mystery' : LIQUID_COLORS[c].name
          )
          .join(', ');

  const sizeClasses = dense
    ? 'w-9 sm:w-12 lg:w-14 h-32 sm:h-44 lg:h-48'
    : extraCompact
      ? 'w-11 sm:w-12 lg:w-14 h-36 sm:h-44 lg:h-48'
      : compact
        ? 'w-11 sm:w-12 lg:w-14 h-36 sm:h-44 lg:h-48'
        : 'w-11 sm:w-12 lg:w-14 h-36 sm:h-44 lg:h-48';

  const isFlying = pourFlight !== null;
  const isTilted =
    pourFlight !== null &&
    (pourFlight.phase === 'flying' || pourFlight.phase === 'pouring');
  const flightStyle = isFlying
    ? {
        transform: isTilted
          ? `translate3d(${pourFlight.tx}px, ${pourFlight.ty}px, 0) rotate(${pourFlight.rotateDeg}deg)`
          : 'translate3d(0px, 0px, 0) rotate(0deg)',
        transformOrigin: 'center center',
      }
    : undefined;

  const staticLayerCount =
    drainingCount > 0 ? Math.max(0, tube.length - drainingCount) : tube.length;
  const staticLayers = tube.slice(0, staticLayerCount);
  const drainingColor =
    drainingCount > 0 && tube.length > 0 ? tube[tube.length - 1] : null;
  const topCfg = tube.length > 0 ? LIQUID_COLORS[tube[tube.length - 1]] : null;

  return (
    <div
      className={[
        'relative flex flex-col items-center',
        isFlying ? 'z-40' : 'z-0',
      ].join(' ')}
    >
      {/* Above-tube indicator (Cork lock badge, Completion badge, or Hint cue) */}
      <div className="h-6 flex items-center justify-center mb-1">
        {isLocked && (
          <span
            className="inline-flex items-center gap-0.5 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-amber-800 shadow-2xs"
            aria-label="Tube locked"
            title="Sort 1 full tube to unlock"
          >
            <Lock className="w-2.5 h-2.5 stroke-[2.5]" />
          </span>
        )}
        {!isLocked && hintRole === 'source' && (
          <span className="text-[11px] font-semibold tracking-tight text-amber-700 animate-bounce whitespace-nowrap">
            Pick
          </span>
        )}
        {!isLocked && hintRole === 'target' && (
          <span className="text-[11px] font-semibold tracking-tight text-emerald-700 animate-bounce whitespace-nowrap">
            Pour
          </span>
        )}
        {!isLocked && !hintRole && completed && (
          <span
            className="inline-flex items-center gap-0.5 rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-emerald-700 shadow-2xs"
            aria-label="Tube sorted"
            title="Sorted"
          >
            <Sparkles className="w-2.5 h-2.5" />
            <Check className="w-3 h-3 stroke-[2.75]" />
          </span>
        )}
      </div>

      {/* Stationary anchor wrapper for accurate flight geometry */}
      <div ref={anchorRef} className="relative">
        {/* Interactive Glass Tube Button */}
        <button
          type="button"
          onClick={() => onClick(index)}
          style={flightStyle}
          aria-label={`Tube ${index + 1}: ${colorListDescription}${isLocked ? ' (Locked)' : ''}${isSelected ? ' (Selected)' : ''}`}
          aria-pressed={isSelected}
          className={[
            'group relative flex flex-col items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-4 rounded-b-3xl',
            dense ? 'min-w-[40px] sm:min-w-0' : 'min-w-[44px] sm:min-w-0',
            isFlying
              ? 'transition-all duration-300 ease-out cursor-default'
              : isPourLocked
                ? 'transition-transform duration-150 ease-out cursor-default'
                : 'transition-transform duration-150 ease-out cursor-pointer',
            !isFlying && isSelected
              ? '-translate-y-4'
              : !isFlying && !isPourLocked && !isLocked
                ? '[@media(hover:hover)]:hover:-translate-y-1'
                : '',
            isShaking ? 'animate-tube-shake' : '',
          ].join(' ')}
        >
          {/* Wooden Cork Stopper when Locked */}
          {isLocked && (
            <div
              aria-hidden="true"
              className="relative z-20 -mb-1.5 h-3 w-6 sm:w-8 rounded-t-md rounded-b-xs border border-amber-800/50 bg-gradient-to-b from-amber-200 via-amber-400 to-amber-700 shadow-xs"
            />
          )}

          {/* Flared Glass Rim */}
          <div
            aria-hidden="true"
            style={
              isSelected && topCfg
                ? { borderColor: topCfg.fill }
                : completed && topCfg && !hintRole && !isLocked
                  ? { borderColor: topCfg.fill }
                  : undefined
            }
            className={[
              'relative z-10 h-2.5 rounded-full border-2 bg-white/95 transition-colors duration-150 shadow-xs',
              dense ? 'w-[calc(100%+6px)]' : 'w-[calc(100%+10px)]',
              isLocked
                ? 'border-amber-400 bg-amber-50/90'
                : isSelected
                  ? 'border-sky-500'
                  : isValidTarget
                    ? 'border-sky-400'
                    : hintRole
                      ? 'border-amber-500'
                      : 'border-slate-300 [@media(hover:hover)]:group-hover:border-slate-400',
            ].join(' ')}
          />

          {/* Glass Tube Body */}
          <div
            style={
              isSelected && topCfg
                ? {
                    borderColor: topCfg.fill,
                    boxShadow: `0 14px 28px -8px ${topCfg.fill}66, 0 0 0 3px ${topCfg.highlight}55`,
                  }
                : completed && topCfg && !hintRole && !isLocked
                  ? {
                      borderColor: topCfg.fill,
                      boxShadow: `0 8px 18px -6px ${topCfg.fill}45, 0 0 0 2px ${topCfg.highlight}40`,
                    }
                  : undefined
            }
            className={[
              sizeClasses,
              'tube-body-responsive relative -mt-0.5 flex flex-col-reverse overflow-hidden border-2 border-t-0 rounded-b-3xl transition-all duration-150',
              isLocked
                ? 'border-amber-400/90 bg-amber-50/40 shadow-sm opacity-95'
                : isSelected
                  ? 'border-sky-500 bg-white/70 shadow-lg'
                  : isValidTarget
                    ? 'border-sky-400 bg-white/70 ring-2 ring-sky-400/30 shadow-sm'
                    : hintRole === 'source'
                      ? 'border-amber-500 bg-white/70 ring-4 ring-amber-400/25 shadow-md'
                      : hintRole === 'target'
                        ? 'border-emerald-500 bg-white/70 ring-4 ring-emerald-400/25 shadow-md'
                        : 'border-slate-300 bg-white/70 shadow-sm [@media(hover:hover)]:group-hover:border-slate-400',
            ].join(' ')}
          >
            {/* Static Liquid Layers (bottom index 0 upward) */}
            {staticLayers.map((colorId, layerIdx) => {
              const isHidden = layerIdx < hiddenCount;
              const cfg = LIQUID_COLORS[colorId];
              const isTopLayer =
                layerIdx === staticLayers.length - 1 &&
                drainingCount === 0 &&
                !filling;
              const isFreshlyPoured =
                recentlyPouredCount > 0 &&
                layerIdx >= tube.length - recentlyPouredCount;
              const belowHidden = layerIdx > 0 && layerIdx - 1 < hiddenCount;
              const sameBelow =
                !isHidden &&
                !belowHidden &&
                layerIdx > 0 &&
                tube[layerIdx - 1] === colorId;

              return (
                <div
                  key={`${layerIdx}-${isHidden ? 'mystery' : colorId}`}
                  style={{
                    background: isHidden
                      ? 'linear-gradient(155deg, #475569 0%, #334155 48%, #1e293b 100%)'
                      : `linear-gradient(155deg, ${cfg.highlight} 0%, ${cfg.fill} 26%, ${cfg.deep} 100%)`,
                    height: `${100 / TUBE_CAPACITY}%`,
                  }}
                  className={[
                    'relative w-full shrink-0 flex items-center justify-center transition-all duration-200',
                    isHidden
                      ? 'border-b border-slate-500/30'
                      : belowHidden
                        ? 'border-b border-slate-400/35'
                        : sameBelow
                          ? 'border-t border-white/25'
                          : '',
                    isFreshlyPoured ? 'animate-liquid-drop' : '',
                  ].join(' ')}
                >
                  {/* Top Liquid Meniscus Highlight */}
                  {isTopLayer && !isHidden && (
                    <div
                      aria-hidden="true"
                      style={{ backgroundColor: cfg.highlight }}
                      className="absolute inset-x-0 top-0 h-1.5 opacity-80"
                    />
                  )}

                  {/* Subtle Bottom Shadow on Deepest Layer */}
                  {layerIdx === 0 && (
                    <div
                      aria-hidden="true"
                      style={{
                        backgroundColor: isHidden ? '#0f172a' : cfg.deep,
                      }}
                      className="absolute inset-x-0 bottom-0 h-1.5 opacity-45"
                    />
                  )}

                  {/* Mystery "?" label or Colorblind Symbol */}
                  {isHidden ? (
                    <span
                      aria-hidden="true"
                      className="relative z-10 text-xs sm:text-sm font-bold leading-none text-slate-100/90 drop-shadow-xs"
                    >
                      ?
                    </span>
                  ) : (
                    showSymbols && (
                      <span
                        aria-hidden="true"
                        style={{ color: cfg.symbolColor }}
                        className="relative z-10 text-xs sm:text-sm font-bold leading-none opacity-95 drop-shadow-xs"
                      >
                        {cfg.symbol}
                      </span>
                    )
                  )}
                </div>
              );
            })}

            {/* Draining Top Liquid Block (shrinks smoothly over ~350ms) */}
            {drainingCount > 0 && drainingColor && (
              <div
                style={{
                  background: `linear-gradient(155deg, ${LIQUID_COLORS[drainingColor].highlight} 0%, ${LIQUID_COLORS[drainingColor].fill} 26%, ${LIQUID_COLORS[drainingColor].deep} 100%)`,
                  height: drainingActive
                    ? '0%'
                    : `${(drainingCount / TUBE_CAPACITY) * 100}%`,
                  transition: 'height 350ms ease-in-out',
                }}
                className="relative w-full shrink-0 overflow-hidden flex items-center justify-center"
              >
                <div
                  aria-hidden="true"
                  style={{
                    backgroundColor: LIQUID_COLORS[drainingColor].highlight,
                  }}
                  className="absolute inset-x-0 top-0 h-1.5 opacity-80"
                />
                {showSymbols && (
                  <span
                    aria-hidden="true"
                    style={{
                      color: LIQUID_COLORS[drainingColor].symbolColor,
                    }}
                    className="relative z-10 text-xs sm:text-sm font-bold leading-none opacity-95 drop-shadow-xs"
                  >
                    {LIQUID_COLORS[drainingColor].symbol}
                  </span>
                )}
              </div>
            )}

            {/* Incoming Filling Liquid Block on Target Tube (rises smoothly over ~350ms) */}
            {filling && (
              <div
                style={{
                  background: `linear-gradient(155deg, ${LIQUID_COLORS[filling.color].highlight} 0%, ${LIQUID_COLORS[filling.color].fill} 26%, ${LIQUID_COLORS[filling.color].deep} 100%)`,
                  height: filling.active
                    ? `${(filling.count / TUBE_CAPACITY) * 100}%`
                    : '0%',
                  transition: 'height 350ms ease-in-out',
                }}
                className={[
                  'relative w-full shrink-0 overflow-hidden flex items-center justify-center',
                  tube.length > 0 ? 'border-t border-white/25' : '',
                ].join(' ')}
              >
                <div
                  aria-hidden="true"
                  style={{
                    backgroundColor: LIQUID_COLORS[filling.color].highlight,
                  }}
                  className="absolute inset-x-0 top-0 h-1.5 opacity-80"
                />
                {tube.length === 0 && (
                  <div
                    aria-hidden="true"
                    style={{
                      backgroundColor: LIQUID_COLORS[filling.color].deep,
                    }}
                    className="absolute inset-x-0 bottom-0 h-1.5 opacity-40"
                  />
                )}
                {showSymbols && filling.active && (
                  <span
                    aria-hidden="true"
                    style={{
                      color: LIQUID_COLORS[filling.color].symbolColor,
                    }}
                    className="relative z-10 text-xs sm:text-sm font-bold leading-none opacity-90 drop-shadow-xs"
                  >
                    {LIQUID_COLORS[filling.color].symbol}
                  </span>
                )}
              </div>
            )}

            {/* Glass Specular Reflection Highlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-2 left-1.5 w-1.5 rounded-full bg-white/45"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-3 right-1.5 w-0.5 rounded-full bg-white/30"
            />
          </div>
        </button>
      </div>

      {/* Subtle Tube Index Label for Quick Orientation / Keyboard Play */}
      <span
        aria-hidden="true"
        className="mt-1.5 text-[11px] font-medium text-slate-400 tabular-nums"
      >
        {index === 9 ? '0' : index + 1}
      </span>
    </div>
  );
}
