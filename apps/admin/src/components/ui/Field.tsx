import { PhoneControl, SelectControl, type SelectControlProps } from '@maq3ad/controls'
import { useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes, type Ref } from 'react'
import { HOME_COUNTRY } from '../../lib/phone'
import { useText } from '../../lib/prefs'
import { Icon } from './Icon'

const box =
  'min-h-11 border bg-surface text-ink placeholder:text-muted disabled:bg-raised disabled:text-muted aria-[invalid=true]:border-bad'
const control = `${box} w-full rounded-lg px-3`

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

/** What the list behind a select says besides its options. */
function useListLabels() {
  const { t } = useText()
  return { search: t.actions.search, empty: t.states.empty, close: t.actions.close }
}

/** Written like a native select: `<option>` children and the usual change event. */
type SelectProps = Omit<
  SelectControlProps,
  'id' | 'className' | 'rootClassName' | 'title' | 'labels' | 'aria-label' | 'aria-labelledby' | 'aria-describedby' | 'aria-invalid'
>

export function SelectField({ label, hint, error, optional, className, ...rest }: FieldProps & SelectProps) {
  const id = useId()
  const labels = useListLabels()
  return (
    <Frame {...{ id, label, hint, error, optional, className }}>
      <SelectControl
        {...rest}
        id={id}
        title={label}
        labels={labels}
        aria-invalid={error ? true : undefined}
        aria-describedby={describe(id, hint, error)}
        className={`${control} border-line-strong/70`}
      />
    </Frame>
  )
}

/** A select for toolbars: the label is read out but not shown. */
export function CompactSelect({ label, className = '', ...rest }: SelectProps & { label: string; className?: string }) {
  const labels = useListLabels()
  return (
    <SelectControl
      {...rest}
      title={label}
      labels={labels}
      aria-label={label}
      rootClassName={className}
      className="min-h-10 rounded-lg border border-line-strong/70 bg-surface ps-3 pe-2 text-sm text-ink"
    />
  )
}

/** A phone number with the flag and calling code of its country. Its value is one text; see `lib/phone`. */
export function PhoneField({
  label, hint, error, optional, className, value, onChange, disabled,
}: FieldProps & { value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const id = useId()
  const { t, lang } = useText()
  const labels = useListLabels()
  return (
    <Frame {...{ id, label, hint, error, optional, className }}>
      <PhoneControl
        id={id}
        value={value}
        onChange={onChange}
        disabled={disabled}
        locale={lang}
        defaultCountry={HOME_COUNTRY}
        // The number of a customer: what the browser remembers is somebody else's.
        autoComplete="off"
        labels={{ ...labels, search: t.phone.search, country: t.phone.country, countryHint: t.phone.countryHint }}
        aria-invalid={error ? true : undefined}
        aria-describedby={describe(id, hint, error)}
        // Large text on a small phone leaves little room: the whole number matters more than the arrows.
        rootClassName="@container"
        countryClassName={`${box} rounded-l-lg border-r-0 ps-3 pe-2 @max-[15rem]:ps-2 @max-[15rem]:text-sm @max-[15rem]:[&>.mqc-chevron]:hidden ${
          error ? 'border-bad' : 'border-line-strong/70'
        }`}
        className={`${box} rounded-r-lg border-line-strong/70 px-3 tabular @max-[15rem]:px-2 @max-[15rem]:text-sm`}
      />
    </Frame>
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
