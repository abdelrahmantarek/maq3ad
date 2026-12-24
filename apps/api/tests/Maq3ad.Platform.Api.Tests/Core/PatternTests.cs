using System.Reflection;
using System.Text.RegularExpressions;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Tests.Harness;

namespace Maq3ad.Platform.Api.Tests.Core;

/// <summary>In .NET a <c>$</c> also matches before a line break at the very end; only <c>\z</c> is the end.</summary>
public sealed class PatternTests(TestApp app) : IClassFixture<TestApp>
{
    private static readonly IReadOnlyList<MethodInfo> Patterns =
    [
        .. typeof(RequestIds).Assembly.GetTypes()
            .SelectMany(type => type.GetMethods(BindingFlags.Static | BindingFlags.Instance | BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.DeclaredOnly))
            .Where(method => method.GetCustomAttribute<GeneratedRegexAttribute>() is not null),
    ];

    [Theory]
    [InlineData(typeof(RequestIds), "Pattern", "a1b2-c3_d4")]
    [InlineData(typeof(Emails), "Address", "mona@maq3ad.test")]
    [InlineData(typeof(Phones), "International", "+201001234567")]
    [InlineData(typeof(Phones), "SaudiMobile", "0501234567")]
    [InlineData(typeof(Phones), "EgyptianMobile", "01001234567")]
    public void A_line_break_at_the_end_is_not_part_of_a_value(Type type, string name, string value)
    {
        var pattern = (Regex)Patterns.Single(method => method.DeclaringType == type && method.Name == name).Invoke(null, null)!;

        Assert.Matches(pattern, value);
        Assert.DoesNotMatch(pattern, $"{value}\n");
    }

    [Fact]
    public void No_pattern_of_the_application_ends_in_a_dollar_sign()
    {
        Assert.True(Patterns.Count >= 5);
        Assert.All(Patterns, method =>
            Assert.DoesNotMatch(@"(?<!\\)\$\)*\z", method.GetCustomAttribute<GeneratedRegexAttribute>()!.Pattern));
    }

    [Fact]
    public async Task A_request_id_with_a_line_break_is_refused()
    {
        Assert.False(RequestIds.IsValid("a1b2-c3_d4\n"));

        (await (await app.GuestAsync()).PostAsync("ticket-orders", new { requestId = "a1b2-c3_d4\n" }))
            .ExpectInvalid("requestId", "invalid_request_id");
    }

    /// <summary>What people paste often ends in a line break. It is cut off, never stored.</summary>
    [Fact]
    public void Contact_details_lose_the_line_break_they_were_pasted_with()
    {
        Assert.Equal("mona@maq3ad.test", Emails.Clean("mona@maq3ad.test\n"));
        Assert.Equal("+201001234567", Phones.Normalize("+201001234567\n"));
        Assert.Equal("+966501234567", Phones.Normalize("0501234567\n"));
        Assert.Equal("+201001234567", Phones.Normalize("01001234567\n"));
    }
}
