using Maq3ad.Platform.Api.Errors;

namespace Maq3ad.Platform.Api.Auth;

public static class AuthErrors
{
    public static readonly ErrorDef InvalidCredentials = new("invalid_credentials", 401,
        "البريد أو كلمة المرور غير صحيحة، أو الدخول موقوف مؤقتًا بعد محاولات كثيرة.",
        "The e-mail or password is not right, or sign-in is paused after too many attempts.");

    public static readonly ErrorDef TwoFactorRequired = new("two_factor_required", 401,
        "أكمل خطوة رمز التحقق أولًا.",
        "Finish the verification code step first.");

    public static readonly ErrorDef EmailTaken = new("email_taken", 409,
        "هذا البريد مسجَّل بالفعل. سجّل الدخول أو استعد كلمة المرور.",
        "This e-mail already has an account. Sign in or reset the password.");

    public static readonly ErrorDef InvalidToken = new("invalid_token", 400,
        "الرابط غير صالح أو انتهت مدته. اطلب رابطًا جديدًا.",
        "The link is not valid or has expired. Ask for a new one.");

    public static readonly ErrorDef AlreadyMember = new("already_member", 409,
        "لديك حساب بالفعل وأنت مسجَّل الدخول.",
        "You already have an account and are signed in.");

    public static readonly ErrorDef PasswordRequired = new("password_required", 400,
        "اكتب كلمة المرور الحالية للتأكيد.",
        "Enter your current password to confirm.");

    public static readonly ErrorDef DemoEmailOnly = new("demo_email_only", 422,
        "التسجيل بهذا البريد غير متاح بعد. استخدم بريدًا على example.com.",
        "This address cannot be used yet. Use one on example.com.");

    public static readonly ErrorDef TermsOutdated = new("terms_outdated", 409,
        "تغيّرت الشروط منذ أن فتحت الصفحة. راجعها ووافق عليها مرة أخرى.",
        "The terms changed since you opened the page. Review them and accept again.");

    public static readonly ErrorDef TransferConsentRequired = new("transfer_consent_required", 422,
        "نحتاج موافقتك على حفظ بياناتك خارج البلد للمتابعة.",
        "We need your agreement to store your data abroad to continue.");
}
