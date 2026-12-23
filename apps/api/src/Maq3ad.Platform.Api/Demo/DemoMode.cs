using System.Security.Cryptography;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Http;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Demo;

/// <summary>Section <c>Demo</c>.</summary>
public sealed class DemoOptions
{
    public const string Section = "Demo";

    /// <summary>On unless it is switched off explicitly; development defaults to off.</summary>
    public bool? Enabled { get; set; }
}

/// <summary>
/// In demo mode no real personal data may reach the database (AC-1). Pass every name, phone,
/// e-mail and free text that a person typed through this before storing it. When demo mode is
/// off the values come back unchanged.
/// </summary>
public interface IDemoMode
{
    bool Enabled { get; }

    /// <summary>The name to store: a sample name in demo mode.</summary>
    string Name(string name, string language);

    /// <summary>The phone to store (E.164): a number reserved for fiction in demo mode.</summary>
    string? Phone(string? phone);

    /// <summary>Name and phone together, for bookings.</summary>
    Contact Contact(Contact contact, string language);

    /// <summary>A note or a reason written by a customer: dropped in demo mode. Blank becomes null.</summary>
    string? FreeText(string? text);

    /// <summary>False when the address could belong to a real person and demo mode is on.</summary>
    bool AcceptsEmail(string email);
}

internal sealed class DemoMode(IOptions<DemoOptions> options, IHostEnvironment environment) : IDemoMode
{
    // Reserved by RFC 2606 and RFC 6761: nobody can receive mail there.
    private static readonly string[] ReservedDomains = ["example.com", "example.org", "example.net"];

    private static readonly string[] ArabicNames = ["ضيف تجريبي", "زائر تجريبي", "مشجّع تجريبي", "لاعب تجريبي"];
    private static readonly string[] EnglishNames = ["Sample Guest", "Sample Visitor", "Sample Fan", "Sample Player"];

    public bool Enabled { get; } = options.Value.Enabled ?? !environment.IsDevelopment();

    public string Name(string name, string language) => !Enabled
        ? name.Trim()
        : RandomNumberGenerator.GetItems<string>(language == Languages.English ? EnglishNames : ArabicNames, 1)[0];

    public string? Phone(string? phone) => !Enabled || phone is null ? phone : SamplePhone();

    public Contact Contact(Contact contact, string language) => new(Name(contact.Name, language), Phone(contact.Phone)!);

    public string? FreeText(string? text) => Enabled || string.IsNullOrWhiteSpace(text) ? null : text.Trim();

    public bool AcceptsEmail(string email)
    {
        if (!Enabled)
        {
            return true;
        }

        var domain = email[(email.LastIndexOf('@') + 1)..].ToLowerInvariant();
        return ReservedDomains.Contains(domain) || domain.EndsWith(".test", StringComparison.Ordinal);
    }

    /// <summary>+44 7700 900000 to 900999 is set aside for drama and never assigned to a person.</summary>
    private static string SamplePhone() => $"+447700900{RandomNumberGenerator.GetInt32(1000):D3}";
}

internal static class DemoSetup
{
    public static IServiceCollection AddDemo(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddCheckedOptions<DemoOptions>(configuration, DemoOptions.Section);
        services.AddSingleton<IDemoMode, DemoMode>();
        return services;
    }
}
