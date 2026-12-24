import type { LineEdge, Stand, StandId } from '../../src/domain/shape';
import type { Draft } from './build';

const ORDER: StandId[] = ['e', 'se', 's', 'sw', 'w', 'nw', 'n', 'ne'];
const NORMAL: Partial<Record<StandId, [number, number]>> = { e: [1, 0], s: [0, 1], w: [-1, 0], n: [0, -1] };

/** Length of an arc, summed up independently of the generator. */
function arcLength(a: number, b: number, [t0, t1]: [number, number]): number {
  const steps = 20_000;
  let length = 0;
  for (let i = 0; i < steps; i++) {
    const t = t0 + ((t1 - t0) * (i + 0.5)) / steps;
    length += (Math.hypot(a * Math.sin(t), b * Math.cos(t)) * (t1 - t0)) / steps;
  }
  return length;
}

/** The rules of "Stadium layouts" in docs/api-contract.md, written down once more: what breaks them. */
export function broken({ shape, blocks, categories, design }: Draft): string[] {
  const found: string[] = [];
  const rule = (field: string, ok: boolean) => {
    if (!ok) found.push(field);
  };
  const between = (field: string, value: number, min: number, max: number) => rule(field, value >= min && value <= max);

  rule('design', JSON.stringify(design).length <= 8192);
  between('seatWidth', shape.seatWidth, 0.45, 0.7);
  between('aisle', shape.aisle, 0.9, 2.5);
  between('tiers', shape.tiers.length, 1, 4);
  let end = { offset: 0, y: 0 };
  shape.tiers.forEach((tier, k) => {
    rule(`tiers[${k}].id`, tier.id === k + 1);
    between(`tiers[${k}].rows`, tier.rows, 3, 40);
    between(`tiers[${k}].rowDepth`, tier.rowDepth, 0.7, 1.2);
    between(`tiers[${k}].rowRise`, tier.rowRise, 0.2, 0.8);
    between(`tiers[${k}].innerOffset`, tier.innerOffset, end.offset, 200);
    between(`tiers[${k}].baseY`, tier.baseY, end.y, 60);
    end = { offset: tier.innerOffset + tier.rows * tier.rowDepth, y: tier.baseY + tier.rows * tier.rowRise };
  });

  const ids = shape.stands.map(({ id }) => id);
  rule('stands', ids.length > 0 && (ids.includes('ring') ? ids.length === 1 : ids.join() === ORDER.filter((id) => ids.includes(id)).join()));
  shape.stands.forEach(({ id, edge, blocks: counts }, i) => {
    rule(`stands[${i}].blocks`, counts.length === shape.tiers.length && counts.every((n) => Number.isInteger(n) && n >= 0));
    rule(`stands[${i}].edge`, (edge.type === 'line') === id in NORMAL);
    if (edge.type === 'line') {
      rule(`stands[${i}].edge.n`, String([edge.nx, edge.nz]) === String(NORMAL[id]));
      between(`stands[${i}].edge.length`, edge.length, 8, 200);
      rule(`stands[${i}].edge`, id === 'e' || id === 'w' ? Math.abs(edge.x) >= 54.5 : Math.abs(edge.z) >= 36);
      return;
    }
    for (const axis of [edge.a, edge.b]) between(`stands[${i}].edge.axes`, axis, 5, 200);
    const [t0, t1] = edge.span ?? [0, Math.PI * 2];
    rule(`stands[${i}].edge.span`, t0 < t1 && t1 - t0 <= Math.PI * 2 && (id === 'ring' || edge.span !== null));
    for (let k = 0; k <= 720; k++) {
      const t = t0 + ((t1 - t0) * k) / 720;
      const [x, z] = [edge.cx + edge.a * Math.cos(t), edge.cz + edge.b * Math.sin(t)];
      if (Math.abs(x) >= 52.5 || Math.abs(z) >= 34) continue;
      rule(`stands[${i}].edge on the pitch`, false);
      break;
    }
    if (id === 'ring') rule(`stands[${i}].edge around the pitch`, ((52.5 - edge.cx) / edge.a) ** 2 + ((34 - edge.cz) / edge.b) ** 2 <= 1);
  });

  const lengthOf = ({ edge }: Stand, offset: number) =>
    edge.type === 'line' ? edge.length : arcLength(edge.a + offset, edge.b + offset, edge.span ?? [0, Math.PI * 2]);
  let at = 0;
  shape.tiers.forEach((tier, k) => {
    let n = 0;
    for (const stand of shape.stands) {
      const fits = Array.from({ length: tier.rows }, (_, r) => {
        const length = lengthOf(stand, tier.innerOffset + (r + 0.5) * tier.rowDepth);
        return Math.floor((length / stand.blocks[k] - shape.aisle) / shape.seatWidth);
      });
      for (let i = 0; i < stand.blocks[k]; i++, at++) {
        n++;
        const block = blocks[at];
        rule(`blocks[${at}]`, block?.tier === tier.id && block.stand === stand.id && block.label === String(tier.id * 100 + n));
        if (!block) return;
        rule(`blocks[${at}].category`, block.category === 0 || categories.some(({ id }) => id === block.category));
        rule(`blocks[${at}].away`, block.away === undefined || (block.away && block.category > 0));
        rule(
          `blocks[${at}].rows`,
          block.rows.length === tier.rows &&
            block.rows.every((count, r) => {
              const exact = (stand.edge as LineEdge).type === 'line';
              return count >= 4 && count <= 60 && (exact ? count === fits[r] : count <= fits[r] + 1);
            }),
        );
      }
    }
    between(`tier ${tier.id} blocks`, n, 1, 99);
  });
  rule('blocks', at === blocks.length && at <= 240 && blocks.some(({ category }) => category > 0));
  rule('seats', blocks.reduce((sum, { rows }) => rows.reduce((s, count) => s + count, sum), 0) <= 80_000);
  categories.forEach(({ id }) => rule(`category ${id} unused`, blocks.some(({ category }) => category === id)));
  return found;
}
