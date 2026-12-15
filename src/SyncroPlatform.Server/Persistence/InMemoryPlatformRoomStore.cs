using System.Collections.Concurrent;
using System.Text.Json;
using SyncroPlatform.Abstractions;

namespace SyncroPlatform.Server.Persistence;

public sealed class InMemoryPlatformRoomStore : IPlatformRoomStore
{
    private sealed class RoomEntry
    {
        public readonly object Sync = new();
        public string? SelectedGameType;
        public JsonElement? DraftConfig;
        public readonly Dictionary<string, PlayerCosmetics> Cosmetics = new(StringComparer.Ordinal);
        public readonly LinkedList<LobbyChatMessage> Chat = new();
        public PlatformGameWheelState? GameWheel;
        public DateTimeOffset ExpiresAtUtc;
    }

    private readonly ConcurrentDictionary<Guid, RoomEntry> _rooms = new();
    private readonly TimeProvider _timeProvider;
    private long _operationCounter;

    public InMemoryPlatformRoomStore(TimeProvider timeProvider)
    {
        _timeProvider = timeProvider;
    }

    public Task<PlatformRoomSnapshot> GetOrCreateAsync(
        Guid lobbyId,
        string? defaultGameType,
        JsonElement? defaultConfig,
        TimeSpan ttl,
        CancellationToken ct = default)
    {
        MaybePruneExpired();
        var now = _timeProvider.GetUtcNow();
        var entry = _rooms.GetOrAdd(lobbyId, _ => new RoomEntry
        {
            SelectedGameType = defaultGameType,
            DraftConfig = defaultConfig,
            ExpiresAtUtc = now.Add(ttl),
        });

        lock (entry.Sync)
        {
            if (entry.ExpiresAtUtc <= now)
            {
                entry.SelectedGameType = defaultGameType;
                entry.DraftConfig = defaultConfig;
                entry.Cosmetics.Clear();
                entry.Chat.Clear();
                entry.GameWheel = null;
            }
            else if (string.IsNullOrWhiteSpace(entry.SelectedGameType) && !string.IsNullOrWhiteSpace(defaultGameType))
            {
                entry.SelectedGameType = defaultGameType;
                entry.DraftConfig ??= defaultConfig;
            }

            entry.ExpiresAtUtc = now.Add(ttl);
            return Task.FromResult(ToSnapshotUnlocked(lobbyId, entry));
        }
    }

    public Task<PlatformRoomSnapshot?> GetAsync(Guid lobbyId, CancellationToken ct = default)
    {
        var now = _timeProvider.GetUtcNow();
        if (!_rooms.TryGetValue(lobbyId, out var entry))
            return Task.FromResult<PlatformRoomSnapshot?>(null);

        lock (entry.Sync)
        {
            if (entry.ExpiresAtUtc <= now)
            {
                _rooms.TryRemove(lobbyId, out _);
                return Task.FromResult<PlatformRoomSnapshot?>(null);
            }

            return Task.FromResult<PlatformRoomSnapshot?>(ToSnapshotUnlocked(lobbyId, entry));
        }
    }

    public Task<PlatformSelectionUpdated> SetSelectionAsync(
        Guid lobbyId,
        string selectedGameType,
        JsonElement? draftConfig,
        string updatedByPlayerId,
        TimeSpan ttl,
        CancellationToken ct = default)
    {
        var now = _timeProvider.GetUtcNow();
        var entry = _rooms.GetOrAdd(lobbyId, _ => new RoomEntry());
        lock (entry.Sync)
        {
            entry.SelectedGameType = selectedGameType;
            entry.DraftConfig = draftConfig?.Clone();
            entry.ExpiresAtUtc = now.Add(ttl);
            return Task.FromResult(new PlatformSelectionUpdated(
                lobbyId,
                selectedGameType,
                entry.DraftConfig,
                updatedByPlayerId));
        }
    }

    public Task<PlatformCosmeticsUpdated> SetCosmeticsAsync(
        Guid lobbyId,
        string playerId,
        PlayerCosmetics cosmetics,
        TimeSpan ttl,
        CancellationToken ct = default)
    {
        var now = _timeProvider.GetUtcNow();
        var entry = _rooms.GetOrAdd(lobbyId, _ => new RoomEntry());
        lock (entry.Sync)
        {
            entry.Cosmetics[playerId] = cosmetics;
            entry.ExpiresAtUtc = now.Add(ttl);
            return Task.FromResult(new PlatformCosmeticsUpdated(lobbyId, playerId, cosmetics));
        }
    }

    public Task AppendChatAsync(
        Guid lobbyId,
        LobbyChatMessage message,
        int maxMessages,
        TimeSpan ttl,
        CancellationToken ct = default)
    {
        var now = _timeProvider.GetUtcNow();
        var entry = _rooms.GetOrAdd(lobbyId, _ => new RoomEntry());
        lock (entry.Sync)
        {
            entry.Chat.AddLast(message);
            while (entry.Chat.Count > maxMessages)
            {
                entry.Chat.RemoveFirst();
            }
            entry.ExpiresAtUtc = now.Add(ttl);
        }
        return Task.CompletedTask;
    }

    public Task<PlatformGameWheelState> SetWheelStateAsync(
        Guid lobbyId,
        PlatformGameWheelState wheel,
        TimeSpan ttl,
        CancellationToken ct = default)
    {
        var now = _timeProvider.GetUtcNow();
        var entry = _rooms.GetOrAdd(lobbyId, _ => new RoomEntry());
        lock (entry.Sync)
        {
            entry.GameWheel = wheel;
            entry.ExpiresAtUtc = now.Add(ttl);
            return Task.FromResult(wheel);
        }
    }

    private static PlatformRoomSnapshot ToSnapshotUnlocked(Guid lobbyId, RoomEntry entry)
    {
        var cosmeticsCopy = new Dictionary<string, PlayerCosmetics>(entry.Cosmetics, StringComparer.Ordinal);
        var chatCopy = entry.Chat.ToList();
        return new PlatformRoomSnapshot(
            LobbyId: lobbyId,
            SelectedGameType: entry.SelectedGameType,
            DraftConfig: entry.DraftConfig,
            PlayerCosmetics: cosmeticsCopy,
            ChatMessages: chatCopy,
            GameWheel: entry.GameWheel);
    }

    private void MaybePruneExpired()
    {
        if (Interlocked.Increment(ref _operationCounter) % 64 != 0)
            return;

        var now = _timeProvider.GetUtcNow();
        foreach (var (lobbyId, entry) in _rooms)
        {
            var expired = false;
            lock (entry.Sync)
            {
                expired = entry.ExpiresAtUtc <= now;
            }
            if (expired)
            {
                _rooms.TryRemove(lobbyId, out _);
            }
        }
    }
}
