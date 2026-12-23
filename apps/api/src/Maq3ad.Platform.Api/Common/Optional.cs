using System.Text.Json;
using System.Text.Json.Serialization;

namespace Maq3ad.Platform.Api.Common;

/// <summary>
/// A property of a <c>PATCH</c> body that may be left out: "not sent" keeps the stored value, while an
/// explicit <c>null</c> clears it. Declare it with a default: <c>Optional&lt;string?&gt; Phone = default</c>.
/// </summary>
[JsonConverter(typeof(OptionalConverterFactory))]
public readonly struct Optional<T>(T value)
{
    public bool IsSent { get; } = true;

    public T Value { get; } = value;

    public T Or(T stored) => IsSent ? Value : stored;
}

internal sealed class OptionalConverterFactory : JsonConverterFactory
{
    public override bool CanConvert(Type typeToConvert) =>
        typeToConvert.IsGenericType && typeToConvert.GetGenericTypeDefinition() == typeof(Optional<>);

    public override JsonConverter CreateConverter(Type typeToConvert, JsonSerializerOptions options) =>
        (JsonConverter)Activator.CreateInstance(
            typeof(OptionalConverter<>).MakeGenericType(typeToConvert.GetGenericArguments()[0]))!;

    private sealed class OptionalConverter<T> : JsonConverter<Optional<T>>
    {
        public override bool HandleNull => true;

        public override Optional<T> Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
        {
            try
            {
                return new(JsonSerializer.Deserialize<T>(ref reader, options)!);
            }
            catch (JsonException exception)
            {
                // The inner path starts at the value. Without one the serializer fills in the property's own.
                throw new JsonException(null, exception);
            }
        }

        public override void Write(Utf8JsonWriter writer, Optional<T> value, JsonSerializerOptions options) =>
            JsonSerializer.Serialize(writer, value.Value, options);
    }
}
