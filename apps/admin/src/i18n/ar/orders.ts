import type { PluralForms } from '../../lib/format'

export const orders = {
  title: 'طلبات التذاكر',
  searchLabel: 'رقم الطلب أو التذكرة أو الاسم أو الهاتف',
  match: 'المباراة',
  anyMatch: 'كل المباريات',
  status: 'الحالة',
  anyStatus: 'كل الحالات',
  statuses: { pendingPayment: 'بانتظار التأكيد', confirmed: 'مؤكد', cancelled: 'ملغى', expired: 'انتهت مهلته' },
  columns: { code: 'رقم الطلب', customer: 'العميل', match: 'المباراة', seats: 'المقاعد', status: 'الحالة', total: 'الإجمالي', created: 'أُنشئ' },
  seats: { zero: 'بلا مقاعد', one: 'مقعد واحد', two: 'مقعدان', few: '{n} مقاعد', many: '{n} مقعدًا', other: '{n} مقعد' } as PluralForms,
  panel: { title: 'تفاصيل الطلب', tickets: 'التذاكر', seat: 'بلوك {block}، صف {row}، مقعد {number}', kickoff: 'موعد المباراة', used: 'دخل {time}' },
  ticketStatus: { valid: 'صالحة', used: 'مستعملة', cancelled: 'ملغاة' },
  cancel: {
    action: 'إلغاء الطلب…',
    title: 'إلغاء الطلب',
    whole: 'يُلغى الطلب كاملًا، وإجماليه {amount}. تبطل تذاكره وتعود مقاعده للبيع.',
    unconfirmed: 'لم يُؤكَّد هذا الطلب بعد. يُلغى وتعود مقاعده للبيع.',
    used: {
      one: 'استُعملت تذكرة واحدة من هذا الطلب للدخول.',
      two: 'استُعملت تذكرتان من هذا الطلب للدخول.',
      few: 'استُعملت {n} تذاكر من هذا الطلب للدخول.',
      many: 'استُعملت {n} تذكرة من هذا الطلب للدخول.',
      other: 'استُعملت {n} تذكرة من هذا الطلب للدخول.',
    } as PluralForms,
    acknowledge: 'أعلم أن تذاكر من هذا الطلب استُعملت للدخول، وأريد إلغاءه كاملًا.',
    reasons: ['بطلب من العميل', 'خطأ في الحجز', 'مخالفة شروط البيع'],
    submit: 'إلغاء الطلب',
    done: 'أُلغي الطلب {code}',
  },
}
