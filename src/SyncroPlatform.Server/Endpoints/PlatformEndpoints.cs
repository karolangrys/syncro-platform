using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Syncro.Persistence.Abstractions;
using Syncro.Runtime.Abstractions;
using SyncroPlatform.Abstractions;
using SyncroPlatform.Server.Persistence;

namespace SyncroPlatform.Server.Endpoints;

public static class PlatformEndpoints
{
    public static IEndpointRouteBuilder MapPlatformApi(this IEndpointRouteBuilder endpoints, string prefix = "/api/platform")
    {
        var group = endpoints.MapGroup(prefix);

        group.MapGet("/games", (IEnumerable<IGameLifecycle> games) =>
        {
            var items = games
                .OrderBy(g => g.GameType, StringComparer.OrdinalIgnoreCase)
                .Select(g => new PlatformGameCatalogItem(
                    GameType: g.GameType,
                    MinPlayers: g.MinPlayers,
                    MaxPlayers: g.MaxPlayers,
                    SpectatingAllowed: g.SpectatingAllowed,
                    DefaultConfig: (g as IPlatformGameMetadata)?.GetDefaultConfigElement()))
                .ToList();

            return Results.Ok(items);
        });

        group.MapGet("/invites/{inviteCode}", async (
            string inviteCode,
            IInviteCodeStore inviteStore,
            ILobbyPlayerDirectory playerDirectory,
            ILobbyHostStore hostStore,
            ILobbyGameDirectory gameDirectory,
            IPlatformRoomStore roomStore,
            CancellationToken ct) =>
        {
            var normalized = inviteCode.Trim().ToUpperInvariant();
            if (string.IsNullOrWhiteSpace(normalized) || normalized.Length > 16)
            {
                return Results.Ok(new PlatformInvitePreview(false, normalized, 0, null, null, false));
            }

            var lobbyId = await inviteStore.GetLobbyByInviteCodeAsync(normalized, ct);
            if (!lobbyId.HasValue)
            {
                return Results.Ok(new PlatformInvitePreview(false, normalized, 0, null, null, false));
            }

            var playersTask = playerDirectory.GetPlayersAsync(lobbyId.Value, ct);
            var hostTask = hostStore.GetHostAsync(lobbyId.Value, ct);
            var gamesTask = gameDirectory.GetSnapshotAsync(lobbyId.Value, ct);
            var roomTask = roomStore.GetAsync(lobbyId.Value, ct);

            await Task.WhenAll(playersTask, hostTask, gamesTask, roomTask);

            var players = playersTask.Result;
            var hostId = hostTask.Result;
            var hostName = players.FirstOrDefault(p => p.PlayerId == hostId)?.UserName
                ?? players.FirstOrDefault()?.UserName;

            var activeGame = gamesTask.Result.ActiveGame;
            var selectedGameType = activeGame?.GameType ?? roomTask.Result?.SelectedGameType;

            return Results.Ok(new PlatformInvitePreview(
                Exists: true,
                InviteCode: normalized,
                PlayerCount: players.Count,
                HostUserName: hostName,
                SelectedGameType: selectedGameType,
                IsGameInProgress: activeGame is not null));
        });

        return endpoints;
    }
}
