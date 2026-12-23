using System.Numerics;

namespace Maq3ad.Platform.Api.Matches;

/// <summary>
/// One bit per seat, as the contract sends it: seat <c>i</c> is bit <c>i &amp; 7</c> of byte
/// <c>i &gt;&gt; 3</c>, least significant bit first.
/// </summary>
public sealed class SeatBitmap
{
    private readonly byte[] _bits;

    public SeatBitmap(int seatCount)
        : this(seatCount, new byte[(seatCount + 7) / 8])
    {
    }

    private SeatBitmap(int seatCount, byte[] bits)
    {
        SeatCount = seatCount;
        _bits = bits;
    }

    public int SeatCount { get; }

    public int Count => _bits.Sum(value => BitOperations.PopCount(value));

    public bool this[int seat]
    {
        get => (_bits[Index(seat)] & Mask(seat)) != 0;
        set
        {
            if (value)
            {
                _bits[Index(seat)] |= Mask(seat);
            }
            else
            {
                _bits[Index(seat)] &= (byte)~Mask(seat);
            }
        }
    }

    public SeatBitmap Copy() => new(SeatCount, (byte[])_bits.Clone());

    public string ToBase64() => Convert.ToBase64String(_bits);

    private static byte Mask(int seat) => (byte)(1 << (seat & 7));

    private int Index(int seat)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(seat);
        ArgumentOutOfRangeException.ThrowIfGreaterThanOrEqual(seat, SeatCount);
        return seat >> 3;
    }
}
