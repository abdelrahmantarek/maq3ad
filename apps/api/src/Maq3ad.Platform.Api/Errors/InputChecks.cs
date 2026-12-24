using System.Diagnostics.CodeAnalysis;

namespace Maq3ad.Platform.Api.Errors;

/// <summary>
/// Collects what is wrong with an input so that the caller hears about every field at once:
/// <code>
/// var checks = new InputChecks();
/// checks.That(body.Slots > 0, "slots", FieldErrors.OutOfRange);
/// if (checks.Failed(out var error)) return error;
/// </code>
/// </summary>
public sealed class InputChecks
{
    private readonly List<FieldError> errors = [];

    public InputChecks That(bool valid, string field, FieldErrorDef def, params (string Name, object? Value)[] details)
    {
        if (!valid && errors.All(error => error.Field != field))
        {
            errors.Add(new FieldError(field, def,
                details.Length == 0 ? null : details.ToDictionary(detail => detail.Name, detail => detail.Value)));
        }

        return this;
    }

    /// <summary>
    /// A required text of at most <paramref name="max"/> characters, without control characters
    /// (<see cref="Common.PlainText"/>). Set <paramref name="lines"/> for what people type into a text area.
    /// </summary>
    public InputChecks Text(string? value, string field, int max, int min = 1, bool lines = false)
    {
        var length = value?.Trim().Length ?? 0;
        return That(length > 0, field, FieldErrors.Required)
            .That(length >= min, field, FieldErrors.TooShort)
            .OptionalText(value, field, max, lines);
    }

    /// <summary>An optional text of at most <paramref name="max"/> characters, checked like <see cref="Text"/>.</summary>
    public InputChecks OptionalText(string? value, string field, int max, bool lines = false)
    {
        var text = value?.Trim();
        return That((text?.Length ?? 0) <= max, field, FieldErrors.TooLong)
            .That(lines ? Common.PlainText.IsLines(text) : Common.PlainText.IsLine(text), field, FieldErrors.Invalid);
    }

    public InputChecks RequestId(string? value, string field = "requestId") =>
        That(Common.RequestIds.IsValid(value), field, FieldErrors.InvalidRequestId);

    /// <summary>Adds what other checks found.</summary>
    public InputChecks Add(InputChecks other)
    {
        errors.AddRange([.. other.errors.Where(error => !Has(error.Field))]);
        return this;
    }

    /// <summary>Whether something is wrong with this field.</summary>
    public bool Has(string field) => errors.Exists(error => error.Field == field);

    public bool Failed([NotNullWhen(true)] out Error? error)
    {
        error = errors.Count == 0 ? null : new Error(CommonErrors.ValidationFailed, Fields: [.. errors]);
        return error is not null;
    }

    /// <summary>The validation error for a single field.</summary>
    public static Error Fail(string field, FieldErrorDef def) =>
        new(CommonErrors.ValidationFailed, Fields: [new FieldError(field, def)]);
}
