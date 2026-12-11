// Route handler creating a validated transfer proposal requested by Pharmacist or Supply Manager.
import 'server-only'
import { type NextRequest, NextResponse } from 'next/server'
import { secureRoute } from '@/lib/auth/session'
import { readJsonBody, validationErrorResponse } from '@/lib/auth/validation'
import { ProposalCreateRequestSchema } from '@/lib/schemas'
import { createTransferProposal } from '@/lib/services/supplyService'

export const POST = secureRoute(async (req: NextRequest, actor) => {
  const payload = await readJsonBody(req)
  const parsed = ProposalCreateRequestSchema.safeParse(payload)
  if (!parsed.success) return validationErrorResponse(parsed.error)
  const { proposal, snapshot } = await createTransferProposal(actor, parsed.data)
  return NextResponse.json({ proposal, snapshot }, { status: 201 })
})
