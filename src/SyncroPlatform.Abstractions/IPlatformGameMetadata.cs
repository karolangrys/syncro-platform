using System.Text.Json;

namespace SyncroPlatform.Abstractions;

/// <summary>
/// Optional metadata implemented by games to expose default lobby configuration to the platform catalog.
/// </summary>
public interface IPlatformGameMetadata
{
    JsonElement GetDefaultConfigElement();
}
