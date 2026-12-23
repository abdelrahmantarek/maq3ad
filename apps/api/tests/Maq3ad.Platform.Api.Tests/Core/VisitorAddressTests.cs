using System.Net;
using Maq3ad.Platform.Api.Tests.Harness;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Tests.Core;

public sealed class BehindProxiesApp() : TestApp(new TestAppSettings
{
    Values = { ["Api:TrustedProxies:0"] = "10.0.0.0/24", ["Api:TrustedProxies:1"] = "203.0.113.9" },
});

/// <summary>The limits count addresses, so nobody may choose theirs.</summary>
public sealed class VisitorAddressTests(BehindProxiesApp app) : IClassFixture<BehindProxiesApp>
{
    [Theory]
    // The proxy nearest to the server wrote the last entry.
    [InlineData("10.0.0.2", "198.51.100.7", "198.51.100.7")]
    // What the visitor sent along stands to the left of it and is ignored.
    [InlineData("10.0.0.2", "1.1.1.1, 198.51.100.7", "198.51.100.7")]
    [InlineData("10.0.0.2", "10.0.0.5, 198.51.100.7", "198.51.100.7")]
    // Several proxies of ours in a row.
    [InlineData("10.0.0.2", "1.1.1.1, 198.51.100.7, 203.0.113.9, 10.0.0.3", "198.51.100.7")]
    // The site's server on the same machine.
    [InlineData("127.0.0.1", "198.51.100.7", "198.51.100.7")]
    [InlineData("::1", "1.1.1.1, 198.51.100.7", "198.51.100.7")]
    [InlineData("::ffff:10.0.0.2", "1.1.1.1, 2001:db8:1:2::7", "2001:db8:1:2::7")]
    // A sender we do not know is the visitor, whatever it claims.
    [InlineData("198.51.100.8", "1.1.1.1", "198.51.100.8")]
    [InlineData("10.0.1.2", "1.1.1.1", "10.0.1.2")]
    [InlineData("10.0.0.2", null, "10.0.0.2")]
    [InlineData("10.0.0.2", "nonsense", "10.0.0.2")]
    public async Task The_visitor_is_the_first_unknown_address_from_the_right(string sender, string? header, string visitor)
    {
        var context = new DefaultHttpContext();
        context.Connection.RemoteIpAddress = IPAddress.Parse(sender);
        if (header is not null)
        {
            context.Request.Headers["X-Forwarded-For"] = header;
        }

        await new ForwardedHeadersMiddleware(
            _ => Task.CompletedTask, NullLoggerFactory.Instance, app.Services.GetRequiredService<IOptions<ForwardedHeadersOptions>>()).Invoke(context);

        Assert.Equal(visitor, context.Connection.RemoteIpAddress!.ToString());
    }
}
