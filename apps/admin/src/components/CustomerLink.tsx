import { Link } from 'react-router'
import { useSession } from '../features/auth/session'
import { useText } from '../lib/prefs'

/**
 * From a booking or an order to the file of its customer. Most customers are guests whose name
 * and phone are only on what they booked, so this is how an admin finds the person behind it.
 */
export function CustomerLink({ id }: { id: string | null | undefined }) {
  const { t } = useText()
  const { user } = useSession()
  if (!id || user.role !== 'admin') return null
  return (
    <Link to={`/customers/${id}`} className="inline-flex min-h-11 items-center font-medium text-accent-text underline underline-offset-4">
      {t.customer.file}
    </Link>
  )
}
