import { describe, expect, it } from 'vitest';
import { DESIGNS, draftOf, layoutOf, print } from './fixtures/build';
import { broken } from './fixtures/contract';

/** After an intended change: `pnpm test -u`, then tell the API and the panel, which read these files. */
describe.each(Object.keys(DESIGNS))('the %s stadium in the fixtures', (name) => {
  const draft = draftOf(DESIGNS[name]);

  it('is what the generator makes', async () => {
    await expect(print(draft)).toMatchFileSnapshot(`./fixtures/stadiums/${name}.draft.json`);
    await expect(print(layoutOf(name, draft))).toMatchFileSnapshot(`./fixtures/stadiums/${name}.layout.json`);
  });

  it('keeps every rule of the API', () => {
    expect(broken(draft)).toEqual([]);
  });
});
