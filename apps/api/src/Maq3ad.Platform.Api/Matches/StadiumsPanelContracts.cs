using System.Diagnostics.CodeAnalysis;
using System.Text.Json;
using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>A stadium as staff see it. The form of a new match asks a price for each of its categories.</summary>
public record PanelStadium(
    Guid Id,
    string Slug,
    Localized Name,
    Localized City,
    string TimeZone,
    IReadOnlyList<PanelSeatCategory> Categories,
    string LayoutVersion,
    int SeatCount,
    int SellableSeats,
    bool Active,
    int UpcomingMatches,
    int Version);

public sealed record PanelSeatCategory(int Id, Localized Name, string Color, int Seats);

public sealed record PanelStadiumDetail : PanelStadium
{
    [SetsRequiredMembers]
    public PanelStadiumDetail(
        PanelStadium stadium, JsonElement? design, JsonElement layout, IReadOnlyList<PanelLayoutVersion> versions)
        : base(stadium)
    {
        Design = design;
        Layout = layout;
        Versions = versions;
    }

    /// <summary>What the builder sent with the current layout; null when the layout came with the application.</summary>
    public JsonElement? Design { get; }

    /// <summary>The document of the current layout.</summary>
    public JsonElement Layout { get; }

    /// <summary>Newest first, the current one included.</summary>
    public IReadOnlyList<PanelLayoutVersion> Versions { get; }
}

/// <param name="LayoutVersion">Its name.</param>
/// <param name="SeatCount">All seats, closed ones included.</param>
/// <param name="CreatedAt">When it was made or, for one that came with the application, first used.</param>
/// <param name="CreatedBy">The member of staff; null when it came with the application.</param>
/// <param name="UpcomingMatches">Matches still to come that are on this version.</param>
public sealed record PanelLayoutVersion(
    string LayoutVersion, int SeatCount, DateTimeOffset CreatedAt, string? CreatedBy, int UpcomingMatches);

/// <summary>A layout as the builder sends it. Everything can be missing or wrong: <see cref="StadiumRules"/> decides.</summary>
public abstract record StadiumDraft
{
    public DraftShape? Shape { get; init; }

    public JsonElement? Design { get; init; }

    public IReadOnlyList<DraftCategory?>? Categories { get; init; }

    public IReadOnlyList<DraftBlock?>? Blocks { get; init; }
}

public sealed record NewStadiumRequest : StadiumDraft
{
    public string? RequestId { get; init; }

    public Localized? Name { get; init; }

    public Localized? City { get; init; }
}

public sealed record StadiumLayoutChange : StadiumDraft
{
    /// <summary>The version of the stadium this layout is based on.</summary>
    public int? Version { get; init; }
}

/// <summary>What is left out stays as it is.</summary>
public sealed record StadiumChanges(Localized? Name = null, Localized? City = null, bool? Active = null, int? Version = null);

public sealed record DraftCategory(int? Id = null, Localized? Name = null, string? Color = null);

public sealed record DraftShape(
    string? Kind = null,
    double? SeatWidth = null,
    double? Aisle = null,
    IReadOnlyList<DraftTier?>? Tiers = null,
    IReadOnlyList<DraftStand?>? Stands = null);

public sealed record DraftTier(
    int? Id = null, int? Rows = null, double? InnerOffset = null, double? BaseY = null, double? RowDepth = null, double? RowRise = null);

public sealed record DraftStand(string? Id = null, DraftEdge? Edge = null, IReadOnlyList<int>? Blocks = null);

/// <summary>A straight or a curved edge; which of the two decides which of the other fields count.</summary>
public sealed record DraftEdge(
    string? Type = null,
    double? X = null,
    double? Z = null,
    double? Nx = null,
    double? Nz = null,
    double? Length = null,
    double? Cx = null,
    double? Cz = null,
    double? A = null,
    double? B = null,
    IReadOnlyList<double>? Span = null);

/// <param name="Stand">The stand it belongs to.</param>
/// <param name="Tier">The id of its tier.</param>
/// <param name="Label">What is printed on the tickets.</param>
/// <param name="Category">Zero when it is closed.</param>
/// <param name="Away">Marked for visiting supporters.</param>
/// <param name="Rows">Seats per row, from the first row.</param>
public sealed record DraftBlock(
    string? Stand = null, int? Tier = null, string? Label = null, int? Category = null, bool? Away = null, IReadOnlyList<int>? Rows = null);
