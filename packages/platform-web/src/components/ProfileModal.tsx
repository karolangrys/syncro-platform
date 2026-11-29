import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  AVATAR_COLORS,
  AVATAR_PRESETS,
  type AvatarColorId,
  type AvatarId,
} from "../types.js";
import { usePreferencesStore } from "../store/preferences-store.js";
import { pt } from "../i18n.js";
import { AvatarBadge } from "./AvatarBadge.js";

export interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  onSaved?: (nickname: string) => void;
}

export function ProfileModal({ open, onClose, onSaved }: ProfileModalProps) {
  const storedNickname = usePreferencesStore((s) => s.nickname);
  const storedAvatar = usePreferencesStore((s) => s.avatarId);
  const storedColor = usePreferencesStore((s) => s.avatarColor);
  const locale = usePreferencesStore((s) => s.locale);
  const setProfile = usePreferencesStore((s) => s.setProfile);

  const [nickname, setNickname] = useState(storedNickname);
  const [avatarId, setAvatarId] = useState<AvatarId>(storedAvatar);
  const [avatarColor, setAvatarColor] = useState<AvatarColorId>(storedColor);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setNickname(storedNickname);
      setAvatarId(storedAvatar);
      setAvatarColor(storedColor);
      setError(null);
    }
  }, [open, storedNickname, storedAvatar, storedColor]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nickname.trim();
    if (trimmed.length < 2 || trimmed.length > 24) {
      setError(pt(locale, "nicknameRequired"));
      return;
    }
    setProfile({ nickname: trimmed, avatarId, avatarColor });
    onClose();
    onSaved?.(trimmed);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 text-slate-100 shadow-2xl">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-bold">{pt(locale, "editProfile")}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="flex items-center gap-4 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5">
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
                  setError(null);
                }}
                placeholder={pt(locale, "nicknamePlaceholder")}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-base font-medium text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {error && <p className="text-sm text-rose-400">{error}</p>}

          <div>
            <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-400">
              {pt(locale, "chooseAvatar")}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {AVATAR_PRESETS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAvatarId(a.id)}
                  className={`flex h-12 items-center justify-center rounded-xl border text-2xl transition ${
                    avatarId === a.id
                      ? "border-indigo-500 bg-indigo-500/20 ring-2 ring-indigo-500/40"
                      : "border-slate-800 bg-slate-950/50 hover:border-slate-700"
                  }`}
                >
                  {a.emoji}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-400">
              {pt(locale, "chooseColor")}
            </label>
            <div className="flex flex-wrap gap-2.5">
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setAvatarColor(c.id)}
                  className={`h-9 w-9 rounded-full ${c.bg} transition ${
                    avatarColor === c.id ? `ring-4 ${c.ring} scale-110` : "opacity-75 hover:opacity-100"
                  }`}
                  aria-label={c.id}
                />
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800"
            >
              {pt(locale, "cancel")}
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500"
            >
              {pt(locale, "saveProfile")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
