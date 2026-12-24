import { describe, expect, it } from 'vitest';
import coralDesign from '../layouts/blue-coral.design.json';
import coral from '../layouts/blue-coral.json';
import sailDesign from '../layouts/white-sail.design.json';
import sail from '../layouts/white-sail.json';
import { planStadium, type StadiumDesign } from '../src/design';
import { rebuildLayout, type StadiumLayout } from '../src/domain/layoutExport';
import { draftOf, layoutOf } from './fixtures/build';
import { broken } from './fixtures/contract';

/**
 * The stadiums in Jeddah and Dammam. Seats are sold by their index in these files, so a new version, or a design
 * that no longer leads to the file, means that the generator moved seats which may have been sold.
 */
const STADIUMS = [
  { name: 'blue-coral', stored: coral, design: coralDesign as StadiumDesign, version: 'kww-0f095b31526732ec', seatCount: 27104 },
  { name: 'white-sail', stored: sail, design: sailDesign as StadiumDesign, version: 'gi0-d02698324c6e9215', seatCount: 21384 },
];

describe.each(STADIUMS)('the $name stadium', ({ name, stored, design, version, seatCount }) => {
  const layout = stored as unknown as StadiumLayout;

  it('has seats where the picture has them', () => {
    expect(stored).toMatchObject({ key: name, version, seatCount });
    expect(rebuildLayout(layout).seatCount).toBe(seatCount);
  });

  it('opens in the builder as the design it was made with', () => {
    expect(planStadium(design).problems).toEqual([]);
    const draft = draftOf(design);
    // The fixtures close their last block; here every seat is for sale, under the category the builder suggests.
    const last = draft.blocks.length - 1;
    draft.blocks[last] = { ...draft.blocks[last], category: stored.blocks[last].category };
    expect(broken(draft)).toEqual([]);
    const { shape, blocks } = layoutOf(name, draft);
    expect({ shape, blocks }).toEqual({ shape: stored.shape, blocks: stored.blocks });
  });
});
