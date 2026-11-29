using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Options;
using Syncro.Contracts;
using Syncro.Persistence.Abstractions;
using Syncro.Runtime.Abstractions;
using Syncro.Server;
using Syncro.Server.Abstractions;
using SyncroPlatform.Abstractions;
using SyncroPlatform.Server.Persistence;
using SyncroPlatform.Server.Services;

namespace SyncroPlatform.Server.Hubs;

public static class PlatformGroups
{
    public static string Room(Guid lobbyId) => $"platform:room:{lobbyId}";
}

[Authorize(Policy = SyncroAuthenticationDefaults.HubAuthorizationPolicy)]
public sealed class PlatformHub : Hub
{
    private const int MaxChatMessageLength = 300;
    private const int MaxChatHistoryCount = 50;
    private const int MaxAvatarFieldLength = 32;
    private const int MaxEmojiLength = 12;

    private static readonly HashSet<string> AllowedReactionEmojis = new(StringComparer.Ordinal)
    {
        "👏", "😂", "🔥", "🤔", "💀", "🎉", "❤️", "👀", "🚀", "😎"
    };

    private readonly IPlatformRoomStore _roomStore;
    private readonly ILobbyHostStore _hostStore;
    private readonly ILobbyPlayerDirectory _playerDirectory;
    private readonly ILobbyBanStore _banStore;
    private readonly IEnumerable<IGameLifecycle> _games;
    private readonly PlatformRateLimiter _rateLimiter;
    private readonly TimeProvider _timeProvider;
    private readonly TimeSpan _lobbyTtl;

    public PlatformHub(
        IPlatformRoomStore roomStore,
        ILobbyHostStore hostStore,
        ILobbyPlayerDirectory playerDirectory,
        ILobbyBanStore banStore,
        IEnumerable<IGameLifecycle> games,
        PlatformRateLimiter rateLimiter,
        TimeProvider timeProvider,
        IOptions<SyncroOptions> syncroOptions)
    {
        _roomStore = roomStore;
        _hostStore = hostStore;
        _playerDirectory = playerDirectory;
        _banStore = banStore;
        _games = games;
        _rateLimiter = rateLimiter;
        _timeProvider = timeProvider;
        _lobbyTtl = syncroOptions.Value.LobbyTtl;
    }

    private string PlayerId =>
        Context.User?.FindFirst(ClaimTypes.NameIdentifier)?.Value
        ?? Context.User?.FindFirst(SyncroClaimTypes.PlayerId)?.Value
        ?? throw new HubException("Missing player identity claim.");

    private string? TokenUserName =>
        Context.User?.FindFirst(SyncroClaimTypes.UserName)?.Value;

    private Guid? TokenLobbyId
    {
        get
        {
            var raw = Context.User?.FindFirst(SyncroClaimTypes.LobbyId)?.Value;
            return Guid.TryParse(raw, out var id) ? id : null;
        }
    }

    [HubMethodName("JoinRoom")]
    public async Task<PlatformHubResult<PlatformRoomSnapshot>> JoinRoom(JoinPlatformRoomRequest request)
    {
        var ct = Context.ConnectionAborted;
        var playerId = PlayerId;

        if (TokenLobbyId != request.LobbyId)
            return PlatformHubResult<PlatformRoomSnapshot>.Fail("UNAUTHORIZED", "Token does not match target lobby.");

        if (await _banStore.IsPlayerBannedAsync(request.LobbyId, playerId, ct))
            return PlatformHubResult<PlatformRoomSnapshot>.Fail("BANNED", "You were removed from this lobby.");

        var selectedGame = ResolveValidGame(request.InitialGameType) ?? _games.FirstOrDefault();
        var defaultGameType = selectedGame?.GameType;
        var defaultConfig = request.InitialDraftConfig
            ?? (selectedGame as IPlatformGameMetadata)?.GetDefaultConfigElement();

        await Groups.AddToGroupAsync(Context.ConnectionId, PlatformGroups.Room(request.LobbyId), ct);

        var snapshot = await _roomStore.GetOrCreateAsync(
            request.LobbyId,
            defaultGameType,
            defaultConfig,
            _lobbyTtl,
            ct);

        if (request.Cosmetics is not null && IsValidCosmetics(request.Cosmetics))
        {
            var normalized = NormalizeCosmetics(request.Cosmetics);
            var updated = await _roomStore.SetCosmeticsAsync(request.LobbyId, playerId, normalized, _lobbyTtl, ct);
            await Clients.OthersInGroup(PlatformGroups.Room(request.LobbyId))
                .SendAsync("CosmeticsUpdated", updated, ct);

            var mergedCosmetics = new Dictionary<string, PlayerCosmetics>(snapshot.PlayerCosmetics, StringComparer.Ordinal)
            {
                [playerId] = normalized,
            };
            snapshot = snapshot with { PlayerCosmetics = mergedCosmetics };
        }

        return PlatformHubResult<PlatformRoomSnapshot>.Ok(snapshot);
    }

    [HubMethodName("UpdateSelection")]
    public async Task<PlatformHubResult<PlatformSelectionUpdated>> UpdateSelection(UpdateSelectionRequest request)
    {
        var ct = Context.ConnectionAborted;
        var playerId = PlayerId;

        if (TokenLobbyId != request.LobbyId)
            return PlatformHubResult<PlatformSelectionUpdated>.Fail("UNAUTHORIZED", "Token does not match target lobby.");

        var hostId = await _hostStore.GetHostAsync(request.LobbyId, ct);
        if (!string.Equals(hostId, playerId, StringComparison.Ordinal))
            return PlatformHubResult<PlatformSelectionUpdated>.Fail("NOT_HOST", "Only the lobby owner can change the game or settings.");

        var game = ResolveValidGame(request.SelectedGameType);
        if (game is null)
            return PlatformHubResult<PlatformSelectionUpdated>.Fail("UNKNOWN_GAME", $"Unknown game type '{request.SelectedGameType}'.");

        var draftConfig = request.DraftConfig
            ?? (game as IPlatformGameMetadata)?.GetDefaultConfigElement();

        var updated = await _roomStore.SetSelectionAsync(
            request.LobbyId,
            game.GameType,
            draftConfig,
            playerId,
            _lobbyTtl,
            ct);

        await Clients.Group(PlatformGroups.Room(request.LobbyId))
            .SendAsync("SelectionUpdated", updated, ct);

        return PlatformHubResult<PlatformSelectionUpdated>.Ok(updated);
    }

    [HubMethodName("UpdateCosmetics")]
    public async Task<PlatformHubResult<PlatformCosmeticsUpdated>> UpdateCosmetics(UpdateCosmeticsRequest request)
    {
        var ct = Context.ConnectionAborted;
        var playerId = PlayerId;

        if (TokenLobbyId != request.LobbyId)
            return PlatformHubResult<PlatformCosmeticsUpdated>.Fail("UNAUTHORIZED", "Token does not match target lobby.");

        var raw = new PlayerCosmetics(request.AvatarId, request.AvatarColor);
        if (!IsValidCosmetics(raw))
            return PlatformHubResult<PlatformCosmeticsUpdated>.Fail("INVALID_COSMETICS", "Invalid avatar or color.");

        var updated = await _roomStore.SetCosmeticsAsync(
            request.LobbyId,
            playerId,
            NormalizeCosmetics(raw),
            _lobbyTtl,
            ct);

        await Clients.Group(PlatformGroups.Room(request.LobbyId))
            .SendAsync("CosmeticsUpdated", updated, ct);

        return PlatformHubResult<PlatformCosmeticsUpdated>.Ok(updated);
    }

    [HubMethodName("SendChat")]
    public async Task<PlatformHubResult<LobbyChatMessage>> SendChat(SendChatRequest request)
    {
        var ct = Context.ConnectionAborted;
        var playerId = PlayerId;

        if (TokenLobbyId != request.LobbyId)
            return PlatformHubResult<LobbyChatMessage>.Fail("UNAUTHORIZED", "Token does not match target lobby.");

        if (await _banStore.IsPlayerBannedAsync(request.LobbyId, playerId, ct))
            return PlatformHubResult<LobbyChatMessage>.Fail("BANNED", "You were removed from this lobby.");

        var text = request.Text?.Trim() ?? string.Empty;
        if (text.Length == 0 || text.Length > MaxChatMessageLength)
            return PlatformHubResult<LobbyChatMessage>.Fail("INVALID_MESSAGE", $"Message must be between 1 and {MaxChatMessageLength} characters.");

        if (!_rateLimiter.TryAcquire("chat", playerId, maxRequests: 6, window: TimeSpan.FromSeconds(5)))
            return PlatformHubResult<LobbyChatMessage>.Fail("RATE_LIMITED", "Slow down a bit before sending more messages.");

        var displayName = await ResolveDisplayNameAsync(request.LobbyId, playerId, ct);
        var message = new LobbyChatMessage(
            Id: Guid.NewGuid(),
            PlayerId: playerId,
            UserName: displayName,
            Text: text,
            SentAtUtc: _timeProvider.GetUtcNow());

        await _roomStore.AppendChatAsync(request.LobbyId, message, MaxChatHistoryCount, _lobbyTtl, ct);
        await Clients.Group(PlatformGroups.Room(request.LobbyId))
            .SendAsync("ChatMessageReceived", message, ct);

        return PlatformHubResult<LobbyChatMessage>.Ok(message);
    }

    [HubMethodName("SendReaction")]
    public async Task<PlatformHubResult<LobbyReactionEvent>> SendReaction(SendReactionRequest request)
    {
        var ct = Context.ConnectionAborted;
        var playerId = PlayerId;

        if (TokenLobbyId != request.LobbyId)
            return PlatformHubResult<LobbyReactionEvent>.Fail("UNAUTHORIZED", "Token does not match target lobby.");

        if (await _banStore.IsPlayerBannedAsync(request.LobbyId, playerId, ct))
            return PlatformHubResult<LobbyReactionEvent>.Fail("BANNED", "You were removed from this lobby.");

        var emoji = request.Emoji?.Trim() ?? string.Empty;
        if (emoji.Length == 0 || emoji.Length > MaxEmojiLength || !AllowedReactionEmojis.Contains(emoji))
            return PlatformHubResult<LobbyReactionEvent>.Fail("INVALID_EMOJI", "Unsupported reaction emoji.");

        if (!_rateLimiter.TryAcquire("reaction", playerId, maxRequests: 8, window: TimeSpan.FromSeconds(4)))
            return PlatformHubResult<LobbyReactionEvent>.Fail("RATE_LIMITED", "Too many reactions.");

        var displayName = await ResolveDisplayNameAsync(request.LobbyId, playerId, ct);
        var reaction = new LobbyReactionEvent(
            Id: Guid.NewGuid(),
            PlayerId: playerId,
            UserName: displayName,
            Emoji: emoji,
            SentAtUtc: _timeProvider.GetUtcNow());

        await Clients.Group(PlatformGroups.Room(request.LobbyId))
            .SendAsync("ReactionReceived", reaction, ct);

        return PlatformHubResult<LobbyReactionEvent>.Ok(reaction);
    }

    private IGameLifecycle? ResolveValidGame(string? gameType)
    {
        if (string.IsNullOrWhiteSpace(gameType))
            return null;
        return _games.FirstOrDefault(g => string.Equals(g.GameType, gameType, StringComparison.OrdinalIgnoreCase));
    }

    private async Task<string> ResolveDisplayNameAsync(Guid lobbyId, string playerId, CancellationToken ct)
    {
        var lobbyPlayer = await _playerDirectory.GetPlayerAsync(lobbyId, playerId, ct);
        if (!string.IsNullOrWhiteSpace(lobbyPlayer?.UserName))
            return lobbyPlayer.UserName!;
        if (!string.IsNullOrWhiteSpace(TokenUserName))
            return TokenUserName!;
        return playerId[..Math.Min(6, playerId.Length)];
    }

    private static bool IsValidCosmetics(PlayerCosmetics cosmetics) =>
        !string.IsNullOrWhiteSpace(cosmetics.AvatarId) &&
        cosmetics.AvatarId.Trim().Length <= MaxAvatarFieldLength &&
        !string.IsNullOrWhiteSpace(cosmetics.AvatarColor) &&
        cosmetics.AvatarColor.Trim().Length <= MaxAvatarFieldLength;

    private static PlayerCosmetics NormalizeCosmetics(PlayerCosmetics cosmetics) =>
        new(cosmetics.AvatarId.Trim(), cosmetics.AvatarColor.Trim());
}
