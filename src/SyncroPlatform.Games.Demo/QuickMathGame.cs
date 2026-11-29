using System.Text.Json;
using Syncro.Contracts;
using Syncro.Runtime.Abstractions;
using SyncroPlatform.Abstractions;

namespace SyncroPlatform.Games.Demo;

public sealed record QuickMathConfig(
    string Difficulty = "medium",
    int DurationSeconds = 45,
    int TargetScore = 15);

public sealed record MathProblem(
    string Expression,
    int Answer);

public sealed record PlayerMathProgress(
    string PlayerId,
    string UserName,
    int Score,
    int Streak,
    int SolvedCount,
    int ProblemIndex);

public sealed record QuickMathState(
    QuickMathConfig Config,
    DateTimeOffset StartedAtUtc,
    DateTimeOffset EndsAtUtc,
    IReadOnlyList<MathProblem> Problems,
    Dictionary<string, PlayerMathProgress> Players,
    string? WinnerPlayerId);

public sealed record QuickMathPublicPlayerView(
    string PlayerId,
    string UserName,
    int Score,
    int Streak,
    int SolvedCount);

public sealed record QuickMathPublicView(
    string Difficulty,
    int DurationSeconds,
    int TargetScore,
    DateTimeOffset StartedAtUtc,
    DateTimeOffset EndsAtUtc,
    IReadOnlyList<QuickMathPublicPlayerView> Leaderboard,
    string? WinnerPlayerId);

public sealed record QuickMathPrivateView(
    string CurrentExpression,
    int ProblemNumber,
    int Score,
    int Streak,
    bool LastWasWrong);

public sealed record SubmitAnswerPayload(int Answer);

[SyncroGame("quick-math")]
public sealed class QuickMathGame :
    SyncroGame<QuickMathState, QuickMathConfig, QuickMathPublicView, QuickMathPrivateView>,
    IPlatformGameMetadata
{
    private const string MatchTimerName = "match-end";
    private readonly TimeProvider _timeProvider;

    public QuickMathGame(TimeProvider? timeProvider = null)
    {
        _timeProvider = timeProvider ?? TimeProvider.System;
    }

    public override string GameType => "quick-math";
    public override int MinPlayers => 1;
    public override int MaxPlayers => 12;
    public override bool SpectatingAllowed => true;

    public JsonElement GetDefaultConfigElement() =>
        JsonSerializer.SerializeToElement(new QuickMathConfig(), JsonOptions);

    protected override QuickMathState CreateInitialData(
        Guid gameId,
        Guid lobbyId,
        string hostPlayerId,
        IReadOnlyList<LobbyPlayer> players,
        QuickMathConfig config)
    {
        var duration = Math.Clamp(config.DurationSeconds, 15, 180);
        var targetScore = Math.Clamp(config.TargetScore, 3, 100);
        var difficulty = config.Difficulty?.ToLowerInvariant() switch
        {
            "easy" or "medium" or "hard" => config.Difficulty.ToLowerInvariant(),
            _ => "medium",
        };
        var normalizedConfig = new QuickMathConfig(difficulty, duration, targetScore);

        var now = _timeProvider.GetUtcNow();
        var rng = new Random(gameId.GetHashCode());
        var problems = Enumerable.Range(0, 120)
            .Select(_ => GenerateProblem(rng, difficulty))
            .ToList();

        var playerMap = players.ToDictionary(
            p => p.PlayerId,
            p => new PlayerMathProgress(
                PlayerId: p.PlayerId,
                UserName: string.IsNullOrWhiteSpace(p.UserName) ? p.PlayerId[..Math.Min(6, p.PlayerId.Length)] : p.UserName!,
                Score: 0,
                Streak: 0,
                SolvedCount: 0,
                ProblemIndex: 0),
            StringComparer.Ordinal);

        return new QuickMathState(
            Config: normalizedConfig,
            StartedAtUtc: now,
            EndsAtUtc: now.AddSeconds(duration + 3),
            Problems: problems,
            Players: playerMap,
            WinnerPlayerId: null);
    }

    protected override SyncroMoveResult ApplyMove(
        GameState envelope,
        QuickMathState state,
        string actionType,
        string? payload,
        string playerId)
    {
        if (!string.Equals(actionType, "submit", StringComparison.OrdinalIgnoreCase))
            return Reject("UNKNOWN_ACTION", $"Unsupported action '{actionType}'.");

        if (!state.Players.TryGetValue(playerId, out var progress))
            return Reject("NOT_A_PLAYER", "Spectators cannot submit answers.", SyncroReasonCode.Unauthorized);

        var parsed = DeserializePayload<SubmitAnswerPayload>(payload);
        if (parsed is null)
            return Reject("INVALID_PAYLOAD", "Answer payload must contain an integer 'answer'.");

        var currentProblem = state.Problems[progress.ProblemIndex % state.Problems.Count];
        var updatedPlayers = new Dictionary<string, PlayerMathProgress>(state.Players, StringComparer.Ordinal);

        if (parsed.Answer == currentProblem.Answer)
        {
            var nextStreak = progress.Streak + 1;
            var bonus = nextStreak >= 3 ? 2 : 1;
            var nextScore = progress.Score + bonus;
            var nextProgress = progress with
            {
                Score = nextScore,
                Streak = nextStreak,
                SolvedCount = progress.SolvedCount + 1,
                ProblemIndex = progress.ProblemIndex + 1,
            };
            updatedPlayers[playerId] = nextProgress;

            var reachedTarget = nextScore >= state.Config.TargetScore;
            var nextState = state with
            {
                Players = updatedPlayers,
                WinnerPlayerId = reachedTarget ? playerId : null,
            };

            var evt = new GameEvent(
                EventType: "CorrectAnswer",
                Payload: JsonSerializer.SerializeToElement(new { playerId, score = nextScore, streak = nextStreak }, JsonOptions));

            return reachedTarget
                ? Finish(nextState, [evt])
                : Accept(nextState, [evt], [playerId]);
        }
        else
        {
            updatedPlayers[playerId] = progress with { Streak = 0 };
            var nextState = state with { Players = updatedPlayers };
            return Accept(nextState, affectedPlayers: [playerId]);
        }
    }

    protected override SyncroMoveResult OnTimer(GameState envelope, QuickMathState state, string timerName)
    {
        if (!string.Equals(timerName, MatchTimerName, StringComparison.Ordinal))
            return Reject("UNKNOWN_TIMER", $"Unknown timer '{timerName}'.");

        var winner = state.Players.Values
            .OrderByDescending(p => p.Score)
            .ThenByDescending(p => p.SolvedCount)
            .FirstOrDefault()?.PlayerId;

        return Finish(state with { WinnerPlayerId = winner });
    }

    protected override IReadOnlyDictionary<string, TimeSpan?> GetTimers(GameState envelope, QuickMathState state)
    {
        if (envelope.Status != SyncroGameStatus.Running)
            return new Dictionary<string, TimeSpan?> { [MatchTimerName] = null };

        var remaining = state.EndsAtUtc - _timeProvider.GetUtcNow();
        if (remaining <= TimeSpan.Zero)
            remaining = TimeSpan.FromMilliseconds(50);

        return new Dictionary<string, TimeSpan?> { [MatchTimerName] = remaining };
    }

    protected override QuickMathPublicView CreatePublicView(GameState envelope, QuickMathState state)
    {
        var leaderboard = state.Players.Values
            .OrderByDescending(p => p.Score)
            .ThenByDescending(p => p.SolvedCount)
            .ThenBy(p => p.UserName, StringComparer.OrdinalIgnoreCase)
            .Select(p => new QuickMathPublicPlayerView(
                p.PlayerId,
                p.UserName,
                p.Score,
                p.Streak,
                p.SolvedCount))
            .ToList();

        return new QuickMathPublicView(
            Difficulty: state.Config.Difficulty,
            DurationSeconds: state.Config.DurationSeconds,
            TargetScore: state.Config.TargetScore,
            StartedAtUtc: state.StartedAtUtc,
            EndsAtUtc: state.EndsAtUtc,
            Leaderboard: leaderboard,
            WinnerPlayerId: state.WinnerPlayerId);
    }

    protected override QuickMathPrivateView? CreatePrivateView(GameState envelope, QuickMathState state, string playerId)
    {
        if (!state.Players.TryGetValue(playerId, out var progress))
            return null;

        var problem = state.Problems[progress.ProblemIndex % state.Problems.Count];
        return new QuickMathPrivateView(
            CurrentExpression: problem.Expression,
            ProblemNumber: progress.ProblemIndex + 1,
            Score: progress.Score,
            Streak: progress.Streak,
            LastWasWrong: progress.Streak == 0 && progress.ProblemIndex > 0 && progress.Score == 0);
    }

    private static MathProblem GenerateProblem(Random rng, string difficulty)
    {
        return difficulty switch
        {
            "easy" => GenerateAddSub(rng, 2, 20),
            "hard" => GenerateHard(rng),
            _ => GenerateMedium(rng),
        };
    }

    private static MathProblem GenerateAddSub(Random rng, int min, int max)
    {
        var a = rng.Next(min, max + 1);
        var b = rng.Next(min, max + 1);
        if (rng.Next(2) == 0)
            return new MathProblem($"{a} + {b}", a + b);

        var hi = Math.Max(a, b);
        var lo = Math.Min(a, b);
        return new MathProblem($"{hi} - {lo}", hi - lo);
    }

    private static MathProblem GenerateMedium(Random rng)
    {
        var mode = rng.Next(3);
        if (mode < 2)
            return GenerateAddSub(rng, 8, 55);

        var a = rng.Next(3, 13);
        var b = rng.Next(3, 13);
        return new MathProblem($"{a} × {b}", a * b);
    }

    private static MathProblem GenerateHard(Random rng)
    {
        var mode = rng.Next(3);
        if (mode == 0)
            return GenerateAddSub(rng, 25, 140);
        if (mode == 1)
        {
            var a = rng.Next(6, 18);
            var b = rng.Next(4, 15);
            return new MathProblem($"{a} × {b}", a * b);
        }

        var x = rng.Next(4, 13);
        var y = rng.Next(3, 11);
        var z = rng.Next(5, 30);
        return new MathProblem($"({x} × {y}) + {z}", (x * y) + z);
    }
}
