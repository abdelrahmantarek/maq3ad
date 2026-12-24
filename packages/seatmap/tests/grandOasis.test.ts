import { describe, expect, it } from 'vitest';
import stored from '../layouts/grand-oasis.json';
import text from '../layouts/grand-oasis.json?raw';
import { venue } from '../src/config/venue';
import { buildLayout, type Layout } from '../src/domain/layout';
import { rebuildLayout, type StadiumLayout } from '../src/domain/layoutExport';
import { stadiumMap } from '../src/domain/stadiumMap';

/**
 * Tickets are sold for the seats of this stadium by their index, and the view from a seat was
 * shown from this very place. Nothing here may ever change: a new number means that the
 * generator moved seats which have already been sold.
 */
const FINGERPRINT = {
  version: '16yc-bpr19z',
  file: 'bbc1f15dce980c719cc41b272072f8fc26e41d69b77b1d321705f2f6e0397203',
  seatCount: 55668,
  rows: '3bdd6daf5c1831668f5b8a24b77ce72d5c08bc92977ae8cf326148f754e7b33e',
  pos: '82914b79b3dd7d8aaf841bd7084299ee0ee6650f4e8b2a339dc87ccc0fe64e2a',
  rotY: '7fda8506ffa6d92c9832ab8bbb4f6eafd908a3acbc2ef9a359fe0ee4f41bc9c8',
};

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** To a tenth of a millimetre, so that only a real move counts. */
const rounded = (values: Float32Array) => Array.from(values, (v) => Math.round(v * 1e4)).join(',');

const rowsOf = (layout: Layout) =>
  layout.blocks.map((b) => `${b.label}:${b.rows.map((r) => `${r.row}/${r.seatStart}/${r.count}`).join(' ')}`).join('\n');

describe('the seats of grand-oasis', () => {
  const file = stored as unknown as StadiumLayout;

  it.each([
    ['as the generator builds them', () => buildLayout(venue)],
    ['as a browser rebuilds them', () => rebuildLayout(file)],
  ])('are where they have always been, %s', async (_, build) => {
    const layout = build();
    expect({
      version: file.version,
      file: await sha256(text),
      seatCount: layout.seatCount,
      rows: await sha256(rowsOf(layout)),
      pos: await sha256(rounded(layout.pos)),
      rotY: await sha256(rounded(layout.rotY)),
    }).toEqual(FINGERPRINT);
  });

  it('look the same from above', async () => {
    const { viewBox, blocks } = stadiumMap(file);
    expect(viewBox).toBe('-129 -109 258 218');
    expect(await sha256(blocks.map((b) => `${b.index} ${b.label} ${b.category} ${b.points}`).join('\n'))).toBe(
      'a7e1a9137cfdcaac86d0f074e8d1cfb0fc5728c80ad9784a6878d04e5346f99d',
    );
  });

  it('keep the names of their blocks', () => {
    const named = (first: number, count: number) => Array.from({ length: count }, (_, i) => String(first + i));
    expect(buildLayout(venue).blocks.map((b) => b.label)).toEqual([...named(101, 28), ...named(201, 28), ...named(301, 32)]);
  });
});
