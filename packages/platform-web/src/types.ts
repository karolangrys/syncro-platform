import type React from "react";
import type { z } from "zod";
import type { ActionAck, LobbyPlayer } from "@syncro/client";

export type PlatformLocale = "pl" | "en";

export const AVATAR_PRESETS = [
  { id: "fox", emoji: "🦊" },
  { id: "panda", emoji: "🐼" },
  { id: "frog", emoji: "🐸" },
  { id: "cat", emoji: "🐱" },
  { id: "robot", emoji: "🤖" },
  { id: "octopus", emoji: "🐙" },
  { id: "lion", emoji: "🦁" },
  { id: "alien", emoji: "👾" },
] as const;

export type AvatarId = (typeof AVATAR_PRESETS)[number]["id"];

export const AVATAR_COLORS = [
  { id: "indigo", bg: "bg-indigo-500", ring: "ring-indigo-400", light: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30" },
  { id: "emerald", bg: "bg-emerald-500", ring: "ring-emerald-400", light: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  { id: "amber", bg: "bg-amber-500", ring: "ring-amber-400", light: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  { id: "rose", bg: "bg-rose-500", ring: "ring-rose-400", light: "bg-rose-500/15 text-rose-300 border-rose-500/30" },
  { id: "cyan", bg: "bg-cyan-500", ring: "ring-cyan-400", light: "bg-cyan-500/15 text-cyan-300 border-cyan-500/30" },
  { id: "violet", bg: "bg-violet-500", ring: "ring-violet-400", light: "bg-violet-500/15 text-violet-300 border-violet-500/30" },
] as const;

export type AvatarColorId = (typeof AVATAR_COLORS)[number]["id"];

export const REACTION_EMOJIS = ["👏", "😂", "🔥", "🤔", "💀", "🎉", "❤️", "🚀"] as const;

export interface PlayerCosmetics {
  avatarId: string;
  avatarColor: string;
}

export interface LobbyChatMessage {
  id: string;
  playerId: string;
  userName: string;
  text: string;
  sentAtUtc: string;
}

export interface LobbyReactionEvent {
  id: string;
  playerId: string;
  userName: string;
  emoji: string;
  sentAtUtc: string;
}

export interface PlatformGameWheelState {
  isOpen: boolean;
  candidateGameTypes: string[];
  spinId: string | null;
  spinStartedAtUtc: string | null;
  spinDurationMs: number;
  winnerGameType: string | null;
  targetRotationDeg: number;
}

export interface PlatformRoomSnapshot {
  lobbyId: string;
  selectedGameType: string | null;
  draftConfig: Record<string, unknown> | null;
  playerCosmetics: Record<string, PlayerCosmetics>;
  chatMessages: LobbyChatMessage[];
  gameWheel?: PlatformGameWheelState | null;
}

export interface PlatformInvitePreview {
  exists: boolean;
  inviteCode: string;
  playerCount: number;
  hostUserName: string | null;
  selectedGameType: string | null;
  isGameInProgress: boolean;
}

export interface PlatformGameTranslation {
  title: string;
  tagline: string;
  description: string;
  rules: string[];
  tags: string[];
}

export interface PlatformGameComponentProps<
  TPublic = unknown,
  TPrivate = unknown,
  TConfig = Record<string, unknown>,
> {
  publicState: TPublic | null;
  privateState: TPrivate | null;
  config: TConfig;
  players: LobbyPlayer[];
  playerCosmetics: Record<string, PlayerCosmetics>;
  playerId: string | null;
  isHost: boolean;
  isSpectator: boolean;
  locale: PlatformLocale;
  sendAction: (actionType: string, payload?: unknown) => Promise<ActionAck | null>;
}

export interface PlatformGameConfigProps<TConfig = Record<string, unknown>> {
  config: TConfig;
  canEdit: boolean;
  locale: PlatformLocale;
  onChange: (nextConfig: TConfig) => void;
}

export interface PlatformLeaderboardItem {
  playerId: string;
  userName: string;
  score: number;
  detail?: string;
}

export interface PlatformGameDefinition<
  TPublic = any,
  TPrivate = any,
  TConfig = any,
> {
  gameType: string;
  slug: string;
  minPlayers: number;
  maxPlayers: number;
  estimatedMinutes: string;
  accentColor: AvatarColorId;
  emojiIcon: string;
  publicStateSchema: z.ZodType<TPublic>;
  privateStateSchema?: z.ZodType<TPrivate>;
  defaultConfig: TConfig;
  translations: Record<PlatformLocale, PlatformGameTranslation>;
  Component: React.ComponentType<PlatformGameComponentProps<TPublic, TPrivate, TConfig>>;
  ConfigPanel?: React.ComponentType<PlatformGameConfigProps<TConfig>>;
  validateConfig?: (config: TConfig, locale: PlatformLocale) => string | null;
  extractLeaderboard?: (publicState: TPublic) => PlatformLeaderboardItem[];
}

export function definePlatformGame<TPublic, TPrivate = unknown, TConfig = Record<string, unknown>>(
  def: PlatformGameDefinition<TPublic, TPrivate, TConfig>,
): PlatformGameDefinition<TPublic, TPrivate, TConfig> {
  return def;
}

export interface PlatformBrandConfig {
  name?: string;
  subtitle?: Record<PlatformLocale, string>;
}
