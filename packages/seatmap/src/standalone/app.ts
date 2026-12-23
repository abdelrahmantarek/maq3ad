import stored from '../../layouts/grand-oasis.json';
import { venue } from '../config/venue';
import { BasketStore } from '../data/basketStore';
import { browserStore, LocalBookingRepository, SeatUnavailableError, type Booking } from '../data/bookingRepository';
import { SeatSession } from '../data/seatSession';
import { computeSold, findSeatIndex, seatId } from '../domain/layout';
import { rebuildLayout, type StadiumLayout } from '../domain/layoutExport';
import { createI18n, type Lang } from '../i18n';
import { mountSeatPicker } from '../ui/picker';
import { LocalSeatSource, localCategories } from './localSource';
import { ticketPattern } from './ticket';

const LANG_KEY = 'maq3ad.lang';

function initialLang(): Lang {
  try {
    const saved = window.localStorage.getItem(LANG_KEY);
    if (saved === 'ar' || saved === 'en') return saved;
  } catch {
    // Storage unavailable: fall through to the browser preference.
  }
  return navigator.language.toLowerCase().startsWith('en') ? 'en' : 'ar';
}

/**
 * The picker on a page of its own, with a demo checkout around it. The site has
 * its own pages for everything that follows choosing seats.
 */
export function startApp(container: HTMLElement): void {
  const layoutFile = stored as unknown as StadiumLayout;
  const layout = rebuildLayout(layoutFile);
  const storage = browserStore();
  const source = new LocalSeatSource(
    venue,
    layout,
    computeSold(layout, venue.soldSeed),
    new BasketStore(storage),
    new LocalBookingRepository(storage),
  );
  // Nobody else can take seats here, so there is nothing to look for.
  const session = new SeatSession(layout.seatCount, source, {
    limit: venue.maxSeatsPerOrder,
    limitCountsBooked: false,
    pollMs: 0,
  });

  let i18n = createI18n(initialLang(), venue.currency, venue.timeZone);
  let payment = 'card';
  const { fixture } = venue;

  const picker = mountSeatPicker(container, {
    lang: i18n.lang,
    session,
    stadium: { name: venue.name, layout: layoutFile },
    match: { label: fixture.competition, kickoffAt: fixture.kickoff, timeZone: venue.timeZone, home: fixture.home, away: fixture.away },
    categories: localCategories(venue),
    currency: venue.currency,
    maxSeats: venue.maxSeatsPerOrder,
    sum(seats) {
      const { feesMinor, totalMinor } = source.sum(seats);
      return { feeMinor: feesMinor, totalMinor };
    },
    onCheckout: openCheckout,
    tools: [{ id: 'bookings', label: { ar: 'حجوزاتي', en: 'My bookings' }, run: () => void openBookings() }],
  });

  const langBtn = document.createElement('button');
  langBtn.type = 'button';
  langBtn.className = 'sm-btn sm-ghost';
  langBtn.dataset.part = 'langBtn';
  langBtn.addEventListener('click', () => showLang(i18n.lang === 'ar' ? 'en' : 'ar'));
  picker.slot.append(langBtn);

  const dialog = document.createElement('dialog');
  dialog.className = 'sm-dialog sm-panel';
  dialog.dataset.part = 'dialog';
  dialog.setAttribute('aria-labelledby', 'dialogTitle');
  picker.root.append(dialog);

  function showLang(lang: Lang): void {
    i18n = createI18n(lang, venue.currency, venue.timeZone);
    document.documentElement.lang = lang;
    document.documentElement.dir = i18n.dir;
    document.title = i18n.t('appTitle');
    langBtn.innerHTML = `<span class="sm-wide-only">${i18n.t('langSwitch')}</span><span class="sm-narrow-only">${i18n.t('langShort')}</span>`;
    langBtn.setAttribute('aria-label', i18n.t('langSwitchLabel'));
    if (dialog.open) dialog.close();
    if (picker.root.lang !== lang) picker.setLang(lang);
    try {
      window.localStorage.setItem(LANG_KEY, lang);
    } catch {
      // Preference simply won't persist.
    }
  }

  function openDialog(html: string): void {
    dialog.innerHTML = html;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }

  function openCheckout(): void {
    const { hold } = session.view;
    if (!hold) return;
    const { t, money } = i18n;
    const methods: [string, string][] = [
      ['card', t('payCard')],
      ['wallet', t('payWallet')],
      ['transfer', t('payTransfer')],
    ];
    openDialog(
      `<h2 id="dialogTitle">${t('checkout')}</h2>` +
        `<p class="sm-demo">${t('demoNotice')}</p>` +
        `<ul class="sm-items sm-plain">${hold.seats
          .map(({ seat, totalMinor }) => `<li><span>${picker.describe(seat)}</span><b>${money(totalMinor)}</b></li>`)
          .join('')}</ul>` +
        `<dl class="sm-rows">` +
        `<div><dt>${t('subtotal')}</dt><dd>${money(hold.pricing.subtotalMinor)}</dd></div>` +
        `<div><dt>${t('serviceFee')}</dt><dd>${money(hold.pricing.feesMinor)}</dd></div>` +
        `<div class="sm-strong"><dt>${t('total')}</dt><dd>${money(hold.pricing.totalMinor)}</dd></div>` +
        `</dl>` +
        `<fieldset class="sm-methods"><legend>${t('paymentMethod')}</legend>${methods
          .map(
            ([id, label]) =>
              `<label><input type="radio" name="payment" value="${id}" ${payment === id ? 'checked' : ''}/> ${label}</label>`,
          )
          .join('')}</fieldset>` +
        `<div class="sm-actions">` +
        `<button type="button" class="sm-btn sm-primary" data-do="confirm">${t('confirmBooking')}</button>` +
        `<button type="button" class="sm-btn sm-ghost" data-do="close">${t('cancel')}</button>` +
        `</div>`,
    );
  }

  function ticketItem(booking: Booking, seat: number): string {
    const id = seatId(layout, seat);
    const { t, lang } = i18n;
    return (
      `<li class="sm-ticket">${ticketPattern(`${booking.reference}:${id}`, t('ticketCode', { id }))}` +
      `<div><small>${t('demoTicket')}</small><b>${picker.describe(seat)}</b>` +
      `<span>${fixture.home.name[lang]} ${t('vs')} ${fixture.away.name[lang]}</span>` +
      `<span>${i18n.dateTime(fixture.kickoff)}</span>` +
      `<button type="button" class="sm-crumb" data-do="view" data-seat="${seat}">${t('seeView')}</button></div></li>`
    );
  }

  const seatsOf = (booking: Booking) => booking.seatIds.map((id) => findSeatIndex(layout, id)).filter((i) => i >= 0);
  const referenceLine = (booking: Booking) =>
    `<p class="sm-ref">${i18n.t('reference')}: <b dir="ltr">${booking.reference.replace(/[^\w-]/g, '')}</b></p>`;

  async function openBookings(): Promise<void> {
    const { t } = i18n;
    const bookings = (await source.list()).slice().reverse();
    const sections = bookings.map(
      (booking) =>
        `<section class="sm-booking">${referenceLine(booking)}` +
        `<p class="sm-sub">${t('bookedOn', { date: i18n.dateTime(booking.createdAt) })}</p>` +
        `<ul class="sm-tickets">${seatsOf(booking).map((s) => ticketItem(booking, s)).join('')}</ul></section>`,
    );
    const none = bookings.length === 0;
    openDialog(
      `<h2 id="dialogTitle">${t('myBookings')}</h2>` +
        (none ? `<p class="sm-empty">${t('bookingsEmpty')}</p>` : `<p class="sm-demo">${t('demoNotice')}</p>${sections.join('')}`) +
        `<div class="sm-actions"><button type="button" class="sm-btn sm-primary" data-do="close">${t('close')}</button>` +
        (none ? '' : `<button type="button" class="sm-btn sm-ghost" data-do="reset">${t('reset')}</button>`) +
        `</div>`,
    );
  }

  async function confirmBooking(button: HTMLButtonElement): Promise<void> {
    const { t } = i18n;
    button.disabled = true;
    try {
      const booking = await source.book();
      await session.refresh();
      openDialog(
        `<h2 id="dialogTitle">${t('bookingConfirmed')}</h2>${referenceLine(booking)}` +
          `<p class="sm-demo">${t('demoNotice')}</p>` +
          `<ul class="sm-tickets">${seatsOf(booking).map((s) => ticketItem(booking, s)).join('')}</ul>` +
          `<div class="sm-actions"><button type="button" class="sm-btn sm-primary" data-do="close">${t('done')}</button></div>`,
      );
    } catch (error) {
      button.disabled = false;
      dialog.close();
      picker.notify(t(error instanceof SeatUnavailableError ? 'seatsTaken' : 'bookingFailed'));
    }
  }

  async function resetBookings(): Promise<void> {
    if (!window.confirm(i18n.t('resetConfirm'))) return;
    await source.reset();
    await session.refresh();
    dialog.close();
    picker.notify(i18n.t('resetDone'));
  }

  dialog.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-do]');
    if (!el) return;
    if (el.dataset.do === 'close') dialog.close();
    else if (el.dataset.do === 'confirm') void confirmBooking(el as HTMLButtonElement);
    else if (el.dataset.do === 'reset') void resetBookings();
    else {
      dialog.close();
      picker.visit(Number(el.dataset.seat));
    }
  });
  dialog.addEventListener('change', (e) => (payment = (e.target as HTMLInputElement).value));

  showLang(i18n.lang);
}
