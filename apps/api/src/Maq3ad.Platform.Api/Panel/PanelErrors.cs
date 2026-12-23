using Maq3ad.Platform.Api.Errors;

namespace Maq3ad.Platform.Api.Panel;

public static class PanelErrors
{
    public static readonly ErrorDef InvalidCode = new("invalid_code", 401,
        "الرمز غير صحيح أو سبق استعماله. اكتب الرمز الظاهر الآن في تطبيق المصادقة.",
        "The code is not right or was used already. Enter the one your authenticator shows now.");

    public static readonly ErrorDef LastAdmin = new("last_admin", 409,
        "هذا آخر مدير نشط. أضف مديرًا آخر قبل إيقاف هذا الحساب أو تغيير دوره.",
        "This is the last active admin. Add another one before switching this account off or changing its role.");

    public static readonly ErrorDef PasswordChangeRequired = new("password_change_required", 403,
        "كلمة المرور الحالية مؤقتة. اختر كلمة مرور جديدة أولًا.",
        "Your password is a temporary one. Choose a new one first.");

    public static readonly FieldErrorDef SamePassword = new("same_password",
        "اختر كلمة مرور مختلفة عن الحالية.",
        "Choose a password that differs from the current one.");
}
