using System.Text.Json;
using System.Text.Json.Serialization;
using Maq3ad.Platform.Api.Common;
using Maq3ad.Platform.Api.Errors;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Maq3ad.Platform.Api.Http;

/// <summary>
/// Refuses texts that no field can accept (<see cref="PlainText.IsBroken"/>) before any code sees them, in bodies,
/// queries and paths. What a single field allows is checked by <see cref="InputChecks"/>.
/// </summary>
internal sealed class BrokenTextConverter : JsonConverter<string>
{
    public override string? Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType != JsonTokenType.String)
        {
            throw new JsonException("A text was expected.");
        }

        var text = reader.GetString()!;
        return PlainText.IsBroken(text) ? throw new JsonException("The text contains control characters.") : text;
    }

    public override void Write(Utf8JsonWriter writer, string value, JsonSerializerOptions options) => writer.WriteStringValue(value);

    public override string ReadAsPropertyName(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options) =>
        reader.GetString()!;

    public override void WriteAsPropertyName(Utf8JsonWriter writer, string value, JsonSerializerOptions options) =>
        writer.WritePropertyName(value);
}

/// <summary><see cref="BrokenTextConverter"/> for the values in the address.</summary>
internal sealed class BrokenTextFilter : IResourceFilter
{
    public void OnResourceExecuting(ResourceExecutingContext context)
    {
        var query = context.HttpContext.Request.Query.SelectMany(pair => pair.Value, (pair, value) => (pair.Key, Value: value));
        var path = context.RouteData.Values.Select(pair => (pair.Key, Value: pair.Value as string));
        var broken = query.Concat(path)
            .Where(pair => pair.Value is not null && PlainText.IsBroken(pair.Value))
            .Select(pair => PlainText.IsLine(pair.Key) ? pair.Key : "query").Distinct()
            .Select(field => new FieldError(field, FieldErrors.Invalid)).ToList();
        if (broken.Count > 0)
        {
            context.Result = ProblemWriter.Result(context.HttpContext, new Error(CommonErrors.ValidationFailed, Fields: broken));
        }
    }

    public void OnResourceExecuted(ResourceExecutedContext context)
    {
    }
}
