/** Round axis values from zero up to at least `max`: 1, 2 or 5 times a power of ten apart. */
export function ticksFor(max: number, count = 3): number[] {
  if (max <= 0) return [0, 1]
  const rough = max / count
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 5, 10].map((n) => n * power).find((s) => s >= rough) ?? rough
  const whole = Math.max(1, step)
  const ticks = [0]
  while (ticks[ticks.length - 1] < max) ticks.push(ticks.length * whole)
  return ticks
}

/** Which labels fit under the bars: evenly spaced, and always the first one. */
export function labelled(length: number, room: number): (index: number) => boolean {
  const every = Math.max(1, Math.ceil(length / Math.max(1, room)))
  return (index) => index % every === 0
}
