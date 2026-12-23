using System.Diagnostics;
using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using Maq3ad.Platform.Api.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;

namespace Maq3ad.Platform.Api.Errors;

/// <summary>The body of every failure (<c>application/problem+json</c>).</summary>
public sealed record Problem(
    int Status,
    string Code,
    string Message,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] IReadOnlyDictionary<string, object?>? Params,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] IReadOnlyList<ProblemField>? Errors,
    string TraceId)
{
    public const string ContentType = "application/problem+json";

    public static Problem From(Error error, string language, string traceId) => new(
        error.Def.Status,
        error.Def.Code,
        Text(language, error.Def.Ar, error.Def.En, error.Params),
        error.Params is { Count: > 0 } ? error.Params : null,
        error.Fields is { Count: > 0 } fields
            ? [.. fields.Select(field => new ProblemField(
                field.Field, field.Def.Code, Text(language, field.Def.Ar, field.Def.En, field.Params)))]
            : null,
        traceId);

    private static string Text(string language, string ar, string en, IReadOnlyDictionary<string, object?>? details)
    {
        var text = language == Languages.English ? en : ar;
        if (details is null || !text.Contains('{'))
        {
            return text;
        }

        foreach (var (name, value) in details)
        {
            text = text.Replace($"{{{name}}}", Convert.ToString(value, CultureInfo.InvariantCulture), StringComparison.Ordinal);
        }

        return text;
    }
}

public sealed record ProblemField(string Field, string Code, string Message);

/// <summary>Turns an <see cref="Error"/> into a response.</summary>
public static class ProblemWriter
{
    /// <summary>For controllers.</summary>
    public static ObjectResult Result(HttpContext context, Error error)
    {
        var problem = Problem.From(error, context.Language(), TraceId(context));
        return new ObjectResult(problem) { StatusCode = problem.Status, ContentTypes = { Problem.ContentType } };
    }

    public static string TraceId(HttpContext context) => Activity.Current?.TraceId.ToString() ?? context.TraceIdentifier;

    /// <summary>For middleware, where there is no controller.</summary>
    public static Task WriteAsync(HttpContext context, Error error)
    {
        var options = context.RequestServices
            .GetRequiredService<IOptions<JsonOptions>>().Value.JsonSerializerOptions;
        var problem = Problem.From(error, context.Language(), TraceId(context));
        context.Response.StatusCode = problem.Status;
        context.Response.Headers.CacheControl = "no-store";
        return context.Response.WriteAsJsonAsync(problem, options, Problem.ContentType, context.RequestAborted);
    }
}
