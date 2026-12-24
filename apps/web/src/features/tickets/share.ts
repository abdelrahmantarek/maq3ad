import { unbroken, type ShareContent } from "@/components/booking/share-content";
import { crests } from "@/features/matches/crests";
import { matchName, placeName } from "@/features/matches/domain/names";
import type { Locale } from "@/i18n/config";
import { zoneName } from "@/i18n/zones";
import { formatInstant } from "@/lib/format";
import { useMessages } from "@/lib/messages";
import { localePath } from "@/lib/routes";
import { ticketsApi, type Ticket, type TicketOrder } from "./api";
import { seatText } from "./domain/seats";

/** The dictionaries a shared booking is worded from. */
export function useShareTexts() {
  return { common: useMessages("common"), tickets: useMessages("tickets"), matches: useMessages("matches") };
}

type Texts = ReturnType<typeof useShareTexts>;
type Match = TicketOrder["match"];

function matchContent(match: Match, texts: Texts, locale: Locale) {
  const { when, where } = texts.common.share;
  const { kickoffAt, stadium, home, away } = match;
  const [first, second] = [crests[home.slug], crests[away.slug]];
  return {
    title: matchName(match, locale, texts.matches),
    rows: [
      {
        label: when,
        value: `${formatInstant(kickoffAt, stadium.timeZone, locale, "dateTimeLong")} ${unbroken(zoneName(stadium.timeZone, locale))}`,
      },
      { label: where, value: placeName(stadium, locale, texts.matches) },
    ],
    badges: first && second ? ([first.src, second.src] as const) : undefined,
    path: localePath(locale, `/matches/${match.slug}`),
  };
}

/** The whole booking, for the people it is made with. Without the codes: whoever holds one can go in with it. */
export function orderContent(order: TicketOrder, texts: Texts, locale: Locale): ShareContent {
  const { rows, ...match } = matchContent(order.match, texts, locale);
  const t = texts.tickets;
  return {
    ...match,
    rows: [
      ...rows,
      { label: t.order.seats, value: order.seats.map((seat) => seatText(t.seatLine, seat, locale)).join("\n") },
      { label: t.order.code, value: order.code, code: true },
    ],
    file: order.code,
  };
}

/** One ticket with its code, for the one who goes in with it. */
export function ticketContent(match: Match, ticket: Ticket, texts: Texts, locale: Locale): ShareContent {
  const { rows, ...told } = matchContent(match, texts, locale);
  const t = texts.tickets;
  return {
    ...told,
    rows: [...rows, { label: t.order.seat, value: seatText(t.seatLine, ticket.seat, locale) }],
    entry: { src: () => ticketsApi.qrSrc(ticket.id), code: ticket.code, hint: t.order.showAtGate },
    file: ticket.code,
  };
}
