import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  fetchAiExplanation,
  fetchDashboardSnapshot,
  postJson,
} from '@/components/mediflow/apiClient'
import { useMediFlowState } from '@/components/mediflow/useMediFlowState'
import { buildDemoActor } from '@/lib/auth/session'
import type { DashboardSnapshot } from '@/lib/types'

const initialSnapshot: DashboardSnapshot = {
  actor: buildDemoActor('PHARMACIST'),
  facilities: [],
  medicines: [],
  batches: [],
  forecasts: [],
  expiryAssessments: [],
  proposals: [],
  procurementPlan: [],
  blockedTransfers: [],
  auditLogs: [],
  stateHash: 'initial',
}

const ruleBasedExplanation = {
  source: 'rule-based',
  model: 'deterministic-fallback',
  cached: false,
  summary: 'Facility A is short of Medicine X.',
  whyShortage: 'Demand exceeds the remaining stock.',
  affectedFacilities: ['Facility A'],
  recommendedActions: ['Transfer from Facility B.'],
  expectedEffect: 'Cover rises to 22.5 days.',
  generatedAt: '2026-12-10T00:00:00.000Z',
}

function reply(body: unknown, status = 200): Response {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
}

const fetchMock = vi.fn<typeof fetch>()
vi.stubGlobal('fetch', fetchMock)

afterEach(() => fetchMock.mockReset())

describe('apiClient', () => {
  it('returns parsed JSON for successful requests and sends a JSON body', async () => {
    fetchMock.mockResolvedValueOnce(reply({ ok: true }))
    await expect(postJson('/api/x', { a: 1 }, 'PATCH')).resolves.toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/x',
      expect.objectContaining({ method: 'PATCH', body: '{"a":1}' })
    )
  })

  it('surfaces the server message on errors and a generic one for non-JSON error bodies', async () => {
    fetchMock.mockResolvedValueOnce(reply({ message: 'Not allowed' }, 403))
    await expect(postJson('/api/x', {})).rejects.toThrow('Not allowed')
    fetchMock.mockResolvedValueOnce(reply('<html>Bad gateway</html>', 502))
    await expect(postJson('/api/x', {})).rejects.toThrow('Request failed')
  })

  it('rejects an explanation that does not match the schema', async () => {
    fetchMock.mockResolvedValueOnce(reply({ explanation: { source: 'rule-based' } }))
    await expect(
      fetchAiExplanation({ medicineId: 'MED-X', recipientFacilityId: 'FAC-A' })
    ).rejects.toThrow()
  })

  it('returns null when the dashboard cannot be loaded or the body is malformed', async () => {
    fetchMock.mockResolvedValueOnce(reply({}, 401))
    expect(await fetchDashboardSnapshot()).toBeNull()
    fetchMock.mockResolvedValueOnce(reply('not json'))
    expect(await fetchDashboardSnapshot()).toBeNull()
    fetchMock.mockResolvedValueOnce(reply({ snapshot: { stateHash: 'only' } }))
    expect(await fetchDashboardSnapshot()).toBeNull()
  })

  it('unwraps the explanation from the explain endpoint', async () => {
    fetchMock.mockResolvedValueOnce(reply({ explanation: ruleBasedExplanation }))
    expect(await fetchAiExplanation({ medicineId: 'MED-X', recipientFacilityId: 'FAC-A' })).toEqual(
      ruleBasedExplanation
    )
  })
})

describe('useMediFlowState', () => {
  it('issues a demo session when no cookie exists and not when one does', async () => {
    fetchMock.mockResolvedValue(reply({ ok: true }))
    renderHook(() => useMediFlowState(initialSnapshot, true))
    expect(fetchMock).not.toHaveBeenCalled()
    renderHook(() => useMediFlowState(initialSnapshot, false))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/auth/demo', expect.anything()))
  })

  it('refreshes the snapshot after a successful mutation and clears busy state', async () => {
    const next = { ...initialSnapshot, stateHash: 'after-switch' }
    fetchMock
      .mockResolvedValueOnce(reply({ ok: true }))
      .mockResolvedValueOnce(reply({ snapshot: next }))
    const { result } = renderHook(() => useMediFlowState(initialSnapshot, true))
    await act(() => result.current.switchRole('APPROVER'))
    expect(result.current.snapshot.stateHash).toBe('after-switch')
    expect(result.current.isMutating).toBe(false)
    expect(result.current.errorMessage).toBeNull()
  })

  it('reports inline proposal notices for create success, fallback create, decide success, and errors', async () => {
    fetchMock
      .mockResolvedValueOnce(
        reply({
          proposal: {
            id: 'PRP-NEW1',
            donorFacilityId: 'FAC-B',
            recipientFacilityId: 'FAC-A',
            medicineId: 'MED-X',
            quantity: 22,
          },
        })
      )
      .mockResolvedValueOnce(reply({ snapshot: initialSnapshot }))
    const { result } = renderHook(() => useMediFlowState(initialSnapshot, true))
    await act(() =>
      result.current.createProposal({
        donorFacilityId: 'FAC-B',
        recipientFacilityId: 'FAC-A',
        medicineId: 'MED-X',
      })
    )
    expect(result.current.proposalNotice).toEqual({
      kind: 'ok',
      text: 'Requested PRP-NEW1: FAC-B → FAC-A (22 units) added below as PROPOSED.',
    })

    fetchMock
      .mockResolvedValueOnce(reply({ ok: true }))
      .mockResolvedValueOnce(reply({ snapshot: initialSnapshot }))
    await act(() =>
      result.current.createProposal({
        donorFacilityId: 'FAC-B',
        recipientFacilityId: 'FAC-A',
        medicineId: 'MED-X',
      })
    )
    expect(result.current.proposalNotice).toEqual({
      kind: 'ok',
      text: 'Transfer proposal submitted.',
    })

    fetchMock
      .mockResolvedValueOnce(reply({ ok: true }))
      .mockResolvedValueOnce(reply({ snapshot: initialSnapshot }))
    await act(() => result.current.decideProposal('PRP-001', 'APPROVED', ''))
    expect(result.current.proposalNotice).toEqual({
      kind: 'ok',
      text: 'PRP-001 marked APPROVED.',
    })

    fetchMock.mockResolvedValueOnce(reply({ message: 'Forbidden for this role' }, 403))
    await act(() => result.current.decideProposal('PRP-001', 'APPROVED', 'note text'))
    expect(result.current.errorMessage).toBe('Forbidden for this role')
    expect(result.current.proposalNotice).toEqual({
      kind: 'error',
      text: 'Forbidden for this role',
    })
    expect(result.current.snapshot.stateHash).toBe('initial')
  })

  it('exposes the failure message and keeps the old snapshot when a mutation fails', async () => {
    fetchMock.mockResolvedValueOnce(reply({ message: 'Forbidden for this role' }, 403))
    const { result } = renderHook(() => useMediFlowState(initialSnapshot, true))
    await act(() => result.current.decideProposal('PRP-001', 'APPROVED', 'note text'))
    expect(result.current.errorMessage).toBe('Forbidden for this role')
    expect(result.current.snapshot.stateHash).toBe('initial')
  })

  it('stores an explanation, trims the question, and reports AI failures', async () => {
    fetchMock.mockResolvedValueOnce(reply({ explanation: ruleBasedExplanation }))
    const { result } = renderHook(() => useMediFlowState(initialSnapshot, true))
    await act(() => result.current.requestExplanation('MED-X', 'FAC-A', '   '))
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toEqual({
      medicineId: 'MED-X',
      recipientFacilityId: 'FAC-A',
    })
    expect(result.current.explanation).toMatchObject({ source: 'rule-based' })

    fetchMock.mockResolvedValueOnce(reply({ message: 'Too many requests' }, 429))
    await act(() => result.current.requestExplanation('MED-X', 'FAC-A'))
    expect(result.current.errorMessage).toBe('Too many requests')
    expect(result.current.isLoadingAi).toBe(false)
  })

  it('reports Google sign-in as unavailable when Firebase is not configured', async () => {
    const { result } = renderHook(() => useMediFlowState(initialSnapshot, true))
    await act(() => result.current.signInGoogle())
    expect(result.current.errorMessage).toMatch(/not configured/)
  })

  it('reuses inline snapshots without a second dashboard fetch and avoids redundant demo fetches', async () => {
    const updated = { ...initialSnapshot, stateHash: 'inline-next' }
    fetchMock.mockResolvedValueOnce(reply({ actor: updated.actor, snapshot: updated }))
    const { result } = renderHook(() => useMediFlowState(initialSnapshot, true))
    await act(() => result.current.switchRole('APPROVER'))
    expect(result.current.snapshot.stateHash).toBe('inline-next')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    fetchMock
      .mockResolvedValueOnce(reply({ reset: true }))
      .mockResolvedValueOnce(reply({ actor: updated.actor, snapshot: updated }))
      .mockResolvedValueOnce(reply({ explanation: ruleBasedExplanation }))
    await act(() => result.current.loadDemoScenario())
    await waitFor(() => expect(result.current.explanation).toMatchObject({ source: 'rule-based' }))
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })
})
