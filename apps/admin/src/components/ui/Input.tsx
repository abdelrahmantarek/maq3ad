import { useId, useState, type InputHTMLAttributes, type ReactNode, type Ref } from 'react'
import { useText } from '../../lib/prefs'
import { control, describe, type FieldProps } from './fieldParts'
import { Icon } from './Icon'

// Apart from Field.tsx: the sign-in page needs no lists and must not wait for their code.
export function Frame({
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

/** A password can be read back while it is typed. The two states are named, not pressed: reading is not a change to a form. */
export function PasswordField({
  label, hint, error, optional, className, ...rest
}: FieldProps & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'dir'>) {
  const { t } = useText()
  const id = useId()
  const [shown, setShown] = useState(false)
  return (
    <Frame {...{ id, label, hint, error, optional, className }}>
      <div dir="ltr" className="relative">
        <input
          {...rest}
          id={id}
          type={shown ? 'text' : 'password'}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={describe(id, hint, error)}
          className={`${control} border-line-strong/70 pe-12`}
        />
        <button
          type="button"
          aria-label={shown ? t.actions.hidePassword : t.actions.showPassword}
          onClick={() => setShown(!shown)}
          className="absolute inset-y-0 end-0 grid w-11 place-content-center rounded-lg text-ink-2 hover:text-ink"
        >
          <Icon name={shown ? 'eyeOff' : 'eye'} />
        </button>
      </div>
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
