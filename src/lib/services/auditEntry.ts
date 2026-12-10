// Single builder for append-only audit entries so every actor-attributed event has the same shape.
import 'server-only'
import { randomUUID } from 'node:crypto'
import type { AuditLogEntry, VerifiedActor } from '../types'

const AUDIT_ID_HEX_CHARS = 8

export function buildAuditEntry(params: {
  actor: VerifiedActor
  eventType: AuditLogEntry['eventType']
  targetId: string
  summary: string
  timestamp?: string
}): AuditLogEntry {
  return {
    id: `AUD-${randomUUID().slice(0, AUDIT_ID_HEX_CHARS)}`,
    eventType: params.eventType,
    actorUid: params.actor.uid,
    actorName: params.actor.name,
    actorRole: params.actor.role,
    targetId: params.targetId,
    summary: params.summary,
    timestamp: params.timestamp ?? new Date().toISOString(),
  }
}
