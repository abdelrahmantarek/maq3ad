using Maq3ad.Platform.Api.Errors;

namespace Maq3ad.Platform.Api.Pitches;

public static class PitchesErrors
{
    public static readonly ErrorDef SlotUnavailable = new("slot_unavailable", 409,
        "هذا الوقت لم يعد متاحًا. اختر وقتًا آخر.",
        "That time is no longer available. Choose another one.");

    public static readonly ErrorDef OutsideOpeningHours = new("outside_opening_hours", 422,
        "الوقت المطلوب خارج ساعات عمل الملعب.",
        "The pitch is not open for all of that time.");

    public static readonly ErrorDef SlotInPast = new("slot_in_past", 422,
        "بدأ هذا الموعد بالفعل. اختر وقتًا لاحقًا.",
        "That slot has already started. Choose a later one.");

    public static readonly ErrorDef TooFarAhead = new("too_far_ahead", 422,
        "الحجز متاح حتى {days} يومًا من اليوم.",
        "Bookings open {days} days ahead.");

    public static readonly ErrorDef InvalidSlotStart = new("invalid_slot_start", 422,
        "وقت البداية لا يطابق بداية خانة في جدول الملعب.",
        "That is not the start of a slot of this pitch.");

    public static readonly ErrorDef TooManySlots = new("too_many_slots", 422,
        "الحد الأقصى للحجز الواحد {max} خانات متتالية.",
        "One booking can have at most {max} consecutive slots.");

    public static readonly ErrorDef TooManyHolds = new("too_many_holds", 422,
        "لديك {max} حجوزات لم تكتمل. أكمل أحدها أو ألغه أولًا.",
        "You already have {max} unfinished bookings. Complete or cancel one first.");

    public static readonly ErrorDef PitchInactive = new("pitch_inactive", 409,
        "هذا الملعب غير متاح للحجز حاليًا.",
        "This pitch is not taking bookings at the moment.");

    public static readonly ErrorDef BookingNotPayable = new("booking_not_payable", 409,
        "انتهت مهلة هذا الحجز أو تغيّرت حالته. ابدأ حجزًا جديدًا.",
        "This booking has run out of time or has changed. Start a new one.");

    public static readonly ErrorDef CancelWindowClosed = new("cancel_window_closed", 409,
        "انتهى وقت الإلغاء المتاح لهذا الحجز.",
        "It is too late to change or cancel this booking.");

    public static readonly ErrorDef BookingNotCancellable = new("booking_not_cancellable", 409,
        "لا يمكن إلغاء هذا الحجز في حالته الحالية.",
        "This booking cannot be cancelled in its current state.");

    public static readonly ErrorDef PriceDiffers = new("price_differs", 409,
        "سعر الموعد الجديد مختلف. اختر موعدًا بالسعر نفسه.",
        "The new time has a different price. Choose one with the same price.");

    public static readonly ErrorDef NoPendingChange = new("no_pending_change", 409,
        "لا يوجد تغيير ينتظر موافقتك.",
        "There is no change waiting for your answer.");

    // Panel only.
    public static readonly ErrorDef BookingNotMovable = new("booking_not_movable", 409,
        "يمكن نقل الحجز المؤكد الذي لم يبدأ بعد فقط.",
        "Only a confirmed booking that has not started can be moved.");

    public static readonly ErrorDef AttendanceNotOpen = new("attendance_not_open", 409,
        "يُسجَّل حضور الحجز المؤكد مرة واحدة، من بداية الموعد حتى إغلاق التسجيل بعد نهايته.",
        "Attendance of a confirmed booking is recorded once, from its start until recording closes after its end.");

    public static readonly ErrorDef AlreadyPaid = new("already_paid", 409,
        "هذا الحجز مدفوع بالفعل أو لا يقبل الدفع في المكان.",
        "This booking is already paid or cannot be paid on site.");

    public static readonly ErrorDef ContactErased = new("contact_erased", 409,
        "لا توجد بيانات تواصل على هذا الحجز لتصحيحها: مُحيت، أو لم تُكتب بعد.",
        "This booking has no contact details to correct: they were erased, or not given yet.");

    public static readonly ErrorDef BookingHasAccount = new("booking_has_account", 409,
        "هذا الحجز تابع لحساب عميل. امحُ بياناته من ملف العميل.",
        "This booking belongs to a customer's account. Erase the details from the customer's file.");

    public static readonly ErrorDef PitchHasBookings = new("pitch_has_bookings", 409,
        "لا تتغير مدة الخانة ما دام على الملعب حجز لم ينتهِ.",
        "The length of a slot cannot change while the pitch has a booking that is not over.");

    public static readonly FieldErrorDef SlotLength = new("invalid",
        "مدة الخانة 60 دقيقة، ولا تُقبل مدة أخرى حاليًا.",
        "A slot is 60 minutes long. No other length is accepted for now.");

    private static readonly FieldErrorDef InvalidWeekday = new("invalid_weekday",
        "اختر يومًا واحدًا على الأقل من أيام الأسبوع، بلا تكرار.",
        "Choose at least one day of the week, each of them once.");

    private static readonly FieldErrorDef DuplicateWeekday = new("duplicate_weekday",
        "لكل يوم فترة عمل واحدة فقط.",
        "A day can have only one opening period.");

    private static readonly FieldErrorDef InvalidTime = new("invalid_time",
        "اكتب وقتًا صحيحًا بصيغة 24 ساعة، مختلفًا في البداية والنهاية.",
        "Use 24-hour times, with an end that differs from the start.");

    private static readonly FieldErrorDef OverlappingHours = new("overlapping_hours",
        "فترة العمل بعد منتصف الليل تتداخل مع بداية اليوم التالي.",
        "The hours after midnight overlap with the opening of the next day.");

    /// <summary>The field error for a problem found by <see cref="PitchHours.Problem"/> or <see cref="PitchRules.PeakProblem"/>.</summary>
    public static FieldErrorDef Timetable(string problem) => problem switch
    {
        "invalid_weekday" => InvalidWeekday,
        "duplicate_weekday" => DuplicateWeekday,
        "overlapping_hours" => OverlappingHours,
        _ => InvalidTime,
    };
}
