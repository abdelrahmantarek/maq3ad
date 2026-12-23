/** Page numbers to offer around the open one; `null` marks a gap. 1 … 4 [5] 6 … 12 */
export function pageWindow(page: number, count: number): (number | null)[] {
  const wanted = new Set([1, count, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((n) => wanted.add(n));
  if (page >= count - 2) [count - 1, count - 2, count - 3].forEach((n) => wanted.add(n));
  const numbers = [...wanted].filter((n) => n >= 1 && n <= count).sort((a, b) => a - b);
  const result: (number | null)[] = [];
  let last = 0;
  for (const n of numbers) {
    if (n - last === 2) result.push(n - 1);
    else if (n - last > 2) result.push(null);
    result.push(n);
    last = n;
  }
  return result;
}
