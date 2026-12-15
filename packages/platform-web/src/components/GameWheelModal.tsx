import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Dices, RefreshCw, Sparkles, X } from "lucide-react";
import { pt } from "../i18n.js";
import type {
  PlatformGameDefinition,
  PlatformGameWheelState,
  PlatformLocale,
} from "../types.js";

const SLICE_COLORS = [
  "#6366f1", // indigo
  "#10b981", // emerald
  "#f59e0b", // amber
  "#ec4899", // pink
  "#06b6d4", // cyan
  "#8b5cf6", // violet
  "#f97316", // orange
  "#84cc16", // lime
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  // 0 deg = 12 o'clock (top), clockwise positive
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

function describeSector(cx: number, cy: number, r: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export interface GameWheelModalProps {
  wheel: PlatformGameWheelState;
  games: PlatformGameDefinition[];
  playerCount: number;
  isHost: boolean;
  locale: PlatformLocale;
  onUpdatePool: (candidateGameTypes: string[]) => void;
  onSpin: (candidateGameTypes: string[]) => void;
  onConfirmWinner: (game: PlatformGameDefinition) => void;
  onClose: () => void;
}

export function GameWheelModal({
  wheel,
  games,
  playerCount,
  isHost,
  locale,
  onUpdatePool,
  onSpin,
  onConfirmWinner,
  onClose,
}: GameWheelModalProps) {
  const candidateGames = useMemo(
    () =>
      wheel.candidateGameTypes
        .map((gt) => games.find((g) => g.gameType === gt))
        .filter((g): g is PlatformGameDefinition => Boolean(g)),
    [wheel.candidateGameTypes, games],
  );

  const [displayAngle, setDisplayAngle] = useState(0);
  const [transitionMs, setTransitionMs] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [spinComplete, setSpinComplete] = useState(false);
  const lastSpinIdRef = useRef<string | null>(null);

  // Drive synchronized spin animation whenever a new SpinId arrives from the server
  useEffect(() => {
    if (!wheel.spinId || !wheel.spinStartedAtUtc) {
      lastSpinIdRef.current = null;
      setIsSpinning(false);
      setSpinComplete(false);
      setTransitionMs(0);
      setDisplayAngle(0);
      return;
    }

    if (wheel.spinId === lastSpinIdRef.current) return;
    lastSpinIdRef.current = wheel.spinId;

    const elapsed = Math.max(0, Date.now() - Date.parse(wheel.spinStartedAtUtc));
    const remaining = Math.max(150, wheel.spinDurationMs - elapsed);

    if (remaining <= 200) {
      setTransitionMs(0);
      setDisplayAngle(wheel.targetRotationDeg);
      setIsSpinning(false);
      setSpinComplete(true);
      return;
    }

    setSpinComplete(false);
    setIsSpinning(true);
    setTransitionMs(0);
    setDisplayAngle(0);

    const raf1 = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setTransitionMs(remaining);
        setDisplayAngle(wheel.targetRotationDeg);
      });
    });

    const doneTimer = setTimeout(() => {
      setIsSpinning(false);
      setSpinComplete(true);
    }, remaining + 50);

    return () => {
      cancelAnimationFrame(raf1);
      clearTimeout(doneTimer);
    };
  }, [wheel.spinId, wheel.spinStartedAtUtc, wheel.spinDurationMs, wheel.targetRotationDeg]);

  const winnerDef = useMemo(
    () =>
      wheel.winnerGameType
        ? games.find((g) => g.gameType === wheel.winnerGameType) ?? null
        : null,
    [games, wheel.winnerGameType],
  );

  const toggleCandidate = (gameType: string) => {
    if (!isHost || isSpinning) return;
    const exists = wheel.candidateGameTypes.includes(gameType);
    const next = exists
      ? wheel.candidateGameTypes.filter((id) => id !== gameType)
      : [...wheel.candidateGameTypes, gameType];
    onUpdatePool(next);
  };

  const selectAll = () => {
    if (!isHost || isSpinning) return;
    onUpdatePool(games.map((g) => g.gameType));
  };

  const selectMatchingPlayers = () => {
    if (!isHost || isSpinning) return;
    const matching = games
      .filter((g) => playerCount >= g.minPlayers && playerCount <= g.maxPlayers)
      .map((g) => g.gameType);
    onUpdatePool(matching.length > 0 ? matching : games.map((g) => g.gameType));
  };

  const canSpin = isHost && !isSpinning && candidateGames.length >= 2;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-slate-800 bg-slate-900 p-5 text-white shadow-2xl sm:p-7">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-300">
              <Dices className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-lg font-extrabold sm:text-xl">
                {pt(locale, "wheelModalTitle")}
              </h3>
              {!isHost && (
                <p className="text-xs text-slate-400">
                  {pt(locale, "wheelHostControlling")}
                </p>
              )}
            </div>
          </div>
          {isHost && (
            <button
              type="button"
              disabled={isSpinning}
              onClick={onClose}
              className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-40"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <div className="grid gap-6 md:grid-cols-[1fr_280px] md:items-center">
          {/* Wheel SVG */}
          <div className="flex flex-col items-center gap-4">
            <div className="relative flex h-72 w-72 items-center justify-center sm:h-80 sm:w-80">
              {/* Top Pointer */}
              <div className="absolute -top-2.5 left-1/2 z-20 -translate-x-1/2 drop-shadow-lg">
                <svg width="28" height="28" viewBox="0 0 28 28">
                  <polygon
                    points="14,26 2,4 26,4"
                    fill="#facc15"
                    stroke="#0f172a"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <svg
                viewBox="0 0 320 320"
                className="h-full w-full drop-shadow-2xl"
                style={{
                  transform: `rotate(${displayAngle}deg)`,
                  transition:
                    transitionMs > 0
                      ? `transform ${transitionMs}ms cubic-bezier(0.12, 0.82, 0.16, 1)`
                      : "none",
                }}
              >
                <circle cx="160" cy="160" r="154" fill="#0f172a" stroke="#334155" strokeWidth="6" />
                {candidateGames.length === 0 ? (
                  <circle cx="160" cy="160" r="146" fill="#1e293b" />
                ) : candidateGames.length === 1 ? (
                  <>
                    <circle cx="160" cy="160" r="146" fill={SLICE_COLORS[0]} />
                    <text x="160" y="135" textAnchor="middle" fontSize="42">
                      {candidateGames[0].emojiIcon}
                    </text>
                    <text x="160" y="185" textAnchor="middle" fill="#ffffff" fontSize="16" fontWeight="bold">
                      {candidateGames[0].translations[locale].title}
                    </text>
                  </>
                ) : (
                  candidateGames.map((g, idx) => {
                    const slice = 360 / candidateGames.length;
                    const start = idx * slice;
                    const end = (idx + 1) * slice;
                    const mid = start + slice / 2;
                    const labelPos = polarToCartesian(160, 160, 96, mid);
                    const color = SLICE_COLORS[idx % SLICE_COLORS.length];
                    const title = g.translations[locale].title;
                    const shortTitle = title.length > 13 ? `${title.slice(0, 12)}…` : title;

                    return (
                      <g key={g.gameType}>
                        <path
                          d={describeSector(160, 160, 146, start, end)}
                          fill={color}
                          stroke="#0f172a"
                          strokeWidth="3"
                        />
                        <g transform={`translate(${labelPos.x}, ${labelPos.y}) rotate(${mid})`}>
                          <text x="0" y="-6" textAnchor="middle" fontSize={candidateGames.length > 6 ? "20" : "26"}>
                            {g.emojiIcon}
                          </text>
                          <text
                            x="0"
                            y="15"
                            textAnchor="middle"
                            fill="#ffffff"
                            fontSize={candidateGames.length > 6 ? "10" : "12"}
                            fontWeight="800"
                          >
                            {shortTitle}
                          </text>
                        </g>
                      </g>
                    );
                  })
                )}
                <circle cx="160" cy="160" r="22" fill="#0f172a" stroke="#e2e8f0" strokeWidth="4" />
                <circle cx="160" cy="160" r="8" fill="#facc15" />
              </svg>
            </div>

            {/* Winner Banner & Confirm Actions */}
            {spinComplete && winnerDef && (
              <div className="w-full rounded-2xl border border-emerald-500/40 bg-emerald-500/15 p-4 text-center">
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  {pt(locale, "wheelWinnerTitle")}
                </div>
                <div className="mt-1 flex items-center justify-center gap-2 text-2xl font-black text-white">
                  <span>{winnerDef.emojiIcon}</span>
                  <span>{winnerDef.translations[locale].title}</span>
                </div>
                {isHost && (
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => onConfirmWinner(winnerDef)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-500"
                    >
                      <Check className="h-4 w-4" />
                      {pt(locale, "wheelConfirmBtn")}
                    </button>
                    <button
                      type="button"
                      disabled={!canSpin}
                      onClick={() => onSpin(wheel.candidateGameTypes)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-bold text-slate-200 hover:bg-slate-700"
                    >
                      <RefreshCw className="h-4 w-4" />
                      {pt(locale, "wheelSpinAgainBtn")}
                    </button>
                  </div>
                )}
              </div>
            )}

            {isHost && !spinComplete && (
              <button
                type="button"
                disabled={!canSpin}
                onClick={() => onSpin(wheel.candidateGameTypes)}
                className="inline-flex w-full max-w-xs items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3.5 text-base font-extrabold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-40"
              >
                <Sparkles className="h-5 w-5" />
                {isSpinning ? pt(locale, "wheelSpinning") : pt(locale, "wheelSpinBtn")}
              </button>
            )}
          </div>

          {/* Pool Selector (live for everyone, interactive for host) */}
          <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="text-xs font-bold text-slate-300">
              {pt(locale, "wheelSelectPoolHint")}
            </div>

            {isHost && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={isSpinning}
                  onClick={selectAll}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-indigo-500 disabled:opacity-50"
                >
                  {pt(locale, "wheelSelectAll")}
                </button>
                <button
                  type="button"
                  disabled={isSpinning}
                  onClick={selectMatchingPlayers}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-indigo-500 disabled:opacity-50"
                >
                  {pt(locale, "wheelSelectMatching")}
                </button>
              </div>
            )}

            <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
              {games.map((g) => {
                const checked = wheel.candidateGameTypes.includes(g.gameType);
                return (
                  <button
                    key={g.gameType}
                    type="button"
                    disabled={!isHost || isSpinning}
                    onClick={() => toggleCandidate(g.gameType)}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition ${
                      checked
                        ? "border-indigo-500/60 bg-indigo-500/15 text-white"
                        : "border-slate-800 bg-slate-900/60 text-slate-500"
                    } disabled:cursor-default`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-lg">{g.emojiIcon}</span>
                      <div className="min-w-0">
                        <div className="truncate font-bold">{g.translations[locale].title}</div>
                        <div className="text-[10px] text-slate-400">
                          {pt(locale, "playersRange", { min: g.minPlayers, max: g.maxPlayers })}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                        checked
                          ? "border-indigo-400 bg-indigo-500 text-white"
                          : "border-slate-700 bg-slate-950"
                      }`}
                    >
                      {checked && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })}
            </div>

            {candidateGames.length < 2 && (
              <p className="text-xs font-semibold text-amber-300">
                {pt(locale, "wheelNeedTwoGames")}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
