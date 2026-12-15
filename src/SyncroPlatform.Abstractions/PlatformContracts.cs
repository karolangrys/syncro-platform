using System.Text.Json;

namespace SyncroPlatform.Abstractions;

public sealed record PlayerCosmetics(
    string AvatarId,
    string AvatarColor);

public sealed record LobbyChatMessage(
    Guid Id,
    string PlayerId,
    string UserName,
    string Text,
    DateTimeOffset SentAtUtc);

public sealed record LobbyReactionEvent(
    Guid Id,
    string PlayerId,
    string UserName,
    string Emoji,
    DateTimeOffset SentAtUtc);

public sealed record PlatformGameWheelState(
    bool IsOpen,
    IReadOnlyList<string> CandidateGameTypes,
    Guid? SpinId,
    DateTimeOffset? SpinStartedAtUtc,
    int SpinDurationMs,
    string? WinnerGameType,
    double TargetRotationDeg);

public sealed record PlatformRoomSnapshot(
    Guid LobbyId,
    string? SelectedGameType,
    JsonElement? DraftConfig,
    IReadOnlyDictionary<string, PlayerCosmetics> PlayerCosmetics,
    IReadOnlyList<LobbyChatMessage> ChatMessages,
    PlatformGameWheelState? GameWheel = null);

public sealed record PlatformSelectionUpdated(
    Guid LobbyId,
    string SelectedGameType,
    JsonElement? DraftConfig,
    string UpdatedByPlayerId);

public sealed record PlatformCosmeticsUpdated(
    Guid LobbyId,
    string PlayerId,
    PlayerCosmetics Cosmetics);

public sealed record PlatformGameCatalogItem(
    string GameType,
    int MinPlayers,
    int MaxPlayers,
    bool SpectatingAllowed,
    JsonElement? DefaultConfig);

public sealed record PlatformInvitePreview(
    bool Exists,
    string InviteCode,
    int PlayerCount,
    string? HostUserName,
    string? SelectedGameType,
    bool IsGameInProgress);

public sealed record JoinPlatformRoomRequest(
    Guid LobbyId,
    PlayerCosmetics? Cosmetics = null,
    string? InitialGameType = null,
    JsonElement? InitialDraftConfig = null);

public sealed record UpdateSelectionRequest(
    Guid LobbyId,
    string SelectedGameType,
    JsonElement? DraftConfig = null);

public sealed record UpdateWheelStateRequest(
    Guid LobbyId,
    bool IsOpen,
    IReadOnlyList<string> CandidateGameTypes);

public sealed record SpinGameWheelRequest(
    Guid LobbyId,
    IReadOnlyList<string> CandidateGameTypes);

public sealed record UpdateCosmeticsRequest(
    Guid LobbyId,
    string AvatarId,
    string AvatarColor);

public sealed record SendChatRequest(
    Guid LobbyId,
    string Text);

public sealed record SendReactionRequest(
    Guid LobbyId,
    string Emoji);

public sealed record PlatformHubResult<T>(
    bool Success,
    T? Data = default,
    string? ErrorCode = null,
    string? Message = null)
{
    public static PlatformHubResult<T> Ok(T data) => new(true, data);
    public static PlatformHubResult<T> Fail(string code, string message) => new(false, default, code, message);
}
