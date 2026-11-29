import React, { useState } from "react";
import { ArrowRight, BookOpen, Clock, Eye, EyeOff, Plus, Sparkles, Users, X } from "lucide-react";
import { AVATAR_COLORS, type PlatformGameDefinition, type PlatformLocale } from "../types.js";
import { pt } from "../i18n.js";

export interface HomeScreenProps {
  games: PlatformGameDefinition[];
  locale: PlatformLocale;
  isBusy: boolean;
  errorMessage: string | null;
  onCreateRoom: (initialGameType?: string) => void;
  onJoinCode: (inviteCode: string) => void;
}

export function HomeScreen({
  games,
  locale,
  isBusy,
  errorMessage,
  onCreateRoom,
  onJoinCode,
}: HomeScreenProps) {
  const [inviteCode, setInviteCode] = useState("");
  const [revealTypedCode, setRevealTypedCode] = useState(false);
  const [rulesModalGame, setRulesModalGame] = useState<PlatformGameDefinition | null>(null);

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inviteCode.trim().toUpperCase();
    if (!cleaned) return;
    onJoinCode(cleaned);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:py-12">
      {/* Hero section */}
      <section className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950/60 p-6 sm:p-10">
        <div className="max-w-2xl space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-300">
            <Sparkles className="h-3.5 w-3.5" />
            Syncro Multiplayer
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            {pt(locale, "heroTitle")}
          </h1>
          <p className="text-base leading-relaxed text-slate-300">
            {pt(locale, "heroDesc")}
          </p>

          <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onCreateRoom()}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3.5 text-base font-bold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-50"
            >
              <Plus className="h-5 w-5" />
              {pt(locale, "createRoomBtn")}
            </button>

            <form onSubmit={handleJoinSubmit} className="flex flex-1 gap-2 sm:max-w-xs">
              <div className="relative flex-1">
                <input
                  type={revealTypedCode ? "text" : "password"}
                  autoComplete="off"
                  maxLength={12}
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  placeholder={pt(locale, "joinWithCodePlaceholder")}
                  className="w-full rounded-2xl border border-slate-700 bg-slate-950/80 py-3 pl-4 pr-10 text-base font-semibold uppercase tracking-wider text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setRevealTypedCode((v) => !v)}
                  title={revealTypedCode ? pt(locale, "hideCodeTitle") : pt(locale, "showCodeTitle")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-200"
                >
                  {revealTypedCode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={isBusy || !inviteCode.trim()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm font-bold text-white transition hover:bg-slate-700 disabled:opacity-50"
              >
                {pt(locale, "joinBtn")}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>

          {errorMessage && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
              {errorMessage}
            </div>
          )}
        </div>
      </section>

      {/* Games catalog */}
      <section className="space-y-5">
        <h2 className="text-2xl font-bold text-white">
          {pt(locale, "gamesCatalogTitle")}
        </h2>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {games.map((game) => {
            const tr = game.translations[locale];
            const accent =
              AVATAR_COLORS.find((c) => c.id === game.accentColor) ?? AVATAR_COLORS[0];

            return (
              <div
                key={game.gameType}
                className="flex flex-col justify-between rounded-3xl border border-slate-800 bg-slate-900/80 p-6 transition hover:border-slate-700"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <span className={`flex h-14 w-14 items-center justify-center rounded-2xl border text-3xl ${accent.light}`}>
                      {game.emojiIcon}
                    </span>
                    <div className="flex flex-col items-end gap-1 text-xs text-slate-400">
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 font-medium text-slate-300">
                        <Users className="h-3.5 w-3.5" />
                        {pt(locale, "playersRange", { min: game.minPlayers, max: game.maxPlayers })}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {game.estimatedMinutes}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xl font-bold text-white">{tr.title}</h3>
                    <p className="mt-0.5 text-sm font-medium text-indigo-400">{tr.tagline}</p>
                    <p className="mt-2 text-sm leading-relaxed text-slate-400">
                      {tr.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {tr.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-lg bg-slate-800/90 px-2.5 py-0.5 text-xs font-medium text-slate-300"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-6 flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onCreateRoom(game.gameType)}
                    className="flex-1 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-indigo-500 disabled:opacity-50"
                  >
                    {pt(locale, "playThisGame")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRulesModalGame(game)}
                    title={pt(locale, "howToPlay")}
                    className="inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800/60 p-2.5 text-slate-300 hover:bg-slate-800 hover:text-white"
                  >
                    <BookOpen className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Rules Modal */}
      {rulesModalGame && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-3xl">{rulesModalGame.emojiIcon}</span>
                <h3 className="text-xl font-bold">
                  {rulesModalGame.translations[locale].title} — {pt(locale, "howToPlay")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRulesModalGame(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="list-inside list-decimal space-y-2.5 text-sm leading-relaxed text-slate-300">
              {rulesModalGame.translations[locale].rules.map((rule, idx) => (
                <li key={idx} className="rounded-xl bg-slate-950/60 p-3">
                  {rule}
                </li>
              ))}
            </ol>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRulesModalGame(null)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
              >
                {pt(locale, "close")}
              </button>
              <button
                type="button"
                onClick={() => {
                  const type = rulesModalGame.gameType;
                  setRulesModalGame(null);
                  onCreateRoom(type);
                }}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-bold text-white hover:bg-indigo-500"
              >
                {pt(locale, "playThisGame")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
