import type { Competition, StadiumRef, Team } from '../features/matches/api/types'
import type { Amenity, Area, Facility, OpeningHours, PeakRule, Sport, Surface } from '../features/pitches/api/types'
import type { Localized } from '../lib/contract'
import { DEFAULT_ZONE, timeText } from '../lib/time'
import { uuid } from './hash'

/** Fictional names shared with the server's seed data. */
// The annotations let the build drop this file from a panel that talks to the real API.
/* @__NO_SIDE_EFFECTS__ */
const text = (ar: string, en: string): Localized => ({ ar, en })

const cities = {
  riyadh: text('الرياض', 'Riyadh'),
  jeddah: text('جدة', 'Jeddah'),
  dammam: text('الدمام', 'Dammam'),
}

/* @__NO_SIDE_EFFECTS__ */
const area = (slug: string, ar: string, en: string, city: Localized): Area => ({ id: uuid(`area:${slug}`), slug, name: text(ar, en), city })
const areas = {
  nakheel: area('nakheel', 'حي النخيل', 'Nakheel District', cities.riyadh),
  waterfront: area('waterfront', 'الواجهة البحرية', 'Waterfront', cities.jeddah),
  zaytoun: area('zaytoun', 'حي الزيتون', 'Zaytoun District', cities.dammam),
  rawda: area('rawda', 'حي الروضة', 'Rawda District', cities.dammam),
  centre: area('centre', 'وسط المدينة', 'City Centre', cities.riyadh),
}

/* @__NO_SIDE_EFFECTS__ */
const facility = (slug: string, ar: string, en: string, where: keyof typeof areas, amenities: Amenity[]): Facility => ({
  id: uuid(`facility:${slug}`),
  slug,
  name: text(ar, en),
  area: areas[where],
  address: text(`${areas[where].name.ar}، ${areas[where].city.ar}`, `${areas[where].name.en}, ${areas[where].city.en}`),
  timeZone: DEFAULT_ZONE,
  amenities,
})
const facilities = {
  nakheel: facility('nakheel-park', 'مجمع النخيل الرياضي', 'Nakheel Sports Park', 'nakheel', ['parking', 'showers', 'lights', 'cafe', 'balls']),
  waterfront: facility('waterfront-park', 'مجمع الواجهة الرياضي', 'Waterfront Sports Park', 'waterfront', ['parking', 'showers', 'lights', 'cafe', 'lockers']),
  zaytoun: facility('zaytoun-hall', 'مجمع الزيتون الرياضي', 'Zaytoun Sports Hall', 'zaytoun', ['parking', 'cafe', 'lockers', 'ac', 'wifi']),
  rawda: facility('rawda-park', 'مجمع الروضة الرياضي', 'Rawda Sports Park', 'rawda', ['parking', 'showers', 'lights', 'balls']),
  midan: facility('midan-hall', 'مجمع الميدان الرياضي', 'Midan Sports Hall', 'centre', ['showers', 'lockers', 'balls', 'ac', 'wifi']),
  rooftop: facility('centre-rooftop', 'سطح وسط المدينة', 'City Centre Rooftop', 'centre', ['lights', 'lockers', 'balls', 'wifi']),
}

export const areaSeeds: Area[] = /* @__PURE__ */ Object.values(areas)
export const facilitySeeds: Facility[] = /* @__PURE__ */ Object.values(facilities)

export type PitchSeed = {
  id: string
  slug: string
  name: Localized
  description: Localized
  facility: Facility
  sport: Sport
  surface: Surface
  indoor: boolean
  players: number
  priceMinor: number
  peakPriceMinor: number
  active: boolean
  openingHours: OpeningHours[]
  peakRules: PeakRule[]
}

/* @__NO_SIDE_EFFECTS__ */
function pitch(
  slug: string,
  name: Localized,
  where: keyof typeof facilities,
  sport: Sport,
  surface: Surface,
  indoor: boolean,
  players: number,
  price: number,
  peakPrice: number,
  opens: number,
  closes: number,
  description: Localized,
): PitchSeed {
  return {
    id: uuid(`pitch:${slug}`),
    slug,
    name,
    description,
    facility: facilities[where],
    sport,
    surface,
    indoor,
    players,
    priceMinor: price * 100,
    peakPriceMinor: peakPrice * 100,
    active: true,
    openingHours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      weekday,
      opens: timeText(opens * 60),
      closes: timeText(closes * 60, true),
    })),
    peakRules: [
      { weekdays: [0, 1, 2, 3, 4], from: '17:00', to: timeText(closes * 60, true) },
      { weekdays: [5, 6], from: timeText(opens * 60), to: timeText(closes * 60, true) },
    ],
  }
}

export const pitchSeeds: PitchSeed[] = [
  pitch('nakheel-5', text('ملاعب النخيل', 'Nakheel Pitches'), 'nakheel', 'football5', 'turf', false, 10, 300, 450, 8, 24,
    text('ملعب خماسي بعشب صناعي حديث وإضاءة ليلية كاملة، مناسب لمباريات الأصدقاء بعد العمل.', 'Five-a-side pitch with fresh artificial turf and full floodlights, ideal for after-work games.')),
  pitch('marsa-7', text('نادي المرسى', 'Marsa Club'), 'waterfront', 'football7', 'turf', false, 14, 480, 700, 9, 24,
    text('ملعب سباعي واسع بجوار البحر، مع غرف تبديل وكافيه يطل على الملعب.', 'Spacious seven-a-side pitch by the sea, with changing rooms and a café overlooking the game.')),
  pitch('zaytoun-padel', text('بادل الزيتون', 'Zaytoun Padel'), 'zaytoun', 'padel', 'turf', true, 4, 400, 560, 8, 23,
    text('ملعب بادل داخلي مكيّف بزجاج بانورامي، يصلح للعب في أي وقت من السنة.', 'Air-conditioned indoor padel court with panoramic glass, playable all year round.')),
  pitch('rawda-tennis', text('ملاعب الروضة للتنس', 'Rawda Tennis Courts'), 'rawda', 'tennis', 'clay', false, 4, 260, 380, 7, 22,
    text('ملعب تنس ترابي وسط الأشجار، هادئ في الصباح ومضاء في المساء.', 'Clay tennis court among the trees: quiet in the morning, floodlit in the evening.')),
  pitch('midan-basket', text('صالة الميدان', 'Midan Arena'), 'midan', 'basketball', 'wood', true, 10, 350, 500, 10, 23,
    text('صالة كرة سلة بأرضية خشبية ولوحة نتائج إلكترونية في قلب المدينة.', 'Hardwood basketball hall with an electronic scoreboard in the heart of the city.')),
  pitch('nakheel-padel', text('بادل النخيل', 'Nakheel Padel'), 'nakheel', 'padel', 'turf', false, 4, 320, 460, 8, 24,
    text('ملعب بادل مكشوف بإضاءة قوية، مع جلسة خارجية للانتظار.', 'Open-air padel court with strong lighting and an outdoor seating area.')),
  pitch('centre-5', text('خماسي السطح', 'Rooftop Five'), 'rooftop', 'football5', 'turf', false, 10, 360, 520, 10, 24,
    text('ملعب خماسي على سطح مبنى وسط المدينة بإطلالة مفتوحة وشباك أمان كاملة.', 'Five-a-side pitch on a city-centre rooftop with open views and full safety netting.')),
  pitch('waterfront-tennis', text('تنس الواجهة', 'Waterfront Tennis'), 'waterfront', 'tennis', 'hard', false, 4, 300, 420, 7, 23,
    text('ملعب تنس بأرضية صلبة على بعد خطوات من الكورنيش.', 'Hard-court tennis a few steps from the promenade.')),
]

/** The stadium every sample match is played in, with the layout that comes with the application. */
export const stadiumSeed: StadiumRef & { layoutVersion: string } = {
  id: uuid('stadium:grand-oasis'),
  slug: 'grand-oasis',
  name: text('ملعب الواحة الكبير', 'Grand Oasis Stadium'),
  city: cities.riyadh,
  timeZone: DEFAULT_ZONE,
  layoutVersion: '16yc-bpr19z',
}

/* @__NO_SIDE_EFFECTS__ */
const team = (slug: string, ar: string, en: string, short: string, a: string, b: string): Team => ({
  id: uuid(`team:${slug}`),
  slug,
  name: text(ar, en),
  short,
  colors: [a, b],
})

export const teams: Team[] = [
  team('oasis-falcons', 'صقور الواحة', 'Oasis Falcons', 'SQW', '#0f766e', '#f8fafc'),
  team('marsa-stars', 'نجوم المرسى', 'Marsa Stars', 'NJM', '#1e3a8a', '#fbbf24'),
  team('plateau-knights', 'فرسان الهضبة', 'Plateau Knights', 'FRH', '#b91c1c', '#f8fafc'),
  team('harbour-waves', 'أمواج الميناء', 'Harbour Waves', 'AMJ', '#0ea5e9', '#0c4a6e'),
  team('dune-tigers', 'نمور الكثبان', 'Dune Tigers', 'NMR', '#ea580c', '#111827'),
  team('plain-eagles', 'نسور السهل', 'Plain Eagles', 'NSR', '#15803d', '#f8fafc'),
  team('valley-lions', 'أسود الوادي', 'Valley Lions', 'USD', '#7f1d1d', '#facc15'),
  team('coast-cheetahs', 'فهود الساحل', 'Coast Cheetahs', 'FHD', '#6d28d9', '#f8fafc'),
]

export const competitions: Competition[] = [
  { id: uuid('competition:silver-palm-cup'), slug: 'silver-palm-cup', name: text('كأس النخلة الفضية', 'Silver Palm Cup') },
  { id: uuid('competition:eight-oases-league'), slug: 'eight-oases-league', name: text('دوري الواحات الثماني', 'Eight Oases League') },
]

/** Seats per category of the demo stadium, and a few of its blocks to place tickets in. */
export const seatCategories = [
  { id: 1, name: text('الفئة الأولى', 'Category 1'), color: '#f5c542', seats: 7512, priceMinor: 120_000, blocks: ['105', '106', '107', '108'] },
  { id: 2, name: text('الفئة الثانية', 'Category 2'), color: '#38bdf8', seats: 11068, priceMinor: 75_000, blocks: ['103', '104', '205', '206'] },
  { id: 3, name: text('الفئة الثالثة', 'Category 3'), color: '#a78bfa', seats: 25088, priceMinor: 45_000, blocks: ['101', '102', '201', '305'] },
  { id: 4, name: text('الفئة الرابعة', 'Category 4'), color: '#4ade80', seats: 12000, priceMinor: 25_000, blocks: ['301', '302', '303', '304'] },
] as const

/** Sample people. Any resemblance is a coincidence; the numbers and addresses reach nobody. */
export const samplePeople = [
  'يوسف حمدي', 'ليلى منصور', 'عمر الشافعي', 'سارة نبيل', 'مازن عادل', 'هنا رفعت', 'طارق سليم', 'نور إبراهيم',
  'خالد مراد', 'دينا شوقي', 'زياد فتحي', 'مريم لطفي', 'حسام بكري', 'ياسمين رأفت', 'أدهم صبري', 'سلمى جلال',
  'باسل نجيب', 'رنا وجدي', 'مالك زهران', 'جنى فاروق', 'إياد شكري', 'فرح بدير', 'آدم رمزي', 'لينا عصام',
  'سيف الدين طلعت', 'ملك حسني', 'أنس راضي', 'روان كمال', 'فارس عزت', 'تالا مختار', 'هادي سعد', 'ندى يسري',
] as const
