import { httpTickets } from "./http";
import type { TicketsApi } from "./types";

export type * from "./types";

/** Spelled out rather than `isMock`, so that a live build does not even contain the mock. */
const source = (): Promise<TicketsApi> =>
  process.env.NEXT_PUBLIC_API_MODE === "mock"
    ? import("./mock").then((m) => m.mockTickets)
    : Promise.resolve(httpTickets);

export const ticketsApi: TicketsApi = {
  getHold: async (...args) => (await source()).getHold(...args),
  putHold: async (...args) => (await source()).putHold(...args),
  deleteHold: async (...args) => (await source()).deleteHold(...args),
  createOrder: async (...args) => (await source()).createOrder(...args),
  listOrders: async (...args) => (await source()).listOrders(...args),
  getOrder: async (...args) => (await source()).getOrder(...args),
  cancelOrder: async (...args) => (await source()).cancelOrder(...args),
  acceptChange: async (...args) => (await source()).acceptChange(...args),
  payDemo: async (...args) => (await source()).payDemo(...args),
  qrSrc: async (...args) => (await source()).qrSrc(...args),
  calendarHref: async (...args) => (await source()).calendarHref(...args),
};
