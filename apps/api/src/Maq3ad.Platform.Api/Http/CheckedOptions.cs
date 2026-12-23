using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Http;

public static class CheckedOptions
{
    /// <summary>
    /// Binds a section to a type and checks it when the application starts: every complaint is
    /// listed and the process does not start. Use it for everything a deployment must configure.
    /// </summary>
    public static IServiceCollection AddCheckedOptions<TOptions>(
        this IServiceCollection services,
        IConfiguration configuration,
        string section,
        Func<TOptions, IHostEnvironment, IEnumerable<string>>? check = null)
        where TOptions : class
    {
        services.AddOptions<TOptions>().Bind(configuration.GetSection(section)).ValidateOnStart();
        if (check is not null)
        {
            services.AddSingleton<IValidateOptions<TOptions>>(provider =>
                new Check<TOptions>(check, provider.GetRequiredService<IHostEnvironment>()));
        }

        return services;
    }

    /// <summary>
    /// What is wrong with a secret: missing, too short, or still a placeholder. In development
    /// anything goes. Yield the result from a check when it is not null.
    /// </summary>
    public static string? SecretProblem(string name, string? value, IHostEnvironment environment)
    {
        if (environment.IsDevelopment())
        {
            return null;
        }

        if (string.IsNullOrWhiteSpace(value))
        {
            return $"{name} is not set.";
        }

        return value.Length < 32 || value.Contains("development", StringComparison.OrdinalIgnoreCase)
            || value.Contains("change", StringComparison.OrdinalIgnoreCase)
                ? $"{name} must be a random value of at least 32 characters, not a placeholder."
                : null;
    }

    private sealed class Check<TOptions>(
        Func<TOptions, IHostEnvironment, IEnumerable<string>> check, IHostEnvironment environment) : IValidateOptions<TOptions>
        where TOptions : class
    {
        public ValidateOptionsResult Validate(string? name, TOptions options)
        {
            var complaints = check(options, environment).ToList();
            return complaints.Count == 0 ? ValidateOptionsResult.Success : ValidateOptionsResult.Fail(complaints);
        }
    }
}
