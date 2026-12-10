// Route handler that reloads the seeded demo scenario for demo sessions; memory store only.
import 'server-only'
import { NextResponse } from 'next/server'
import { secureRoute } from '@/lib/auth/session'
import { loadDemoScenario } from '@/lib/services/demoService'

export const POST = secureRoute(
  async (_req, actor) => NextResponse.json(await loadDemoScenario(actor)),
  {
    rateLimitBucket: 'auth',
  }
)
