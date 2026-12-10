// List of transfer candidates rejected by a constraint, so the user sees why a donor was not used.
import type { BlockedTransfer, Facility, Medicine } from '@/lib/types'
import { ConstraintChecklist } from './ConstraintChecklist'
import { buildNameLookup, nameOf, type NameLookup } from './nameLookup'

interface BlockedTransfersProps {
  blocked: BlockedTransfer[]
  facilities: Facility[]
  medicines: Medicine[]
}

function BlockedItem({ item, names }: { item: BlockedTransfer; names: NameLookup }) {
  const donor = nameOf(names.facilities, item.donorFacilityId)
  const recipient = nameOf(names.facilities, item.recipientFacilityId)
  const route = `${donor} → ${recipient}`
  return (
    <li className="rounded-2xl bg-white p-4 ring-1 ring-black/10">
      <p className="text-sm font-bold text-gray-950">
        {route} · {nameOf(names.medicines, item.medicineId)} · {item.quantity} units
      </p>
      <p className="mt-1 text-xs font-bold text-rose-900">Blocked: {item.blockedReason}</p>
      <ConstraintChecklist checks={item.constraints} label={`Checks for ${route}`} />
    </li>
  )
}

export function BlockedTransfers(props: BlockedTransfersProps) {
  const names = buildNameLookup(props.facilities, props.medicines)
  if (props.blocked.length === 0) return null
  return (
    <div lang="en" className="mt-6">
      <h3 className="text-base font-extrabold text-gray-950">Rejected candidates (blocked)</h3>
      <p className="mt-1 text-xs font-semibold text-gray-700">
        These transfers were considered and rejected because a constraint failed.
      </p>
      <ul className="mt-3 grid gap-3">
        {props.blocked.map((item) => (
          <BlockedItem
            key={`${item.donorFacilityId}:${item.recipientFacilityId}:${item.medicineId}`}
            item={item}
            names={names}
          />
        ))}
      </ul>
    </div>
  )
}
