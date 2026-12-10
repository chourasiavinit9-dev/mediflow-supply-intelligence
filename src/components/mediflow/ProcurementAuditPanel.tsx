// Procurement plan table (with transfer-first recommendations) and append-only audit log.
'use client'

import type { ReactNode } from 'react'
import { SECURITY_LIMITS } from '@/lib/constants'
import type {
  AuditLogEntry,
  Facility,
  Medicine,
  ProcurementPlanItem,
  ProposalStatus,
} from '@/lib/types'
import { ProposalStatusBadge } from './badges'
import { buildNameLookup, nameOf } from './nameLookup'
import { DataTable, PanelCard } from './PanelPrimitives'

interface ProcurementAuditPanelProps {
  procurementTitle: string
  procurementIntro?: ReactNode
  auditTitle: string
  facilities: Facility[]
  medicines: Medicine[]
  procurementPlan: ProcurementPlanItem[]
  auditLogs: AuditLogEntry[]
}

const PROC_COLS = [
  'Facility',
  'Medicine',
  'Formula inputs',
  'Order Qty',
  'Order Date',
  'Strategy',
  'Reason',
]
const AUDIT_COLS = ['Event', 'Proposal state', 'Verified Actor', 'Role', 'Summary', 'Timestamp']

/** Proposal state each audited event leaves behind; other events change no proposal. */
const STATE_AFTER_EVENT: Partial<Record<AuditLogEntry['eventType'], ProposalStatus>> = {
  PROPOSAL_CREATED: 'PROPOSED',
  PROPOSAL_APPROVED: 'APPROVED',
  PROPOSAL_REJECTED: 'REJECTED',
}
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

function FormulaInputs({ item }: { item: ProcurementPlanItem }) {
  const trend = item.demandTrend.toLowerCase()
  return (
    <dl className="grid min-w-[220px] grid-cols-2 gap-x-3 gap-y-0.5">
      <dt>Consumption trend</dt>
      <dd className="font-bold">
        {item.effectiveDailyDemand}/day, {trend}
      </dd>
      <dt>Available stock</dt>
      <dd className="font-bold">{item.currentStock}</dd>
      <dt>Expected demand over {item.supplierLeadTimeDays}d lead time</dt>
      <dd className="font-bold">{item.expectedDemandDuringLeadUnits}</dd>
      <dt>Safety stock</dt>
      <dd className="font-bold">{item.safetyStockUnits}</dd>
      <dt>Reorder point</dt>
      <dd className="font-bold">{item.reorderPointUnits}</dd>
      <dt>Supplier cost</dt>
      <dd className="font-bold">${item.purchaseCostUsd}</dd>
      {item.transferCostUsd === null ? null : <TransferCostRows item={item} />}
    </dl>
  )
}

function TransferCostRows({ item }: { item: ProcurementPlanItem }) {
  return (
    <>
      <dt>Transfer cost</dt>
      <dd className="font-bold">${item.transferCostUsd}</dd>
      <dt>Transfer arrives in</dt>
      <dd className="font-bold">{item.transferTransitHours}h</dd>
    </>
  )
}

function ProcurementRow(params: ProcurementRowProps) {
  const { item } = params
  return (
    <tr className="border-t border-gray-100">
      <th scope="row" className={`${CELL} text-left font-bold text-gray-950`}>
        {params.facilityName}
      </th>
      <td className={`${CELL} font-semibold text-gray-900`}>{params.medicineName}</td>
      <td className={`${CELL} text-gray-800`}>
        <FormulaInputs item={item} />
      </td>
      <td className={`${CELL} font-bold text-gray-950`}>{item.recommendedOrderQty}</td>
      <td className={`${CELL} text-gray-800`}>{item.recommendedOrderDate}</td>
      <td className={`${CELL} font-bold`}>
        <StrategyPill preferTransferFirst={item.preferTransferFirst} />
      </td>
      <td className={`${CELL} text-gray-700`}>{item.reason}</td>
    </tr>
  )
}

function AuditState({ status }: { status: ProposalStatus | undefined }) {
  if (!status) return <span className="text-gray-700">No proposal change</span>
  return <ProposalStatusBadge status={status} />
}

function AuditRow({ log }: { log: AuditLogEntry }) {
  return (
    <tr className="border-t border-gray-100">
      <th scope="row" className={`${CELL} text-left font-bold text-violet-900`}>
        {log.eventType}
      </th>
      <td className={CELL}>
        <AuditState status={STATE_AFTER_EVENT[log.eventType]} />
      </td>
      <td className={`${CELL} font-semibold text-gray-900`}>{log.actorName}</td>
      <td className={`${CELL} text-gray-800`}>{log.actorRole}</td>
      <td className={`${CELL} text-gray-700`}>{log.summary}</td>
      <td className={`${CELL} text-gray-600`}>
        {log.timestamp.slice(0, TIMESTAMP_CHARS).replace('T', ' ')}
      </td>
    </tr>
  )
}

function ProcurementTable(props: ProcurementAuditPanelProps) {
  const names = buildNameLookup(props.facilities, props.medicines)
  return (
    <DataTable
      label="Procurement plan table"
      caption="Recommended supplier reorders and transfer-first alternatives"
      columns={PROC_COLS}
      minWidthClass="min-w-[900px]"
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
  )
}

function ProcurementSection(props: ProcurementAuditPanelProps) {
  return (
    <PanelCard
      id="procurement"
      title={props.procurementTitle}
      intro={props.procurementIntro}
      spacingClass="mb-6"
    >
      <ProcurementTable {...props} />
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
        minWidthClass="min-w-[760px]"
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
