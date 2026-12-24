import type { Paged } from '../src/lib/contract'
import { Customer, expect, LIVE, NEEDS_SERVER, Server, test } from './live'

test.skip(...NEEDS_SERVER)

type Pitch = { id: string; slug: string; name: { en: string }; active: boolean; version: number; offPeak: { totalMinor: number } }
type Day = { slots: { startsAt: string; status: string }[] }

test('an admin adds a place and a pitch, which customers see and book, and changes it', async ({ page, panel, t, desk }) => {
  const site = await Server.open(LIVE!, '/api/app/v1')
  const onSale = async () => (await site.get<Paged<Pitch>>('/pitches?pageSize=100')).items
  const before = await onSale()

  await page.goto('/pitches')
  await panel.button(t.pitches.create.action).click()
  let form = panel.dialog(t.pitches.create.action)
  await panel.button(t.pitches.facility.create, form).click()
  const facility = panel.dialog(t.pitches.facility.create)
  await panel.button(t.pitches.area.create, facility).click()
  const area = panel.dialog(t.pitches.area.create)
  await panel.fillBoth(t.pitches.area.name, { ar: 'حي الهضبة', en: 'Plateau District' }, area)
  await panel.fillBoth(t.pitches.area.city, { ar: 'جدة', en: 'Jeddah' }, area)
  await panel.button(t.pitches.area.submit, area).click()
  await expect(area).toHaveCount(0)
  await panel.fillBoth(t.pitches.facility.name, { ar: 'ملعب الواحة الكبير', en: 'Grand Oasis Stadium' }, facility)
  await panel.fillBoth(t.pitches.facility.address, { ar: 'حي الهضبة، جدة', en: 'Plateau District, Jeddah' }, facility)
  await facility.getByLabel(t.pitches.amenities.lights, { exact: true }).check()
  await panel.button(t.pitches.facility.submit, facility).click()
  await expect(facility).toHaveCount(0)

  await panel.fillBoth(t.pitches.form.name, { ar: 'نجوم المرسى', en: 'Marsa Stars' }, form)
  await panel.fillBoth(t.pitches.form.description, { ar: 'ملعب خماسي\nبإضاءة ليلية', en: 'Five-a-side pitch\nwith floodlights' }, form)
  await panel.choose(t.pitches.sport, 'football5', form)
  await panel.choose(t.pitches.form.surface, 'turf', form)
  await form.getByLabel(t.pitches.form.players, { exact: true }).fill('10')
  await form.getByLabel(t.pitches.edit.price, { exact: true }).fill('200')
  await panel.button(t.pitches.create.submit, form).click()
  await panel.toast(panel.fill(t.pitches.create.done, { name: panel.lang === 'ar' ? 'نجوم المرسى' : 'Marsa Stars' }))

  // On the site at once: in the list, on a page of its own, and free to book.
  const known = new Set(before.map((p) => p.id))
  const added = (await onSale()).filter((p) => !known.has(p.id))
  expect(added).toHaveLength(1)
  const [pitch] = added
  expect(pitch.slug).toMatch(/^marsa-stars(-\d+)?$/)
  expect(pitch.offPeak.totalMinor).toBe(21_000)
  expect(await site.get(`/pitches/${pitch.slug}`)).toMatchObject({ id: pitch.id, description: { en: 'Five-a-side pitch\nwith floodlights' } })
  const { days } = await site.get<{ days: Day[] }>(`/pitches/${pitch.id}/availability?days=3`)
  const slot = days[1].slots.find((s) => s.status === 'free')!
  const booking = await (await Customer.arrive()).takeHour(pitch.id, slot.startsAt, true)
  expect(await desk.get(`/pitch-bookings/${booking.id}`)).toMatchObject({ status: 'confirmed', totalMinor: 21_000 })

  // The last of the list, also when earlier runs left pitches with the same name.
  const { length } = await desk.get<Pitch[]>('/pitches')
  const last = page.getByRole('list', { name: t.pitches.title, exact: true }).getByRole('listitem')
    .or(page.getByRole('table', { name: t.pitches.title }).locator('tbody tr')).nth(length - 1)
  await last.getByRole('button').click()
  form = panel.dialog()
  await panel.fillBoth(t.pitches.form.name, { ar: 'أمواج الميناء', en: 'Harbour Waves' }, form)
  await form.getByLabel(t.pitches.edit.price, { exact: true }).fill('240')
  await panel.button(t.actions.save, form).click()
  await expect(form).toHaveCount(0)
  expect(await site.get(`/pitches/${pitch.slug}`)).toMatchObject({ name: { en: 'Harbour Waves' }, offPeak: { totalMinor: 25_200 } })
  // Whoever has booked keeps the old price.
  expect(await desk.get(`/pitch-bookings/${booking.id}`)).toMatchObject({ status: 'confirmed', totalMinor: 21_000 })

  // The form offers no other length of a slot, and the server takes none.
  const { version } = (await desk.get<Pitch[]>('/pitches')).find((p) => p.id === pitch.id)!
  await expect(desk.call('PATCH', `/pitches/${pitch.id}`, { slotMinutes: 90, version })).rejects.toThrow(/400 .*"field":"slotMinutes","code":"invalid"/)

  // Nothing is deleted, so the run takes its pitch off sale.
  await last.getByRole('button').click()
  await form.getByRole('switch', { name: t.pitches.active }).click()
  await panel.button(t.actions.save, form).click()
  await expect(form).toHaveCount(0)
  expect((await onSale()).map((p) => p.id)).not.toContain(pitch.id)
  await site.http.dispose()
})
