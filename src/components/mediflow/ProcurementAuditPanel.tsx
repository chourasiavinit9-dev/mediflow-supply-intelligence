// Procurement plan table (with transfer-first recommendations) and append-only audit log.
'use client'

import type { AuditLogEntry, Facility, Medicine, ProcurementPlanItem } from '@/lib/types'
import { ScrollableTable, TableHeaderRow } from './FormFields'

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

function ProcurementRow({
  item,
  facilityName,
  medicineName,
}: {
  item: ProcurementPlanItem
  facilityName: string
  medicineName: string
}) {
  const pill = item.preferTransferFirst
    ? { cls: 'bg-[#c8fa1e] text-gray-950', text: 'Transfer first' }
    : { cls: 'bg-gray-900 text-white', text: 'Supplier order' }
  return (
    <tr className="border-t border-gray-100">
      <th scope="row" className="px-3 py-2.5 text-left text-xs font-bold text-gray-950">
        {facilityName}
      </th>
      <td className="px-3 py-2.5 text-xs font-semibold text-gray-900">{medicineName}</td>
      <td className="px-3 py-2.5 text-xs font-bold text-gray-950">{item.recommendedOrderQty}</td>
      <td className="px-3 py-2.5 text-xs text-gray-800">{item.recommendedOrderDate}</td>
      <td className="px-3 py-2.5 text-xs font-bold">
        <span className={`rounded-full px-3 py-1 ${pill.cls}`}>{pill.text}</span>
      </td>
      <td className="px-3 py-2.5 text-xs text-gray-700">{item.reason}</td>
    </tr>
  )
}

function ProcurementTable(params: {
  items: ProcurementPlanItem[]
  facMap: Map<string, string>
  medMap: Map<string, string>
}) {
  return (
    <ScrollableTable label="Procurement plan table">
      <table className="w-full min-w-[600px] border-collapse">
        <caption className="sr-only">
          Recommended supplier reorders and transfer-first alternatives
        </caption>
        <TableHeaderRow columns={PROC_COLS} />
        <tbody>
          {params.items.map((item) => (
            <ProcurementRow
              key={`${item.facilityId}:${item.medicineId}`}
              item={item}
              facilityName={params.facMap.get(item.facilityId) ?? item.facilityId}
              medicineName={params.medMap.get(item.medicineId) ?? item.medicineId}
            />
          ))}
        </tbody>
      </table>
    </ScrollableTable>
  )
}

function AuditRow({ log }: { log: AuditLogEntry }) {
  return (
    <tr className="border-t border-gray-100">
      <th scope="row" className="px-3 py-2.5 text-left text-xs font-bold text-violet-900">
        {log.eventType}
      </th>
      <td className="px-3 py-2.5 text-xs font-semibold text-gray-900">{log.actorName}</td>
      <td className="px-3 py-2.5 text-xs text-gray-800">{log.actorRole}</td>
      <td className="px-3 py-2.5 text-xs text-gray-700">{log.summary}</td>
      <td className="px-3 py-2.5 text-xs text-gray-600">
        {log.timestamp.slice(0, 19).replace('T', ' ')}
      </td>
    </tr>
  )
}

function AuditLogTable({ logs }: { logs: AuditLogEntry[] }) {
  return (
    <ScrollableTable label="Audit log table">
      <table className="w-full min-w-[600px] border-collapse">
        <caption className="sr-only">Append-only audit log of verified actor actions</caption>
        <TableHeaderRow columns={AUDIT_COLS} />
        <tbody>
          {logs.slice(0, 12).map((log) => (
            <AuditRow key={log.id} log={log} />
          ))}
        </tbody>
      </table>
    </ScrollableTable>
  )
}

export function ProcurementAuditPanel(props: ProcurementAuditPanelProps) {
  const facMap = new Map(props.facilities.map((f) => [f.id, f.name]))
  const medMap = new Map(props.medicines.map((m) => [m.id, m.name]))
  return (
    <>
      <section
        id="procurement"
        aria-label={props.procurementTitle}
        className="mb-6 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5"
      >
        <h2 className="text-2xl font-extrabold text-gray-950">{props.procurementTitle}</h2>
        <ProcurementTable items={props.procurementPlan} facMap={facMap} medMap={medMap} />
      </section>
      <section
        id="audit"
        aria-label={props.auditTitle}
        className="mb-8 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5"
      >
        <h2 className="text-2xl font-extrabold text-gray-950">{props.auditTitle}</h2>
        <AuditLogTable logs={props.auditLogs} />
      </section>
    </>
  )
}
