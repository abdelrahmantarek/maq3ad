import { api } from "@/lib/api";
import type {
  Area,
  Availability,
  Contact,
  DemoPaymentResult,
  Paged,
  PitchBooking,
  PitchDetail,
  PitchesApi,
  PitchSummary,
} from "./types";

function query(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

const booking = (id: string, action = "") => `/pitch-bookings/${encodeURIComponent(id)}${action}`;

export const httpPitches: PitchesApi = {
  listAreas: (options) => api<Area[]>("/areas", options),
  listPitches: (filters = {}, options) => api<Paged<PitchSummary>>(`/pitches${query(filters)}`, options),
  getPitch: (slug, options) => api<PitchDetail>(`/pitches/${encodeURIComponent(slug)}`, options),
  getAvailability: (pitchId, range, options) =>
    api<Availability>(`/pitches/${encodeURIComponent(pitchId)}/availability${query(range)}`, {
      cache: "no-store",
      ...options,
    }),
  createBooking: (input) => api<PitchBooking>("/pitch-bookings", { method: "POST", body: input }),
  checkoutBooking: (id, input) => api<PitchBooking>(booking(id, "/checkout"), { method: "POST", body: input }),
  listBookings: (page = {}, options) =>
    api<Paged<PitchBooking>>(`/pitch-bookings${query(page)}`, { cache: "no-store", ...options }),
  getBooking: (id, options) => api<PitchBooking>(booking(id), { cache: "no-store", ...options }),
  async previousContact() {
    type Booked = { contact: Contact | null; createdAt: string };
    // Both lists are newest first. One that cannot be read must not hide the other.
    const latest = (path: string) =>
      api<Paged<Booked>>(`${path}${query({ page: 1, pageSize: 5 })}`, { cache: "no-store" }).then(
        ({ items }) => items.filter(({ contact }) => contact !== null),
        () => [],
      );
    const booked = (await Promise.all([latest("/pitch-bookings"), latest("/ticket-orders")])).flat();
    booked.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return booked[0]?.contact ?? null;
  },
  cancelBooking: (id, input) => api<PitchBooking>(booking(id, "/cancel"), { method: "POST", body: input }),
  acceptChange: (id, input) => api<PitchBooking>(booking(id, "/accept-change"), { method: "POST", body: input }),
  rescheduleBooking: (id, input) => api<PitchBooking>(booking(id, "/reschedule"), { method: "POST", body: input }),
  payDemo: (paymentId, input) =>
    api<DemoPaymentResult>(`/payments/${encodeURIComponent(paymentId)}/demo`, { method: "POST", body: input }),
  qrSrc: async (id) => `/api/app/v1${booking(id, "/qr.svg")}`,
  calendarHref: (item, locale) => `/api/app/v1/me/schedule/pitch/${encodeURIComponent(item.id)}.ics?lang=${locale}`,
};
