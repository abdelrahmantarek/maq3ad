import type {
  Amenity,
  Area,
  Localized,
  PeakRule,
  PitchDetail,
  PitchSummary,
  SlotPrice,
  Sport,
  Surface,
  Weekday,
} from "./types";

/** Fictional pitches, areas and prices, the same ones the API seeds. */

export const timeZone = "Asia/Riyadh";
export const feeRatePercent = 5;
export const slotMinutes = 60;
export const maxSlots = 4;
export const policy = { holdMinutes: 10, paymentMinutes: 5, cancelUntilHoursBefore: 6, bookAheadDays: 14 };

const everyDay: Weekday[] = [0, 1, 2, 3, 4, 5, 6];

/** Evenings from 17:00, and all of Friday and Saturday. */
export const peakRules: PeakRule[] = [
  { weekdays: everyDay, from: "17:00", to: "24:00" },
  { weekdays: [5, 6], from: "00:00", to: "24:00" },
];

const uuid = (kind: number, n: number) => `00000000-0000-4000-8${kind}00-${String(n).padStart(12, "0")}`;

const cities = {
  riyadh: { ar: "الرياض", en: "Riyadh" },
  jeddah: { ar: "جدة", en: "Jeddah" },
  dammam: { ar: "الدمام", en: "Dammam" },
} satisfies Record<string, Localized>;

const places = {
  nakheel: { name: { ar: "حي النخيل", en: "Nakheel District" }, city: cities.riyadh },
  waterfront: { name: { ar: "الواجهة البحرية", en: "Waterfront" }, city: cities.jeddah },
  zaytoun: { name: { ar: "حي الزيتون", en: "Zaytoun District" }, city: cities.dammam },
  rawda: { name: { ar: "حي الروضة", en: "Rawda District" }, city: cities.dammam },
  centre: { name: { ar: "وسط المدينة", en: "City Centre" }, city: cities.riyadh },
} satisfies Record<string, Pick<Area, "name" | "city">>;

type AreaSlug = keyof typeof places;

export const areas: Area[] = Object.entries(places).map(([slug, place], index) => ({
  id: uuid(1, index + 1),
  slug,
  ...place,
}));

type Seed = {
  slug: string;
  name: Localized;
  area: AreaSlug;
  sport: Sport;
  surface: Surface;
  indoor: boolean;
  players: number;
  /** Riyals per hour before the fee. */
  price: number;
  peakPrice: number;
  opens: string;
  closes: string;
  amenities: Amenity[];
  description: Localized;
};

const seeds: Seed[] = [
  {
    slug: "nakheel-5",
    name: { ar: "ملاعب النخيل", en: "Nakheel Pitches" },
    area: "nakheel",
    sport: "football5",
    surface: "turf",
    indoor: false,
    players: 10,
    price: 300,
    peakPrice: 450,
    opens: "08:00",
    closes: "24:00",
    amenities: ["parking", "lights", "showers", "balls"],
    description: {
      ar: "ملعب خماسي بعشب صناعي حديث وإضاءة ليلية كاملة، مناسب لمباريات الأصدقاء بعد العمل.",
      en: "Five-a-side pitch with fresh artificial turf and full floodlights, ideal for after-work games.",
    },
  },
  {
    slug: "marsa-7",
    name: { ar: "نادي المرسى", en: "Marsa Club" },
    area: "waterfront",
    sport: "football7",
    surface: "turf",
    indoor: false,
    players: 14,
    price: 480,
    peakPrice: 700,
    opens: "09:00",
    closes: "24:00",
    amenities: ["parking", "lights", "showers", "lockers", "cafe"],
    description: {
      ar: "ملعب سباعي واسع بجوار البحر، مع غرف تبديل وكافيه يطل على الملعب.",
      en: "Spacious seven-a-side pitch by the sea, with changing rooms and a café overlooking the game.",
    },
  },
  {
    slug: "zaytoun-padel",
    name: { ar: "بادل الزيتون", en: "Zaytoun Padel" },
    area: "zaytoun",
    sport: "padel",
    surface: "turf",
    indoor: true,
    players: 4,
    price: 400,
    peakPrice: 560,
    opens: "08:00",
    closes: "23:00",
    amenities: ["parking", "ac", "lockers", "cafe", "wifi"],
    description: {
      ar: "ملعب بادل داخلي مكيّف بزجاج بانورامي، يصلح للعب في أي وقت من السنة.",
      en: "Air-conditioned indoor padel court with panoramic glass, playable all year round.",
    },
  },
  {
    slug: "rawda-tennis",
    name: { ar: "ملاعب الروضة للتنس", en: "Rawda Tennis Courts" },
    area: "rawda",
    sport: "tennis",
    surface: "clay",
    indoor: false,
    players: 4,
    price: 260,
    peakPrice: 380,
    opens: "07:00",
    closes: "22:00",
    amenities: ["parking", "lights", "showers", "balls"],
    description: {
      ar: "ملعب تنس ترابي وسط الأشجار، هادئ في الصباح ومضاء في المساء.",
      en: "Clay tennis court among the trees: quiet in the morning, floodlit in the evening.",
    },
  },
  {
    slug: "midan-basket",
    name: { ar: "صالة الميدان", en: "Midan Arena" },
    area: "centre",
    sport: "basketball",
    surface: "wood",
    indoor: true,
    players: 10,
    price: 350,
    peakPrice: 500,
    opens: "10:00",
    closes: "23:00",
    amenities: ["ac", "lockers", "showers", "balls", "wifi"],
    description: {
      ar: "صالة كرة سلة بأرضية خشبية ولوحة نتائج إلكترونية في قلب المدينة.",
      en: "Hardwood basketball hall with an electronic scoreboard in the heart of the city.",
    },
  },
  {
    slug: "nakheel-padel",
    name: { ar: "بادل النخيل", en: "Nakheel Padel" },
    area: "nakheel",
    sport: "padel",
    surface: "turf",
    indoor: false,
    players: 4,
    price: 320,
    peakPrice: 460,
    opens: "08:00",
    closes: "24:00",
    amenities: ["parking", "lights", "cafe"],
    description: {
      ar: "ملعبا بادل مكشوفان بإضاءة قوية، مع جلسة خارجية للانتظار.",
      en: "Two open-air padel courts with strong lighting and an outdoor seating area.",
    },
  },
  {
    slug: "centre-5",
    name: { ar: "خماسي السطح", en: "Rooftop Five" },
    area: "centre",
    sport: "football5",
    surface: "turf",
    indoor: false,
    players: 10,
    price: 360,
    peakPrice: 520,
    opens: "10:00",
    closes: "24:00",
    amenities: ["lights", "lockers", "balls", "wifi"],
    description: {
      ar: "ملعب خماسي على سطح مبنى وسط المدينة بإطلالة مفتوحة وشباك أمان كاملة.",
      en: "Five-a-side pitch on a city-centre rooftop with open views and full safety netting.",
    },
  },
  {
    slug: "waterfront-tennis",
    name: { ar: "تنس الواجهة", en: "Waterfront Tennis" },
    area: "waterfront",
    sport: "tennis",
    surface: "hard",
    indoor: false,
    players: 4,
    price: 300,
    peakPrice: 420,
    opens: "07:00",
    closes: "23:00",
    amenities: ["parking", "lights", "showers", "cafe"],
    description: {
      ar: "ملعب تنس بأرضية صلبة على بعد خطوات من الكورنيش.",
      en: "Hard-court tennis a few steps from the promenade.",
    },
  },
];

/** The fee is rounded per slot, so the prices shown always add up to the booking's total. */
export function slotPrice(priceMinor: number): SlotPrice {
  const feeMinor = Math.round((priceMinor * feeRatePercent) / 100);
  return { priceMinor, feeMinor, totalMinor: priceMinor + feeMinor };
}

export type MockPitch = Omit<PitchDetail, "serverTime">;

const summaries: PitchSummary[] = seeds.map((seed, index) => {
  const area = areas.find((item) => item.slug === seed.area) as Area;
  const offPeak = slotPrice(seed.price * 100);
  const peak = slotPrice(seed.peakPrice * 100);
  return {
    id: uuid(3, index + 1),
    slug: seed.slug,
    name: seed.name,
    facility: {
      id: uuid(2, index + 1),
      slug: seed.slug,
      name: seed.name,
      area,
      address: { ar: `${area.name.ar}، ${area.city.ar}`, en: `${area.name.en}, ${area.city.en}` },
      timeZone,
      amenities: seed.amenities,
    },
    sport: seed.sport,
    surface: seed.surface,
    indoor: seed.indoor,
    players: seed.players,
    offPeak,
    peak,
    fromTotalMinor: Math.min(offPeak.totalMinor, peak.totalMinor),
    feeRatePercent,
    currency: "SAR",
  };
});

export const pitches: MockPitch[] = seeds.map((seed, index) => ({
  ...(summaries[index] as PitchSummary),
  description: seed.description,
  openingHours: everyDay.map((weekday) => ({ weekday, opens: seed.opens, closes: seed.closes })),
  peakRules,
  slotMinutes,
  maxSlots,
  policy,
}));

export function summaryOf(pitch: MockPitch): PitchSummary {
  return summaries.find((summary) => summary.id === pitch.id) as PitchSummary;
}
