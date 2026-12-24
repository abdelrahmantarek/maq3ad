/**
 * The venue, fixture and prices of the picker's own page (`pnpm dev`), and the
 * bowl that `layouts/grand-oasis.json` is generated from. Inside the site all
 * of this comes from the server instead. Everything here is fictional.
 */

import type { TierConfig } from '../domain/shape';
import type { Localized } from '../i18n';

export interface CategoryConfig {
  id: number;
  name: Localized;
  price: number;
  color: string;
}

export interface TeamConfig {
  name: Localized;
  short: string;
  colors: [string, string];
}

export const venue = {
  id: 'grand-oasis',
  name: { ar: 'ملعب الواحة الكبير', en: 'Grand Oasis Stadium' } as Localized,
  timeZone: 'Africa/Cairo',
  city: { ar: 'مدينة الواحة', en: 'Oasis City' } as Localized,
  fixture: {
    competition: { ar: 'دوري الواحات الثماني · الجولة ١٢', en: 'Eight Oases League · Matchday 12' } as Localized,
    kickoff: '2027-01-22T20:00:00+02:00',
    home: {
      name: { ar: 'صقور الواحة', en: 'Oasis Falcons' },
      short: 'SQW',
      colors: ['#0f766e', '#f8fafc'],
    } as TeamConfig,
    away: {
      name: { ar: 'نجوم المرسى', en: 'Marsa Stars' },
      short: 'NJM',
      colors: ['#1e3a8a', '#fbbf24'],
    } as TeamConfig,
  },
  currency: 'SAR',
  /** Service fee as a fraction of the seat price; always shown with the price. */
  serviceFeeRate: 0.05,
  maxSeatsPerOrder: 6,
  /** Seed for the deterministic "already sold" demo data. */
  soldSeed: 20270122,
  bowl: {
    /** Semi-axes of the bowl's inner edge (m). x runs along the pitch length. */
    a: 74,
    b: 54,
    seatWidth: 0.52,
    aisle: 1.4,
  },
  tiers: [
    { id: 1, rows: 22, blocks: 28, innerOffset: 0, baseY: 1.2, rowDepth: 0.82, rowRise: 0.36, labelBase: 100 },
    { id: 2, rows: 14, blocks: 28, innerOffset: 21, baseY: 10.6, rowDepth: 0.82, rowRise: 0.5, labelBase: 200 },
    { id: 3, rows: 20, blocks: 32, innerOffset: 35, baseY: 19.6, rowDepth: 0.85, rowRise: 0.62, labelBase: 300 },
  ] as TierConfig[],
  categories: [
    { id: 1, name: { ar: 'الفئة الأولى', en: 'Category 1' }, price: 1200, color: '#f5c542' },
    { id: 2, name: { ar: 'الفئة الثانية', en: 'Category 2' }, price: 750, color: '#38bdf8' },
    { id: 3, name: { ar: 'الفئة الثالثة', en: 'Category 3' }, price: 450, color: '#a78bfa' },
    { id: 4, name: { ar: 'الفئة الرابعة', en: 'Category 4' }, price: 250, color: '#4ade80' },
  ] as CategoryConfig[],
};

export type Venue = typeof venue;
