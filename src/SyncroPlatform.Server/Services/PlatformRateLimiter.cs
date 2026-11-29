using System.Collections.Concurrent;

namespace SyncroPlatform.Server.Services;

public sealed class PlatformRateLimiter
{
    private sealed class Bucket
    {
        public readonly object Sync = new();
        public DateTimeOffset WindowStartUtc;
        public int Count;
    }

    private readonly ConcurrentDictionary<string, Bucket> _buckets = new(StringComparer.Ordinal);
    private readonly TimeProvider _timeProvider;
    private long _ops;

    public PlatformRateLimiter(TimeProvider timeProvider)
    {
        _timeProvider = timeProvider;
    }

    public bool TryAcquire(string category, string playerId, int maxRequests, TimeSpan window)
    {
        MaybeCleanup(window);
        var now = _timeProvider.GetUtcNow();
        var key = $"{category}:{playerId}";
        var bucket = _buckets.GetOrAdd(key, _ => new Bucket { WindowStartUtc = now, Count = 0 });

        lock (bucket.Sync)
        {
            if (now - bucket.WindowStartUtc >= window)
            {
                bucket.WindowStartUtc = now;
                bucket.Count = 1;
                return true;
            }

            if (bucket.Count >= maxRequests)
                return false;

            bucket.Count++;
            return true;
        }
    }

    private void MaybeCleanup(TimeSpan minAge)
    {
        if (Interlocked.Increment(ref _ops) % 128 != 0)
            return;

        var cutoff = _timeProvider.GetUtcNow() - TimeSpan.FromMinutes(Math.Max(2, minAge.TotalMinutes * 2));
        foreach (var (key, bucket) in _buckets)
        {
            var stale = false;
            lock (bucket.Sync)
            {
                stale = bucket.WindowStartUtc < cutoff;
            }
            if (stale)
                _buckets.TryRemove(key, out _);
        }
    }
}
