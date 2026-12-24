using System.Buffers;
using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>
/// Writes the layout document of a draft that passed <see cref="StadiumRules"/>: it numbers the seats and names the
/// version. The same draft for the same stadium always gives the same bytes, and so the same version.
/// </summary>
public static class StadiumDocument
{
    public const string Stands = "stands";
    public const string Line = "line";
    public const string Arc = "arc";

    private const int Format = 2;

    public static StadiumLayout Create(string key, StadiumDraft draft)
    {
        var seatCount = draft.Blocks!.Sum(block => block!.Rows!.Sum());
        var hash = Convert.ToHexStringLower(SHA256.HashData(Write(key, null, seatCount, draft)));
        // Clients read nothing into it. The number of seats in front makes it tell versions apart at a glance.
        return StadiumLayout.Parse(Write(key, $"{Base36(seatCount)}-{hash[..16]}", seatCount, draft));
    }

    /// <summary>The name of the n-th block of a tier, as it is printed on tickets.</summary>
    public static string Label(int tier, int number) => ((tier * 100) + number).ToString(CultureInfo.InvariantCulture);

    /// <summary>The order of the fields belongs to the version: changing it here would rename every layout.</summary>
    private static byte[] Write(string key, string? version, int seatCount, StadiumDraft draft)
    {
        var buffer = new ArrayBufferWriter<byte>();
        using (var json = new Utf8JsonWriter(buffer))
        {
            json.WriteStartObject();
            json.WriteNumber("format", Format);
            json.WriteString("key", key);
            if (version is not null)
            {
                json.WriteString("version", version);
            }

            json.WriteNumber("seatCount", seatCount);
            json.WritePropertyName("shape");
            WriteShape(json, draft.Shape!);
            json.WriteStartArray("blocks");
            var (index, seat) = (0, 0);
            foreach (var block in draft.Blocks!)
            {
                seat = WriteBlock(json, block!, index++, seat);
            }

            json.WriteEndArray();
            json.WriteEndObject();
        }

        return buffer.WrittenSpan.ToArray();
    }

    private static void WriteShape(Utf8JsonWriter json, DraftShape shape)
    {
        json.WriteStartObject();
        json.WriteString("kind", Stands);
        Write(json, "seatWidth", shape.SeatWidth);
        Write(json, "aisle", shape.Aisle);
        json.WriteStartArray("tiers");
        foreach (var tier in shape.Tiers!)
        {
            json.WriteStartObject();
            json.WriteNumber("id", tier!.Id!.Value);
            json.WriteNumber("rows", tier.Rows!.Value);
            Write(json, "innerOffset", tier.InnerOffset);
            Write(json, "baseY", tier.BaseY);
            Write(json, "rowDepth", tier.RowDepth);
            Write(json, "rowRise", tier.RowRise);
            json.WriteEndObject();
        }

        json.WriteEndArray();
        json.WriteStartArray("stands");
        foreach (var stand in shape.Stands!)
        {
            json.WriteStartObject();
            json.WriteString("id", stand!.Id);
            json.WritePropertyName("edge");
            WriteEdge(json, stand.Edge!);
            json.WriteStartArray("blocks");
            foreach (var count in stand.Blocks!)
            {
                json.WriteNumberValue(count);
            }

            json.WriteEndArray();
            json.WriteEndObject();
        }

        json.WriteEndArray();
        json.WriteEndObject();
    }

    private static void WriteEdge(Utf8JsonWriter json, DraftEdge edge)
    {
        json.WriteStartObject();
        json.WriteString("type", edge.Type);
        if (edge.Type == Line)
        {
            Write(json, "x", edge.X);
            Write(json, "z", edge.Z);
            Write(json, "nx", edge.Nx);
            Write(json, "nz", edge.Nz);
            Write(json, "length", edge.Length);
        }
        else
        {
            Write(json, "cx", edge.Cx);
            Write(json, "cz", edge.Cz);
            Write(json, "a", edge.A);
            Write(json, "b", edge.B);
            if (edge.Span is { } span)
            {
                json.WriteStartArray("span");
                json.WriteNumberValue(Plain(span[0]));
                json.WriteNumberValue(Plain(span[1]));
                json.WriteEndArray();
            }
            else
            {
                json.WriteNull("span");
            }
        }

        json.WriteEndObject();
    }

    private static int WriteBlock(Utf8JsonWriter json, DraftBlock block, int index, int seat)
    {
        json.WriteStartObject();
        json.WriteNumber("index", index);
        json.WriteString("label", block.Label);
        json.WriteNumber("tier", block.Tier!.Value);
        json.WriteString("stand", block.Stand);
        json.WriteNumber("category", block.Category!.Value);
        if (block.Away == true)
        {
            json.WriteBoolean("away", true);
        }

        json.WriteNumber("seatStart", seat);
        json.WriteNumber("seatCount", block.Rows!.Sum());
        json.WriteStartArray("rows");
        for (var row = 0; row < block.Rows!.Count; row++)
        {
            json.WriteStartArray();
            json.WriteNumberValue(row + 1);
            json.WriteNumberValue(seat);
            json.WriteNumberValue(block.Rows[row]);
            json.WriteEndArray();
            seat += block.Rows[row];
        }

        json.WriteEndArray();
        json.WriteEndObject();
        return seat;
    }

    private static void Write(Utf8JsonWriter json, string name, double? value) => json.WriteNumber(name, Plain(value!.Value));

    /// <summary>JavaScript sends no negative zero, but keeps the one it reads.</summary>
    private static double Plain(double value) => value == 0 ? 0 : value;

    private static string Base36(int value)
    {
        const string Digits = "0123456789abcdefghijklmnopqrstuvwxyz";
        var text = "";
        for (var rest = value; rest > 0; rest /= 36)
        {
            text = Digits[rest % 36] + text;
        }

        return text;
    }
}
