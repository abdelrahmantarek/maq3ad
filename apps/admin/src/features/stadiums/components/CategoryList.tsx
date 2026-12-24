import { useState } from 'react'
import { Button, IconButton } from '../../../components/ui/Button'
import { TextField } from '../../../components/ui/Field'
import { heirOf, MAX_CATEGORIES, type BuilderAction, type BuilderState, type Category, type Tally } from '../builder'
import { freshCategory } from '../categories'
import { useStadiumText } from '../useStadiumText'

/** The categories themselves. The fields of one open on request, so that the map is not pushed out of sight. */
export function CategoryList({
  state: { categories, nextId },
  sums,
  dispatch,
}: {
  state: BuilderState
  sums: Map<number, Tally>
  dispatch: (action: BuilderAction) => void
}) {
  const { s } = useStadiumText()
  const [opened, setOpened] = useState<number[]>([])
  const setOpen = (id: number, open: boolean) => setOpened((list) => (open ? [...list.filter((n) => n !== id), id] : list.filter((n) => n !== id)))
  return (
    <section className="rounded-xl border border-line bg-surface p-4 sm:p-5">
      <h3 className="mb-2 font-semibold">{s.builder.categories.list}</h3>
      <ul>
        {categories.map((c) => (
          <Row
            key={c.id}
            category={c}
            categories={categories}
            sum={sums.get(c.id)}
            opened={opened.includes(c.id)}
            onOpen={(open) => setOpen(c.id, open)}
            dispatch={dispatch}
          />
        ))}
      </ul>
      {categories.length < MAX_CATEGORIES && (
        <Button
          className="mt-3"
          icon="plus"
          onClick={() => {
            dispatch({ type: 'addCategory', ...freshCategory(categories) })
            setOpen(nextId, true)
          }}
        >
          {s.builder.categories.add}
        </Button>
      )}
    </section>
  )
}

function Row({
  category,
  categories,
  sum,
  opened,
  onOpen,
  dispatch,
}: {
  category: Category
  categories: Category[]
  sum: Tally | undefined
  opened: boolean
  onOpen: (open: boolean) => void
  dispatch: (action: BuilderAction) => void
}) {
  const { t, s, of, fill, number, count } = useStadiumText()
  const text = s.builder.categories
  const name = of(category.name).trim() || fill(text.name, { n: number(categories.indexOf(category) + 1) })
  const heir = heirOf(categories, category.id)
  const complete = category.name.ar.trim() !== '' && category.name.en.trim() !== ''
  const change = (next: Partial<Category>) => dispatch({ type: 'category', category: { ...category, ...next } })
  return (
    <li className="border-t border-line py-3 first:border-t-0">
      <div className="flex items-center gap-3">
        <input
          type="color"
          aria-label={fill(text.color, { name })}
          value={category.color}
          onChange={(e) => change({ color: e.target.value })}
          className="h-11 w-12 flex-none cursor-pointer rounded-lg border border-line-strong/70 bg-surface p-1"
        />
        <p className="min-w-0 flex-1">
          <span className="block font-medium break-words">{name}</span>
          <span className="text-sm text-ink-2">
            {sum ? `${count(sum.blocks, s.blockCount)} · ${count(sum.seats, s.seats)}` : count(0, s.seats)}
          </span>
        </p>
        <IconButton
          icon="edit"
          label={fill(text.edit, { name })}
          aria-expanded={opened || !complete}
          disabled={!complete}
          onClick={() => onOpen(!opened)}
        />
      </div>
      {(opened || !complete) && (
        // Being in a field keeps it open: a name that becomes complete must not close under the typing.
        <div className="mt-3 grid gap-3" onFocus={() => onOpen(true)}>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['ar', 'en'] as const).map((lang) => (
              <TextField
                key={lang}
                label={lang === 'ar' ? text.nameAr : text.nameEn}
                dir={lang === 'ar' ? 'rtl' : 'ltr'}
                lang={lang}
                maxLength={80}
                autoComplete="off"
                value={category.name[lang]}
                onChange={(e) => change({ name: { ...category.name, [lang]: e.target.value } })}
                error={category.name[lang].trim() ? null : t.form.required}
              />
            ))}
          </div>
          {heir && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Button small icon="trash" aria-label={fill(text.remove, { name })} onClick={() => dispatch({ type: 'removeCategory', id: category.id })}>
                {text.removeShort}
              </Button>
              <span className="text-sm text-ink-2">{fill(text.removeHint, { heir: of(heir.name).trim() || s.categoryNames[categories.indexOf(heir)] })}</span>
            </div>
          )}
        </div>
      )}
    </li>
  )
}
