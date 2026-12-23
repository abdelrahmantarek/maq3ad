using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

namespace Maq3ad.Platform.Api.Tests.Harness;

/// <summary>For checks that depend on where the application runs.</summary>
public sealed class FakeEnvironment(string name) : IHostEnvironment
{
    public string EnvironmentName { get; set; } = name;

    public string ApplicationName { get; set; } = "tests";

    public string ContentRootPath { get; set; } = "/";

    public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
}
