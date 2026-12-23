import { useState } from 'react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Button, IconButton } from '../../components/ui/Button'
import { DataTable } from '../../components/ui/DataTable'
import { Menu, type MenuItem } from '../../components/ui/Menu'
import { OwnText } from '../../components/ui/OwnText'
import { Badge, LoadError, Page, SkeletonRows } from '../../components/ui/States'
import { toast } from '../../components/ui/toast'
import { useText, useTitle } from '../../lib/prefs'
import { DEFAULT_ZONE } from '../../lib/time'
import { useAction } from '../../lib/useAction'
import { useQuery } from '../../lib/useQuery'
import { useSession } from '../auth/session'
import { staffApi, type PanelStaff, type StaffChanges } from './api'
import { CreateStaff } from './components/CreateStaff'

type Change = 'makeAdmin' | 'makeStaff' | 'deactivate' | 'activate' | 'reset'

const changes: Record<Change, StaffChanges> = {
  makeAdmin: { role: 'admin' },
  makeStaff: { role: 'staff' },
  deactivate: { active: false },
  activate: { active: true },
  reset: { resetTwoFactor: true },
}

export default function StaffPage() {
  const { t, fill, instant } = useText()
  useTitle(t.staff.title)
  const { user } = useSession()
  const query = useQuery('staff', (signal) => staffApi.list(signal))
  const [creating, setCreating] = useState(false)
  const [menu, setMenu] = useState<{ person: PanelStaff; anchor: DOMRect } | null>(null)
  const [asking, setAsking] = useState<{ person: PanelStaff; change: Change } | null>(null)
  const update = useAction(({ person, change }: { person: PanelStaff; change: Change }) => staffApi.update(person.id, changes[change]))

  const itemsFor = (person: PanelStaff): MenuItem[] => {
    const item = (change: Change, icon: MenuItem['icon'], label: string, danger?: boolean): MenuItem => ({
      label,
      icon,
      danger,
      onSelect: () => {
        update.reset()
        setAsking({ person, change })
      },
    })
    const a = t.staff.actions
    if (!person.active) return [item('activate', 'play', a.activate)]
    return [
      person.role === 'staff' ? item('makeAdmin', 'shield', a.makeAdmin) : item('makeStaff', 'user', a.makeStaff),
      ...(person.twoFactorEnabled ? [item('reset', 'key', a.reset)] : []),
      item('deactivate', 'pause', a.deactivate, true),
    ]
  }

  const role = (p: PanelStaff) => <Badge tone={p.role === 'admin' ? 'accent' : 'plain'}>{t.roles[p.role]}</Badge>
  const state = (p: PanelStaff) => (
    <span className="flex flex-wrap gap-1.5 max-md:contents">
      <Badge tone={p.active ? 'good' : 'bad'}>{p.active ? t.staff.active : t.staff.inactive}</Badge>
      <Badge tone={p.twoFactorEnabled ? 'plain' : 'warn'} icon={p.twoFactorEnabled ? 'shield' : 'warning'}>
        {p.twoFactorEnabled ? t.staff.twoFactorOn : t.staff.twoFactorOff}
      </Badge>
    </span>
  )
  const lastLogin = (p: PanelStaff) => (p.lastLoginAt ? instant(p.lastLoginAt, DEFAULT_ZONE, 'dateTime') : t.staff.never)
  // Nobody can take away their own access by accident; another admin has to do it.
  const more = (p: PanelStaff) =>
    p.id !== user.id && (
      <IconButton
        icon="more"
        label={fill(t.staff.menu, { name: p.name })}
        aria-haspopup="menu"
        onClick={(e) => setMenu({ person: p, anchor: e.currentTarget.getBoundingClientRect() })}
      />
    )
  const person = (p: PanelStaff) => (
    <span className="min-w-0">
      <span className="flex items-center gap-2">
        <OwnText className="font-semibold">{p.name}</OwnText>
        {p.id === user.id && <Badge tone="info">{t.staff.you}</Badge>}
      </span>
      <span className="block truncate text-sm text-ink-2">
        <span className="code">{p.email}</span>
      </span>
    </span>
  )

  const confirm = asking && t.staff.confirm[asking.change]
  return (
    <Page
      title={t.staff.title}
      actions={
        <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>
          {t.staff.add}
        </Button>
      }
    >
      <dl className="mb-4 grid gap-1 text-sm text-ink-2">
        {(['admin', 'staff'] as const).map((r) => (
          <div key={r} className="flex flex-wrap gap-x-2">
            <dt className="font-semibold text-ink">{t.roles[r]}</dt>
            <dd>{t.staff.roleHints[r]}</dd>
          </div>
        ))}
      </dl>
      {!query.data && query.error !== null && <LoadError error={query.error} onRetry={query.reload} />}
      {!query.data && query.error === null && <SkeletonRows rows={4} />}
      {query.data && (
        <DataTable
          label={t.staff.title}
          rows={query.data}
          columns={[
            { key: 'person', head: t.staff.create.name, cell: person },
            { key: 'role', head: t.staff.role, cell: role },
            { key: 'state', head: t.bookings.status, cell: state },
            { key: 'login', head: t.staff.lastLoginHead, className: 'text-sm text-ink-2', cell: lastLogin },
            { key: 'more', head: '', className: 'w-14', cell: more },
          ]}
          phone={(p) => (
            <div className="flex items-start gap-2">
              <div className="grid min-w-0 flex-1 grid-cols-1 gap-2">
                {person(p)}
                <span className="flex flex-wrap gap-1.5">
                  {role(p)}
                  {state(p)}
                </span>
                <p className="text-sm text-ink-2">
                  {p.lastLoginAt ? fill(t.staff.lastLogin, { time: lastLogin(p) }) : t.staff.never}
                </p>
              </div>
              {more(p)}
            </div>
          )}
        />
      )}
      {menu && (
        <Menu
          anchor={menu.anchor}
          label={fill(t.staff.menu, { name: menu.person.name })}
          items={itemsFor(menu.person)}
          onClose={() => setMenu(null)}
        />
      )}
      {asking && confirm && (
        <ConfirmDialog
          title={fill(confirm.title, { name: asking.person.name })}
          text={confirm.text}
          submit={t.staff.actions[asking.change]}
          danger={asking.change === 'deactivate'}
          busy={update.busy}
          error={update.error}
          onClose={() => setAsking(null)}
          onSubmit={async () => {
            const saved = await update.start(asking)
            if (!saved) return
            query.setData((query.data ?? []).map((p) => (p.id === saved.id ? saved : p)))
            toast(fill(t.staff.saved, { name: saved.name }))
            setAsking(null)
          }}
        />
      )}
      {creating && (
        <CreateStaff
          onClose={() => setCreating(false)}
          onCreated={query.reload}
        />
      )}
    </Page>
  )
}
