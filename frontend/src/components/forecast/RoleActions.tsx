/** RoleActions — rule-based action cards for one AQI category, with a tab per audience. */
import { useState } from 'react'
import type { AqiCategory } from '../../utils/aqiColors'
import { ACTION_ROLES, getActions, type ActionRole } from '../../utils/recommendations'
import ActionCard from '../cards/ActionCard'
import AqiBadge from '../common/AqiBadge'
import SegmentedControl from './SegmentedControl'

interface RoleActionsProps {
  category: AqiCategory
  defaultRole: ActionRole
}

export default function RoleActions({ category, defaultRole }: RoleActionsProps) {
  const [role, setRole] = useState<ActionRole>(defaultRole)
  const actions = getActions(category, role)

  return (
    <section aria-labelledby="actions-heading">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">What to do</p>
          <h2 id="actions-heading" className="mt-2 flex flex-wrap items-center gap-3 font-display text-[1.9rem] leading-tight font-medium text-ink">
            Prepare for <AqiBadge category={category} showValue={false} />
          </h2>
          <p className="mt-1 text-sm text-ink-muted">Based on the worst category expected in the next 72 hours.</p>
        </div>
        <SegmentedControl
          label="Recommendations for"
          options={ACTION_ROLES.map((r) => ({ value: r.id, label: r.label }))}
          value={role}
          onChange={setRole}
        />
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-3">
        {actions.map((a, i) => (
          <ActionCard key={`${role}-${a.title}`} index={i + 1} title={a.title} detail={a.detail} />
        ))}
      </div>
    </section>
  )
}
