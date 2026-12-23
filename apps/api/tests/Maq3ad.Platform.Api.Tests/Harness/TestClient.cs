using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Maq3ad.Platform.Api.Auth;
using Maq3ad.Platform.Api.Common;

namespace Maq3ad.Platform.Api.Tests.Harness;

/// <summary>
/// One browser: its own cookies, the client header, English messages. Paths are relative to the
/// surface (<c>matches/…</c> for customers, <c>calendar</c> for staff); a leading slash makes them absolute.
/// </summary>
public sealed class TestClient(HttpClient http, CookieContainer cookies, AppUser? user)
{
    /// <summary>Password of the accounts that the harness creates.</summary>
    public const string Password = "correct-horse-1";

    public HttpClient Http { get; } = http;

    public CookieContainer Cookies { get; } = cookies;

    /// <summary>The account behind the session the harness created; null for a visitor.</summary>
    public Guid UserId => user?.Id ?? throw new InvalidOperationException("This client was created without an account.");

    public string Email => user?.Email ?? throw new InvalidOperationException("This client has no e-mail address.");

    public Task<ApiResponse> GetAsync(string path) => SendAsync(HttpMethod.Get, path);

    public Task<ApiResponse> PostAsync(string path, object? body = null) => SendAsync(HttpMethod.Post, path, body);

    public Task<ApiResponse> PutAsync(string path, object? body = null) => SendAsync(HttpMethod.Put, path, body);

    public Task<ApiResponse> PatchAsync(string path, object? body = null) => SendAsync(HttpMethod.Patch, path, body);

    public Task<ApiResponse> DeleteAsync(string path, object? body = null) => SendAsync(HttpMethod.Delete, path, body);

    public async Task<ApiResponse> SendAsync(
        HttpMethod method, string path, object? body = null, params (string Name, string Value)[] headers)
    {
        using var request = new HttpRequestMessage(method, path);
        if (body is not null)
        {
            request.Content = JsonContent.Create(body, body.GetType(), options: Json.Options);
        }

        foreach (var (name, value) in headers)
        {
            request.Headers.Remove(name);
            request.Headers.TryAddWithoutValidation(name, value);
        }

        var response = await Http.SendAsync(request);
        return new ApiResponse(response, await response.Content.ReadAsByteArrayAsync());
    }

    /// <summary>A fresh <c>requestId</c>.</summary>
    public static string NewRequestId() => Guid.NewGuid().ToString("N");
}

/// <summary>A response that was read completely.</summary>
public sealed class ApiResponse(HttpResponseMessage message, byte[] bytes)
{
    public HttpResponseMessage Message { get; } = message;

    public byte[] Bytes { get; } = bytes;

    public string Body => System.Text.Encoding.UTF8.GetString(Bytes);

    public int Status => (int)Message.StatusCode;

    /// <summary>The body as untyped JSON, to check exact property names.</summary>
    public JsonElement Json => JsonDocument.Parse(Bytes).RootElement;

    /// <summary>The body as a contract record, after checking the status.</summary>
    public T Read<T>(int status = 200)
    {
        Assert.True(status == Status, $"Expected {status} but got {Status}: {Body}");
        return JsonSerializer.Deserialize<T>(Bytes, Common.Json.Options)!;
    }

    /// <summary>Checks a success without a body.</summary>
    public void Expect(int status) => Assert.True(status == Status, $"Expected {status} but got {Status}: {Body}");

    /// <summary>Checks that the call failed with this status and code, and returns the problem.</summary>
    public ProblemBody ExpectProblem(int status, string code)
    {
        Assert.True(status == Status, $"Expected {status} {code} but got {Status}: {Body}");
        Assert.Equal("application/problem+json", Message.Content.Headers.ContentType?.MediaType);
        var problem = JsonSerializer.Deserialize<ProblemBody>(Bytes, Common.Json.Options)!;
        Assert.Equal(code, problem.Code);
        Assert.Equal(status, problem.Status);
        Assert.False(string.IsNullOrWhiteSpace(problem.Message));
        Assert.False(string.IsNullOrWhiteSpace(problem.TraceId));
        return problem;
    }

    /// <summary>Checks a <c>validation_failed</c> that names this field.</summary>
    public void ExpectInvalid(string field, string? code = null)
    {
        var problem = ExpectProblem(400, "validation_failed");
        var error = Assert.Single(problem.Errors ?? [], candidate => candidate.Field == field);
        if (code is not null)
        {
            Assert.Equal(code, error.Code);
        }
    }
}

public sealed record ProblemBody(
    int Status, string Code, string Message, Dictionary<string, JsonElement>? Params, ProblemFieldBody[]? Errors, string TraceId);

public sealed record ProblemFieldBody(string Field, string Code, string Message);
