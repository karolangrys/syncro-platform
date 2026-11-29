import React, { useEffect, useState } from "react";
import { ArrowLeft, Eye, EyeOff, Users } from "lucide-react";
import {
  AVATAR_COLORS,
  AVATAR_PRESETS,
  type AvatarColorId,
  type AvatarId,
  type PlatformGameDefinition,
  type PlatformInvitePreview,
  type PlatformLocale,
} from "../types.js";
import { usePreferencesStore } from "../store/preferences-store.js";
import { pt } from "../i18n.js";
import { AvatarBadge } from "./AvatarBadge.js";

export interface JoinInviteScreenProps {
  inviteCode: string;
  directoryBaseUrl: string;
  games: PlatformGameDefinition[];
  locale: PlatformLocale;
  isBusy: boolean;
  errorMessage: string | null;
  onJoinConfirmed: (inviteCode: string, nickname: string) => void;
  onCancel: () => void;
}

export function JoinInviteScreen({
  inviteCode,
  directoryBaseUrl,
  games,
  locale,
  isBusy,
  errorMessage,
  onJoinConfirmed,
  onCancel,
}: JoinInviteScreenProps) {
  const storedNickname = usePreferencesStore((s) => s.nickname);
  const storedAvatar = usePreferencesStore((s) => s.avatarId);
  const storedColor = usePreferencesStore((s) => s.avatarColor);
  const setProfile = usePreferencesStore((s) => s.setProfile);

  const [nickname, setNickname] = useState(storedNickname);
  const [avatarId, setAvatarId] = useState<AvatarId>(storedAvatar);
  const [avatarColor, setAvatarColor] = useState<AvatarColorId>(storedColor);
  const [localError, setLocalError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PlatformInvitePreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [revealCode, setRevealCode] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const base = directoryBaseUrl.replace(/\/+$/, "");
    fetch(`${base}/api/platform/invites/${encodeURIComponent(inviteCode)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: PlatformInvitePreview | null) => {
        if (!cancelled) {
          setPreview(data);
          setLoadingPreview(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [inviteCode, directoryBaseUrl]);

  const selectedGameDef = preview?.selectedGameType
    ? games.find((g) => g.gameType === preview.selectedGameType)
    : undefined;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nickname.trim();
    if (trimmed.length < 2 || trimmed.length > 24) {
      setLocalError(pt(locale, "nicknameRequired"));
      return;
    }
    setProfile({ nickname: trimmed, avatarId, avatarColor });
    onJoinConfirmed(inviteCode.toUpperCase(), trimmed);
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="rounded-3xl border border-slate-800 bg-slate-900 p-6 shadow-2xl sm:p-8">
        <button
          type="button"
          onClick={onCancel}
          className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-slate-400 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          {pt(locale, "backToHome")}
        </button>

        <div className="mb-6 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-400">
            {pt(locale, "inviteTitle")}
          </p>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h1 className="font-mono text-2xl font-extrabold tracking-widest text-white">
                {revealCode ? inviteCode.toUpperCase() : "••••••"}
              </h1>
              <button
                type="button"
                onClick={() => setRevealCode((v) => !v)}
                title={revealCode ? pt(locale, "hideCodeTitle") : pt(locale, "showCodeTitle")}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                {revealCode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {selectedGameDef && (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-1.5 text-sm font-semibold text-slate-200">
                <span>{selectedGameDef.emojiIcon}</span>
                <span>{selectedGameDef.translations[locale].title}</span>
              </span>
            )}
          </div>

          {!loadingPreview && preview && (
            preview.exists ? (
              <div className="space-y-1.5 pt-1">
                <p className="inline-flex items-center gap-1.5 text-sm text-slate-300">
                  <Users className="h-4 w-4 text-emerald-400" />
                  {pt(locale, "inviteHostedBy", {
                    host: preview.hostUserName ?? "Host",
                    count: preview.playerCount,
                  })}
                </p>
                {preview.isGameInProgress && (
                  <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
                    {pt(locale, "inviteInProgress")}
                  </p>
                )}
              </div>
            ) : (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
                {pt(locale, "inviteNotFound")}
              </p>
            )
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="flex items-center gap-3.5 rounded-2xl border border-slate-800 bg-slate-950/60 p-3.5">
            <AvatarBadge cosmetics={{ avatarId, avatarColor }} size="lg" />
            <div className="flex-1">
              <label className="mb-1 block text-xs font-medium uppercase tracking-wider text-slate-400">
                {pt(locale, "nicknameLabel")}
              </label>
              <input
                type="text"
                autoFocus
                maxLength={24}
                value={nickname}
                onChange={(e) => {
                  setNickname(e.target.value);
                  setLocalError(null);
                }}
                placeholder={pt(locale, "nicknamePlaceholder")}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-base font-medium text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {AVATAR_PRESETS.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAvatarId(a.id)}
                className={`flex h-11 items-center justify-center rounded-xl border text-xl transition ${
                  avatarId === a.id
                    ? "border-indigo-500 bg-indigo-500/20"
                    : "border-slate-800 bg-slate-950/50 hover:border-slate-700"
                }`}
              >
                {a.emoji}
              </button>
            ))}
          </div>

          <div className="flex justify-center gap-2.5">
            {AVATAR_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setAvatarColor(c.id)}
                className={`h-8 w-8 rounded-full ${c.bg} transition ${
                  avatarColor === c.id ? `ring-4 ${c.ring} scale-110` : "opacity-75"
                }`}
                aria-label={c.id}
              />
            ))}
          </div>

          {(localError || errorMessage) && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
              {localError || errorMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={isBusy || (preview !== null && !preview.exists)}
            className="w-full rounded-2xl bg-indigo-600 py-3.5 text-base font-bold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-50"
          >
            {pt(locale, "enterRoomBtn")}
          </button>
        </form>
      </div>
    </div>
  );
}
