using Maq3ad.Platform.Api.Errors;

namespace Maq3ad.Platform.Api.Ticketing;

public static class TicketingErrors
{
    public static readonly ErrorDef SeatsUnavailable = new("seats_unavailable", 409,
        "بعض المقاعد التي اخترتها لم تعد متاحة. اختر غيرها؛ لم يتغير شيء آخر في سلتك.",
        "Some of the seats you chose are no longer available. Pick others; nothing else in your basket has changed.");

    public static readonly ErrorDef InvalidSeat = new("invalid_seat", 400,
        "أحد المقاعد غير موجود أو غير معروض للبيع في هذه المباراة.",
        "One of the seats does not exist or is not sold for this match.");

    public static readonly ErrorDef TooManySeats = new("too_many_seats", 422,
        "الحد الأقصى {max} مقاعد لكل عميل في المباراة الواحدة، شاملًا ما حجزته من قبل.",
        "One customer can have at most {max} seats for a match, including the ones already ordered.");

    public static readonly ErrorDef SalesNotOpen = new("sales_not_open", 409,
        "لم يبدأ بيع تذاكر هذه المباراة بعد.",
        "Tickets for this match are not on sale yet.");

    public static readonly ErrorDef SalesClosed = new("sales_closed", 409,
        "أُغلق بيع تذاكر هذه المباراة.",
        "Ticket sales for this match are closed.");

    public static readonly ErrorDef HoldNotFound = new("hold_not_found", 409,
        "لا توجد مقاعد محجوزة لك في هذه المباراة. اختر مقاعدك أولًا.",
        "You are not holding any seats for this match. Pick your seats first.");

    public static readonly ErrorDef HoldExpired = new("hold_expired", 409,
        "انتهت مهلة الحجز المؤقت وتحررت المقاعد. اختر مقاعدك من جديد.",
        "The time to complete your booking ran out and the seats were released. Please pick your seats again.");

    public static readonly ErrorDef HoldChanged = new("hold_changed", 409,
        "تغيّرت سلتك من مكان آخر. راجع المقاعد والمبلغ ثم ادفع.",
        "Your basket was changed somewhere else. Check the seats and the amount, then pay.");

    public static readonly ErrorDef CancelWindowClosed = new("cancel_window_closed", 409,
        "انتهت مهلة الإلغاء لهذا الحجز.",
        "The time to cancel this booking has passed.");

    public static readonly ErrorDef OrderNotCancellable = new("order_not_cancellable", 409,
        "لا يمكن إلغاء هذا الحجز في حالته الحالية.",
        "This booking cannot be cancelled in its current state.");

    public static readonly ErrorDef TicketsUsed = new("tickets_used", 409,
        "استُعملت تذاكر من هذا الطلب عند البوابة ({used}). أقرّ بذلك قبل الإلغاء.",
        "Tickets of this order were used at the gate already ({used}). Acknowledge that before you cancel it.");

    public static readonly ErrorDef NoPendingChange = new("no_pending_change", 409,
        "لا يوجد تغيير ينتظر ردّك في هذا الحجز.",
        "There is no change waiting for your answer on this booking.");

    public static readonly ErrorDef ContactErased = new("contact_erased", 409,
        "حُذفت بيانات صاحب هذا الحجز، ولا يمكن ربطه بشخص من جديد.",
        "The personal data of this booking was erased. It cannot be linked to a person again.");
}
