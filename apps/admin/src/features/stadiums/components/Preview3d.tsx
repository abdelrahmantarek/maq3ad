import type { DraftBlock, StandsShape } from '@maq3ad/seatmap/design'
import { draftLayout } from '@maq3ad/seatmap/design'
import type { StadiumPreview } from '@maq3ad/seatmap/preview'
import { useEffect, useRef, useState } from 'react'
import { Button } from '../../../components/ui/Button'
import { SelectField } from '../../../components/ui/Field'
import type { Category, Uses } from '../builder'
import { useStadiumText } from '../useStadiumText'
import { useUseText } from '../useUseText'

/**
 * The stadium as customers will see it, with the view from every block. The code of the picture is
 * large, so it is only fetched when this is on screen.
 */
export function Preview3d({
  shape,
  blocks,
  uses,
  categories,
  onFail,
}: {
  shape: StandsShape
  blocks: DraftBlock[]
  uses: Uses
  categories: Category[]
  /** No WebGL, or the code did not arrive. The map says the same without either. */
  onFail: () => void
}) {
  const { s, lang, digits, fill } = useStadiumText()
  const text = s.builder.view
  const inWords = useUseText(categories)
  const box = useRef<HTMLDivElement>(null)
  const scene = useRef<StadiumPreview | null>(null)
  const [ready, setReady] = useState(false)
  const [picked, setPicked] = useState(0)
  const [seated, setSeated] = useState<string | null>(null)
  const failed = useRef(onFail)
  useEffect(() => {
    failed.current = onFail
  })

  useEffect(() => {
    let left = false
    import('@maq3ad/seatmap/preview')
      .then(({ mountStadiumPreview }) => {
        if (left || !box.current) return
        scene.current = mountStadiumPreview(box.current, {
          layout: draftLayout('preview', shape, blocks),
          categories: categories.map(({ id, color }) => ({ id, color })),
          lang,
          onBlockPick: setPicked,
        })
        setReady(true)
      })
      .catch(() => {
        if (!left) failed.current()
      })
    return () => {
      left = true
      scene.current?.dispose()
      scene.current = null
      setReady(false)
      setSeated(null)
    }
  }, [shape, blocks, categories, lang])

  const label = blocks[picked]?.label ?? ''
  return (
    <div>
      <div className="relative aspect-[4/3] max-h-[60dvh] w-full overflow-hidden rounded-lg bg-sunken" aria-busy={!ready}>
        <div ref={box} className="absolute inset-0" />
        {!ready && <p className="absolute inset-0 grid place-content-center text-ink-2">{text.loading}</p>}
      </div>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <SelectField className="min-w-48 flex-1" label={text.block} value={String(picked)} onChange={(e) => setPicked(Number(e.target.value))}>
          {blocks.map((block, i) => (
            <option key={block.label} value={i}>
              {`${digits(block.label)} · ${inWords(uses.get(block.label))}`}
            </option>
          ))}
        </SelectField>
        <Button
          disabled={!ready}
          onClick={() => {
            scene.current?.sitIn(picked)
            setSeated(label)
          }}
        >
          {text.sit}
        </Button>
        <Button
          variant="quiet"
          disabled={!seated}
          onClick={() => {
            scene.current?.overview()
            setSeated(null)
          }}
        >
          {text.overview}
        </Button>
      </div>
      <p role="status" className="mt-2 min-h-6 text-sm text-ink-2">
        {seated && fill(text.seated, { label: digits(seated) })}
      </p>
    </div>
  )
}
