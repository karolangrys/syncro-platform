import { useCallback, useEffect, useRef, useState } from "react";
import { useSyncroContext, useSyncroStore } from "@syncro/react";
import { PlatformHubClient } from "../platform-hub-client.js";
import { usePreferencesStore } from "../store/preferences-store.js";
import { platformSfx } from "../sfx.js";
import type {
  LobbyChatMessage,
  LobbyReactionEvent,
  PlatformGameDefinition,
  PlatformGameWheelState,
  PlayerCosmetics,
} from "../types.js";

export interface FloatingReaction extends LobbyReactionEvent {
  offsetX: number;
}

export function usePlatformRoom(games: PlatformGameDefinition[]) {
  const { directoryClient, tokenLeaseRef } = useSyncroContext();
  const lobbyId = useSyncroStore((s) => s.lobbyId);
  const serverBaseUrl = useSyncroStore((s) => s.serverBaseUrl);
  const connectionStatus = useSyncroStore((s) => s.connectionStatus);
  const userName = useSyncroStore((s) => s.userName);

  const avatarId = usePreferencesStore((s) => s.avatarId);
  const avatarColor = usePreferencesStore((s) => s.avatarColor);
  const soundMuted = usePreferencesStore((s) => s.soundMuted);

  const clientRef = useRef<PlatformHubClient | null>(null);

  const [selectedGameType, setSelectedGameType] = useState<string | null>(null);
  const [draftConfig, setDraftConfig] = useState<Record<string, unknown> | null>(null);
  const [gameWheel, setGameWheel] = useState<PlatformGameWheelState | null>(null);
  const [playerCosmetics, setPlayerCosmetics] = useState<Record<string, PlayerCosmetics>>({});
  const [chatMessages, setChatMessages] = useState<LobbyChatMessage[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [isChatOpenMobile, setIsChatOpenMobile] = useState(false);
  const [floatingReactions, setFloatingReactions] = useState<FloatingReaction[]>([]);

  const isChatOpenMobileRef = useRef(isChatOpenMobile);
  isChatOpenMobileRef.current = isChatOpenMobile;

  const soundMutedRef = useRef(soundMuted);
  soundMutedRef.current = soundMuted;

  useEffect(() => {
    if (!lobbyId || !serverBaseUrl || connectionStatus !== "connected") {
      return;
    }

    let cancelled = false;

    const getToken = async (): Promise<string> => {
      const lease = tokenLeaseRef.current;
      if (lease && Date.now() < lease.expiresAtMs - 25_000) {
        return lease.token;
      }
      const refreshed = await directoryClient.getServer({
        lobbyId,
        userName: userName ?? undefined,
      });
      const expiresAtMs = Date.parse(refreshed.connection.expiresUtc);
      tokenLeaseRef.current = {
        token: refreshed.connection.connectionToken,
        expiresAtMs: Number.isNaN(expiresAtMs) ? Date.now() + 60_000 : expiresAtMs,
      };
      return refreshed.connection.connectionToken;
    };

    const client = new PlatformHubClient({
      baseUrl: serverBaseUrl,
      getToken,
      onSelectionUpdated: (evt) => {
        if (cancelled) return;
        setSelectedGameType(evt.selectedGameType);
        setDraftConfig(evt.draftConfig ?? null);
      },
      onCosmeticsUpdated: (evt) => {
        if (cancelled) return;
        setPlayerCosmetics((prev) => ({
          ...prev,
          [evt.playerId]: evt.cosmetics,
        }));
      },
      onChatMessage: (msg) => {
        if (cancelled) return;
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          const next = [...prev, msg];
          return next.length > 50 ? next.slice(next.length - 50) : next;
        });
        if (!isChatOpenMobileRef.current) {
          setUnreadChatCount((c) => c + 1);
        }
        platformSfx.chat(soundMutedRef.current);
      },
      onReaction: (evt) => {
        if (cancelled) return;
        const floating: FloatingReaction = {
          ...evt,
          offsetX: 15 + Math.floor(Math.random() * 70),
        };
        setFloatingReactions((prev) => [...prev.slice(-14), floating]);
        platformSfx.reaction(soundMutedRef.current);
        setTimeout(() => {
          setFloatingReactions((prev) => prev.filter((r) => r.id !== evt.id));
        }, 2400);
      },
      onWheelUpdated: (wheel) => {
        if (cancelled) return;
        setGameWheel(wheel);
      },
    });

    clientRef.current = client;

    const join = async () => {
      try {
        await client.connect();
        if (cancelled) return;

        const pendingType = usePreferencesStore.getState().pendingGameType;
        const initialDef = pendingType
          ? games.find((g) => g.gameType === pendingType) ?? null
          : null;
        if (pendingType) {
          usePreferencesStore.getState().setPendingGameType(null);
        }

        const prefs = usePreferencesStore.getState();
        const snap = await client.joinRoom({
          lobbyId,
          cosmetics: {
            avatarId: prefs.avatarId,
            avatarColor: prefs.avatarColor,
          },
          initialGameType: initialDef?.gameType ?? null,
          initialDraftConfig: initialDef
            ? (initialDef.defaultConfig as Record<string, unknown>)
            : null,
        });

        if (cancelled || !snap) return;
        setSelectedGameType(snap.selectedGameType ?? null);
        setDraftConfig(snap.draftConfig ?? null);
        setGameWheel(snap.gameWheel ?? null);
        setPlayerCosmetics(snap.playerCosmetics ?? {});
        setChatMessages(snap.chatMessages ?? []);
      } catch {
        // Reconnection is handled automatically by SignalR
      }
    };

    client.onReconnected(() => {
      const prefs = usePreferencesStore.getState();
      client
        .joinRoom({
          lobbyId,
          cosmetics: { avatarId: prefs.avatarId, avatarColor: prefs.avatarColor },
        })
        .then((snap) => {
          if (!cancelled && snap) {
            setSelectedGameType(snap.selectedGameType ?? null);
            setDraftConfig(snap.draftConfig ?? null);
            setGameWheel(snap.gameWheel ?? null);
            setPlayerCosmetics(snap.playerCosmetics ?? {});
            setChatMessages(snap.chatMessages ?? []);
          }
        })
        .catch(() => {});
    });

    join();

    return () => {
      cancelled = true;
      clientRef.current = null;
      client.disconnect().catch(() => {});
    };
  }, [lobbyId, serverBaseUrl, connectionStatus, directoryClient, tokenLeaseRef, userName, games]);

  // Sync live cosmetics changes if user edits profile while inside a lobby
  useEffect(() => {
    if (!lobbyId || !clientRef.current) return;
    clientRef.current.updateCosmetics(lobbyId, avatarId, avatarColor).catch(() => {});
  }, [lobbyId, avatarId, avatarColor]);

  const updateSelection = useCallback(
    async (nextGameType: string, nextConfig?: Record<string, unknown> | null) => {
      if (!lobbyId || !clientRef.current) return;
      setSelectedGameType(nextGameType);
      if (nextConfig !== undefined) {
        setDraftConfig(nextConfig);
      }
      await clientRef.current.updateSelection(lobbyId, nextGameType, nextConfig);
    },
    [lobbyId],
  );

  const sendChat = useCallback(
    async (text: string) => {
      if (!lobbyId || !clientRef.current) return false;
      return await clientRef.current.sendChat(lobbyId, text);
    },
    [lobbyId],
  );

  const sendReaction = useCallback(
    async (emoji: string) => {
      if (!lobbyId || !clientRef.current) return false;
      return await clientRef.current.sendReaction(lobbyId, emoji);
    },
    [lobbyId],
  );

  const openMobileChat = useCallback((open: boolean) => {
    setIsChatOpenMobile(open);
    if (open) {
      setUnreadChatCount(0);
    }
  }, []);

  const updateWheelState = useCallback(
    async (isOpen: boolean, candidateGameTypes: string[]) => {
      if (!lobbyId || !clientRef.current) return null;
      return await clientRef.current.updateWheelState(lobbyId, isOpen, candidateGameTypes);
    },
    [lobbyId],
  );

  const spinWheel = useCallback(
    async (candidateGameTypes: string[]) => {
      if (!lobbyId || !clientRef.current) return null;
      return await clientRef.current.spinGameWheel(lobbyId, candidateGameTypes);
    },
    [lobbyId],
  );

  return {
    selectedGameType,
    draftConfig,
    gameWheel,
    playerCosmetics,
    chatMessages,
    unreadChatCount,
    isChatOpenMobile,
    floatingReactions,
    updateSelection,
    sendChat,
    sendReaction,
    openMobileChat,
    updateWheelState,
    spinWheel,
  };
}
