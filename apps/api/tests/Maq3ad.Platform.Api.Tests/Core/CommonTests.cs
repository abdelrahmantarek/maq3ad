using System.Text.Json;
using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Tests.Core;

public sealed class CommonTests
{
    private static readonly TimeZoneInfo Cairo = ZonedTime.Zone("Africa/Cairo");

    [Theory]
    // Winter and summer offsets.
    [InlineData("2027-01-22", "20:00", "2027-01-22T18:00:00Z")]
    [InlineData("2027-07-22", "20:00", "2027-07-22T17:00:00Z")]
    // The clocks skip 00:00-01:00 on the last Friday of April: midnight is 01:00.
    [InlineData("2027-04-30", "00:00", "2027-04-29T22:00:00Z")]
    [InlineData("2027-04-30", "00:30", "2027-04-29T22:00:00Z")]
    [InlineData("2027-04-30", "01:00", "2027-04-29T22:00:00Z")]
    [InlineData("2027-04-30", "09:00", "2027-04-30T06:00:00Z")]
    // 23:00-24:00 on the last Thursday of October happens twice: the first one counts.
    [InlineData("2027-10-28", "23:30", "2027-10-28T20:30:00Z")]
    [InlineData("2027-10-29", "00:00", "2027-10-28T22:00:00Z")]
    public void Local_times_become_the_right_instants(string date, string time, string expected)
    {
        var instant = ZonedTime.ToUtc(DateOnly.Parse(date), TimeOnly.Parse(time), Cairo);

        Assert.Equal(DateTimeOffset.Parse(expected), instant);
        Assert.Equal(TimeSpan.Zero, instant.Offset);
    }

    [Fact]
    public void Days_have_the_length_they_really_have()
    {
        static double Hours(string date) =>
            (ZonedTime.EndOfDay(DateOnly.Parse(date), Cairo) - ZonedTime.StartOfDay(DateOnly.Parse(date), Cairo)).TotalHours;

        Assert.Equal(24, Hours("2027-01-22"));
        Assert.Equal(23, Hours("2027-04-30"));
        Assert.Equal(25, Hours("2027-10-28"));
        Assert.True(ZonedTime.IsSkipped(new DateOnly(2027, 4, 30), new TimeOnly(0, 15), Cairo));
        Assert.True(ZonedTime.IsRepeated(new DateOnly(2027, 10, 28), new TimeOnly(23, 15), Cairo));
        Assert.Equal((new DateOnly(2027, 4, 30), new TimeOnly(1, 0)), ZonedTime.ToLocal(ZonedTime.StartOfDay(new DateOnly(2027, 4, 30), Cairo), Cairo));
    }

    [Fact]
    public void References_use_the_alphabet_of_the_contract()
    {
        var codes = Enumerable.Range(0, 2000).Select(_ => ReferenceCodes.New(ReferenceCodes.TicketOrder)).ToList();

        Assert.All(codes, code => Assert.Matches("^MQ-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$", code));
        Assert.All(codes, code => Assert.Equal(ReferenceCodes.Length, code.Length));
        Assert.Equal(codes.Count, codes.Distinct().Count());
    }

    [Theory]
    [InlineData("tk-7f3k-q2zd", "TK-7F3K-Q2ZD")]
    [InlineData(" TK 7F3K Q2ZD ", "TK-7F3K-Q2ZD")]
    [InlineData("tk7f3kq2zd", "TK-7F3K-Q2ZD")]
    [InlineData("MQ-7F3K-Q2ZD", null)]
    [InlineData("TK-7F3K-Q2Z0", null)]
    [InlineData("TK-7F3K", null)]
    [InlineData(null, null)]
    public void References_are_read_the_way_people_type_them(string? input, string? expected) =>
        Assert.Equal(expected, ReferenceCodes.Normalize(input, ReferenceCodes.Ticket));

    [Theory]
    [InlineData("+201001234567", "+201001234567")]
    [InlineData("0100 123 4567", "+201001234567")]
    [InlineData("٠١٠٠١٢٣٤٥٦٧", "+201001234567")]
    [InlineData("0020 100-123-4567", "+201001234567")]
    [InlineData("+966501234567", "+966501234567")]
    [InlineData("050 123 4567", "+966501234567")]
    [InlineData("٠٥٩١٢٣٤٥٦٧", "+966591234567")]
    [InlineData("00966 50-123-4567", "+966501234567")]
    [InlineData("050123456", null)]
    [InlineData("05012345678", null)]
    [InlineData("0112345678", null)]
    [InlineData("501234567", null)]
    [InlineData("+44 (7700) 900123", "+447700900123")]
    [InlineData("12345", null)]
    [InlineData("call me", null)]
    [InlineData("", null)]
    public void Phones_are_stored_in_one_form(string input, string? expected) =>
        Assert.Equal(expected, Phones.Normalize(input));

    [Theory]
    [InlineData("+201001234321", "••• ••• 4321")]
    [InlineData("12", "••• ••• 12")]
    [InlineData(null, "")]
    public void AD1_masked_phones_show_the_last_digits_only(string? phone, string expected) =>
        Assert.Equal(expected, Phones.Mask(phone));

    [Theory]
    [InlineData(25000, 5, 1250)]
    [InlineData(1010, 5, 51)]
    [InlineData(1009, 5, 50)]
    [InlineData(0, 5, 0)]
    [InlineData(333, 7.5, 25)]
    public void Fees_round_halves_up(long price, decimal rate, long expected) =>
        Assert.Equal(expected, Money.Fee(price, rate));

    [Theory]
    [InlineData(315_000, "3150.00 SAR")]
    [InlineData(5, "0.05 SAR")]
    [InlineData(0, "0.00 SAR")]
    public void Amounts_read_the_same_everywhere_in_the_audit_log(long minor, string expected) =>
        Assert.Equal(expected, Money.Text(minor));

    [Theory]
    [InlineData("abcdEFGH", true)]
    [InlineData("a1b2-c3_d4", true)]
    [InlineData("short", false)]
    [InlineData("has space", false)]
    [InlineData(null, false)]
    public void Request_ids_have_a_fixed_shape(string? value, bool valid) => Assert.Equal(valid, RequestIds.IsValid(value));

    [Fact]
    public void Fingerprints_tell_payloads_apart()
    {
        var at = DateTimeOffset.Parse("2027-01-22T18:00:00Z");

        Assert.Equal(RequestIds.Fingerprint(at, 2, "a"), RequestIds.Fingerprint(at, 2, "a"));
        Assert.NotEqual(RequestIds.Fingerprint(at, 2, "a"), RequestIds.Fingerprint(at, 3, "a"));
        Assert.NotEqual(RequestIds.Fingerprint("a", "b"), RequestIds.Fingerprint("ab", ""));
    }

    [Fact]
    public void Wall_clock_times_have_no_seconds()
    {
        Assert.Equal("\"18:05\"", JsonSerializer.Serialize(new TimeOnly(18, 5), Json.Options));
        Assert.Equal(new TimeOnly(18, 5), JsonSerializer.Deserialize<TimeOnly>("\"18:05\"", Json.Options));
        Assert.Throws<JsonException>(() => JsonSerializer.Deserialize<TimeOnly>("\"18:05:09\"", Json.Options));
    }

    [Fact]
    public void Pages_are_clamped()
    {
        Assert.Equal((1, 20, 0), Shape(new PageRequest(null, null)));
        Assert.Equal((1, 100, 0), Shape(new PageRequest(-3, 5000)));
        Assert.Equal((3, 10, 20), Shape(new PageRequest(3, 10)));

        static (int, int, int) Shape(PageRequest page) => (page.Page, page.PageSize, page.Skip);
    }
}
