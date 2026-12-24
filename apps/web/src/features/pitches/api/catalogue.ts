import { pitchesApi, type PitchSummary } from "./index";

const largestPage = 100;

/** Every pitch, however many pages the API needs for them. */
export async function readAllPitches(): Promise<PitchSummary[]> {
  const all: PitchSummary[] = [];
  for (let page = 1; ; page++) {
    const { items, total } = await pitchesApi.listPitches({ page, pageSize: largestPage });
    all.push(...items);
    if (items.length === 0 || all.length >= total) return all;
  }
}
