namespace Maq3ad.Platform.Api.Common;

/// <summary>
/// The real clock plus an offset, so that development and tests can watch holds and deadlines
/// expire. Registered only in development; elsewhere the clock is <see cref="TimeProvider.System"/>.
/// </summary>
public sealed class ShiftableTimeProvider : TimeProvider
{
    private long offsetTicks;

    public TimeSpan Offset => TimeSpan.FromTicks(Interlocked.Read(ref offsetTicks));

    public override DateTimeOffset GetUtcNow() => base.GetUtcNow() + Offset;

    public void Advance(TimeSpan by) => Interlocked.Add(ref offsetTicks, by.Ticks);

    /// <summary>Moves the clock to an instant; it keeps running from there.</summary>
    public void SetUtcNow(DateTimeOffset now) =>
        Interlocked.Exchange(ref offsetTicks, (now - base.GetUtcNow()).Ticks);

    public void Reset() => Interlocked.Exchange(ref offsetTicks, 0);
}

public static class TimeProviderExtensions
{
    /// <summary>
    /// Now, cut to microseconds: what PostgreSQL stores. A value that was just written therefore
    /// equals the value that is read back.
    /// </summary>
    public static DateTimeOffset Now(this TimeProvider time)
    {
        var now = time.GetUtcNow();
        return new DateTimeOffset(now.Ticks - (now.Ticks % TimeSpan.TicksPerMicrosecond), TimeSpan.Zero);
    }
}
