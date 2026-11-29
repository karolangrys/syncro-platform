import { useCallback, useEffect, useMemo, useState } from "react";
import { GameRegistry } from "@syncro/client";
import { SyncroProvider, useSyncro, useSyncroStore } from "@syncro/react";
import { usePreferencesStore } from "./store/preferences-store.js";
import type { PlatformBrandConfig, PlatformGameDefinition } from "./types.js";
import { TopBar } from "./components/TopBar.js";
import { ProfileModal } from "./components/ProfileModal.js";
import { HomeScreen } from "./components/HomeScreen.js";
import { JoinInviteScreen } from "./components/JoinInviteScreen.js";
import { LobbyRoomScreen } from "./components/LobbyRoomScreen.js";

type RouteState =
  | { name: "home" }
  | { name: "join"; inviteCode: string }
  | { name: "lobby"; lobbyId: string };

function parsePathname(pathname: string): RouteState {
  const clean = pathname.replace(/\/+$/, "") || "/";
  const joinMatch = /^\/join\/([^/]+)$/i.exec(clean);
  if (joinMatch?.[1]) {
    return { name: "join", inviteCode: decodeURIComponent(joinMatch[1]).toUpperCase() };
  }
  const lobbyMatch = /^\/lobby\/([^/]+)$/i.exec(clean);
  if (lobbyMatch?.[1]) {
    return { name: "lobby", lobbyId: decodeURIComponent(lobbyMatch[1]) };
  }
  return { name: "home" };
}

export interface SyncroPlatformAppProps {
  games: PlatformGameDefinition[];
  directoryBaseUrl?: string;
  brand?: PlatformBrandConfig;
}

function PlatformShell({
  games,
  directoryBaseUrl,
  brand,
}: Required<Pick<SyncroPlatformAppProps, "games" | "directoryBaseUrl">> & {
  brand?: PlatformBrandConfig;
}) {
  const syncro = useSyncro();
  const locale = usePreferencesStore((s) => s.locale);
  const nickname = usePreferencesStore((s) => s.nickname);
  const setPendingGameType = usePreferencesStore((s) => s.setPendingGameType);

  const [route, setRoute] = useState<RouteState>(() =>
    typeof window !== "undefined" ? parsePathname(window.location.pathname) : { name: "home" },
  );
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    | { type: "create"; gameType?: string }
    | null
  >(null);
  const [isBusy, setIsBusy] = useState(false);

  const navigate = useCallback((path: string) => {
    if (typeof window !== "undefined" && window.location.pathname !== path) {
      window.history.pushState({}, "", path);
    }
    setRoute(parsePathname(path));
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parsePathname(window.location.pathname));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const executeCreateRoom = useCallback(
    async (userNickname: string, initialGameType?: string) => {
      setIsBusy(true);
      try {
        syncro.clearError();
        setPendingGameType(initialGameType ?? games[0]?.gameType ?? null);
        await syncro.createLobby(userNickname);
        const createdId = useSyncroStore.getState().lobbyId;
        if (createdId) {
          navigate(`/lobby/${createdId}`);
        }
      } finally {
        setIsBusy(false);
      }
    },
    [games, navigate, setPendingGameType, syncro],
  );

  const handleRequestCreateRoom = useCallback(
    (initialGameType?: string) => {
      if (!nickname || nickname.trim().length < 2) {
        setPendingAction({ type: "create", gameType: initialGameType });
        setProfileModalOpen(true);
        return;
      }
      executeCreateRoom(nickname, initialGameType);
    },
    [executeCreateRoom, nickname],
  );

  const handleJoinCodeFromHome = useCallback(
    (inviteCode: string) => {
      navigate(`/join/${encodeURIComponent(inviteCode.trim().toUpperCase())}`);
    },
    [navigate],
  );

  const handleConfirmJoin = useCallback(
    async (inviteCode: string, userNickname: string) => {
      setIsBusy(true);
      try {
        syncro.clearError();
        await syncro.joinByInviteCode(inviteCode, userNickname);
        const joinedId = useSyncroStore.getState().lobbyId;
        if (joinedId) {
          navigate(`/lobby/${joinedId}`);
        }
      } finally {
        setIsBusy(false);
      }
    },
    [navigate, syncro],
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <TopBar
        brand={brand}
        onNavigateHome={() => navigate("/")}
        onOpenProfile={() => {
          setPendingAction(null);
          setProfileModalOpen(true);
        }}
      />

      <main>
        {route.name === "home" && (
          <HomeScreen
            games={games}
            locale={locale}
            isBusy={isBusy}
            errorMessage={syncro.lastError}
            onCreateRoom={handleRequestCreateRoom}
            onJoinCode={handleJoinCodeFromHome}
          />
        )}

        {route.name === "join" && (
          <JoinInviteScreen
            inviteCode={route.inviteCode}
            directoryBaseUrl={directoryBaseUrl}
            games={games}
            locale={locale}
            isBusy={isBusy}
            errorMessage={syncro.lastError}
            onJoinConfirmed={handleConfirmJoin}
            onCancel={() => navigate("/")}
          />
        )}

        {route.name === "lobby" && (
          <LobbyRoomScreen
            lobbyId={route.lobbyId}
            games={games}
            locale={locale}
            onExitToHome={() => navigate("/")}
          />
        )}
      </main>

      <ProfileModal
        open={profileModalOpen}
        onClose={() => {
          setProfileModalOpen(false);
          setPendingAction(null);
        }}
        onSaved={(savedNickname) => {
          if (pendingAction?.type === "create") {
            const gameType = pendingAction.gameType;
            setPendingAction(null);
            executeCreateRoom(savedNickname, gameType);
          }
        }}
      />
    </div>
  );
}

export function SyncroPlatformApp({
  games,
  directoryBaseUrl = "",
  brand,
}: SyncroPlatformAppProps) {
  const registry = useMemo(() => {
    const reg = new GameRegistry();
    for (const g of games) {
      reg.register(g.gameType, {
        publicState: g.publicStateSchema,
        privateState: g.privateStateSchema,
      });
    }
    return reg;
  }, [games]);

  const resolvedBaseUrl = useMemo(() => {
    if (directoryBaseUrl) return directoryBaseUrl;
    if (typeof window !== "undefined") return window.location.origin;
    return "http://localhost:5000";
  }, [directoryBaseUrl]);

  return (
    <SyncroProvider registry={registry} directoryBaseUrl={resolvedBaseUrl}>
      <PlatformShell
        games={games}
        directoryBaseUrl={resolvedBaseUrl}
        brand={brand}
      />
    </SyncroProvider>
  );
}
