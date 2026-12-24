import { Button } from '../../../components/ui/Button'
import { Form } from '../../../components/ui/Form'
import { useText } from '../../../lib/prefs'
import { useSession } from '../session'
import { usePasswordChange } from '../usePasswordChange'
import { EntryFrame } from './EntryFrame'
import { PasswordFields } from './PasswordFields'

/** Somebody else has seen a temporary password, so its owner replaces it before anything opens. */
export function ReplacePassword({ onDone }: { onDone: () => void }) {
  const { t } = useText()
  const { signOut } = useSession()
  const form = usePasswordChange(onDone)
  return (
    <EntryFrame title={t.auth.replace.title} intro={t.auth.replace.intro}>
      <Form className="grid gap-4" onSubmit={form.submit}>
        <PasswordFields form={form} currentLabel={t.auth.replace.current} />
        <Button type="submit" variant="primary" busy={form.busy}>
          {t.auth.replace.submit}
        </Button>
        <Button variant="quiet" small className="justify-self-start" onClick={() => void signOut()}>
          {t.prefs.signOut}
        </Button>
      </Form>
    </EntryFrame>
  )
}
