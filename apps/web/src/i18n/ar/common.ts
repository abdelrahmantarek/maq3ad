const common = {
  siteName: "مقعد",
  tagline: "مقعدك في الملعب، وملعبك بالساعة",
  brandLine: "للحجز الرياضي",
  description: "احجز مقعدك في المباراة من مخطط المدرّجات، أو ملعبًا لفريقك بالساعة، بسعر نهائي شامل رسوم الخدمة.",
  skipToContent: "انتقل إلى المحتوى",

  city: {
    label: "المدينة",
    all: "كل المدن",
    noMatchesTitle: "لا مباريات في {city} الآن",
    noPitchesTitle: "لا ملاعب في {city} بعد",
    emptyText: "اختر مدينة أخرى، أو اعرض كل المدن.",
    showAll: "عرض كل المدن",
  },

  nav: {
    main: "التنقل الرئيسي",
    home: "الرئيسية",
    matches: "المباريات",
    pitches: "الملاعب",
    bookings: "حجوزاتي",
    calendar: "تقويمي",
    language: "English",
    languageShort: "EN",
    languageHint: "التبديل إلى الإنجليزية",
  },

  /** Titles in the phone's top bar; the legal pages have theirs under `footer`. */
  pages: {
    match: "تفاصيل المباراة",
    seats: "اختيار المقاعد",
    pitch: "حجز ملعب",
    checkout: "إتمام الحجز",
    booking: "تفاصيل الحجز",
    account: "حسابي",
    login: "تسجيل الدخول",
    register: "حساب جديد",
    password: "كلمة المرور",
    verify: "تأكيد البريد",
  },

  footer: {
    label: "روابط الموقع",
    book: "احجز",
    yours: "حجوزاتك",
    legal: "الشروط والخصوصية",
    privacy: "سياسة الخصوصية",
    terms: "شروط الاستخدام",
    cancellation: "الإلغاء والاسترداد",
    cookies: "ملفات الارتباط",
    contact: "تواصل معنا",
    note: "مقاعد المباريات والملاعب بالساعة في مكان واحد. كل الأسعار بالريال السعودي وشاملة رسوم الخدمة.",
  },

  actions: {
    close: "إغلاق",
    cancel: "إلغاء",
    back: "رجوع",
    retry: "إعادة المحاولة",
    save: "حفظ",
    continue: "متابعة",
    showAll: "عرض الكل",
  },

  ui: {
    loading: "جارٍ التحميل",
    required: "مطلوب",
    optional: "اختياري",
    notifications: "التنبيهات",
    dismiss: "إخفاء التنبيه",
    pagination: "صفحات النتائج",
    previous: "السابق",
    next: "التالي",
    page: "صفحة {page}",
    pageOf: "صفحة {page} من {count}",
    choose: "اختر",
    search: "بحث",
    noResults: "لا نتائج",
    country: "الدولة",
    countryHint: "ابحث باسم الدولة أو بمفتاحها",
    countrySearch: "ابحث عن دولة",
  },

  errors: {
    title: "تعذّر تحميل هذا الجزء",
    network: "لم نتمكن من الوصول إلى الخادم. تأكد من اتصالك ثم أعد المحاولة.",
    offline: "لا يوجد اتصال بالإنترنت. لا يمكن إتمام الحجز حتى يعود.",
    unexpected: "حدث خطأ غير متوقع. أعد المحاولة، وإن تكرر فعُد بعد قليل.",
    rateLimited: "محاولات كثيرة في وقت قصير. انتظر قليلًا ثم أعد المحاولة.",
    notFoundName: "الصفحة غير موجودة",
    notFoundTitle: "هذه الصفحة خارج الملعب",
    notFoundText: "الرابط غير صحيح، أو أن الصفحة لم تعد موجودة.",
    notFoundAction: "إلى الرئيسية",
    crashTitle: "توقف اللعب للحظة",
    crashText: "حدث خطأ أثناء عرض الصفحة. أعد المحاولة، ولن تتأثر حجوزاتك.",
  },

  time: {
    days: "يوم",
    hours: "ساعة",
    minutes: "دقيقة",
    seconds: "ثانية",
    fiveMinutesLeft: "بقيت خمس دقائق.",
    oneMinuteLeft: "بقيت دقيقة واحدة.",
    ended: "انتهى الوقت.",
  },

  code: {
    failed: "تعذّر عرض الرمز. حدّث الصفحة وأعد المحاولة.",
  },

  share: {
    button: "مشاركة",
    heading: "حجز مؤكد",
    when: "الموعد",
    where: "المكان",
    copied: "نُسخت تفاصيل الحجز.",
    save: "احفظ الصورة",
    failed: "تعذّرت المشاركة. اضغط مرة أخرى.",
  },

  bookingStatus: {
    held: "محجوز مؤقتًا",
    pendingPayment: "بانتظار التأكيد",
    confirmed: "مؤكد",
    completed: "انتهى",
    cancelled: "أُلغي",
    expired: "لم يكتمل",
    noShow: "لم يحضر",
  },

  contact: {
    title: "بيانات التواصل",
    name: "الاسم",
    phone: "رقم الهاتف",
    demoTitle: "لا تحتاج إلى كتابة بياناتك",
    demoNotice: "يُسجَّل الحجز باسم ورقم هاتف يختارهما الموقع، وستراهما على الحجز. لا نحفظ اسمك ولا هاتفك. اقرأ {privacy}.",
    privacy: "نستخدم اسمك وهاتفك لإدارة هذا الحجز فقط. اقرأ {privacy}.",
    privacyLink: "سياسة الخصوصية",
    nameRequired: "اكتب الاسم.",
    nameLength: "الاسم من حرفين إلى 80 حرفًا.",
    phoneRequired: "اكتب رقم الهاتف.",
    phoneInvalid: "الرقم غير صحيح. اختر الدولة ثم اكتب الرقم كما يُكتب داخلها.",
  },

  consent: {
    terms: "أوافق على {terms} و{cancellation}، وأؤكد أن عمري 18 سنة أو أكثر.",
    termsLink: "شروط الاستخدام",
    cancellationLink: "سياسة الإلغاء",
    termsRequired: "يلزم قبول الشروط وتأكيد العمر للمتابعة.",
    transfer: "أوافق على حفظ بياناتي على خادم في {country} خارج المملكة العربية السعودية.",
    transferRequired: "تلزم هذه الموافقة للمتابعة.",
    marketing: "أرغب في استلام عروض وأخبار «مقعد» بالبريد. يمكنني الإيقاف في أي وقت.",
    outdated: "تغيّرت شروط الاستخدام. حدّث الصفحة واقرأ النسخة الجديدة قبل المتابعة.",
  },

  cancellation: {
    title: "سياسة الإلغاء",
    tickets:
      "يمكنك الإلغاء واسترداد {total} كاملًا حتى {deadline} {zone}. بعدها لا يمكن الإلغاء إلا إذا أُلغيت المباراة أو تغيّر موعدها.",
    pitch: "يمكنك الإلغاء واسترداد {total} كاملًا حتى {deadline} {zone} ({before}).",
    before: {
      one: "ساعة واحدة قبل الموعد",
      two: "ساعتان قبل الموعد",
      few: "{n} ساعات قبل الموعد",
      many: "{n} ساعة قبل الموعد",
      other: "{n} ساعة قبل الموعد",
    },
    closedTitle: "لا يمكن إلغاء هذا الحجز",
    closed: "انتهت مهلة الإلغاء لهذا الموعد. لن تتمكن من إلغاء الحجز بعد إتمامه.",
  },

  price: {
    summary: "ملخص المبلغ",
    subtotal: "السعر",
    fees: "رسوم الخدمة",
    total: "الإجمالي",
    inclusive: "شامل رسوم الخدمة",
    short: "شامل الرسوم",
    withFee: "{total} شامل رسوم الخدمة ({fee})",
    from: "من {total}",
    riyals: "ريال سعودي",
  },

  confirm: {
    title: "تأكيد الحجز",
    explain: "راجع التفاصيل والإجمالي، ثم أكّد. لا نطلب بيانات بطاقة.",
    button: "تأكيد الحجز · {total}",
    busy: "جارٍ تأكيد الحجز",
    decline: "محاكاة الرفض",
    declinedTitle: "لم يتأكد الحجز",
    declined: "اختيارك ما زال محفوظًا لك حتى تنتهي المهلة. يمكنك المحاولة مرة أخرى.",
    failed: "لم يصلنا رد من الخادم. أعد المحاولة؛ لن يتكرر الحجز.",
  },

  hold: {
    holdLabel: "محجوز لك مؤقتًا، تبقّى",
    paymentLabel: "أكّد حجزك خلال",
    expiredHold: "انتهت مهلة الحجز المؤقت، وعاد اختيارك متاحًا للجميع.",
    expiredPayment: "انتهت مهلة التأكيد، فأُلغي الحجز وعاد اختيارك متاحًا للجميع.",
  },
};

export default common;
