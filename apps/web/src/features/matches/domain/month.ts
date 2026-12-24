/** One square of the month: its date and whether it belongs to the month or fills a week. */
export type MonthDay = { date: string; inMonth: boolean };

const day = 86_400_000;
const keyOf = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Weeks of a month (YYYY-MM), Sunday first as on "My calendar" and on calendars where the stadium is. */
export function monthWeeks(month: string): MonthDay[][] {
  const first = Date.parse(`${month}-01T00:00:00Z`);
  const start = first - new Date(first).getUTCDay() * day;
  const weeks: MonthDay[][] = [];
  for (let week = start; week === start || keyOf(week).startsWith(month); week += 7 * day) {
    weeks.push(
      Array.from({ length: 7 }, (_, i) => {
        const date = keyOf(week + i * day);
        return { date, inMonth: date.startsWith(month) };
      }),
    );
  }
  return weeks;
}

export function addMonths(month: string, by: number): string {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return keyOf(Date.UTC(year, number - 1 + by, 1)).slice(0, 7);
}
