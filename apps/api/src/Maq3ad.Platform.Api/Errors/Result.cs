using System.Diagnostics.CodeAnalysis;

namespace Maq3ad.Platform.Api.Errors;

/// <summary>The outcome of an operation without a value: success, or an expected failure.</summary>
public readonly struct Result
{
    private Result(Error? error) => Error = error;

    public Error? Error { get; }

    [MemberNotNullWhen(true, nameof(Error))]
    public bool Failed => Error is not null;

    public static Result Ok => default;

    public static implicit operator Result(Error error) => new(error);

    public static implicit operator Result(ErrorDef def) => new(new Error(def));
}

/// <summary>
/// The outcome of an operation: a value, or an expected failure. Return the value or an
/// <see cref="ErrorDef"/> directly; both convert.
/// </summary>
public readonly struct Result<T>
{
    private readonly T? value;

    private Result(T value)
    {
        this.value = value;
        Error = null;
    }

    private Result(Error error)
    {
        value = default;
        Error = error;
    }

    public Error? Error { get; }

    [MemberNotNullWhen(true, nameof(Error))]
    public bool Failed => Error is not null;

    /// <summary>The value. Reading it from a failure is a bug and throws.</summary>
    public T Value => Error is null
        ? value!
        : throw new InvalidOperationException($"The result failed with '{Error.Code}' and has no value.");

    public Result<TOther> Map<TOther>(Func<T, TOther> map) =>
        Failed ? new Result<TOther>(Error) : new Result<TOther>(map(Value));

    /// <summary>For a <typeparamref name="T"/> that is an interface, where implicit conversion is not allowed.</summary>
    public static Result<T> Of(T value) => new(value);

    public static implicit operator Result<T>(T value) => new(value);

    public static implicit operator Result<T>(Error error) => new(error);

    public static implicit operator Result<T>(ErrorDef def) => new(new Error(def));
}
