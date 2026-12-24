using System.Text.Json;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>Where a seat is: what is printed on a ticket, plus the price category.</summary>
public readonly record struct SeatPlace(int Seat, string Block, int Row, int Number, int CategoryId);

/// <summary>
/// A stadium's seats in their canonical order, read from the layout document the 3D client also
/// uses. Seat <c>i</c> belongs to the block and the row whose ranges contain <c>i</c>.
/// The document itself is kept as it is and served byte for byte.
/// </summary>
public sealed class StadiumLayout
{
    /// <summary>The category of seats that are never sold. It cannot have a price, so everything treats them as taken.</summary>
    public const int Closed = 0;

    private readonly Block[] _blocks;
    private readonly byte[] _categoryOfSeat;

    private StadiumLayout(string key, string version, int seatCount, Block[] blocks, byte[] document)
    {
        Key = key;
        Version = version;
        SeatCount = seatCount;
        Document = document;
        _blocks = blocks;
        _categoryOfSeat = new byte[seatCount];
        foreach (var block in blocks)
        {
            Array.Fill(_categoryOfSeat, (byte)block.Category, block.SeatStart, block.SeatCount);
        }

        SeatsByCategory = _categoryOfSeat
            .Where(category => category != Closed)
            .GroupBy(category => (int)category)
            .OrderBy(group => group.Key)
            .ToDictionary(group => group.Key, group => group.Count());
        SellableSeats = SeatsByCategory.Values.Sum();
    }

    public string Key { get; }

    public string Version { get; }

    /// <summary>All seats, closed ones included: the numbers run from 0 to one less.</summary>
    public int SeatCount { get; }

    /// <summary>The seats that belong to a category.</summary>
    public int SellableSeats { get; }

    /// <summary>The JSON document exactly as it is stored.</summary>
    public ReadOnlyMemory<byte> Document { get; }

    /// <summary>Without the closed seats.</summary>
    public IReadOnlyDictionary<int, int> SeatsByCategory { get; }

    /// <summary>Every row as a range of seats, in canonical order.</summary>
    public IEnumerable<(int SeatStart, int Count)> Rows =>
        _blocks.SelectMany(block => block.Rows.Select(row => (row.SeatStart, row.Count)));

    public bool Contains(int seat) => seat >= 0 && seat < SeatCount;

    public int CategoryOf(int seat) => _categoryOfSeat[seat];

    public SeatPlace Locate(int seat)
    {
        if (!Contains(seat))
        {
            throw new ArgumentOutOfRangeException(nameof(seat), seat, "The layout has no such seat.");
        }

        var block = _blocks[LastStartingAtOrBefore(_blocks, b => b.SeatStart, seat)];
        var row = block.Rows[LastStartingAtOrBefore(block.Rows, r => r.SeatStart, seat)];
        return new SeatPlace(seat, block.Label, row.Number, seat - row.SeatStart + 1, block.Category);
    }

    /// <summary>
    /// Reads a layout document. Seat numbers are stored with every claim and ticket, so a document
    /// whose ranges leave a gap or overlap is refused instead of silently renumbering seats.
    /// </summary>
    public static StadiumLayout Parse(ReadOnlyMemory<byte> document)
    {
        using var json = JsonDocument.Parse(document);
        var root = json.RootElement;
        var key = root.GetProperty("key").GetString();
        var version = root.GetProperty("version").GetString();
        var seatCount = root.GetProperty("seatCount").GetInt32();
        if (string.IsNullOrEmpty(key) || string.IsNullOrEmpty(version) || seatCount <= 0)
        {
            throw new InvalidDataException("A stadium layout needs a key, a version and seats.");
        }

        // The first format has no number. Closed blocks came with the second.
        var format = root.TryGetProperty("format", out var declared) ? declared.GetInt32() : 1;
        if (format is not (1 or 2))
        {
            throw new InvalidDataException($"Layout {key} has the format {format}, which this server cannot read.");
        }

        var lowestCategory = format == 1 ? 1 : Closed;
        var blocks = new List<Block>();
        var next = 0;
        foreach (var element in root.GetProperty("blocks").EnumerateArray())
        {
            var label = element.GetProperty("label").GetString();
            var category = element.GetProperty("category").GetInt32();
            var start = element.GetProperty("seatStart").GetInt32();
            var count = element.GetProperty("seatCount").GetInt32();
            var rows = new List<Row>();
            if (string.IsNullOrEmpty(label) || category < lowestCategory || category > byte.MaxValue || start != next || count <= 0)
            {
                throw new InvalidDataException($"Layout {key} has an invalid block at seat {next}.");
            }

            foreach (var row in element.GetProperty("rows").EnumerateArray())
            {
                var (number, rowStart, rowCount) = (row[0].GetInt32(), row[1].GetInt32(), row[2].GetInt32());
                if (rowStart != next || rowCount <= 0)
                {
                    throw new InvalidDataException($"Layout {key}, block {label}: row {number} does not follow the one before it.");
                }

                rows.Add(new Row(number, rowStart, rowCount));
                next += rowCount;
            }

            if (next != start + count)
            {
                throw new InvalidDataException($"Layout {key}, block {label}: its rows do not add up to {count} seats.");
            }

            blocks.Add(new Block(label, category, start, count, [.. rows]));
        }

        if (next != seatCount)
        {
            throw new InvalidDataException($"Layout {key}: its blocks do not add up to {seatCount} seats.");
        }

        return new StadiumLayout(key, version, seatCount, [.. blocks], document.ToArray());
    }

    private static int LastStartingAtOrBefore<T>(T[] ranges, Func<T, int> start, int seat)
    {
        var (low, high) = (0, ranges.Length - 1);
        while (low < high)
        {
            var middle = (low + high + 1) / 2;
            if (start(ranges[middle]) <= seat)
            {
                low = middle;
            }
            else
            {
                high = middle - 1;
            }
        }

        return low;
    }

    private sealed record Block(string Label, int Category, int SeatStart, int SeatCount, Row[] Rows);

    private sealed record Row(int Number, int SeatStart, int Count);
}
