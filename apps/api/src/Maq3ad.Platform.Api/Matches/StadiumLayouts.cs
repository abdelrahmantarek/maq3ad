namespace Maq3ad.Platform.Api.Matches;

/// <summary>
/// The stadium layouts this server knows, read once from the <c>Layouts</c> folder next to the
/// application. The files are the ones the 3D client is built from.
/// </summary>
public sealed class StadiumLayouts
{
    private readonly Lazy<IReadOnlyDictionary<string, StadiumLayout>> _layouts;

    public StadiumLayouts()
        : this(Path.Combine(AppContext.BaseDirectory, "Layouts"))
    {
    }

    public StadiumLayouts(string folder)
    {
        _layouts = new Lazy<IReadOnlyDictionary<string, StadiumLayout>>(() => Directory
            .EnumerateFiles(folder, "*.json")
            .Select(file => StadiumLayout.Parse(File.ReadAllBytes(file)))
            .ToDictionary(layout => layout.Key));
    }

    public StadiumLayout? Find(string key) => _layouts.Value.GetValueOrDefault(key);

    /// <summary>
    /// The layout a match was created with. Seats are stored by number, so a match whose layout
    /// version is gone cannot be shown or sold and must not be guessed at.
    /// </summary>
    public StadiumLayout Get(string key, string version) =>
        Find(key) is { } layout && layout.Version == version
            ? layout
            : throw new InvalidOperationException($"The layout {key} {version} is not installed on this server.");
}
