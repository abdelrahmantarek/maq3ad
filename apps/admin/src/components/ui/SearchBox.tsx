import { useId } from 'react'
import { useText } from '../../lib/prefs'
import { Icon } from './Icon'

export function SearchBox({
  label,
  value,
  onChange,
  className = '',
}: {
  label: string
  value: string
  onChange: (value: string) => void
  className?: string
}) {
  const { t } = useText()
  const id = useId()
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-ink-2">
        {t.actions.search}
      </label>
      <div className="relative">
        <Icon name="search" className="pointer-events-none absolute start-3 top-1/2 size-5 -translate-y-1/2 text-muted" />
        <input
          id={id}
          type="search"
          dir="auto"
          autoComplete="off"
          spellCheck={false}
          maxLength={80}
          placeholder={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-11 w-full rounded-lg border text-ellipsis border-line-strong/70 bg-surface text-ink placeholder:text-muted [[dir=ltr]_&]:pr-3 [[dir=ltr]_&]:pl-10 [[dir=ltr]_&]:text-left [[dir=rtl]_&]:pr-10 [[dir=rtl]_&]:pl-3 [[dir=rtl]_&]:text-right"
        />
      </div>
    </div>
  )
}
