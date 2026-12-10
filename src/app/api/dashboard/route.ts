// Route handler returning deterministic supply forecasts, expiry, proposals, and logs for verified actor.
import 'server-only'
import { NextResponse } from 'next/server'
import { secureRoute } from '@/lib/auth/session'
import { getDashboardSnapshot } from '@/lib/services/supplyService'

export const GET = secureRoute(async (_req, actor) => {
  const snapshot = await getDashboardSnapshot(actor)
  return NextResponse.json({ snapshot }, { status: 200 })
})
