export { SyncroPlatformApp } from "./SyncroPlatformApp.js";
export type { SyncroPlatformAppProps } from "./SyncroPlatformApp.js";

export {
  AVATAR_COLORS,
  AVATAR_PRESETS,
  REACTION_EMOJIS,
  definePlatformGame,
} from "./types.js";
export type {
  AvatarColorId,
  AvatarId,
  LobbyChatMessage,
  LobbyReactionEvent,
  PlatformBrandConfig,
  PlatformGameComponentProps,
  PlatformGameConfigProps,
  PlatformGameDefinition,
  PlatformGameTranslation,
  PlatformInvitePreview,
  PlatformLeaderboardItem,
  PlatformLocale,
  PlatformRoomSnapshot,
  PlayerCosmetics,
} from "./types.js";

export { AvatarBadge } from "./components/AvatarBadge.js";
export { quickMathPlatformGame } from "./games/quick-math.js";
export type {
  QuickMathConfig,
  QuickMathPrivateState,
  QuickMathPublicState,
} from "./games/quick-math.js";
export { usePreferencesStore } from "./store/preferences-store.js";
export { platformSfx } from "./sfx.js";
