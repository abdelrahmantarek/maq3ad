using System.Buffers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Errors;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>
/// What a stadium layout from the panel has to satisfy. The panel generates it and the server never does, so this
/// makes sure that the blocks and rows are those of the shape, and that the shape can be a stadium at all.
/// </summary>
public static partial class StadiumRules
{
    public const int NameMaxLength = 80;
    public const int MaxCategories = 8;
    public const int MaxCategoryId = byte.MaxValue;
    public const int MaxTiers = 4;
    public const int MaxBlocksPerTier = 99;
    public const int MaxBlocks = 240;
    public const int MaxSeats = 80_000;
    public const int MaxDesignBytes = 8 * 1024;

    /// <summary>The order of the stands is that of the seat numbers.</summary>
    private static readonly string[] StandOrder = [Ring, "e", "se", "s", "sw", "w", "nw", "n", "ne"];

    private const string Ring = "ring";

    /// <summary>Half the length and width of the pitch (m).</summary>
    private const double PitchX = 52.5;
    private const double PitchZ = 34;

    /// <summary>Clients round to millimetres, which must not put a tier inside the one in front of it.</summary>
    private const double Rounding = 0.001;

    /// <summary>Checks everything about the layout; the caller adds what else is in its request.</summary>
    public static void Check(InputChecks checks, StadiumDraft draft)
    {
        CheckCategories(checks, draft.Categories);
        CheckDesign(checks, draft.Design);
        var shape = new InputChecks();
        CheckShape(shape, draft.Shape);
        checks.Add(shape);
        checks.That(draft.Blocks is { Count: > 0 }, "blocks", FieldErrors.Required);
        if (draft.Blocks is { Count: > 0 } blocks && !shape.Failed(out _))
        {
            CheckBlocks(checks, draft.Shape!, blocks, draft.Categories);
        }
    }

    public static void CheckName(InputChecks checks, Localized? name, string field)
    {
        if (name is null)
        {
            checks.That(false, field, FieldErrors.Required);
            return;
        }

        checks.Text(name.Ar, $"{field}.ar", NameMaxLength).Text(name.En, $"{field}.en", NameMaxLength);
    }

    /// <summary>
    /// The address of a stadium, from its English name. The addresses in use have to be avoided, and so do the keys
    /// of layouts: a layout is found by the key of its stadium.
    /// </summary>
    public static string Slug(string name, IReadOnlySet<string> taken)
    {
        const int MaxLength = 56;
        var slug = new StringBuilder(MaxLength);
        foreach (var letter in name.Normalize(NormalizationForm.FormD).ToLowerInvariant())
        {
            if (char.IsAsciiLetterOrDigit(letter))
            {
                slug.Append(letter);
            }
            else if (char.GetUnicodeCategory(letter) != System.Globalization.UnicodeCategory.NonSpacingMark
                && letter is not ('\'' or '’') && slug.Length > 0 && slug[^1] != '-')
            {
                slug.Append('-');
            }

            if (slug.Length == MaxLength)
            {
                break;
            }
        }

        var trimmed = slug.ToString().Trim('-');
        return MatchesRules.FreeSlug(trimmed.Length > 0 ? trimmed : "stadium", taken);
    }

    /// <summary>
    /// The design as it is stored: plain JSON that the database accepts. It says nothing to the server, but a text
    /// or a number that the database cannot keep would fail there.
    /// </summary>
    public static string? CleanDesign(JsonElement design)
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var writer = new Utf8JsonWriter(buffer))
        {
            if (!TryCopy(design, writer))
            {
                return null;
            }
        }

        return Encoding.UTF8.GetString(buffer.WrittenSpan);
    }

    private static void CheckCategories(InputChecks checks, IReadOnlyList<DraftCategory?>? categories)
    {
        checks.That(categories is { Count: > 0 }, "categories", FieldErrors.Required)
            .That((categories?.Count ?? 0) <= MaxCategories, "categories", FieldErrors.OutOfRange);
        for (var i = 0; i < Math.Min(categories?.Count ?? 0, MaxCategories); i++)
        {
            var (field, category) = ($"categories[{i}]", categories![i]);
            checks.That(category?.Id is not null, $"{field}.id", FieldErrors.Required)
                .That(category?.Id is null or (>= 1 and <= MaxCategoryId), $"{field}.id", FieldErrors.OutOfRange)
                .That(categories.Take(i).All(other => other?.Id != category?.Id), $"{field}.id", FieldErrors.Duplicate)
                .That(category?.Color is not null, $"{field}.color", FieldErrors.Required)
                .That(category?.Color is null || Color().IsMatch(category.Color), $"{field}.color", FieldErrors.Invalid);
            CheckName(checks, category?.Name, $"{field}.name");
        }
    }

    private static void CheckDesign(InputChecks checks, JsonElement? design)
    {
        if (design is not { ValueKind: not (JsonValueKind.Null or JsonValueKind.Undefined) } sent)
        {
            checks.That(false, "design", FieldErrors.Required);
            return;
        }

        checks.That(sent.ValueKind == JsonValueKind.Object, "design", FieldErrors.Invalid)
            .That(Encoding.UTF8.GetByteCount(sent.GetRawText()) <= MaxDesignBytes, "design", FieldErrors.TooLong)
            .That(CleanDesign(sent) is not null, "design", FieldErrors.Invalid);
    }

    private static void CheckShape(InputChecks checks, DraftShape? shape)
    {
        if (shape is null)
        {
            checks.That(false, "shape", FieldErrors.Required);
            return;
        }

        checks.That(shape.Kind is not null, "shape.kind", FieldErrors.Required)
            .That(shape.Kind == StadiumDocument.Stands, "shape.kind", FieldErrors.Invalid);
        Range(checks, shape.SeatWidth, "shape.seatWidth", 0.45, 0.70);
        Range(checks, shape.Aisle, "shape.aisle", 0.9, 2.5);
        checks.That(shape.Tiers is { Count: > 0 }, "shape.tiers", FieldErrors.Required)
            .That((shape.Tiers?.Count ?? 0) <= MaxTiers, "shape.tiers", FieldErrors.OutOfRange)
            .That(shape.Stands is { Count: > 0 }, "shape.stands", FieldErrors.Required);
        if (shape.Tiers is { Count: <= MaxTiers } tiers)
        {
            CheckTiers(checks, tiers);
        }

        CheckStands(checks, shape.Stands ?? [], shape.Tiers?.Count ?? 0);
    }

    private static void CheckTiers(InputChecks checks, IReadOnlyList<DraftTier?> tiers)
    {
        for (var i = 0; i < tiers.Count; i++)
        {
            var field = $"shape.tiers[{i}]";
            if (tiers[i] is not { } tier)
            {
                checks.That(false, field, FieldErrors.Required);
                continue;
            }

            checks.That(tier.Id is not null, $"{field}.id", FieldErrors.Required)
                .That(tier.Id == i + 1, $"{field}.id", FieldErrors.Invalid);
            Range(checks, tier.Rows, $"{field}.rows", 3, 40);
            Range(checks, tier.RowDepth, $"{field}.rowDepth", 0.7, 1.2);
            Range(checks, tier.RowRise, $"{field}.rowRise", 0.2, 0.8);
            Range(checks, tier.InnerOffset, $"{field}.innerOffset", 0, 200);
            Range(checks, tier.BaseY, $"{field}.baseY", 0, 60);
            if (i > 0 && tiers[i - 1] is { } front)
            {
                // Comparisons with a missing number are false, and that number is reported already.
                checks.That(!(tier.InnerOffset < front.InnerOffset + (front.Rows * front.RowDepth) - Rounding), $"{field}.innerOffset", FieldErrors.DoesNotFit)
                    .That(!(tier.BaseY < front.BaseY + (front.Rows * front.RowRise) - Rounding), $"{field}.baseY", FieldErrors.DoesNotFit);
            }
        }
    }

    private static void CheckStands(InputChecks checks, IReadOnlyList<DraftStand?> stands, int tierCount)
    {
        checks.That(stands.Count <= 1 || stands.All(stand => stand?.Id != Ring), "shape.stands", FieldErrors.Invalid)
            .That(stands.Count < StandOrder.Length, "shape.stands", FieldErrors.OutOfRange);
        var last = -1;
        for (var i = 0; i < Math.Min(stands.Count, StandOrder.Length); i++)
        {
            var field = $"shape.stands[{i}]";
            if (stands[i] is not { } stand)
            {
                checks.That(false, field, FieldErrors.Required);
                continue;
            }

            var place = Array.IndexOf(StandOrder, stand.Id);
            checks.That(stand.Id is not null, $"{field}.id", FieldErrors.Required)
                .That(place >= 0, $"{field}.id", FieldErrors.Invalid)
                .That(stands.Take(i).All(other => other?.Id != stand.Id), $"{field}.id", FieldErrors.Duplicate)
                .That(place > last, $"{field}.id", FieldErrors.Invalid)
                .That(stand.Blocks is not null, $"{field}.blocks", FieldErrors.Required)
                .That(stand.Blocks?.Count == tierCount, $"{field}.blocks", FieldErrors.DoesNotFit)
                .That(stand.Blocks?.All(count => count is >= 0 and <= MaxBlocksPerTier) != false, $"{field}.blocks", FieldErrors.OutOfRange);
            last = Math.Max(last, place);
            if (place >= 0)
            {
                CheckEdge(checks, stand.Id!, stand.Edge, $"{field}.edge");
            }
        }
    }

    private static void CheckEdge(InputChecks checks, string stand, DraftEdge? edge, string field)
    {
        if (edge is null)
        {
            checks.That(false, field, FieldErrors.Required);
            return;
        }

        var normal = NormalOf(stand);
        checks.That(edge.Type is not null, $"{field}.type", FieldErrors.Required)
            .That(edge.Type == (normal is null ? StadiumDocument.Arc : StadiumDocument.Line), $"{field}.type", FieldErrors.Invalid);
        if (checks.Has($"{field}.type"))
        {
            // Which numbers it needs depends on the type.
            return;
        }

        var numbers = new InputChecks();
        if (normal is var (nx, nz))
        {
            Range(numbers, edge.X, $"{field}.x", -200, 200);
            Range(numbers, edge.Z, $"{field}.z", -200, 200);
            Range(numbers, edge.Length, $"{field}.length", 8, 200);
            numbers.That(edge.Nx is not null, $"{field}.nx", FieldErrors.Required)
                .That(edge.Nx == nx, $"{field}.nx", FieldErrors.Invalid)
                .That(edge.Nz is not null, $"{field}.nz", FieldErrors.Required)
                .That(edge.Nz == nz, $"{field}.nz", FieldErrors.Invalid);
            if (!numbers.Failed(out _))
            {
                const double Distance = 2;
                var (behind, limit) = nx != 0 ? (edge.X!.Value * nx, PitchX) : (edge.Z!.Value * nz, PitchZ);
                numbers.That(behind >= limit + Distance, field, FieldErrors.DoesNotFit);
            }
        }
        else
        {
            Range(numbers, edge.Cx, $"{field}.cx", -200, 200);
            Range(numbers, edge.Cz, $"{field}.cz", -200, 200);
            Range(numbers, edge.A, $"{field}.a", 5, 200);
            Range(numbers, edge.B, $"{field}.b", 5, 200);
            numbers.That(IsSpan(edge.Span, stand), $"{field}.span", FieldErrors.Invalid);
            if (!numbers.Failed(out _))
            {
                numbers.That(stand == Ring ? HasPitchInside(edge) : StaysOffThePitch(edge), field, FieldErrors.DoesNotFit);
            }
        }

        checks.Add(numbers);
    }

    /// <summary>Which way a straight stand looks, away from the pitch; null for the curved ones.</summary>
    private static (int X, int Z)? NormalOf(string stand) => stand switch
    {
        "e" => (1, 0),
        "s" => (0, 1),
        "w" => (-1, 0),
        "n" => (0, -1),
        _ => null,
    };

    private static bool IsSpan(IReadOnlyList<double>? span, string stand) => span is null
        ? stand == Ring
        : span.Count == 2 && span[0] < span[1] && span[1] - span[0] <= Math.Tau + 1e-6
            && span.All(at => Math.Abs(at) <= 4 * Math.PI);

    private static bool HasPitchInside(DraftEdge edge)
    {
        return Holds(PitchX, PitchZ) && Holds(PitchX, -PitchZ) && Holds(-PitchX, PitchZ) && Holds(-PitchX, -PitchZ);

        bool Holds(double x, double z)
        {
            var (across, along) = ((x - edge.Cx!.Value) / edge.A!.Value, (z - edge.Cz!.Value) / edge.B!.Value);
            return (across * across) + (along * along) <= 1;
        }
    }

    private static bool StaysOffThePitch(DraftEdge edge)
    {
        const int Steps = 256;
        var (from, to) = (edge.Span![0], edge.Span[1]);
        return Enumerable.Range(0, Steps + 1).All(step =>
        {
            var at = from + ((to - from) * step / Steps);
            return Math.Abs(edge.Cx!.Value + (edge.A!.Value * Math.Cos(at))) >= PitchX
                || Math.Abs(edge.Cz!.Value + (edge.B!.Value * Math.Sin(at))) >= PitchZ;
        });
    }

    private static void CheckBlocks(
        InputChecks checks, DraftShape shape, IReadOnlyList<DraftBlock?> blocks, IReadOnlyList<DraftCategory?>? categories)
    {
        var tiers = shape.Tiers!.Select((tier, i) => (Tier: tier!, Blocks: shape.Stands!.Sum(stand => stand!.Blocks![i]))).ToList();
        checks.That(tiers.All(row => row.Blocks <= MaxBlocksPerTier), "blocks", FieldErrors.OutOfRange)
            .That(tiers.Sum(row => row.Blocks) <= MaxBlocks, "blocks", FieldErrors.OutOfRange)
            .That(tiers.Sum(row => row.Blocks) == blocks.Count, "blocks", FieldErrors.DoesNotFit);
        if (checks.Has("blocks"))
        {
            // Without the same number of blocks every one after the difference would be reported.
            return;
        }

        var i = 0;
        for (var at = 0; at < tiers.Count; at++)
        {
            var (tier, number) = (tiers[at].Tier, 0);
            foreach (var stand in shape.Stands!)
            {
                var most = SeatsPerRow(shape, tier, stand!, stand!.Blocks![at]);
                for (var n = 0; n < stand.Blocks[at]; n++)
                {
                    CheckBlock(checks, $"blocks[{i}]", blocks[i], stand, tier, ++number, most);
                    i++;
                }
            }
        }

        var used = blocks.Select(block => block?.Category).ToHashSet();
        var known = (categories ?? []).Select(category => category?.Id).ToHashSet();
        for (i = 0; i < blocks.Count; i++)
        {
            checks.That(blocks[i]?.Category is null or StadiumLayout.Closed || known.Contains(blocks[i]!.Category), $"blocks[{i}].category", FieldErrors.Invalid);
        }

        for (i = 0; i < Math.Min(categories?.Count ?? 0, MaxCategories); i++)
        {
            checks.That(categories![i]?.Id is not { } id || used.Contains(id), $"categories[{i}]", FieldErrors.DoesNotFit);
        }

        checks.That(blocks.Sum(block => block?.Rows?.Sum(count => (long)count) ?? 0) <= MaxSeats, "blocks", FieldErrors.OutOfRange)
            .That(blocks.Any(block => block?.Category > StadiumLayout.Closed), "blocks", FieldErrors.Required);
    }

    private static void CheckBlock(
        InputChecks checks, string field, DraftBlock? block, DraftStand stand, DraftTier tier, int number, int[] most)
    {
        if (block is null)
        {
            checks.That(false, field, FieldErrors.Required);
            return;
        }

        checks.That(block.Tier is not null, $"{field}.tier", FieldErrors.Required)
            .That(block.Stand is not null, $"{field}.stand", FieldErrors.Required)
            .That(block.Label is not null, $"{field}.label", FieldErrors.Required)
            .That(block.Tier == tier.Id, $"{field}.tier", FieldErrors.DoesNotFit)
            .That(block.Stand == stand.Id, $"{field}.stand", FieldErrors.DoesNotFit)
            .That(block.Label == StadiumDocument.Label(tier.Id!.Value, number), $"{field}.label", FieldErrors.DoesNotFit)
            .That(block.Category is not null, $"{field}.category", FieldErrors.Required)
            .That(block.Away != true || block.Category != StadiumLayout.Closed, $"{field}.away", FieldErrors.Invalid)
            .That(block.Rows is not null, $"{field}.rows", FieldErrors.Required)
            .That(block.Rows?.Count == tier.Rows, $"{field}.rows", FieldErrors.DoesNotFit)
            .That(block.Rows?.All(count => count is >= 4 and <= 60) != false, $"{field}.rows", FieldErrors.OutOfRange);
        if (block.Rows?.Count == most.Length)
        {
            // Browsers find the length of an arc by approximation, so their last seat may differ.
            var straight = stand.Edge!.Type == StadiumDocument.Line;
            checks.That(block.Rows.Zip(most).All(row => straight ? row.First == row.Second : row.First <= row.Second + 1), $"{field}.rows", FieldErrors.DoesNotFit);
        }
    }

    /// <summary>How many seats fit into a block of the stand, for every row of the tier.</summary>
    private static int[] SeatsPerRow(DraftShape shape, DraftTier tier, DraftStand stand, int blocks)
    {
        if (blocks == 0)
        {
            return [];
        }

        return
        [
            .. Enumerable.Range(0, tier.Rows!.Value).Select(row =>
            {
                var length = stand.Edge!.Length ?? ArcLength(stand.Edge, tier.InnerOffset!.Value + ((row + 0.5) * tier.RowDepth!.Value));
                return (int)Math.Floor(((length / blocks) - shape.Aisle!.Value) / shape.SeatWidth!.Value);
            }),
        ];
    }

    /// <summary>The length of an arc whose semi-axes are longer by the offset, by adding up short chords.</summary>
    private static double ArcLength(DraftEdge edge, double offset)
    {
        const int Steps = 1440;
        var (a, b) = (edge.A!.Value + offset, edge.B!.Value + offset);
        var (from, to) = edge.Span is { } span ? (span[0], span[1]) : (0, Math.Tau);
        var (length, x, z) = (0d, a * Math.Cos(from), b * Math.Sin(from));
        for (var step = 1; step <= Steps; step++)
        {
            var at = from + ((to - from) * step / Steps);
            var (nextX, nextZ) = (a * Math.Cos(at), b * Math.Sin(at));
            length += Math.Sqrt(((nextX - x) * (nextX - x)) + ((nextZ - z) * (nextZ - z)));
            (x, z) = (nextX, nextZ);
        }

        return length;
    }

    private static void Range(InputChecks checks, double? value, string field, double from, double to) =>
        checks.That(value is not null, field, FieldErrors.Required).That(value >= from && value <= to, field, FieldErrors.OutOfRange);

    private static bool TryCopy(JsonElement element, Utf8JsonWriter writer)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                writer.WriteStartObject();
                foreach (var property in element.EnumerateObject())
                {
                    if (TryRead(() => property.Name) is not { } name)
                    {
                        return false;
                    }

                    writer.WritePropertyName(name);
                    if (!TryCopy(property.Value, writer))
                    {
                        return false;
                    }
                }

                writer.WriteEndObject();
                return true;
            case JsonValueKind.Array:
                writer.WriteStartArray();
                foreach (var item in element.EnumerateArray())
                {
                    if (!TryCopy(item, writer))
                    {
                        return false;
                    }
                }

                writer.WriteEndArray();
                return true;
            case JsonValueKind.String:
                if (TryRead(() => element.GetString()!) is not { } text)
                {
                    return false;
                }

                writer.WriteStringValue(text);
                return true;
            case JsonValueKind.Number:
                if (!element.TryGetDouble(out var number) || !double.IsFinite(number))
                {
                    return false;
                }

                writer.WriteNumberValue(number);
                return true;
            default:
                element.WriteTo(writer);
                return true;
        }
    }

    /// <summary>Null for half a character (which cannot be decoded) and for control characters.</summary>
    private static string? TryRead(Func<string> read)
    {
        try
        {
            var text = read();
            return PlainText.IsBroken(text) ? null : text;
        }
        catch (InvalidOperationException)
        {
            return null;
        }
    }

    [GeneratedRegex(@"^#[0-9a-fA-F]{6}\z")]
    private static partial Regex Color();
}
