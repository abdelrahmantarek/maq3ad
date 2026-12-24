import { SelectControl, type SelectControlProps } from '@maq3ad/controls/select'
import { useId, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { control, describe, useListLabels, type FieldProps } from './fieldParts'
import { Checkbox, Frame, TextField } from './Input'

export { Checkbox, Frame, TextField }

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
      className="touch-area min-h-10 rounded-lg border border-line-strong/70 bg-surface ps-3 pe-2 text-sm text-ink"
    />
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
          className={`touch-area min-h-9 flex-1 rounded-md px-3 pointer-coarse:max-lg:min-w-11 text-sm whitespace-nowrap transition-colors ${
            option.value === value ? 'bg-surface font-semibold text-ink shadow-sm dark:bg-line' : 'font-medium text-ink-2 hover:text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
