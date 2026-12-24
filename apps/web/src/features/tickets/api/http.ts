import { api } from "@/lib/api";
import type { DemoPaymentResult, Paged, TicketHold, TicketOrder, TicketsApi } from "./types";

const segment = encodeURIComponent;
const holdPath = (matchId: string) => `/matches/${segment(matchId)}/hold`;
const orderPath = (id: string) => `/ticket-orders/${segment(id)}`;

export const httpTickets: TicketsApi = {
  getHold: async (matchId, signal) =>
    (await api<TicketHold | undefined>(holdPath(matchId), { signal, cache: "no-store" })) ?? null,
  putHold: (matchId, seats) => api<TicketHold>(holdPath(matchId), { method: "PUT", body: { seats } }),
  deleteHold: (matchId) => api<void>(holdPath(matchId), { method: "DELETE" }),
  createOrder: (order) => api<TicketOrder>("/ticket-orders", { method: "POST", body: order }),
  listOrders: (page = 1, pageSize = 20) =>
    api<Paged<TicketOrder>>(`/ticket-orders?page=${page}&pageSize=${pageSize}`, { cache: "no-store" }),
  getOrder: (id, signal) => api<TicketOrder>(orderPath(id), { signal, cache: "no-store" }),
  cancelOrder: (id, body) => api<TicketOrder>(`${orderPath(id)}/cancel`, { method: "POST", body }),
  acceptChange: (id, body) => api<TicketOrder>(`${orderPath(id)}/accept-change`, { method: "POST", body }),
  payDemo: (paymentId, body) =>
    api<DemoPaymentResult>(`/payments/${segment(paymentId)}/demo`, { method: "POST", body }),
  qrSrc: async (ticketId) => `/api/app/v1/tickets/${segment(ticketId)}/qr.svg`,
  // A plain link cannot say which language the page is in, so the address does.
  calendarHref: async (orderId, locale) => `/api/app/v1/me/schedule/match/${segment(orderId)}.ics?lang=${locale}`,
};
