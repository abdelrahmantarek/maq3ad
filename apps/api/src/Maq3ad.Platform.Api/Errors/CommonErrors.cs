namespace Maq3ad.Platform.Api.Errors;

/// <summary>The general codes of the contract. Domain codes live in <c>&lt;Domain&gt;Errors</c>.</summary>
public static class CommonErrors
{
    public static readonly ErrorDef ValidationFailed = new("validation_failed", 400,
        "بعض البيانات غير صحيحة. راجع الحقول وحاول مرة أخرى.",
        "Some of the details are not valid. Check the fields and try again.");

    public static readonly ErrorDef ClientHeaderRequired = new("client_header_required", 400,
        "الطلب ناقص: لم يُعرّف التطبيق نفسه.",
        "The request does not say which client sent it.");

    public static readonly ErrorDef Unauthenticated = new("unauthenticated", 401,
        "سجّل الدخول أولًا للمتابعة.",
        "Sign in to continue.");

    public static readonly ErrorDef Forbidden = new("forbidden", 403,
        "ليس لديك صلاحية لهذا الإجراء.",
        "You are not allowed to do this.");

    public static readonly ErrorDef CrossSiteBlocked = new("cross_site_blocked", 403,
        "رُفض الطلب لأنه جاء من موقع آخر.",
        "The request was refused because it came from another site.");

    public static readonly ErrorDef NotFound = new("not_found", 404,
        "لم نجد ما تبحث عنه.",
        "We could not find that.");

    public static readonly ErrorDef MethodNotAllowed = new("method_not_allowed", 405,
        "هذه العملية غير متاحة على هذا العنوان.",
        "That operation is not available here.");

    public static readonly ErrorDef VersionConflict = new("version_conflict", 409,
        "تغيّرت البيانات منذ أن فتحتها. حدّث الصفحة وحاول مرة أخرى.",
        "This was changed since you opened it. Refresh and try again.");

    public static readonly ErrorDef RequestMismatch = new("request_mismatch", 409,
        "استُخدم رقم الطلب نفسه مع بيانات مختلفة.",
        "The same request id was already used with different details.");

    public static readonly ErrorDef PayloadTooLarge = new("payload_too_large", 413,
        "حجم الطلب أكبر من المسموح.",
        "The request is too large.");

    public static readonly ErrorDef UnsupportedMediaType = new("unsupported_media_type", 415,
        "صيغة الطلب غير مدعومة.",
        "The request format is not supported.");

    public static readonly ErrorDef RateLimited = new("rate_limited", 429,
        "محاولات كثيرة في وقت قصير. انتظر قليلًا ثم حاول مرة أخرى.",
        "Too many attempts in a short time. Wait a moment and try again.");

    public static readonly ErrorDef Internal = new("internal_error", 500,
        "حدث خطأ غير متوقع. حاول مرة أخرى بعد قليل.",
        "Something went wrong. Please try again shortly.");

    public static readonly ErrorDef Unavailable = new("unavailable", 503,
        "الخدمة غير متاحة الآن. حاول مرة أخرى بعد قليل.",
        "The service is not available right now. Please try again shortly.");

    /// <summary>The error for a bare HTTP status that no code of ours produced.</summary>
    public static ErrorDef ForStatus(int status) => status switch
    {
        400 => ValidationFailed,
        401 => Unauthenticated,
        403 => Forbidden,
        404 => NotFound,
        405 => MethodNotAllowed,
        413 => PayloadTooLarge,
        415 => UnsupportedMediaType,
        429 => RateLimited,
        503 => Unavailable,
        >= 400 and < 500 => ValidationFailed with { Status = status },
        _ => Internal,
    };
}

/// <summary>Reasons a single field is rejected.</summary>
public static class FieldErrors
{
    public static readonly FieldErrorDef Required = new("required", "هذا الحقل مطلوب.", "This field is required.");

    public static readonly FieldErrorDef Invalid = new("invalid", "القيمة غير صحيحة.", "The value is not valid.");

    public static readonly FieldErrorDef TooLong = new("too_long",
        "النص أطول من المسموح.", "The text is too long.");

    public static readonly FieldErrorDef TooShort = new("too_short",
        "النص أقصر من المطلوب.", "The text is too short.");

    public static readonly FieldErrorDef OutOfRange = new("out_of_range",
        "القيمة خارج الحدود المسموحة.", "The value is outside the allowed range.");

    public static readonly FieldErrorDef DoesNotFit = new("does_not_fit",
        "القيمة لا تتوافق مع بقية البيانات.", "The value does not fit the rest of the details.");

    public static readonly FieldErrorDef Duplicate = new("duplicate",
        "القيمة مكررة.", "The value is used more than once.");

    public static readonly FieldErrorDef InvalidEmail = new("invalid_email",
        "اكتب بريدًا إلكترونيًا صحيحًا.", "Enter a valid e-mail address.");

    public static readonly FieldErrorDef InvalidPhone = new("invalid_phone",
        "اكتب رقم هاتف صحيحًا مع رمز الدولة.", "Enter a valid phone number with its country code.");

    public static readonly FieldErrorDef InvalidRequestId = new("invalid_request_id",
        "رقم الطلب غير صالح.", "The request id is not valid.");

    public static readonly FieldErrorDef MustAccept = new("must_accept",
        "الموافقة مطلوبة للمتابعة.", "You need to accept this to continue.");

    public static readonly FieldErrorDef WeakPassword = new("weak_password",
        "كلمة المرور 8 أحرف على الأقل، وفيها حرف ورقم.",
        "Use at least 8 characters with a letter and a digit.");

    private static readonly Dictionary<string, FieldErrorDef> ByCode = new[]
    {
        Required, Invalid, TooLong, TooShort, OutOfRange, DoesNotFit, Duplicate, InvalidEmail, InvalidPhone, InvalidRequestId, MustAccept, WeakPassword,
    }.ToDictionary(def => def.Code);

    /// <summary>Attributes carry only a code; anything unknown (a JSON parser message) becomes <see cref="Invalid"/>.</summary>
    internal static FieldErrorDef FromCode(string? code) =>
        code is not null && ByCode.TryGetValue(code, out var def) ? def : Invalid;
}
