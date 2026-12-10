// Procurement plan table (with transfer-first recommendations) and append-only audit log.
'use client'

import { SECURITY_LIMITS } from '@/lib/constants'
import type { AuditLogEntry, Facility, Medicine, ProcurementPlanItem } from '@/lib/types'
import { buildNameLookup, nameOf } from './nameLookup'
import { DataTable, PanelCard } from './PanelPrimitives'

interface ProcurementAuditPanelProps {
  procurementTitle: string
  auditTitle: string
  facilities: Facility[]
  medicines: Medicine[]
  procurementPlan: ProcurementPlanItem[]
  auditLogs: AuditLogEntry[]
}

const PROC_COLS = ['Facility', 'Medicine', 'Order Qty', 'Order Date', 'Strategy', 'Reason']
const AUDIT_COLS = ['Event', 'Verified Actor', 'Role', 'Summary', 'Timestamp']
const CELL = 'px-3 py-2.5 text-xs'
const TIMESTAMP_CHARS = 19

function StrategyPill({ preferTransferFirst }: { preferTransferFirst: boolean }) {
  const tone = preferTransferFirst ? 'bg-[#c8fa1e] text-gray-950' : 'bg-gray-900 text-white'
  return (
    <span className={`rounded-full px-3 py-1 ${tone}`}>
      {preferTransferFirst ? 'Transfer first' : 'Supplier order'}
    </span>
  )
}

interface ProcurementRowProps {
  item: ProcurementPlanItem
  facilityName: string
  medicineName: string
}

function ProcurementRow(params: ProcurementRowProps) {
  const { item } = params
  return (
    <tr className="border-t border-gray-100">
      <th scope="row" className={`${CELL} text-left font-bold text-gray-950`}>
        {params.facilityName}
      </th>
      <td className={`${CELL} font-semibold text-gray-900`}>{params.medicineName}</td>
      <td className={`${CELL} font-bold text-gray-950`}>{item.recommendedOrderQty}</td>
      <td className={`${CELL} text-gray-800`}>{item.recommendedOrderDate}</td>
      <td className={`${CELL} font-bold`}>
        <StrategyPill preferTransferFirst={item.preferTransferFirst} />
      </td>
      <td className={`${CELL} text-gray-700`}>{item.reason}</td>
    </tr>
  )
}

function AuditRow({ log }: { log: AuditLogEntry }) {
  return (
    <tr className="border-t border-gray-100">
      <th scope="row" className={`${CELL} text-left font-bold text-violet-900`}>
        {log.eventType}
      </th>
      <td className={`${CELL} font-semibold text-gray-900`}>{log.actorName}</td>
      <td className={`${CELL} text-gray-800`}>{log.actorRole}</td>
      <td className={`${CELL} text-gray-700`}>{log.summary}</td>
      <td className={`${CELL} text-gray-600`}>
        {log.timestamp.slice(0, TIMESTAMP_CHARS).replace('T', ' ')}
      </td>
    </tr>
  )
}

function ProcurementSection(props: ProcurementAuditPanelProps) {
  const names = buildNameLookup(props.facilities, props.medicines)
  return (
    <PanelCard id="procurement" title={props.procurementTitle} spacingClass="mb-6">
      <DataTable
        label="Procurement plan table"
        caption="Recommended supplier reorders and transfer-first alternatives"
        columns={PROC_COLS}
        minWidthClass="min-w-[600px]"
      >
        {props.procurementPlan.map((item) => (
          <ProcurementRow
            key={`${item.facilityId}:${item.medicineId}`}
            item={item}
            facilityName={nameOf(names.facilities, item.facilityId)}
            medicineName={nameOf(names.medicines, item.medicineId)}
          />
        ))}
      </DataTable>
    </PanelCard>
  )
}

function AuditSection({ title, logs }: { title: string; logs: AuditLogEntry[] }) {
  return (
    <PanelCard id="audit" title={title} spacingClass="mb-8">
      <DataTable
        label="Audit log table"
        caption="Append-only audit log of verified actor actions"
        columns={AUDIT_COLS}
        minWidthClass="min-w-[600px]"
      >
        {logs.slice(0, SECURITY_LIMITS.AUDIT_LOG_TABLE_ROWS).map((log) => (
          <AuditRow key={log.id} log={log} />
        ))}
      </DataTable>
    </PanelCard>
  )
}

export function ProcurementAuditPanel(props: ProcurementAuditPanelProps) {
  return (
    <>
      <ProcurementSection {...props} />
      <AuditSection title={props.auditTitle} logs={props.auditLogs} />
    </>
  )
}
