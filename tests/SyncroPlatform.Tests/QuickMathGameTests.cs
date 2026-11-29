using System.Text.Json;
using Syncro.Contracts;
using Syncro.Runtime.Abstractions;
using SyncroPlatform.Games.Demo;

namespace SyncroPlatform.Tests;

public sealed class QuickMathGameTests
{
    private static readonly JsonSerializerOptions JsonOpts = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task QuickMathGame_SupportsScoring_Streaks_AndTargetCompletion()
    {
        var game = new QuickMathGame();
        var now = DateTimeOffset.UtcNow;
        var players = new List<LobbyPlayer>
        {
            new("p1", "Alicja", IsHost: true, LobbyPlayerRole.Playing, now, IsReady: true),
            new("p2", "Bartek", IsHost: false, LobbyPlayerRole.Playing, now, IsReady: true),
        };

        var configJson = JsonSerializer.Serialize(new QuickMathConfig("easy", 60, TargetScore: 4), JsonOpts);
        var state = await game.CreateInitialStateAsync(Guid.NewGuid(), Guid.NewGuid(), "p1", players, configJson);

        for (var i = 0; i < 3; i++)
        {
            var data = state.Data.Deserialize<QuickMathState>(JsonOpts)!;
            var p1 = data.Players["p1"];
            var answer = data.Problems[p1.ProblemIndex].Answer;

            var payload = JsonSerializer.Serialize(new SubmitAnswerPayload(answer), JsonOpts);
            var res = await game.ApplyActionAsync(state, "submit", payload, "p1");
            var accepted = Assert.IsType<ActionResult.Accepted>(res);
            state = accepted.NewState;
        }

        // 1 + 1 + 2 (streak >= 3 bonus) = 4 points -> reaches TargetScore = 4 -> Finished!
        Assert.Equal(SyncroGameStatus.Finished, state.Status);
        var publicView = game.RenderPublicView(state)!.Value.Deserialize<QuickMathPublicView>(JsonOpts)!;
        Assert.Equal("p1", publicView.WinnerPlayerId);
        Assert.Equal(4, publicView.Leaderboard[0].Score);
    }

    [Fact]
    public async Task QuickMathGame_TimerExpiration_FinishesGameWithHighestScorer()
    {
        var game = new QuickMathGame();
        var players = new List<LobbyPlayer>
        {
            new("p1", "Alicja", IsHost: true, LobbyPlayerRole.Playing, DateTimeOffset.UtcNow, IsReady: true),
        };

        var state = await game.CreateInitialStateAsync(Guid.NewGuid(), Guid.NewGuid(), "p1", players);
        var res = await game.OnTimerExpiredAsync(state, "match-end");
        var accepted = Assert.IsType<ActionResult.Accepted>(res);

        Assert.Equal(SyncroGameStatus.Finished, accepted.NewState.Status);
    }
}
