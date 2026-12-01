import { Gamepad2, Globe, Volume2, VolumeX } from "lucide-react";
import { useSyncroConnectionStatus } from "@syncro/react";
import { usePreferencesStore } from "../store/preferences-store.js";
import { pt } from "../i18n.js";
import type { PlatformBrandConfig } from "../types.js";
import { AvatarBadge } from "./AvatarBadge.js";

export interface TopBarProps {
  brand?: PlatformBrandConfig;
  onNavigateHome: () => void;
  onOpenProfile: () => void;
}

export function TopBar({ brand, onNavigateHome, onOpenProfile }: TopBarProps) {
  const nickname = usePreferencesStore((s) => s.nickname);
  const avatarId = usePreferencesStore((s) => s.avatarId);
  const avatarColor = usePreferencesStore((s) => s.avatarColor);
  const locale = usePreferencesStore((s) => s.locale);
  const soundMuted = usePreferencesStore((s) => s.soundMuted);
  const setLocale = usePreferencesStore((s) => s.setLocale);
  const toggleSoundMuted = usePreferencesStore((s) => s.toggleSoundMuted);

  const connectionStatus = useSyncroConnectionStatus();
  const brandName = brand?.name ?? "Syncro";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[1920px] items-center justify-between px-4 sm:px-6">
        <button
          type="button"
          onClick={onNavigateHome}
          className="flex items-center gap-2.5 text-left transition hover:opacity-90"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/20">
            <Gamepad2 className="h-5 w-5" />
          </span>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-extrabold tracking-tight text-white">
                {brandName}
              </span>
              {connectionStatus === "connected" && (
                <span className="inline-flex h-2 w-2 rounded-full bg-emerald-400" title={pt(locale, "connectionConnected")} />
              )}
              {connectionStatus === "reconnecting" && (
                <span className="inline-flex h-2 w-2 animate-pulse rounded-full bg-amber-400" title={pt(locale, "connectionReconnecting")} />
              )}
            </div>
            <p className="hidden text-xs text-slate-400 sm:block">
              {brand?.subtitle?.[locale] ?? pt(locale, "brandSubtitle")}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSoundMuted}
            title={soundMuted ? pt(locale, "muteOff") : pt(locale, "muteOn")}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-800 bg-slate-900 text-slate-300 transition hover:border-slate-700 hover:text-white"
          >
            {soundMuted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setLocale(locale === "pl" ? "en" : "pl")}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 text-xs font-bold uppercase text-slate-300 transition hover:border-slate-700 hover:text-white"
          >
            <Globe className="h-3.5 w-3.5 text-indigo-400" />
            {locale}
          </button>

          <button
            type="button"
            onClick={onOpenProfile}
            className="inline-flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900 py-1.5 pl-1.5 pr-3 text-sm font-semibold text-slate-100 transition hover:border-indigo-500/50"
          >
            <AvatarBadge cosmetics={{ avatarId, avatarColor }} size="sm" />
            <span className="max-w-[110px] truncate sm:max-w-[160px]">
              {nickname || pt(locale, "editProfile")}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
