import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes, type Ref } from 'react'
import { useText } from '../../lib/prefs'
import { Icon } from './Icon'

const control =
  'w-full min-h-11 rounded-lg border bg-surface px-3 text-ink placeholder:text-muted disabled:bg-raised disabled:text-muted aria-[invalid=true]:border-bad'

type FieldProps = { label: string; hint?: ReactNode; error?: string | null; optional?: boolean; className?: string }

function Frame({
  id,
  label,
  hint,
  error,
  optional,
  className = '',
  children,
}: FieldProps & { id: string; children: ReactNode }) {
  const { t } = useText()
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-ink-2">
        {label}
        {optional && <span className="font-normal text-muted"> ({t.form.optional})</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="mt-1 flex items-start gap-1.5 text-sm text-bad">
          <Icon name="warning" className="mt-0.5 size-4" />
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
            {hint}
          </p>
        )
      )}
    </div>
  )
}

const describe = (id: string, hint: unknown, error: unknown) => (error ? `${id}-error` : hint ? `${id}-hint` : undefined)

export function TextField({
  label, hint, error, optional, className, inputClassName = '', ...rest
}: FieldProps & InputHTMLAttributes<HTMLInputElement> & { inputClassName?: string; ref?: Ref<HTMLInputElement> }) {
  const id = useId()
  return (
    <Frame {...{ id, label, hint, error, optional, className }}>
      <input
        {...rest}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describe(id, hint, error)}
        className={`${control} border-line-strong/70 ${inputClassName}`}
      />
    </Frame>
  )
}

export function TextArea({
  label, hint, error, optional, className, ...rest
}: FieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId()
  return (
    <Frame {...{ id, label, hint, error, optional, className }}>
      <textarea
        rows={2}
        {...rest}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describe(id, hint, error)}
        className={`${control} border-line-strong/70 py-2.5`}
      />
    </Frame>
  )
}

export function SelectField({
  label, hint, error, optional, className, children, ...rest
}: FieldProps & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId()
  return (
    <Frame {...{ id, label, hint, error, optional, className }}>
      <span className="relative block">
        <select
          {...rest}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={describe(id, hint, error)}
          className={`${control} appearance-none truncate border-line-strong/70 pe-9`}
        >
          {children}
        </select>
        <Icon name="down" className="pointer-events-none absolute end-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
      </span>
    </Frame>
  )
}

/** A select for toolbars: the label is read out but not shown. */
export function CompactSelect({
  label, className = '', children, ...rest
}: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <span className={`relative block min-w-0 ${className}`}>
      <select
        {...rest}
        aria-label={label}
        className="min-h-10 w-full appearance-none truncate rounded-lg border border-line-strong/70 bg-surface ps-3 pe-8 text-sm text-ink"
      >
        {children}
      </select>
      <Icon name="down" className="pointer-events-none absolute end-2 top-1/2 size-4 -translate-y-1/2 text-muted" />
    </span>
  )
}

export function Checkbox({
  children, error, hint, ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { error?: string | null; hint?: ReactNode }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="flex min-h-11 items-start gap-3 py-2">
        <input
          {...rest}
          id={id}
          type="checkbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={describe(id, hint, error)}
          className="mt-0.5 size-5 flex-none accent-(--accent)"
        />
        <span>{children}</span>
      </label>
      {error ? (
        <p id={`${id}-error`} className="ms-8 flex items-start gap-1.5 text-sm text-bad">
          <Icon name="warning" className="mt-0.5 size-4" />
          {error}
        </p>
      ) : (
        hint && <p id={`${id}-hint`} className="ms-8 -mt-1 text-sm text-muted">{hint}</p>
      )}
    </div>
  )
}

export function Switch({
  checked, onChange, children, disabled,
}: { checked: boolean; onChange: (on: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-11 items-center gap-3 text-start"
    >
      <span className={`relative h-6 w-10 flex-none rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-line-strong'}`}>
        <span
          className={`absolute top-1 size-4 rounded-full bg-white transition-[inset-inline-start] ${checked ? 'start-5' : 'start-1'}`}
        />
      </span>
      <span>{children}</span>
    </button>
  )
}

/** A few exclusive choices side by side. */
export function Segmented<T extends string | number>({
  label, value, options, onChange, className = '',
}: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; className?: string }) {
  return (
    <div role="group" aria-label={label} className={`inline-flex rounded-lg border border-line bg-sunken p-0.5 ${className}`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`min-h-9 flex-1 rounded-md px-3 text-sm whitespace-nowrap transition-colors ${
            option.value === value ? 'bg-surface font-semibold text-ink shadow-sm dark:bg-line' : 'font-medium text-ink-2 hover:text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
