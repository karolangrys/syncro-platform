import React, { useEffect, useState } from "react";
import { Flame, Send, Timer } from "lucide-react";
import { z } from "zod";
import {
  definePlatformGame,
  type PlatformGameComponentProps,
  type PlatformGameConfigProps,
} from "../types.js";
import { AvatarBadge } from "../components/AvatarBadge.js";

export interface QuickMathConfig {
  difficulty: "easy" | "medium" | "hard";
  durationSeconds: number;
  targetScore: number;
}

const QuickMathPublicPlayerSchema = z.object({
  playerId: z.string(),
  userName: z.string(),
  score: z.number(),
  streak: z.number(),
  solvedCount: z.number(),
});

export const QuickMathPublicStateSchema = z.object({
  difficulty: z.string(),
  durationSeconds: z.number(),
  targetScore: z.number(),
  startedAtUtc: z.string(),
  endsAtUtc: z.string(),
  leaderboard: z.array(QuickMathPublicPlayerSchema),
  winnerPlayerId: z.string().nullable().optional(),
});

export type QuickMathPublicState = z.infer<typeof QuickMathPublicStateSchema>;

export const QuickMathPrivateStateSchema = z.object({
  currentExpression: z.string(),
  problemNumber: z.number(),
  score: z.number(),
  streak: z.number(),
  lastWasWrong: z.boolean(),
});

export type QuickMathPrivateState = z.infer<typeof QuickMathPrivateStateSchema>;

function QuickMathConfigPanel({
  config,
  canEdit,
  locale,
  onChange,
}: PlatformGameConfigProps<QuickMathConfig>) {
  const labels =
    locale === "pl"
      ? {
          difficulty: "Poziom trudności",
          easy: "Łatwy",
          medium: "Średni",
          hard: "Trudny",
          duration: "Czas rundy",
          target: "Limit punktów (wygrana)",
        }
      : {
          difficulty: "Difficulty",
          easy: "Easy",
          medium: "Medium",
          hard: "Hard",
          duration: "Round duration",
          target: "Target score (win)",
        };

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <div>
        <label className="mb-1.5 block text-xs font-semibold text-slate-400">
          {labels.difficulty}
        </label>
        <div className="grid grid-cols-3 gap-1.5">
          {(["easy", "medium", "hard"] as const).map((level) => (
            <button
              key={level}
              type="button"
              disabled={!canEdit}
              onClick={() => onChange({ ...config, difficulty: level })}
              className={`rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                config.difficulty === level
                  ? "border-indigo-500 bg-indigo-600 text-white"
                  : "border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700"
              } disabled:cursor-default disabled:opacity-75`}
            >
              {labels[level]}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold text-slate-400">
          {labels.duration}
        </label>
        <div className="grid grid-cols-3 gap-1.5">
          {[30, 45, 60].map((sec) => (
            <button
              key={sec}
              type="button"
              disabled={!canEdit}
              onClick={() => onChange({ ...config, durationSeconds: sec })}
              className={`rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                config.durationSeconds === sec
                  ? "border-indigo-500 bg-indigo-600 text-white"
                  : "border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700"
              } disabled:cursor-default disabled:opacity-75`}
            >
              {sec}s
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-semibold text-slate-400">
          {labels.target}
        </label>
        <div className="grid grid-cols-3 gap-1.5">
          {[10, 15, 25].map((pts) => (
            <button
              key={pts}
              type="button"
              disabled={!canEdit}
              onClick={() => onChange({ ...config, targetScore: pts })}
              className={`rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                config.targetScore === pts
                  ? "border-indigo-500 bg-indigo-600 text-white"
                  : "border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700"
              } disabled:cursor-default disabled:opacity-75`}
            >
              {pts} pkt
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function QuickMathBoard({
  publicState,
  privateState,
  playerCosmetics,
  playerId,
  isSpectator,
  locale,
  sendAction,
}: PlatformGameComponentProps<
  QuickMathPublicState,
  QuickMathPrivateState,
  QuickMathConfig
>) {
  const [answerInput, setAnswerInput] = useState("");
  const [remainingSec, setRemainingSec] = useState<number>(0);

  useEffect(() => {
    if (!publicState?.endsAtUtc) return;
    const update = () => {
      const diff = Math.max(
        0,
        Math.ceil((Date.parse(publicState.endsAtUtc) - Date.now()) / 1000),
      );
      setRemainingSec(diff);
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [publicState?.endsAtUtc]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(answerInput.trim(), 10);
    if (Number.isNaN(parsed)) return;
    setAnswerInput("");
    await sendAction("submit", { answer: parsed });
  };

  if (!publicState) {
    return (
      <div className="py-12 text-center text-slate-400">
        {locale === "pl" ? "Ładowanie rundy..." : "Loading round..."}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Timer & Target Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-950/70 px-4 py-3">
        <div className="inline-flex items-center gap-2 text-lg font-extrabold text-white">
          <Timer className={`h-5 w-5 ${remainingSec <= 10 ? "animate-pulse text-rose-400" : "text-indigo-400"}`} />
          <span>{remainingSec}s</span>
        </div>
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {locale === "pl"
            ? `Cel: ${publicState.targetScore} pkt • Seria 3+ = +2 pkt`
            : `Goal: ${publicState.targetScore} pts • 3+ streak = +2 pts`}
        </div>
      </div>

      {/* Active Player Prompt */}
      {!isSpectator && privateState && (
        <form
          onSubmit={handleSubmit}
          className="flex flex-col items-center rounded-3xl border border-indigo-500/30 bg-gradient-to-b from-indigo-950/40 to-slate-950 p-6 text-center sm:p-8"
        >
          <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-300">
            <span>#{privateState.problemNumber}</span>
            {privateState.streak >= 2 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 text-amber-300">
                <Flame className="h-3.5 w-3.5" /> x{privateState.streak}
              </span>
            )}
          </div>

          <div className="my-3 font-mono text-4xl font-extrabold tracking-wider text-white sm:text-5xl">
            {privateState.currentExpression} = ?
          </div>

          <div className="mt-4 flex w-full max-w-xs gap-2">
            <input
              type="number"
              inputMode="numeric"
              autoFocus
              value={answerInput}
              onChange={(e) => setAnswerInput(e.target.value)}
              placeholder={locale === "pl" ? "Wynik..." : "Answer..."}
              className="w-full rounded-2xl border border-slate-700 bg-slate-900 px-4 py-3 text-center font-mono text-2xl font-bold text-white focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center rounded-2xl bg-indigo-600 px-5 py-3 font-bold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500"
            >
              <Send className="h-5 w-5" />
            </button>
          </div>
        </form>
      )}

      {/* Live Race Progress */}
      <div className="space-y-2.5">
        {publicState.leaderboard.map((entry) => {
          const pct = Math.min(100, Math.round((entry.score / publicState.targetScore) * 100));
          const isMe = entry.playerId === playerId;
          return (
            <div
              key={entry.playerId}
              className={`rounded-2xl border p-3 ${
                isMe ? "border-indigo-500/40 bg-indigo-950/20" : "border-slate-800 bg-slate-950/50"
              }`}
            >
              <div className="mb-1.5 flex items-center justify-between text-sm">
                <div className="flex items-center gap-2.5">
                  <AvatarBadge
                    cosmetics={playerCosmetics[entry.playerId]}
                    fallbackName={entry.userName}
                    size="sm"
                  />
                  <span className="font-bold text-white">{entry.userName}</span>
                  {entry.streak >= 3 && (
                    <span className="text-xs font-bold text-amber-400">🔥 {entry.streak}</span>
                  )}
                </div>
                <span className="font-mono font-extrabold text-indigo-300">
                  {entry.score} / {publicState.targetScore}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export const quickMathPlatformGame = definePlatformGame<
  QuickMathPublicState,
  QuickMathPrivateState,
  QuickMathConfig
>({
  gameType: "quick-math",
  slug: "quick-math",
  minPlayers: 1,
  maxPlayers: 12,
  estimatedMinutes: "1–3 min",
  accentColor: "indigo",
  emojiIcon: "⚡",
  publicStateSchema: QuickMathPublicStateSchema,
  privateStateSchema: QuickMathPrivateStateSchema,
  defaultConfig: {
    difficulty: "medium",
    durationSeconds: 45,
    targetScore: 15,
  },
  translations: {
    pl: {
      title: "Szybkie Liczenie",
      tagline: "Wyścig rachunkowy na żywo z premią za serię!",
      description:
        "Rozwiązuj działania szybciej niż znajomi. Trzy poprawne odpowiedzi z rzędu aktywują podwójne punkty!",
      rules: [
        "Każdy gracz dostaje ten sam zestaw działań w tej samej kolejności.",
        "Poprawna odpowiedź daje +1 punkt, a od trzeciej z rzędu bez pomyłki +2 punkty.",
        "Wygrywa pierwsza osoba, która osiągnie limit punktów, lub lider po upływie czasu.",
      ],
      tags: ["szybka", "wyścig", "imprezowa"],
    },
    en: {
      title: "Quick Math Blitz",
      tagline: "Live mental-math race with combo multipliers!",
      description:
        "Solve equations faster than your friends. Hit 3 correct answers in a row to unlock double points!",
      rules: [
        "Every player races through the exact same sequence of math expressions.",
        "Each correct answer grants +1 point, or +2 points while on a 3+ streak.",
        "First player to hit the target score wins immediately, or highest score when time runs out.",
      ],
      tags: ["fast", "race", "party"],
    },
  },
  Component: QuickMathBoard,
  ConfigPanel: QuickMathConfigPanel,
  extractLeaderboard: (pub) =>
    pub.leaderboard.map((p) => ({
      playerId: p.playerId,
      userName: p.userName,
      score: p.score,
      detail: `${p.solvedCount} ✓`,
    })),
});
