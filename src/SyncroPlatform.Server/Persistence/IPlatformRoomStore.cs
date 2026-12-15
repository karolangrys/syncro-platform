using System.Text.Json;
using SyncroPlatform.Abstractions;

namespace SyncroPlatform.Server.Persistence;

public interface IPlatformRoomStore
{
    Task<PlatformRoomSnapshot> GetOrCreateAsync(
        Guid lobbyId,
        string? defaultGameType,
        JsonElement? defaultConfig,
        TimeSpan ttl,
        CancellationToken ct = default);

    Task<PlatformRoomSnapshot?> GetAsync(
        Guid lobbyId,
        CancellationToken ct = default);

    Task<PlatformSelectionUpdated> SetSelectionAsync(
        Guid lobbyId,
        string selectedGameType,
        JsonElement? draftConfig,
        string updatedByPlayerId,
        TimeSpan ttl,
        CancellationToken ct = default);

    Task<PlatformCosmeticsUpdated> SetCosmeticsAsync(
        Guid lobbyId,
        string playerId,
        PlayerCosmetics cosmetics,
        TimeSpan ttl,
        CancellationToken ct = default);

    Task AppendChatAsync(
        Guid lobbyId,
        LobbyChatMessage message,
        int maxMessages,
        TimeSpan ttl,
        CancellationToken ct = default);

    Task<PlatformGameWheelState> SetWheelStateAsync(
        Guid lobbyId,
        PlatformGameWheelState wheel,
        TimeSpan ttl,
        CancellationToken ct = default);
}
