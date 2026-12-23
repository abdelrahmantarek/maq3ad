using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Common;

/// <summary>
/// Work that is started from the command line instead of serving requests:
/// <c>dotnet run -- &lt;name&gt; &lt;arguments&gt;</c>. Register it scoped as <see cref="IConsoleCommand"/>.
/// </summary>
public interface IConsoleCommand
{
    /// <summary>The first argument, e.g. <c>db</c>.</summary>
    string Name { get; }

    /// <summary>One line per form, printed when the arguments are wrong.</summary>
    string Usage { get; }

    /// <summary>Returns the exit code: 0 done, 1 failed, 2 wrong arguments (prints the usage).</summary>
    Task<int> RunAsync(IReadOnlyList<string> arguments, CancellationToken cancellationToken);
}

internal static class ConsoleCommands
{
    /// <summary>Runs the command the arguments name; null when they name none and the server should start.</summary>
    public static async Task<int?> TryRunAsync(WebApplication app, string[] args)
    {
        if (args.Length == 0 || args[0].StartsWith('-'))
        {
            return null;
        }

        try
        {
            return await RunAsync(app.Services, args);
        }
        // A refusal, or settings that are missing: said in one line instead of a crash.
        catch (Exception exception) when (exception is InvalidOperationException or OptionsValidationException)
        {
            await Console.Error.WriteLineAsync(exception.Message);
            return 1;
        }
    }

    private static async Task<int> RunAsync(IServiceProvider services, string[] args)
    {
        await using var scope = services.CreateAsyncScope();
        var commands = scope.ServiceProvider.GetServices<IConsoleCommand>().ToList();
        var command = commands.SingleOrDefault(candidate => candidate.Name == args[0]);
        if (command is null)
        {
            await Console.Error.WriteLineAsync(
                $"Unknown command '{args[0]}'. Commands:{Environment.NewLine}{string.Join(Environment.NewLine, commands.Select(known => known.Usage))}");
            return 2;
        }

        // Everything after the first --option belongs to the configuration.
        var code = await command.RunAsync([.. args.Skip(1).TakeWhile(argument => !argument.StartsWith('-'))], CancellationToken.None);
        if (code == 2)
        {
            await Console.Error.WriteLineAsync(command.Usage);
        }

        return code;
    }
}
