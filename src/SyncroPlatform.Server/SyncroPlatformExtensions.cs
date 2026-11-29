using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Syncro.Persistence.Redis;
using Syncro.Server;
using SyncroPlatform.Server.Endpoints;
using SyncroPlatform.Server.Hubs;
using SyncroPlatform.Server.Persistence;
using SyncroPlatform.Server.Services;

namespace SyncroPlatform.Server;

public static class SyncroPlatformExtensions
{
    /// <summary>
    /// Registers the all-in-one Syncro server + SyncroPlatform room extensions (game selection sync,
    /// player cosmetics, room chat, emoji reactions, and game catalog API).
    /// Automatically activates Redis persistence when <c>Redis:ConnectionString</c> is configured.
    /// </summary>
    public static IServiceCollection AddSyncroPlatform(
        this IServiceCollection services,
        IConfiguration configuration,
        string hubPathPrefix = "/syncro")
    {
        services.AddSyncroServer(hubPathPrefix);
        services.TryAddSingleton<PlatformRateLimiter>();
        services.TryAddSingleton<IPlatformRoomStore, InMemoryPlatformRoomStore>();

        var redisConnectionString = configuration[$"{RedisOptions.Section}:{nameof(RedisOptions.ConnectionString)}"];
        if (!string.IsNullOrWhiteSpace(redisConnectionString))
        {
            services.AddSyncroRedis();
            services.Replace(ServiceDescriptor.Singleton<IPlatformRoomStore, RedisPlatformRoomStore>());
        }

        return services;
    }

    /// <summary>
    /// Maps Syncro Directory API (<c>/api</c>), Syncro Hub (<c>/syncro</c>),
    /// Platform API (<c>/api/platform</c>), and Platform Hub (<c>/syncro/platform</c>).
    /// </summary>
    public static IEndpointRouteBuilder MapSyncroPlatform(
        this IEndpointRouteBuilder endpoints,
        string apiPrefix = "/api",
        string hubPattern = "/syncro")
    {
        endpoints.MapSyncro(apiPrefix, hubPattern);
        endpoints.MapPlatformApi($"{apiPrefix.TrimEnd('/')}/platform");
        endpoints.MapHub<PlatformHub>($"{hubPattern.TrimEnd('/')}/platform");
        return endpoints;
    }
}
