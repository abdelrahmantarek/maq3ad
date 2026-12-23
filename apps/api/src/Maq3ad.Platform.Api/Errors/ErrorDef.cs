namespace Maq3ad.Platform.Api.Errors;

/// <summary>
/// One expected failure: a stable code clients branch on, the HTTP status and the text in both
/// languages. Texts may contain <c>{name}</c> placeholders that are filled from the params.
/// </summary>
public sealed record ErrorDef(string Code, int Status, string Ar, string En)
{
    /// <summary>The same error with machine-readable details, e.g. <c>With(("max", 6))</c>.</summary>
    public Error With(params (string Name, object? Value)[] details) =>
        new(this, details.ToDictionary(detail => detail.Name, detail => detail.Value));
}

/// <summary>An occurrence of an <see cref="ErrorDef"/>.</summary>
public sealed record Error(
    ErrorDef Def,
    IReadOnlyDictionary<string, object?>? Params = null,
    IReadOnlyList<FieldError>? Fields = null)
{
    public string Code => Def.Code;

    public static implicit operator Error(ErrorDef def) => new(def);
}

/// <summary>A rejected input field. <paramref name="Field"/> is the JSON path, e.g. <c>contact.phone</c>.</summary>
public sealed record FieldError(string Field, FieldErrorDef Def, IReadOnlyDictionary<string, object?>? Params = null);

/// <summary>Why a field was rejected; same idea as <see cref="ErrorDef"/> without a status.</summary>
public sealed record FieldErrorDef(string Code, string Ar, string En);
