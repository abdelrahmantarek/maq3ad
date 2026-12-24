import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button, Spinner } from '../../../components/ui/Button'
import { Checkbox, TextField } from '../../../components/ui/Input'
import { ActionError, Note } from '../../../components/ui/States'
import { isApiError, isMock } from '../../../lib/api'
import { serverNow, useNow } from '../../../lib/clock'
import { latinDigits } from '../../../lib/format'
import { useText } from '../../../lib/prefs'
import { useAction } from '../../../lib/useAction'
import { authApi, type TwoFactorSetup } from '../api'
import { EntryFrame } from './EntryFrame'

type Step = { name: 'password' } | { name: 'code' } | { name: 'setup' } | { name: 'recovery'; codes: string[] }

export function SignIn({ ended, onSignedIn }: { ended: boolean; onSignedIn: () => void }) {
  const [step, setStep] = useState<Step>({ name: 'password' })
  const [email, setEmail] = useState('')
  const restart = () => setStep({ name: 'password' })
  switch (step.name) {
    case 'password':
      return (
        <PasswordStep
          ended={ended}
          email={email}
          onEmail={setEmail}
          onDone={(next) => setStep(next === 'twoFactor' ? { name: 'code' } : { name: 'setup' })}
        />
      )
    case 'code':
      return <CodeStep email={email} onDone={onSignedIn} onRestart={restart} />
    case 'setup':
      return (
        <SetupStep
          email={email}
          onRestart={restart}
          onDone={(codes) => (codes ? setStep({ name: 'recovery', codes }) : onSignedIn())}
        />
      )
    case 'recovery':
      return <RecoveryStep codes={step.codes} onDone={onSignedIn} />
  }
}

const submitting = (run: () => void) => (event: FormEvent) => {
  event.preventDefault()
  run()
}

function PasswordStep({
  ended,
  email,
  onEmail,
  onDone,
}: {
  ended: boolean
  email: string
  onEmail: (email: string) => void
  onDone: (step: 'twoFactor' | 'twoFactorSetup') => void
}) {
  const { t, fill, countdown } = useText()
  const [password, setPassword] = useState('')
  const [checked, setChecked] = useState(false)
  const [waitUntil, setWaitUntil] = useState(0)
  const now = useNow(1000)
  const waiting = waitUntil - now
  const login = useAction(
    () => authApi.login(email.trim(), password),
    (error) => {
      if (isApiError(error, 'rate_limited')) setWaitUntil(serverNow() + (error.retryAfter ?? 30) * 1000)
    },
  )

  async function submit() {
    setChecked(true)
    if (!email.trim() || !password || waiting > 0) return
    const result = await login.start()
    if (result) onDone(result.step)
    else setPassword('')
  }

  return (
    <EntryFrame title={t.auth.title} intro={t.auth.intro}>
      <form noValidate className="grid gap-4" onSubmit={submitting(submit)}>
        {ended && <Note icon="clock">{t.auth.signedOut}</Note>}
        <TextField
          label={t.auth.email}
          type="email"
          name="email"
          autoComplete="username"
          autoFocus
          dir="ltr"
          value={email}
          onChange={(e) => onEmail(e.target.value)}
          error={checked && !email.trim() ? t.form.required : null}
        />
        <TextField
          label={t.auth.password}
          type="password"
          name="password"
          autoComplete="current-password"
          dir="ltr"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={checked && !password && !login.busy && !login.error ? t.form.required : null}
          hint={t.auth.lockHint}
        />
        {login.error !== null && !login.busy && <ActionError error={login.error} />}
        {waiting > 0 && <p role="status" className="text-ink-2">{fill(t.auth.waitHint, { time: countdown(waiting) })}</p>}
        <Button type="submit" variant="primary" busy={login.busy} disabled={waiting > 0}>
          {t.auth.submit}
        </Button>
      </form>
    </EntryFrame>
  )
}

/** In development the current code can be fetched, so the panel is usable without a phone. */
function DevelopmentCode({ email, onCode }: { email: string; onCode: (code: string) => void }) {
  const { t } = useText()
  const fetchCode = useAction(() => authApi.developmentCode(email.trim()))
  if (!import.meta.env.DEV && !isMock) return null
  return (
    <>
      <Button
        variant="quiet"
        small
        icon="key"
        busy={fetchCode.busy}
        onClick={async () => {
          const code = await fetchCode.start()
          if (code) onCode(code)
        }}
      >
        {t.auth.code.development}
      </Button>
      {fetchCode.error !== null && <ActionError error={fetchCode.error} />}
    </>
  )
}

const codeProps = {
  dir: 'ltr',
  autoComplete: 'one-time-code',
  inputMode: 'numeric',
  maxLength: 9,
  inputClassName: 'text-center text-2xl tracking-[0.35em] tabular font-semibold',
} as const

function CodeStep({ email, onDone, onRestart }: { email: string; onDone: () => void; onRestart: () => void }) {
  const { t } = useText()
  const [code, setCode] = useState('')
  const [recovery, setRecovery] = useState(false)
  const verify = useAction((value: string) => authApi.verify(value))

  async function send(value: string) {
    if (!value.trim()) return
    const result = await verify.start(value)
    if (result) onDone()
    else setCode('')
  }

  function type(value: string) {
    const text = latinDigits(value)
    setCode(text)
    if (!recovery && /^\d{6}$/.test(text.replace(/\s/g, ''))) void send(text)
  }

  return (
    <EntryFrame title={t.auth.code.title} intro={recovery ? t.auth.code.recoveryIntro : t.auth.code.intro}>
      <form noValidate className="grid gap-4" onSubmit={submitting(() => void send(code))}>
        {recovery ? (
          <TextField
            key="recovery"
            label={t.auth.code.recoveryLabel}
            dir="ltr"
            autoFocus
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        ) : (
          <TextField
            key="app"
            label={t.auth.code.label}
            autoFocus
            {...codeProps}
            value={code}
            onChange={(e) => type(e.target.value)}
          />
        )}
        {verify.error !== null && !verify.busy && <ActionError error={verify.error} />}
        <Button type="submit" variant="primary" busy={verify.busy}>
          {t.auth.code.submit}
        </Button>
        <div className="grid justify-items-start gap-1">
          <Button
            variant="quiet"
            small
            onClick={() => {
              setRecovery(!recovery)
              setCode('')
              verify.reset()
            }}
          >
            {recovery ? t.auth.code.useApp : t.auth.code.useRecovery}
          </Button>
          <Button variant="quiet" small onClick={onRestart}>
            {t.auth.code.restart}
          </Button>
          <DevelopmentCode
            email={email}
            onCode={(value) => {
              setRecovery(false)
              setCode(value)
            }}
          />
        </div>
      </form>
    </EntryFrame>
  )
}

function SetupStep({
  email,
  onDone,
  onRestart,
}: {
  email: string
  onDone: (recoveryCodes: string[] | null) => void
  onRestart: () => void
}) {
  const { t } = useText()
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null)
  const [code, setCode] = useState('')
  const begin = useAction(() => authApi.setupTwoFactor())
  const verify = useAction((value: string) => authApi.verify(value))
  const started = useRef(false)

  async function prepare() {
    const result = await begin.start()
    if (result) setSetup(result)
  }

  useEffect(() => {
    // Every call makes a new secret, so it runs once even when effects run twice.
    if (started.current) return
    started.current = true
    void prepare()
  })

  async function send(value: string) {
    if (!value.trim()) return
    const result = await verify.start(value)
    if (result) onDone(result.recoveryCodes)
    else setCode('')
  }

  return (
    <EntryFrame title={t.auth.setup.title} intro={t.auth.setup.intro}>
      {begin.error !== null && (
        <>
          <ActionError error={begin.error} />
          <Button onClick={prepare} busy={begin.busy}>
            {t.actions.retry}
          </Button>
        </>
      )}
      {!setup && begin.busy && <Spinner className="mx-auto my-10 size-7" />}
      {setup && (
        <form noValidate className="grid gap-5" onSubmit={submitting(() => void send(code))}>
          <div className="grid justify-items-center gap-2">
            <p className="justify-self-start font-medium">{t.auth.setup.scan}</p>
            {/* As an image the drawing cannot run anything, whatever it contains. */}
            <img
              src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(setup.qrSvg)}`}
              alt={t.auth.setup.qrAlt}
              width={176}
              height={176}
              className="rounded-lg bg-white"
            />
          </div>
          <div>
            <p className="font-medium">{t.auth.setup.manual}</p>
            <p dir="ltr" className="mt-1.5 rounded-lg bg-raised px-3 py-2.5 text-center font-semibold tracking-wide break-words select-all">
              {setup.sharedKey.replace(/(.{4})(?=.)/g, '$1 ')}
            </p>
          </div>
          <TextField label={t.auth.setup.confirm} {...codeProps} value={code} onChange={(e) => setCode(latinDigits(e.target.value))} />
          {verify.error !== null && !verify.busy && <ActionError error={verify.error} />}
          <Button type="submit" variant="primary" busy={verify.busy}>
            {t.auth.setup.submit}
          </Button>
          <div className="grid justify-items-start gap-1">
            <Button variant="quiet" small onClick={onRestart}>
              {t.auth.code.restart}
            </Button>
            <DevelopmentCode email={email} onCode={setCode} />
          </div>
        </form>
      )}
    </EntryFrame>
  )
}

function RecoveryStep({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const { t } = useText()
  const [saved, setSaved] = useState(false)
  const [copied, setCopied] = useState(false)
  return (
    <EntryFrame title={t.auth.recovery.title} intro={t.auth.recovery.intro}>
      <ul dir="ltr" className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-raised p-4 text-center font-semibold tabular select-all">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <Button
        icon={copied ? 'check' : 'copy'}
        onClick={() => void navigator.clipboard.writeText(codes.join('\n')).then(() => setCopied(true))}
      >
        {copied ? t.actions.copied : t.auth.recovery.copy}
      </Button>
      <Checkbox checked={saved} onChange={(e) => setSaved(e.target.checked)}>
        {t.auth.recovery.acknowledge}
      </Checkbox>
      <Button variant="primary" disabled={!saved} onClick={onDone}>
        {t.auth.recovery.done}
      </Button>
    </EntryFrame>
  )
}
