import { defaultDesign, draftLayout, planStadium, suggestUse, type DraftBlock, type StadiumDesign } from '../../src/design';
import type { StadiumLayoutV2 } from '../../src/domain/layoutExport';

export interface Category {
  id: number;
  name: { ar: string; en: string };
  color: string;
}

/** What a client sends to make a stadium, without its name: `StadiumDraft` in docs/api-contract.md. */
export interface Draft {
  shape: StadiumLayoutV2['shape'];
  design: StadiumDesign;
  categories: Category[];
  blocks: DraftBlock[];
}

export const CATEGORIES: Category[] = [
  { id: 1, name: { ar: 'الفئة الأولى', en: 'Category 1' }, color: '#f5c542' },
  { id: 2, name: { ar: 'الفئة الثانية', en: 'Category 2' }, color: '#38bdf8' },
  { id: 3, name: { ar: 'الفئة الثالثة', en: 'Category 3' }, color: '#a78bfa' },
  { id: 4, name: { ar: 'الفئة الرابعة', en: 'Category 4' }, color: '#4ade80' },
];

/** One stadium of every kind. The API and the panel read the files made from these. */
export const DESIGNS: Record<string, StadiumDesign> = {
  'rectangle-open': { ...defaultDesign('rectangle'), corners: 'open' },
  'rectangle-closed': defaultDesign('rectangle'),
  oval: defaultDesign('oval'),
  round: defaultDesign('round'),
  horseshoe: defaultDesign('horseshoe'),
  opposite: defaultDesign('opposite'),
  single: defaultDesign('single'),
};

/** As the panel would send it: the suggested use, and the last block closed. */
export function draftOf(design: StadiumDesign): Draft {
  const { shape, blocks } = planStadium(design);
  const use = suggestUse(shape, CATEGORIES.length);
  const drafts = blocks.map((block): DraftBlock => ({ ...block, ...(use.get(block.label) ?? { category: 0 }) }));
  const last = drafts.length - 1;
  drafts[last] = { ...blocks[last], category: 0 };
  return { shape, design, categories: CATEGORIES, blocks: drafts };
}

export const layoutOf = (name: string, { shape, blocks }: Draft): StadiumLayoutV2 => draftLayout(name, shape, blocks);

/** JSON with a line per block, so that a change can be read. */
export function print(document: Draft | StadiumLayoutV2): string {
  const parts = Object.entries(document).map(([key, value]: [string, unknown]) => {
    const text = key === 'blocks' ? `[\n${(value as unknown[]).map((v) => `    ${JSON.stringify(v)}`).join(',\n')}\n  ]` : JSON.stringify(value);
    return `  ${JSON.stringify(key)}: ${text}`;
  });
  return `{\n${parts.join(',\n')}\n}\n`;
}
