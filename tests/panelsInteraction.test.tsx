// Interaction tests for the proposals panel (decisions, request form, checklist) and the explain console.
import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { DemoScenarioPanel } from '@/components/mediflow/DemoScenarioPanel'
import { ExplainConsole } from '@/components/mediflow/ExplainConsole'
import ProposalsPanel from '@/components/mediflow/ProposalsPanel'
import { UI_COPY } from '@/components/mediflow/copy'
import { SECURITY_LIMITS } from '@/lib/constants'
import { buildSeededDataset } from '@/lib/data/seedDataset'

const dataset = buildSeededDataset()

describe('ProposalsPanel interactions', () => {
  const baseProps = {
    title: 'Proposals',
    facilities: dataset.facilities,
    medicines: dataset.medicines,
    proposals: dataset.proposals.slice(0, 1),
    blocked: [],
    assessments: [],
    isMutating: false,
  }

  it('keeps Reject disabled until a reason is typed, then sends it with the decision', () => {
    const onDecide = vi.fn()
    render(
      <ProposalsPanel {...baseProps} actorRole="APPROVER" onDecide={onDecide} onCreate={vi.fn()} />
    )
    const proposalId = baseProps.proposals[0]!.id
    const reject = screen.getAllByRole('button', { name: 'Reject' })[0]!
    expect(reject).toBeDisabled()
    fireEvent.change(screen.getByLabelText(`Decision note for ${proposalId}`), {
      target: { value: 'Cold chain not verified' },
    })
    expect(reject).toBeEnabled()
    fireEvent.click(reject)
    expect(onDecide).toHaveBeenCalledWith(proposalId, 'REJECTED', 'Cold chain not verified')
  })

  it('approves without a note', () => {
    const onDecide = vi.fn()
    render(
      <ProposalsPanel {...baseProps} actorRole="APPROVER" onDecide={onDecide} onCreate={vi.fn()} />
    )
    fireEvent.click(screen.getAllByRole('button', { name: 'Approve' })[0]!)
    expect(onDecide).toHaveBeenCalledWith(baseProps.proposals[0]!.id, 'APPROVED', '')
  })

  it('disables decisions while a request is in flight and hides them for decided proposals', () => {
    const { rerender } = render(
      <ProposalsPanel
        {...baseProps}
        isMutating
        actorRole="APPROVER"
        onDecide={vi.fn()}
        onCreate={vi.fn()}
      />
    )
    expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled()
    const decided = [{ ...baseProps.proposals[0]!, status: 'APPROVED' as const }]
    rerender(
      <ProposalsPanel
        {...baseProps}
        proposals={decided}
        actorRole="APPROVER"
        onDecide={vi.fn()}
        onCreate={vi.fn()}
      />
    )
    expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
  })

  it('submits the default Facility B to Facility A request for Medicine X', () => {
    const onCreate = vi.fn()
    render(
      <ProposalsPanel
        {...baseProps}
        actorRole="PHARMACIST"
        onDecide={vi.fn()}
        onCreate={onCreate}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Request Transfer' }))
    expect(onCreate).toHaveBeenCalledWith({
      donorFacilityId: 'FAC-B',
      recipientFacilityId: 'FAC-A',
      medicineId: 'MED-X',
    })
  })

  it('shows every constraint check as pass or fail text with an icon', () => {
    render(
      <ProposalsPanel
        {...baseProps}
        actorRole="SUPPLY_MANAGER"
        onDecide={vi.fn()}
        onCreate={vi.fn()}
      />
    )
    const proposalId = baseProps.proposals[0]!.id
    const checklist = screen.getByRole('list', { name: `Constraint checks for ${proposalId}` })
    const checks = within(checklist).getAllByRole('listitem')
    expect(checks).toHaveLength(6)
    expect(checks[0]).toHaveTextContent('PASS · Donor batch stock:')
  })

  it('shows inline hints, blocks same-facility requests, and renders success or error notices', () => {
    const onCreate = vi.fn()
    const blocked = [
      {
        donorFacilityId: 'FAC-B',
        recipientFacilityId: 'FAC-A',
        medicineId: 'MED-X',
        quantity: 22,
        constraints: [],
        blockedReason: 'Route closed for maintenance',
      },
    ]
    const { rerender } = render(
      <ProposalsPanel
        {...baseProps}
        actorRole="PHARMACIST"
        actorFacilityId="FAC-A"
        blocked={blocked}
        proposalNotice={{ kind: 'ok', text: 'Requested PRP-NEW1' }}
        onDecide={vi.fn()}
        onCreate={onCreate}
      />
    )
    expect(screen.getByRole('status')).toHaveTextContent('Requested PRP-NEW1')
    expect(screen.getByText('Blocked by constraint: Route closed for maintenance')).toBeVisible()

    fireEvent.change(screen.getByLabelText('Donor'), { target: { value: 'FAC-A' } })
    expect(screen.getByText('Choose two different facilities.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Request Transfer' })).toBeDisabled()
    fireEvent.submit(screen.getByRole('button', { name: 'Request Transfer' }).closest('form')!)
    expect(onCreate).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Donor'), { target: { value: 'FAC-B' } })
    fireEvent.change(screen.getByLabelText('Recipient'), { target: { value: 'FAC-C' } })
    expect(screen.getByText('Hospital Pharmacist requests must involve FAC-A.')).toBeVisible()

    fireEvent.change(screen.getByLabelText('Recipient'), { target: { value: 'FAC-A' } })
    rerender(
      <ProposalsPanel
        {...baseProps}
        actorRole="SUPPLY_MANAGER"
        proposalNotice={{ kind: 'error', text: 'Transfer blocked: Donor keeps safety stock' }}
        onDecide={vi.fn()}
        onCreate={onCreate}
      />
    )
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Transfer blocked: Donor keeps safety stock'
    )
    expect(screen.getByText(/is already PROPOSED; submitting adds another request/)).toBeVisible()
  })

  it('shows immediate pending labels on busy mutations across demo, create, and decide controls', () => {
    const { rerender } = render(
      <ProposalsPanel
        {...baseProps}
        actorRole="SUPPLY_MANAGER"
        isMutating
        busyAction="create"
        onDecide={vi.fn()}
        onCreate={vi.fn()}
      />
    )
    expect(screen.getByRole('button', { name: 'Submitting...' })).toBeDisabled()

    rerender(
      <ProposalsPanel
        {...baseProps}
        actorRole="APPROVER"
        isMutating
        busyAction="decide"
        onDecide={vi.fn()}
        onCreate={vi.fn()}
      />
    )
    expect(screen.getByRole('status')).toHaveTextContent('Saving decision...')

    render(
      <DemoScenarioPanel
        snapshot={{
          ...dataset,
          actor: {
            uid: 'u',
            email: 'e@x.com',
            name: 'Mgr',
            role: 'SUPPLY_MANAGER',
            facilityId: null,
            authSource: 'demo',
          },
          forecasts: [],
          expiryAssessments: [],
          procurementPlan: [],
          blockedTransfers: [],
          stateHash: 'h',
        }}
        isMutating
        isLoadingDemo
        onLoad={vi.fn()}
      />
    )
    expect(screen.getByRole('button', { name: 'Loading scenario...' })).toBeDisabled()
  })
})

describe('ExplainConsole interactions', () => {
  const baseProps = {
    copy: UI_COPY.en,
    facilities: dataset.facilities,
    medicines: dataset.medicines,
    selectedFacility: 'FAC-A',
    selectedMedicine: 'MED-X',
    focusQuestion: 'Why now?',
    explanation: null,
  }

  it('announces loading in the live region and disables the action button', () => {
    render(
      <ExplainConsole
        {...baseProps}
        isLoadingAi
        onSelectFacility={vi.fn()}
        onSelectMedicine={vi.fn()}
        onChangeQuestion={vi.fn()}
        onExplain={vi.fn()}
      />
    )
    expect(screen.getByRole('status')).toHaveTextContent(UI_COPY.en.explaining)
    expect(screen.getByRole('button', { name: UI_COPY.en.explaining })).toBeDisabled()
  })

  it('requests an explanation for the selected pair and question', () => {
    const onExplain = vi.fn()
    render(
      <ExplainConsole
        {...baseProps}
        isLoadingAi={false}
        onSelectFacility={vi.fn()}
        onSelectMedicine={vi.fn()}
        onChangeQuestion={vi.fn()}
        onExplain={onExplain}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: UI_COPY.en.explainButton }))
    expect(onExplain).toHaveBeenCalledWith('MED-X', 'FAC-A', 'Why now?')
    expect(screen.getByLabelText(/Optional question/)).toHaveAttribute(
      'maxLength',
      String(SECURITY_LIMITS.MAX_PROMPT_INPUT_CHARS)
    )
  })

  it('applies a scenario preset to all three inputs and explains it', () => {
    const handlers = {
      onSelectFacility: vi.fn(),
      onSelectMedicine: vi.fn(),
      onChangeQuestion: vi.fn(),
      onExplain: vi.fn(),
    }
    render(<ExplainConsole {...baseProps} isLoadingAi={false} {...handlers} />)
    fireEvent.click(screen.getByRole('button', { name: /Fac B · Med Y/ }))
    expect(handlers.onSelectFacility).toHaveBeenCalledWith('FAC-B')
    expect(handlers.onSelectMedicine).toHaveBeenCalledWith('MED-Y')
    expect(handlers.onExplain).toHaveBeenCalledWith(
      'MED-Y',
      'FAC-B',
      expect.stringContaining('Facility A')
    )
  })

  it('marks cached Gemini answers and labels the model', () => {
    render(
      <ExplainConsole
        {...baseProps}
        isLoadingAi={false}
        explanation={{
          source: 'gemini',
          model: 'gemini-3.5-flash',
          cached: true,
          summary: 'Facility A is short.',
          whyShortage: 'Demand exceeds stock.',
          affectedFacilities: ['FAC-A'],
          recommendedActions: ['Transfer from B.'],
          expectedEffect: 'Cover rises to 22.5 days after the transfer.',
          generatedAt: '2026-12-10T00:00:00.000Z',
        }}
        onSelectFacility={vi.fn()}
        onSelectMedicine={vi.fn()}
        onChangeQuestion={vi.fn()}
        onExplain={vi.fn()}
      />
    )
    expect(screen.getByRole('status')).toHaveTextContent('Gemini (gemini-3.5-flash)')
    expect(screen.getByRole('status')).toHaveTextContent('Cache hit')
  })
})
