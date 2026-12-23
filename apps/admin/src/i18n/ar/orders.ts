import type { PluralForms } from '../../lib/format'

export const orders = {
  title: 'طلبات التذاكر',
  searchLabel: 'رقم الطلب أو التذكرة أو الاسم أو الهاتف',
  match: 'المباراة',
  anyMatch: 'كل المباريات',
  status: 'الحالة',
  anyStatus: 'كل الحالات',
  statuses: { pendingPayment: 'بانتظار الدفع', confirmed: 'مؤكد', cancelled: 'ملغى', expired: 'انتهت مهلته' },
  columns: { code: 'رقم الطلب', customer: 'العميل', match: 'المباراة', seats: 'المقاعد', status: 'الحالة', total: 'الإجمالي', created: 'أُنشئ' },
  seats: { zero: 'بلا مقاعد', one: 'مقعد واحد', two: 'مقعدان', few: '{n} مقاعد', many: '{n} مقعدًا', other: '{n} مقعد' } as PluralForms,
  panel: { title: 'تفاصيل الطلب', tickets: 'التذاكر', seat: 'بلوك {block}، صف {row}، مقعد {number}', kickoff: 'موعد المباراة', used: 'دخل {time}' },
  ticketStatus: { valid: 'صالحة', used: 'مستعملة', cancelled: 'ملغاة' },
  cancel: {
    action: 'إلغاء الطلب…',
    title: 'إلغاء الطلب',
    refund: 'سيُعاد للعميل {amount} كاملًا، شاملًا رسوم الخدمة، وتبطل تذاكره.',
    noRefund: 'لم يُدفع هذا الطلب بعد، فلا يوجد مبلغ يُعاد. تعود المقاعد للبيع.',
    reasons: ['بطلب من العميل', 'خطأ في الحجز', 'مخالفة شروط البيع'],
    submit: 'إلغاء الطلب وإعادة {amount}',
    submitFree: 'إلغاء الطلب',
    done: 'أُلغي الطلب {code}',
  },
}
