import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  AVATAR_COLORS,
  AVATAR_PRESETS,
  type AvatarColorId,
  type AvatarId,
  type PlatformLocale,
} from "../types.js";

function detectInitialLocale(): PlatformLocale {
  if (typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("pl")) {
    return "pl";
  }
  return "pl";
}

function randomItem<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)]!;
}

export interface PreferencesState {
  nickname: string;
  avatarId: AvatarId;
  avatarColor: AvatarColorId;
  locale: PlatformLocale;
  soundMuted: boolean;
  pendingGameType: string | null;

  setProfile: (profile: { nickname: string; avatarId: AvatarId; avatarColor: AvatarColorId }) => void;
  setLocale: (locale: PlatformLocale) => void;
  toggleSoundMuted: () => void;
  setPendingGameType: (gameType: string | null) => void;
}

export const usePreferencesStore = create<PreferencesState>()(
  persist(
    (set) => ({
      nickname: "",
      avatarId: randomItem(AVATAR_PRESETS).id,
      avatarColor: randomItem(AVATAR_COLORS).id,
      locale: detectInitialLocale(),
      soundMuted: false,
      pendingGameType: null,

      setProfile: ({ nickname, avatarId, avatarColor }) =>
        set({ nickname: nickname.trim(), avatarId, avatarColor }),

      setLocale: (locale) => set({ locale }),

      toggleSoundMuted: () => set((s) => ({ soundMuted: !s.soundMuted })),

      setPendingGameType: (pendingGameType) => set({ pendingGameType }),
    }),
    {
      name: "syncro-platform-preferences",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        nickname: s.nickname,
        avatarId: s.avatarId,
        avatarColor: s.avatarColor,
        locale: s.locale,
        soundMuted: s.soundMuted,
      }),
    },
  ),
);
