// Route handler allowing only an Authorised Approver to approve or reject a transfer proposal.
import 'server-only'
import { type NextRequest, NextResponse } from 'next/server'
import { secureRoute } from '@/lib/auth/session'
import { readJsonBody, validationErrorResponse } from '@/lib/auth/validation'
import { ProposalDecisionRequestSchema, ProposalIdSchema } from '@/lib/schemas'
import { decideTransferProposal } from '@/lib/services/supplyService'

export function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  return secureRoute(async (innerReq, actor) => {
    const parsedId = ProposalIdSchema.safeParse((await context.params).id)
    if (!parsedId.success) return validationErrorResponse(parsedId.error)
    const payload = await readJsonBody(innerReq)
    const parsed = ProposalDecisionRequestSchema.safeParse(payload)
    if (!parsed.success) return validationErrorResponse(parsed.error)
    const { proposal, snapshot } = await decideTransferProposal(actor, parsedId.data, parsed.data)
    return NextResponse.json({ proposal, snapshot }, { status: 200 })
  })(req)
}
