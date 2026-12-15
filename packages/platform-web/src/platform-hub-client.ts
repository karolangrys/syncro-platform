import * as signalR from "@microsoft/signalr";
import type {
  LobbyChatMessage,
  LobbyReactionEvent,
  PlatformGameWheelState,
  PlatformRoomSnapshot,
  PlayerCosmetics,
} from "./types.js";

interface PlatformHubResult<T> {
  success: boolean;
  data?: T;
  errorCode?: string | null;
  message?: string | null;
}

export interface PlatformSelectionUpdatedEvent {
  lobbyId: string;
  selectedGameType: string;
  draftConfig: Record<string, unknown> | null;
  updatedByPlayerId: string;
}

export interface PlatformCosmeticsUpdatedEvent {
  lobbyId: string;
  playerId: string;
  cosmetics: PlayerCosmetics;
}

export interface PlatformHubClientOptions {
  baseUrl: string;
  getToken: () => Promise<string>;
  onSelectionUpdated?: (evt: PlatformSelectionUpdatedEvent) => void;
  onCosmeticsUpdated?: (evt: PlatformCosmeticsUpdatedEvent) => void;
  onChatMessage?: (msg: LobbyChatMessage) => void;
  onReaction?: (evt: LobbyReactionEvent) => void;
  onWheelUpdated?: (wheel: PlatformGameWheelState) => void;
}

export class PlatformHubClient {
  private connection: signalR.HubConnection;

  constructor(options: PlatformHubClientOptions) {
    const cleanBase = options.baseUrl.replace(/\/+$/, "");
    this.connection = new signalR.HubConnectionBuilder()
      .withUrl(`${cleanBase}/syncro/platform`, {
        accessTokenFactory: () => options.getToken(),
      })
      .withAutomaticReconnect()
      .build();

    this.connection.on("SelectionUpdated", (evt: PlatformSelectionUpdatedEvent) => {
      options.onSelectionUpdated?.(evt);
    });
    this.connection.on("CosmeticsUpdated", (evt: PlatformCosmeticsUpdatedEvent) => {
      options.onCosmeticsUpdated?.(evt);
    });
    this.connection.on("ChatMessageReceived", (msg: LobbyChatMessage) => {
      options.onChatMessage?.(msg);
    });
    this.connection.on("ReactionReceived", (evt: LobbyReactionEvent) => {
      options.onReaction?.(evt);
    });
    this.connection.on("WheelUpdated", (wheel: PlatformGameWheelState) => {
      options.onWheelUpdated?.(wheel);
    });
  }

  async connect(): Promise<void> {
    await this.connection.start();
  }

  async disconnect(): Promise<void> {
    await this.connection.stop();
  }

  onReconnected(cb: () => void): void {
    this.connection.onreconnected(() => cb());
  }

  async joinRoom(params: {
    lobbyId: string;
    cosmetics: PlayerCosmetics;
    initialGameType?: string | null;
    initialDraftConfig?: Record<string, unknown> | null;
  }): Promise<PlatformRoomSnapshot | null> {
    const res = await this.connection.invoke<PlatformHubResult<PlatformRoomSnapshot>>("JoinRoom", {
      lobbyId: params.lobbyId,
      cosmetics: params.cosmetics,
      initialGameType: params.initialGameType ?? null,
      initialDraftConfig: params.initialDraftConfig ?? null,
    });
    return res.success && res.data ? res.data : null;
  }

  async updateSelection(
    lobbyId: string,
    selectedGameType: string,
    draftConfig?: Record<string, unknown> | null,
  ): Promise<boolean> {
    const res = await this.connection.invoke<PlatformHubResult<PlatformSelectionUpdatedEvent>>(
      "UpdateSelection",
      {
        lobbyId,
        selectedGameType,
        draftConfig: draftConfig ?? null,
      },
    );
    return res.success;
  }

  async updateCosmetics(
    lobbyId: string,
    avatarId: string,
    avatarColor: string,
  ): Promise<boolean> {
    const res = await this.connection.invoke<PlatformHubResult<PlatformCosmeticsUpdatedEvent>>(
      "UpdateCosmetics",
      {
        lobbyId,
        avatarId,
        avatarColor,
      },
    );
    return res.success;
  }

  async sendChat(lobbyId: string, text: string): Promise<boolean> {
    const res = await this.connection.invoke<PlatformHubResult<LobbyChatMessage>>("SendChat", {
      lobbyId,
      text,
    });
    return res.success;
  }

  async sendReaction(lobbyId: string, emoji: string): Promise<boolean> {
    const res = await this.connection.invoke<PlatformHubResult<LobbyReactionEvent>>(
      "SendReaction",
      {
        lobbyId,
        emoji,
      },
    );
    return res.success;
  }

  async updateWheelState(
    lobbyId: string,
    isOpen: boolean,
    candidateGameTypes: string[],
  ): Promise<PlatformGameWheelState | null> {
    const res = await this.connection.invoke<PlatformHubResult<PlatformGameWheelState>>(
      "UpdateWheelState",
      {
        lobbyId,
        isOpen,
        candidateGameTypes,
      },
    );
    return res.success && res.data ? res.data : null;
  }

  async spinGameWheel(
    lobbyId: string,
    candidateGameTypes: string[],
  ): Promise<PlatformGameWheelState | null> {
    const res = await this.connection.invoke<PlatformHubResult<PlatformGameWheelState>>(
      "SpinGameWheel",
      {
        lobbyId,
        candidateGameTypes,
      },
    );
    return res.success && res.data ? res.data : null;
  }
}
