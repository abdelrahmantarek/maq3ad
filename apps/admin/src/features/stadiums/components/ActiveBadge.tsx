import { Badge } from '../../../components/ui/States'
import { useStadiumText } from '../useStadiumText'

export function ActiveBadge({ active }: { active: boolean }) {
  const { s } = useStadiumText()
  return (
    <Badge tone={active ? 'good' : 'warn'} icon={active ? 'check' : 'pause'}>
      {active ? s.active : s.inactive}
    </Badge>
  )
}
