using System.Collections.Concurrent;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Demo;
using Maq3ad.Platform.Api.Http;

namespace Maq3ad.Platform.Api.Mail;

/// <summary>An e-mail in plain text. Texts say that the site is a demo wherever a booking is mentioned.</summary>
/// <param name="To">The recipient.</param>
/// <param name="Kind">What it is, e.g. <c>resetPassword</c>.</param>
/// <param name="Subject">In the recipient's language.</param>
/// <param name="Text">In the recipient's language.</param>
public sealed record MailMessage(string To, string Kind, string Subject, string Text);

/// <summary>
/// Sends e-mail. There is no provider yet: in development messages land in the mailbox of
/// <c>/api/dev/mailbox</c>, elsewhere they are dropped, so nothing may depend on their arrival.
/// </summary>
public interface IMailer
{
    Task SendAsync(MailMessage message, CancellationToken cancellationToken);
}

/// <summary>Keeps the last messages in memory. Development only: it holds addresses and links (AC-9).</summary>
public sealed class DevMailbox(TimeProvider time) : IMailer
{
    private const int Capacity = 200;
    private readonly ConcurrentQueue<StoredMail> messages = new();

    public Task SendAsync(MailMessage message, CancellationToken cancellationToken)
    {
        messages.Enqueue(new StoredMail(message.To, message.Kind, message.Subject, message.Text, time.Now()));
        while (messages.Count > Capacity)
        {
            messages.TryDequeue(out _);
        }

        return Task.CompletedTask;
    }

    /// <summary>Newest first, optionally for one address.</summary>
    public IReadOnlyList<StoredMail> Read(string? to) =>
        [.. messages.Where(mail => to is null || string.Equals(mail.To, to, StringComparison.OrdinalIgnoreCase)).Reverse()];

    public void Forget(string address)
    {
        for (var remaining = messages.Count; remaining > 0 && messages.TryDequeue(out var mail); remaining--)
        {
            if (!string.Equals(mail.To, address, StringComparison.OrdinalIgnoreCase))
            {
                messages.Enqueue(mail);
            }
        }
    }
}

public sealed record StoredMail(string To, string Kind, string Subject, string Text, DateTimeOffset SentAt);

internal sealed class NoMailer(ILogger<NoMailer> logger) : IMailer
{
    public Task SendAsync(MailMessage message, CancellationToken cancellationToken)
    {
        logger.LogWarning("No e-mail provider is configured; dropped a {Kind} message", message.Kind);
        return Task.CompletedTask;
    }
}

internal static class MailSetup
{
    public static IServiceCollection AddMail(this IServiceCollection services, IHostEnvironment environment)
    {
        if (environment.IsDevelopment())
        {
            services.AddSingleton<DevMailbox>();
            services.AddSingleton<IMailer>(provider => provider.GetRequiredService<DevMailbox>());
        }
        else
        {
            services.AddSingleton<IMailer, NoMailer>();
            // With real customers a dropped message is somebody who waits for it.
            services.AddStartupWarning(provider =>
                provider.GetRequiredService<IMailer>() is not NoMailer || provider.GetRequiredService<IDemoMode>().Enabled
                    ? null
                    : "Demo mode is off, but no e-mail provider is connected: nobody receives a link to reset a password or "
                        + "to confirm an address. Connect one before real customers sign up, or leave demo mode on.");
        }

        return services;
    }
}
