using System.Text.Json;
using StackExchange.Redis;
using SyncroPlatform.Abstractions;

namespace SyncroPlatform.Server.Persistence;

public sealed class RedisPlatformRoomStore : IPlatformRoomStore
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly IConnectionMultiplexer _redis;

    public RedisPlatformRoomStore(IConnectionMultiplexer redis)
    {
        _redis = redis;
    }

    private static string MetaKey(Guid lobbyId) => $"syncro:{{{lobbyId}}}:platform:meta";
    private static string CosmeticsKey(Guid lobbyId) => $"syncro:{{{lobbyId}}}:platform:cosmetics";
    private static string ChatKey(Guid lobbyId) => $"syncro:{{{lobbyId}}}:platform:chat";

    public async Task<PlatformRoomSnapshot> GetOrCreateAsync(
        Guid lobbyId,
        string? defaultGameType,
        JsonElement? defaultConfig,
        TimeSpan ttl,
        CancellationToken ct = default)
    {
        var db = _redis.GetDatabase();
        var metaKey = MetaKey(lobbyId);

        if (!string.IsNullOrWhiteSpace(defaultGameType))
        {
            var setType = await db.HashSetAsync(metaKey, "gameType", defaultGameType, When.NotExists);
            if (setType && defaultConfig.HasValue)
            {
                await db.HashSetAsync(metaKey, "draftConfig", defaultConfig.Value.GetRawText(), When.NotExists);
            }
        }

        await RefreshTtlsAsync(db, lobbyId, ttl);
        return await ReadSnapshotAsync(db, lobbyId);
    }

    public async Task<PlatformRoomSnapshot?> GetAsync(Guid lobbyId, CancellationToken ct = default)
    {
        var db = _redis.GetDatabase();
        var metaExists = await db.KeyExistsAsync(MetaKey(lobbyId));
        var cosmeticsExists = !metaExists && await db.KeyExistsAsync(CosmeticsKey(lobbyId));
        var chatExists = !metaExists && !cosmeticsExists && await db.KeyExistsAsync(ChatKey(lobbyId));

        if (!metaExists && !cosmeticsExists && !chatExists)
            return null;

        return await ReadSnapshotAsync(db, lobbyId);
    }

    public async Task<PlatformSelectionUpdated> SetSelectionAsync(
        Guid lobbyId,
        string selectedGameType,
        JsonElement? draftConfig,
        string updatedByPlayerId,
        TimeSpan ttl,
        CancellationToken ct = default)
    {
        var db = _redis.GetDatabase();
        var metaKey = MetaKey(lobbyId);

        var entries = draftConfig.HasValue
            ? new[]
            {
                new HashEntry("gameType", selectedGameType),
                new HashEntry("draftConfig", draftConfig.Value.GetRawText()),
            }
            : new[]
            {
                new HashEntry("gameType", selectedGameType),
            };

        await db.HashSetAsync(metaKey, entries);
        if (!draftConfig.HasValue)
        {
            await db.HashDeleteAsync(metaKey, "draftConfig");
        }

        await RefreshTtlsAsync(db, lobbyId, ttl);
        return new PlatformSelectionUpdated(lobbyId, selectedGameType, draftConfig?.Clone(), updatedByPlayerId);
    }

    public async Task<PlatformCosmeticsUpdated> SetCosmeticsAsync(
        Guid lobbyId,
        string playerId,
        PlayerCosmetics cosmetics,
        TimeSpan ttl,
        CancellationToken ct = default)
    {
        var db = _redis.GetDatabase();
        var json = JsonSerializer.Serialize(cosmetics, JsonOptions);
        await db.HashSetAsync(CosmeticsKey(lobbyId), playerId, json);
        await RefreshTtlsAsync(db, lobbyId, ttl);
        return new PlatformCosmeticsUpdated(lobbyId, playerId, cosmetics);
    }

    public async Task AppendChatAsync(
        Guid lobbyId,
        LobbyChatMessage message,
        int maxMessages,
        TimeSpan ttl,
        CancellationToken ct = default)
    {
        var db = _redis.GetDatabase();
        var chatKey = ChatKey(lobbyId);
        var json = JsonSerializer.Serialize(message, JsonOptions);

        var batch = db.CreateBatch();
        var pushTask = batch.ListRightPushAsync(chatKey, json);
        var trimTask = batch.ListTrimAsync(chatKey, -maxMessages, -1);
        batch.Execute();
        await Task.WhenAll(pushTask, trimTask);

        await RefreshTtlsAsync(db, lobbyId, ttl);
    }

    public async Task<PlatformGameWheelState> SetWheelStateAsync(
        Guid lobbyId,
        PlatformGameWheelState wheel,
        TimeSpan ttl,
        CancellationToken ct = default)
    {
        var db = _redis.GetDatabase();
        var json = JsonSerializer.Serialize(wheel, JsonOptions);
        await db.HashSetAsync(MetaKey(lobbyId), "gameWheel", json);
        await RefreshTtlsAsync(db, lobbyId, ttl);
        return wheel;
    }

    private static async Task<PlatformRoomSnapshot> ReadSnapshotAsync(IDatabase db, Guid lobbyId)
    {
        var metaTask = db.HashGetAllAsync(MetaKey(lobbyId));
        var cosmeticsTask = db.HashGetAllAsync(CosmeticsKey(lobbyId));
        var chatTask = db.ListRangeAsync(ChatKey(lobbyId), 0, -1);
        await Task.WhenAll(metaTask, cosmeticsTask, chatTask);

        string? selectedGameType = null;
        JsonElement? draftConfig = null;
        PlatformGameWheelState? gameWheel = null;
        foreach (var field in metaTask.Result)
        {
            if (field.Name == "gameType" && field.Value.HasValue)
                selectedGameType = field.Value.ToString();
            else if (field.Name == "draftConfig" && field.Value.HasValue)
            {
                try
                {
                    using var doc = JsonDocument.Parse(field.Value.ToString());
                    draftConfig = doc.RootElement.Clone();
                }
                catch (JsonException)
                {
                    // Ignore malformed draft config
                }
            }
            else if (field.Name == "gameWheel" && field.Value.HasValue)
            {
                try
                {
                    gameWheel = JsonSerializer.Deserialize<PlatformGameWheelState>(field.Value.ToString(), JsonOptions);
                }
                catch (JsonException)
                {
                    // Ignore malformed wheel state
                }
            }
        }

        var cosmetics = new Dictionary<string, PlayerCosmetics>(StringComparer.Ordinal);
        foreach (var entry in cosmeticsTask.Result)
        {
            if (!entry.Name.HasValue || !entry.Value.HasValue) continue;
            var parsed = JsonSerializer.Deserialize<PlayerCosmetics>(entry.Value.ToString(), JsonOptions);
            if (parsed is not null)
                cosmetics[entry.Name.ToString()] = parsed;
        }

        var chat = new List<LobbyChatMessage>(chatTask.Result.Length);
        foreach (var item in chatTask.Result)
        {
            if (!item.HasValue) continue;
            var parsed = JsonSerializer.Deserialize<LobbyChatMessage>(item.ToString(), JsonOptions);
            if (parsed is not null)
                chat.Add(parsed);
        }

        return new PlatformRoomSnapshot(lobbyId, selectedGameType, draftConfig, cosmetics, chat, gameWheel);
    }

    private static Task RefreshTtlsAsync(IDatabase db, Guid lobbyId, TimeSpan ttl)
    {
        return Task.WhenAll(
            db.KeyExpireAsync(MetaKey(lobbyId), ttl),
            db.KeyExpireAsync(CosmeticsKey(lobbyId), ttl),
            db.KeyExpireAsync(ChatKey(lobbyId), ttl));
    }
}
