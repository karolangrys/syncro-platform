import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  Crown,
  Dices,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Play,
  RefreshCw,
  Repeat,
  Settings2,
  Share2,
  ShieldAlert,
  Trophy,
  UserMinus,
  Users,
  X,
} from "lucide-react";
import { LobbyPlayerRoles } from "@syncro/client";
import { useSyncro } from "@syncro/react";
import { CountdownScreen } from "@syncro/ui";
import { usePlatformRoom } from "../hooks/use-platform-room.js";
import { usePreferencesStore } from "../store/preferences-store.js";
import { platformSfx } from "../sfx.js";
import { pt } from "../i18n.js";
import type { PlatformGameDefinition, PlatformLocale } from "../types.js";
import { AvatarBadge } from "./AvatarBadge.js";
import { GameWheelModal } from "./GameWheelModal.js";
import {
  ChatPanel,
  FloatingReactionsOverlay,
  MobileChatDrawer,
  QuickReactionBar,
} from "./RoomChatAndReactions.js";

export interface LobbyRoomScreenProps {
  lobbyId: string;
  games: PlatformGameDefinition[];
  locale: PlatformLocale;
  onExitToHome: () => void;
}

export function LobbyRoomScreen({
  lobbyId,
  games,
  locale,
  onExitToHome,
}: LobbyRoomScreenProps) {
  const syncro = useSyncro();
  const room = usePlatformRoom(games);
  const soundMuted = usePreferencesStore((s) => s.soundMuted);

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [revealCode, setRevealCode] = useState(false);
  const [gamePickerOpen, setGamePickerOpen] = useState(false);
  const [countdownSeconds, setCountdownSeconds] = useState<number | null>(null);
  const prevGameIdRef = useRef<string | null>(syncro.activeGame?.gameId ?? null);
  const hadLobbyBeforeGameRef = useRef<boolean>(!syncro.activeGame);
  const prevFinishedIdRef = useRef<string | null>(null);
  const prevPlayerCountRef = useRef<number>(syncro.players.length);
  const soundMutedRef = useRef<boolean>(soundMuted);
  soundMutedRef.current = soundMuted;

  // Play join sound when new player enters
  useEffect(() => {
    if (syncro.players.length > prevPlayerCountRef.current && prevPlayerCountRef.current > 0) {
      platformSfx.join(soundMuted);
    }
    prevPlayerCountRef.current = syncro.players.length;
  }, [syncro.players.length, soundMuted]);

  // Trigger short 3-2-1 countdown overlay ONLY when transitioning live from lobby/results into a new game
  useEffect(() => {
    const activeId = syncro.activeGame?.gameId ?? null;
    if (!activeId) {
      prevGameIdRef.current = null;
      hadLobbyBeforeGameRef.current = true;
      setCountdownSeconds(null);
      return;
    }

    if (activeId !== prevGameIdRef.current) {
      prevGameIdRef.current = activeId;
      if (hadLobbyBeforeGameRef.current) {
        hadLobbyBeforeGameRef.current = false;
        setCountdownSeconds(3);
      }
    }
  }, [syncro.activeGame?.gameId]);

  // Drive the 3 -> 2 -> 1 -> GO countdown timer
  useEffect(() => {
    if (countdownSeconds === null) return;
    if (countdownSeconds <= 0) {
      platformSfx.countdownTick(soundMutedRef.current, true);
      setCountdownSeconds(null);
      return;
    }

    platformSfx.countdownTick(soundMutedRef.current, false);
    const timer = setTimeout(() => {
      setCountdownSeconds((prev) => (prev !== null ? prev - 1 : null));
    }, 850);

    return () => clearTimeout(timer);
  }, [countdownSeconds]);

  // Fallback state sync in case initial PublicStateUpdated frame arrived before subscription settled
  useEffect(() => {
    const activeId = syncro.activeGame?.gameId;
    if (!activeId || syncro.publicState !== null || syncro.connectionStatus !== "connected") {
      return;
    }
    const timer = setTimeout(() => {
      syncro.requestFullState(activeId).catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [syncro.activeGame?.gameId, syncro.publicState, syncro.connectionStatus, syncro.requestFullState]);

  // Play victory sound when round finishes
  useEffect(() => {
    if (
      syncro.lastFinishedGameId &&
      syncro.lastFinishedGameId !== prevFinishedIdRef.current
    ) {
      prevFinishedIdRef.current = syncro.lastFinishedGameId;
      platformSfx.victory(soundMuted);
    }
  }, [syncro.lastFinishedGameId, soundMuted]);

  // Auto-reconnect on F5 if store has lobbyId
  useEffect(() => {
    if (
      syncro.connectionStatus === "disconnected" &&
      syncro.lobbyId === lobbyId
    ) {
      syncro.reconnectLobby({ silentOnNotFound: true }).catch(() => {});
    }
  }, [lobbyId, syncro]);

  const currentPlayer = useMemo(
    () => syncro.players.find((p) => p.playerId === syncro.playerId) ?? null,
    [syncro.players, syncro.playerId],
  );
  const isHost = Boolean(currentPlayer?.isHost);
  const isSpectator = currentPlayer?.role === LobbyPlayerRoles.Spectating;

  // Auto-rehide invite code when game starts or if host changes
  useEffect(() => {
    if (!isHost || syncro.activeGame) {
      setRevealCode(false);
    }
  }, [isHost, syncro.activeGame]);

  const activeOrSelectedType =
    syncro.activeGame?.gameType ?? room.selectedGameType ?? null;

  const currentGameDef = useMemo(
    () =>
      activeOrSelectedType
        ? games.find((g) => g.gameType === activeOrSelectedType) ?? null
        : null,
    [games, activeOrSelectedType],
  );

  const mergedConfig = useMemo(() => {
    if (!currentGameDef) return {};
    return {
      ...(currentGameDef.defaultConfig as Record<string, unknown>),
      ...(room.draftConfig ?? {}),
    };
  }, [currentGameDef, room.draftConfig]);

  const configValidationError = useMemo(
    () =>
      currentGameDef?.validateConfig
        ? currentGameDef.validateConfig(mergedConfig, locale)
        : null,
    [currentGameDef, mergedConfig, locale],
  );

  const inviteUrl = useMemo(() => {
    if (typeof window === "undefined" || !syncro.inviteCode) return "";
    return `${window.location.origin}/join/${syncro.inviteCode}`;
  }, [syncro.inviteCode]);

  const handleCopyLink = async () => {
    if (!inviteUrl) return;
    if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) {
      try {
        await navigator.share({ url: inviteUrl, title: "Syncro" });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await navigator.clipboard.writeText(inviteUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyCode = async () => {
    if (!syncro.inviteCode) return;
    await navigator.clipboard.writeText(syncro.inviteCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleLeave = async () => {
    await syncro.leaveLobby();
    onExitToHome();
  };

  const handleStartGame = async () => {
    if (!currentGameDef || configValidationError) return;
    syncro.clearFinishedResult();
    await syncro.startGame(currentGameDef.gameType, JSON.stringify(mergedConfig));
  };

  const handleSwitchGame = async (nextGame: PlatformGameDefinition) => {
    await room.updateSelection(
      nextGame.gameType,
      nextGame.defaultConfig as Record<string, unknown>,
    );
    setGamePickerOpen(false);
    syncro.clearFinishedResult();
  };

  const handleOpenWheel = () => {
    if (!isHost) return;
    const defaultPool = games.map((g) => g.gameType);
    void room.updateWheelState(true, defaultPool);
  };

  const handleConfigChange = (nextConfig: Record<string, unknown>) => {
    if (!currentGameDef || !isHost) return;
    room.updateSelection(currentGameDef.gameType, nextConfig).catch(() => {});
  };

  const handleSendGameAction = async (actionType: string, payload?: unknown) => {
    if (!syncro.activeGame) return null;
    const serialized = payload === undefined ? undefined : JSON.stringify(payload);
    return await syncro.sendAction(actionType, serialized);
  };

  const playerCountValid = currentGameDef
    ? syncro.players.length >= currentGameDef.minPlayers &&
      syncro.players.length <= currentGameDef.maxPlayers
    : false;

  // Determine active view phase
  const isInGame = Boolean(syncro.activeGame);
  const isShowingResults = !isInGame && Boolean(syncro.lastFinishedGameId);

  const finishedGameType = useMemo(() => {
    if (!syncro.lastFinishedGameId) return currentGameDef?.gameType;
    const found = syncro.games.find((g) => g.gameId === syncro.lastFinishedGameId);
    return found?.gameType ?? currentGameDef?.gameType;
  }, [syncro.lastFinishedGameId, syncro.games, currentGameDef]);

  const finishedGameDef = useMemo(
    () => games.find((g) => g.gameType === finishedGameType) ?? currentGameDef,
    [games, finishedGameType, currentGameDef],
  );

  const leaderboardEntries = useMemo(() => {
    if (!finishedGameDef?.extractLeaderboard || !syncro.lastFinishedPublicState) {
      return [];
    }
    try {
      return finishedGameDef.extractLeaderboard(syncro.lastFinishedPublicState);
    } catch {
      return [];
    }
  }, [finishedGameDef, syncro.lastFinishedPublicState]);

  if (countdownSeconds !== null && countdownSeconds > 0 && isInGame) {
    return (
      <div className="mx-auto flex min-h-[75vh] max-w-xl items-center justify-center px-4">
        <CountdownScreen
          mode="countdown"
          title={currentGameDef?.translations[locale].title}
          seconds={countdownSeconds}
          totalSeconds={3}
        />
      </div>
    );
  }

  return (
    <div
      className={
        isInGame
          ? "w-full px-3 py-2.5 pb-20 sm:px-5 lg:pb-4"
          : "mx-auto max-w-6xl px-4 py-6 pb-24 lg:pb-10"
      }
    >
      <FloatingReactionsOverlay reactions={room.floatingReactions} />

      {/* Top Room Bar (Streamer-Safe: hidden code for host, zero code/ID UI for guests!) */}
      <div
        className={`${
          isInGame ? "mb-3 py-2" : "mb-6 py-3"
        } flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 px-4`}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          {isHost && syncro.inviteCode ? (
            <>
              <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 px-3 py-1.5">
                <Lock className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {pt(locale, "roomCodeLabel")}:
                </span>
                <span className="font-mono text-sm font-extrabold tracking-widest text-indigo-300">
                  {revealCode ? syncro.inviteCode : "••••••"}
                </span>
                <button
                  type="button"
                  onClick={() => setRevealCode((v) => !v)}
                  title={revealCode ? pt(locale, "hideCodeTitle") : pt(locale, "showCodeTitle")}
                  className="ml-0.5 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  {revealCode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600/20 px-3.5 py-2 text-xs font-bold text-indigo-300 transition hover:bg-indigo-600/30"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    {pt(locale, "copiedLink")}
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5" />
                    {pt(locale, "copyInviteLink")}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-bold text-slate-300 transition hover:bg-slate-800 hover:text-white"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    {pt(locale, "copiedCode")}
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    {pt(locale, "copyCode")}
                  </>
                )}
              </button>
            </>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300">
              <Lock className="h-3.5 w-3.5" />
              <span>{pt(locale, "privateRoomBadge")}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isInGame && isHost && syncro.activeGame && (
            <button
              type="button"
              onClick={() => syncro.abortGame(syncro.activeGame!.gameId)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/20"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              {pt(locale, "abortMatchBtn")}
            </button>
          )}

          <button
            type="button"
            onClick={handleLeave}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2 text-xs font-semibold text-slate-300 hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            {pt(locale, "leaveRoom")}
          </button>
        </div>
      </div>

      {syncro.lastError && (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
          <span>{syncro.lastError}</span>
          <button
            type="button"
            onClick={syncro.clearError}
            className="rounded p-1 hover:bg-rose-500/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Layout: Full-Width Stage in-game + Right Desktop Chat Sidebar */}
      <div
        className={
          isInGame
            ? "grid gap-4 lg:grid-cols-[minmax(0,1fr)_330px] xl:grid-cols-[minmax(0,1fr)_360px]"
            : "grid gap-6 lg:grid-cols-12"
        }
      >
        <div className={isInGame ? "min-w-0 space-y-3" : "space-y-6 lg:col-span-8"}>
          {/* PHASE 1: IN-GAME */}
          {isInGame && currentGameDef && (
            <div className="space-y-3">
              {isSpectator && (
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-sm font-medium text-amber-200">
                  👀 {pt(locale, "spectatorBanner")}
                </div>
              )}

              <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-3 sm:p-5">
                <currentGameDef.Component
                  publicState={syncro.publicState}
                  privateState={syncro.privateState}
                  config={mergedConfig}
                  players={syncro.players}
                  playerCosmetics={room.playerCosmetics}
                  playerId={syncro.playerId}
                  isHost={isHost}
                  isSpectator={isSpectator}
                  locale={locale}
                  sendAction={handleSendGameAction}
                />
              </div>

              <div className="lg:hidden">
                <QuickReactionBar onSendReaction={room.sendReaction} />
              </div>
            </div>
          )}

          {/* PHASE 2: FINISHED RESULTS */}
          {isShowingResults && (
            <div className="space-y-5 rounded-3xl border border-slate-800 bg-slate-900/90 p-6 sm:p-8">
              <div className="flex flex-col items-center text-center">
                <div className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400">
                  <Trophy className="h-9 w-9" />
                </div>
                <h2 className="text-2xl font-extrabold text-white">
                  {pt(locale, "resultsTitle")}
                </h2>
                {leaderboardEntries[0] && (
                  <p className="mt-1 text-base font-semibold text-amber-300">
                    🏆 {pt(locale, "winnerLabel")} {leaderboardEntries[0].userName} ({leaderboardEntries[0].score})
                  </p>
                )}
              </div>

              {leaderboardEntries.length > 0 && (
                <div className="space-y-2.5">
                  {leaderboardEntries.map((item, idx) => (
                    <div
                      key={item.playerId}
                      className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${
                        idx === 0
                          ? "border-amber-500/40 bg-amber-500/10"
                          : "border-slate-800 bg-slate-950/60"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="w-6 text-center text-lg font-extrabold text-slate-400">
                          #{idx + 1}
                        </span>
                        <AvatarBadge
                          cosmetics={room.playerCosmetics[item.playerId]}
                          fallbackName={item.userName}
                          size="sm"
                        />
                        <div>
                          <div className="font-bold text-white">{item.userName}</div>
                          {item.detail && (
                            <div className="text-xs text-slate-400">{item.detail}</div>
                          )}
                        </div>
                      </div>
                      <span className="text-xl font-extrabold text-indigo-400">
                        {item.score}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <QuickReactionBar onSendReaction={room.sendReaction} />

              {isHost ? (
                <div className="flex flex-col gap-3 pt-2 sm:flex-row">
                  <button
                    type="button"
                    disabled={!playerCountValid || Boolean(configValidationError)}
                    onClick={handleStartGame}
                    className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3.5 text-base font-bold text-white shadow-lg shadow-indigo-600/25 hover:bg-indigo-500 disabled:opacity-40"
                  >
                    <RefreshCw className="h-5 w-5" />
                    {pt(locale, "playAgainBtn")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      syncro.clearFinishedResult();
                    }}
                    className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-700 bg-slate-800 px-5 py-3.5 text-base font-bold text-slate-100 hover:bg-slate-700"
                  >
                    <Repeat className="h-5 w-5" />
                    {pt(locale, "switchGameInLobbyBtn")}
                  </button>
                  {games.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => {
                        syncro.clearFinishedResult();
                        handleOpenWheel();
                      }}
                      className="flex items-center justify-center gap-2 rounded-2xl border border-indigo-500/40 bg-indigo-500/15 px-5 py-3.5 text-base font-bold text-indigo-300 hover:bg-indigo-500/25"
                    >
                      <Dices className="h-5 w-5" />
                      {pt(locale, "spinWheelBtn")}
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2 pt-2">
                  <p className="text-sm text-slate-400">
                    {pt(locale, "waitingForHostNext")}
                  </p>
                  <button
                    type="button"
                    onClick={() => syncro.clearFinishedResult()}
                    className="rounded-xl border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
                  >
                    {pt(locale, "switchGameInLobbyBtn")}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* PHASE 3: WAITING ROOM LOBBY */}
          {!isInGame && !isShowingResults && (
            <div className="space-y-6">
              {!currentGameDef ? (
                <div className="rounded-3xl border border-dashed border-slate-700 bg-slate-900/90 p-6 sm:p-8">
                  <div className="flex flex-col items-center text-center">
                    <span className="mb-3 flex h-16 w-16 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/15 text-3xl text-indigo-300">
                      <Dices className="h-8 w-8" />
                    </span>
                    <h2 className="text-2xl font-extrabold text-white">
                      {pt(locale, "noGameSelectedTitle")}
                    </h2>
                    <p className="mt-1.5 max-w-md text-sm text-slate-400">
                      {isHost ? pt(locale, "noGameSelectedDesc") : pt(locale, "waitingForHostToChooseGame")}
                    </p>

                    {isHost && (
                      <div className="mt-6 flex flex-wrap justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => setGamePickerOpen(true)}
                          className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3.5 text-base font-bold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
                        >
                          <Repeat className="h-5 w-5" />
                          {pt(locale, "chooseGameBtn")}
                        </button>
                        {games.length >= 2 && (
                          <button
                            type="button"
                            onClick={handleOpenWheel}
                            className="inline-flex items-center gap-2 rounded-2xl border border-indigo-500/40 bg-indigo-500/15 px-6 py-3.5 text-base font-bold text-indigo-300 transition hover:bg-indigo-500/25"
                          >
                            <Dices className="h-5 w-5" />
                            {pt(locale, "spinWheelBtn")}
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-6 flex justify-center">
                    <button
                      type="button"
                      onClick={() => {
                        platformSfx.ready(soundMuted);
                        syncro.toggleReady(!currentPlayer?.isReady);
                      }}
                      className={`w-full max-w-xs rounded-2xl px-5 py-3 text-base font-bold transition ${
                        currentPlayer?.isReady
                          ? "border border-emerald-500/40 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                          : "border border-slate-700 bg-slate-800 text-white hover:bg-slate-700"
                      }`}
                    >
                      {currentPlayer?.isReady ? `✓ ${pt(locale, "unreadyBtn")}` : pt(locale, "readyBtn")}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-4">
                      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-indigo-500/30 bg-indigo-500/15 text-4xl">
                        {currentGameDef.emojiIcon}
                      </span>
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-indigo-400">
                          {pt(locale, "selectedGameHeader")}
                        </span>
                        <h2 className="text-2xl font-extrabold text-white">
                          {currentGameDef.translations[locale].title}
                        </h2>
                        <p className="mt-1 text-sm text-slate-400">
                          {currentGameDef.translations[locale].description}
                        </p>
                      </div>
                    </div>

                    {isHost && games.length > 1 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setGamePickerOpen(true)}
                          className="inline-flex items-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-4 py-2.5 text-sm font-bold text-indigo-300 transition hover:bg-indigo-500/25"
                        >
                          <Repeat className="h-4 w-4" />
                          {pt(locale, "changeGameBtn")}
                        </button>
                        <button
                          type="button"
                          onClick={handleOpenWheel}
                          className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-sm font-bold text-emerald-300 transition hover:bg-emerald-500/25"
                        >
                          <Dices className="h-4 w-4" />
                          {pt(locale, "spinWheelBtn")}
                        </button>
                      </div>
                    )}
                  </div>

                  {currentGameDef.ConfigPanel && (
                    <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
                          <Settings2 className="h-4 w-4 text-indigo-400" />
                          {pt(locale, "gameSettingsHeader")}
                        </span>
                        {!isHost && (
                          <span className="text-xs text-slate-500">
                            {pt(locale, "hostEditingHint")}
                          </span>
                        )}
                      </div>
                      <currentGameDef.ConfigPanel
                        config={mergedConfig}
                        canEdit={isHost}
                        locale={locale}
                        onChange={handleConfigChange}
                      />
                    </div>
                  )}

                  {/* Ready & Start Controls */}
                  <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => {
                        platformSfx.ready(soundMuted);
                        syncro.toggleReady(!currentPlayer?.isReady);
                      }}
                      className={`flex-1 rounded-2xl px-5 py-3.5 text-base font-bold transition ${
                        currentPlayer?.isReady
                          ? "border border-emerald-500/40 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                          : "border border-slate-700 bg-slate-800 text-white hover:bg-slate-700"
                      }`}
                    >
                      {currentPlayer?.isReady ? `✓ ${pt(locale, "unreadyBtn")}` : pt(locale, "readyBtn")}
                    </button>

                    {isHost && (
                      <button
                        type="button"
                        disabled={!playerCountValid || Boolean(configValidationError)}
                        onClick={handleStartGame}
                        className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-6 py-3.5 text-base font-extrabold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-40"
                      >
                        <Play className="h-5 w-5 fill-current" />
                        {pt(locale, "startGameBtn")}
                      </button>
                    )}
                  </div>

                  {configValidationError && (
                    <p className="mt-2.5 text-center text-xs font-semibold text-rose-300">
                      {configValidationError}
                    </p>
                  )}

                  {!playerCountValid && (
                    <p className="mt-2.5 text-center text-xs text-amber-300">
                      {pt(locale, "needMorePlayers", {
                        min: currentGameDef.minPlayers,
                        max: currentGameDef.maxPlayers,
                        current: syncro.players.length,
                      })}
                    </p>
                  )}
                </div>
              )}

              {/* Players List with Host Transfer & Kick */}
              <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-6">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="inline-flex items-center gap-2 text-lg font-bold text-white">
                    <Users className="h-5 w-5 text-indigo-400" />
                    {pt(locale, "playersHeader")} ({syncro.players.length}
                    {currentGameDef ? `/${currentGameDef.maxPlayers}` : ""})
                  </h3>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {syncro.players.map((p) => {
                    const isMe = p.playerId === syncro.playerId;
                    return (
                      <div
                        key={p.playerId}
                        className={`flex items-center justify-between rounded-2xl border p-3.5 ${
                          isMe
                            ? "border-indigo-500/40 bg-indigo-950/20"
                            : "border-slate-800 bg-slate-950/60"
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <AvatarBadge
                            cosmetics={room.playerCosmetics[p.playerId]}
                            fallbackName={p.userName}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-bold text-white">
                                {p.userName ?? p.playerId.slice(0, 6)}
                              </span>
                              {p.isHost && (
                                <span title={pt(locale, "hostBadge")} className="inline-flex shrink-0">
                                  <Crown className="h-4 w-4 text-amber-400" />
                                </span>
                              )}
                              {isMe && (
                                <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-indigo-300">
                                  {pt(locale, "youBadge")}
                                </span>
                              )}
                            </div>
                            <span
                              className={`text-xs font-semibold ${
                                p.isReady ? "text-emerald-400" : "text-slate-500"
                              }`}
                            >
                              {p.isReady ? `● ${pt(locale, "readyBadge")}` : `○ ${pt(locale, "notReadyBadge")}`}
                            </span>
                          </div>
                        </div>

                        {isHost && !isMe && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => syncro.transferOwnership(p.playerId)}
                              title={pt(locale, "makeHostTitle")}
                              className="rounded-lg p-2 text-slate-400 transition hover:bg-amber-500/15 hover:text-amber-300"
                            >
                              <Crown className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => syncro.kickPlayer(p.playerId)}
                              title={pt(locale, "kickPlayerTitle")}
                              className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-500/15 hover:text-rose-400"
                            >
                              <UserMinus className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <QuickReactionBar onSendReaction={room.sendReaction} />
            </div>
          )}
        </div>

        {/* Desktop Chat Sidebar */}
        <div className={isInGame ? "hidden lg:block" : "hidden lg:col-span-4 lg:block"}>
          <div className="sticky top-20 space-y-3">
            <ChatPanel
              locale={locale}
              currentPlayerId={syncro.playerId}
              playerCosmetics={room.playerCosmetics}
              messages={room.chatMessages}
              onSendChat={room.sendChat}
            />
            {isInGame && <QuickReactionBar onSendReaction={room.sendReaction} />}
          </div>
        </div>
      </div>

      {/* Mobile Floating Chat Button + Drawer */}
      <MobileChatDrawer
        open={room.isChatOpenMobile}
        unreadCount={room.unreadChatCount}
        locale={locale}
        currentPlayerId={syncro.playerId}
        playerCosmetics={room.playerCosmetics}
        messages={room.chatMessages}
        onOpen={room.openMobileChat}
        onSendChat={room.sendChat}
      />

      {/* Switch Game Modal */}
      {gamePickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-800 bg-slate-900 p-6 text-white shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-xl font-bold">{pt(locale, "chooseGameModalTitle")}</h3>
              <button
                type="button"
                onClick={() => setGamePickerOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {games.map((g) => {
                const isSelected = g.gameType === currentGameDef?.gameType;
                return (
                  <button
                    key={g.gameType}
                    type="button"
                    onClick={() => handleSwitchGame(g)}
                    className={`flex items-start gap-3.5 rounded-2xl border p-4 text-left transition ${
                      isSelected
                        ? "border-indigo-500 bg-indigo-500/15"
                        : "border-slate-800 bg-slate-950/60 hover:border-slate-700"
                    }`}
                  >
                    <span className="text-3xl">{g.emojiIcon}</span>
                    <div className="flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white">
                          {g.translations[locale].title}
                        </span>
                        {isSelected && (
                          <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold uppercase">
                            {pt(locale, "selectedBadge")}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        {g.translations[locale].tagline}
                      </p>
                      <p className="mt-1.5 text-[11px] font-medium text-slate-500">
                        {pt(locale, "playersRange", { min: g.minPlayers, max: g.maxPlayers })} • {g.estimatedMinutes}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {/* Live Game Wheel Modal */}
      {room.gameWheel?.isOpen && (
        <GameWheelModal
          wheel={room.gameWheel}
          games={games}
          playerCount={syncro.players.length}
          isHost={isHost}
          locale={locale}
          onUpdatePool={(candidates) => void room.updateWheelState(true, candidates)}
          onSpin={(candidates) => void room.spinWheel(candidates)}
          onConfirmWinner={(g) => void handleSwitchGame(g)}
          onClose={() => void room.updateWheelState(false, room.gameWheel?.candidateGameTypes ?? [])}
        />
      )}
    </div>
  );
}
