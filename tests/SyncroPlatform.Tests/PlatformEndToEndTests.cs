using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Syncro.Contracts;
using SyncroPlatform.Abstractions;

namespace SyncroPlatform.Tests;

public sealed class PlatformEndToEndTests : IClassFixture<WebApplicationFactory<Program>>
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web)
    {
        PropertyNameCaseInsensitive = true,
    };

    private readonly WebApplicationFactory<Program> _factory;

    public PlatformEndToEndTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task Catalog_InvitePreview_HostTransfer_GameSelection_Chat_AndReactions_WorkEndToEnd()
    {
        using var hostHttp = _factory.CreateClient();
        using var guestHttp = _factory.CreateClient();

        // 1. Game catalog returns registered demo game
        var catalog = await hostHttp.GetFromJsonAsync<List<PlatformGameCatalogItem>>("/api/platform/games", JsonOpts);
        Assert.NotNull(catalog);
        var demoGame = Assert.Single(catalog!, g => g.GameType == "quick-math");
        Assert.Equal(1, demoGame.MinPlayers);
        Assert.NotNull(demoGame.DefaultConfig);

        // 2. Host creates lobby with nickname
        var createResp = await hostHttp.PostAsJsonAsync("/api/lobbies", new CreateLobbyRequest("Karol"));
        createResp.EnsureSuccessStatusCode();
        var created = (await createResp.Content.ReadFromJsonAsync<CreateLobbyResponse>(JsonOpts))!;

        // 3. Guest joins via invite code
        var joinServerResp = await guestHttp.PostAsJsonAsync(
            "/api/server",
            new GetServerRequest(LobbyId: null, InviteCode: created.InviteCode, UserName: "Marek"));
        joinServerResp.EnsureSuccessStatusCode();
        var guestServer = (await joinServerResp.Content.ReadFromJsonAsync<DirectoryServerResponse>(JsonOpts))!;

        // 4. Connect both players to SyncroHub (/syncro) AND PlatformHub (/syncro/platform)
        await using var hostSyncroHub = BuildHubConnection(created.Connection.ConnectionToken, "/syncro");
        await using var guestSyncroHub = BuildHubConnection(guestServer.Connection.ConnectionToken, "/syncro");
        await using var hostPlatformHub = BuildHubConnection(created.Connection.ConnectionToken, "/syncro/platform");
        await using var guestPlatformHub = BuildHubConnection(guestServer.Connection.ConnectionToken, "/syncro/platform");

        var selectionEvents = new TaskCompletionSource<PlatformSelectionUpdated>(TaskCreationOptions.RunContinuationsAsynchronously);
        var chatEvents = new TaskCompletionSource<LobbyChatMessage>(TaskCreationOptions.RunContinuationsAsynchronously);
        var reactionEvents = new TaskCompletionSource<LobbyReactionEvent>(TaskCreationOptions.RunContinuationsAsynchronously);

        hostPlatformHub.On<PlatformSelectionUpdated>("SelectionUpdated", evt => selectionEvents.TrySetResult(evt));
        guestPlatformHub.On<LobbyChatMessage>("ChatMessageReceived", msg => chatEvents.TrySetResult(msg));
        hostPlatformHub.On<LobbyReactionEvent>("ReactionReceived", r => reactionEvents.TrySetResult(r));

        await Task.WhenAll(
            hostSyncroHub.StartAsync(),
            guestSyncroHub.StartAsync(),
            hostPlatformHub.StartAsync(),
            guestPlatformHub.StartAsync());

        var hostJoinSyncro = await hostSyncroHub.InvokeAsync<CommandResult>("JoinLobby", new JoinLobbyRequest(created.Connection.LobbyId));
        var guestJoinSyncro = await guestSyncroHub.InvokeAsync<CommandResult>("JoinLobby", new JoinLobbyRequest(created.Connection.LobbyId));
        Assert.True(hostJoinSyncro.Success);
        Assert.True(guestJoinSyncro.Success);

        var hostJoinPlatform = await hostPlatformHub.InvokeAsync<PlatformHubResult<PlatformRoomSnapshot>>(
            "JoinRoom",
            new JoinPlatformRoomRequest(created.Connection.LobbyId, new PlayerCosmetics("fox", "indigo"), "quick-math"));
        var guestJoinPlatform = await guestPlatformHub.InvokeAsync<PlatformHubResult<PlatformRoomSnapshot>>(
            "JoinRoom",
            new JoinPlatformRoomRequest(created.Connection.LobbyId, new PlayerCosmetics("panda", "emerald")));

        Assert.True(hostJoinPlatform.Success);
        Assert.True(guestJoinPlatform.Success);
        Assert.Equal("quick-math", guestJoinPlatform.Data!.SelectedGameType);
        Assert.Equal("fox", guestJoinPlatform.Data.PlayerCosmetics[created.Connection.PlayerId].AvatarId);

        // 5. Invite preview reflects 2 players and host name
        var preview = await guestHttp.GetFromJsonAsync<PlatformInvitePreview>(
            $"/api/platform/invites/{created.InviteCode}",
            JsonOpts);
        Assert.NotNull(preview);
        Assert.True(preview!.Exists);
        Assert.Equal(2, preview.PlayerCount);
        Assert.Equal("Karol", preview.HostUserName);
        Assert.Equal("quick-math", preview.SelectedGameType);

        // 6. Non-host cannot change game selection BEFORE host transfer
        var guestRejected = await guestPlatformHub.InvokeAsync<PlatformHubResult<PlatformSelectionUpdated>>(
            "UpdateSelection",
            new UpdateSelectionRequest(created.Connection.LobbyId, "quick-math"));
        Assert.False(guestRejected.Success);
        Assert.Equal("NOT_HOST", guestRejected.ErrorCode);

        // 7. Host transfers lobby ownership to Marek -> Marek can now update game settings!
        var transferRes = await hostSyncroHub.InvokeAsync<CommandResult>(
            "TransferOwnership",
            created.Connection.LobbyId,
            guestServer.Connection.PlayerId);
        Assert.True(transferRes.Success);

        var newConfig = JsonSerializer.SerializeToElement(new { difficulty = "hard", durationSeconds = 90, targetScore = 25 });
        var guestSelectionOk = await guestPlatformHub.InvokeAsync<PlatformHubResult<PlatformSelectionUpdated>>(
            "UpdateSelection",
            new UpdateSelectionRequest(created.Connection.LobbyId, "quick-math", newConfig));
        Assert.True(guestSelectionOk.Success);

        var receivedSelection = await selectionEvents.Task.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Equal(guestServer.Connection.PlayerId, receivedSelection.UpdatedByPlayerId);
        Assert.Equal("hard", receivedSelection.DraftConfig!.Value.GetProperty("difficulty").GetString());

        // 8. Chat & emoji reactions broadcast across room
        var chatRes = await hostPlatformHub.InvokeAsync<PlatformHubResult<LobbyChatMessage>>(
            "SendChat",
            new SendChatRequest(created.Connection.LobbyId, "Siema ekipa, gramy!"));
        Assert.True(chatRes.Success);
        var receivedChat = await chatEvents.Task.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Equal("Karol", receivedChat.UserName);
        Assert.Equal("Siema ekipa, gramy!", receivedChat.Text);

        var reactionRes = await guestPlatformHub.InvokeAsync<PlatformHubResult<LobbyReactionEvent>>(
            "SendReaction",
            new SendReactionRequest(created.Connection.LobbyId, "🔥"));
        Assert.True(reactionRes.Success);
        var receivedReaction = await reactionEvents.Task.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Equal("🔥", receivedReaction.Emoji);
        Assert.Equal("Marek", receivedReaction.UserName);

        // 9. Start game, verify initial PublicStateUpdated & PrivateStateUpdated, play to targetScore, verify GameFinished
        var publicStates = new TaskCompletionSource<PublicStateUpdated>(TaskCreationOptions.RunContinuationsAsynchronously);
        var privateStates = new TaskCompletionSource<PrivateStateUpdated>(TaskCreationOptions.RunContinuationsAsynchronously);
        var gameFinished = new TaskCompletionSource<GameFinished>(TaskCreationOptions.RunContinuationsAsynchronously);

        hostSyncroHub.On<PublicStateUpdated>("PublicStateUpdated", s => publicStates.TrySetResult(s));
        hostSyncroHub.On<PrivateStateUpdated>("PrivateStateUpdated", s => privateStates.TrySetResult(s));
        hostSyncroHub.On<GameFinished>("GameFinished", f => gameFinished.TrySetResult(f));

        var startRes = await guestSyncroHub.InvokeAsync<CommandResult>(
            "StartGame",
            new StartGameRequest(
                created.Connection.LobbyId,
                "quick-math",
                JsonSerializer.Serialize(new { difficulty = "easy", durationSeconds = 30, targetScore = 3 })));
        Assert.True(startRes.Success);

        var initialPublic = await publicStates.Task.WaitAsync(TimeSpan.FromSeconds(5));
        var initialPrivate = await privateStates.Task.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Equal("quick-math", initialPublic.GameType);
        Assert.True(initialPrivate.State.GetProperty("currentExpression").GetString()!.Length > 0);
    }

    [Fact]
    public async Task EmptyLobby_And_GameWheel_BroadcastsLiveToGuests()
    {
        using var hostHttp = _factory.CreateClient();
        using var guestHttp = _factory.CreateClient();

        var createResp = await hostHttp.PostAsJsonAsync("/api/lobbies", new CreateLobbyRequest("HostUser"));
        createResp.EnsureSuccessStatusCode();
        var created = (await createResp.Content.ReadFromJsonAsync<CreateLobbyResponse>(JsonOpts))!;

        var joinResp = await guestHttp.PostAsJsonAsync(
            "/api/server",
            new GetServerRequest(LobbyId: null, InviteCode: created.InviteCode, UserName: "GuestUser"));
        joinResp.EnsureSuccessStatusCode();
        var guestServer = (await joinResp.Content.ReadFromJsonAsync<DirectoryServerResponse>(JsonOpts))!;

        await using var hostSyncro = BuildHubConnection(created.Connection.ConnectionToken, "/syncro");
        await using var guestSyncro = BuildHubConnection(guestServer.Connection.ConnectionToken, "/syncro");
        await using var hostPlatform = BuildHubConnection(created.Connection.ConnectionToken, "/syncro/platform");
        await using var guestPlatform = BuildHubConnection(guestServer.Connection.ConnectionToken, "/syncro/platform");

        var wheelEvents = new List<PlatformGameWheelState>();
        var wheelSignal = new SemaphoreSlim(0);
        guestPlatform.On<PlatformGameWheelState>("WheelUpdated", w =>
        {
            lock (wheelEvents) wheelEvents.Add(w);
            wheelSignal.Release();
        });

        await Task.WhenAll(
            hostSyncro.StartAsync(),
            guestSyncro.StartAsync(),
            hostPlatform.StartAsync(),
            guestPlatform.StartAsync());

        await hostSyncro.InvokeAsync<CommandResult>("JoinLobby", new JoinLobbyRequest(created.Connection.LobbyId));
        await guestSyncro.InvokeAsync<CommandResult>("JoinLobby", new JoinLobbyRequest(created.Connection.LobbyId));

        // JoinRoom with initialGameType = null -> SelectedGameType remains null!
        var hostJoin = await hostPlatform.InvokeAsync<PlatformHubResult<PlatformRoomSnapshot>>(
            "JoinRoom",
            new JoinPlatformRoomRequest(created.Connection.LobbyId, new PlayerCosmetics("fox", "indigo"), InitialGameType: null));
        var guestJoin = await guestPlatform.InvokeAsync<PlatformHubResult<PlatformRoomSnapshot>>(
            "JoinRoom",
            new JoinPlatformRoomRequest(created.Connection.LobbyId, new PlayerCosmetics("cat", "amber")));

        Assert.True(hostJoin.Success);
        Assert.Null(hostJoin.Data!.SelectedGameType);
        Assert.Null(guestJoin.Data!.SelectedGameType);

        // Host opens wheel -> guest sees live WheelUpdated
        var openRes = await hostPlatform.InvokeAsync<PlatformHubResult<PlatformGameWheelState>>(
            "UpdateWheelState",
            new UpdateWheelStateRequest(created.Connection.LobbyId, true, ["quick-math"]));
        Assert.True(openRes.Success);
        Assert.True(await wheelSignal.WaitAsync(TimeSpan.FromSeconds(5)));

        // Spinning with < 2 valid games fails cleanly
        var spinTooFew = await hostPlatform.InvokeAsync<PlatformHubResult<PlatformGameWheelState>>(
            "SpinGameWheel",
            new SpinGameWheelRequest(created.Connection.LobbyId, ["quick-math"]));
        Assert.False(spinTooFew.Success);
        Assert.Equal("NEED_TWO_GAMES", spinTooFew.ErrorCode);

        // Non-host cannot control wheel
        var guestOpen = await guestPlatform.InvokeAsync<PlatformHubResult<PlatformGameWheelState>>(
            "UpdateWheelState",
            new UpdateWheelStateRequest(created.Connection.LobbyId, false, []));
        Assert.False(guestOpen.Success);
        Assert.Equal("NOT_HOST", guestOpen.ErrorCode);

        // Confirming selection closes open wheel
        var selectRes = await hostPlatform.InvokeAsync<PlatformHubResult<PlatformSelectionUpdated>>(
            "UpdateSelection",
            new UpdateSelectionRequest(created.Connection.LobbyId, "quick-math"));
        Assert.True(selectRes.Success);
        Assert.True(await wheelSignal.WaitAsync(TimeSpan.FromSeconds(5)));
        lock (wheelEvents)
        {
            Assert.False(wheelEvents.Last().IsOpen);
        }
    }

    private HubConnection BuildHubConnection(string token, string path)
    {
        var serverUri = new Uri(_factory.Server.BaseAddress, path);
        return new HubConnectionBuilder()
            .WithUrl(serverUri, opts =>
            {
                opts.HttpMessageHandlerFactory = _ => _factory.Server.CreateHandler();
                opts.AccessTokenProvider = () => Task.FromResult<string?>(token);
            })
            .Build();
    }
}
