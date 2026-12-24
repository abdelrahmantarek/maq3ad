import { isMock } from "@/lib/api";
import { httpPitches } from "./http";
import type { PitchesApi } from "./types";

export type * from "./types";
export { sports } from "./types";

/** The mock is a separate chunk, so the live site never downloads it. */
const source = (): Promise<PitchesApi> =>
  isMock ? import("./mock").then((m) => m.mockPitches) : Promise.resolve(httpPitches);

type AsyncApi = Omit<PitchesApi, "calendarHref">;

export const pitchesApi: AsyncApi & {
  calendarHref(...args: Parameters<PitchesApi["calendarHref"]>): Promise<string>;
} = {
  listAreas: async (...args) => (await source()).listAreas(...args),
  listPitches: async (...args) => (await source()).listPitches(...args),
  getPitch: async (...args) => (await source()).getPitch(...args),
  getAvailability: async (...args) => (await source()).getAvailability(...args),
  createBooking: async (...args) => (await source()).createBooking(...args),
  checkoutBooking: async (...args) => (await source()).checkoutBooking(...args),
  listBookings: async (...args) => (await source()).listBookings(...args),
  getBooking: async (...args) => (await source()).getBooking(...args),
  previousContact: async () => (await source()).previousContact(),
  cancelBooking: async (...args) => (await source()).cancelBooking(...args),
  acceptChange: async (...args) => (await source()).acceptChange(...args),
  rescheduleBooking: async (...args) => (await source()).rescheduleBooking(...args),
  payDemo: async (...args) => (await source()).payDemo(...args),
  qrSrc: async (...args) => (await source()).qrSrc(...args),
  calendarHref: async (...args) => (await source()).calendarHref(...args),
};
