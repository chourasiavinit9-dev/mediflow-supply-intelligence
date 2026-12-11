// Client state hook managing demo roles, session hydration, proposals, and AI explanations.
'use client'

import { useCallback, useEffect, useState } from 'react'
import { isFirebaseClientEnabled, signInWithGoogleForToken } from '@/lib/firebase/client'
import type { ProposalCreateRequest } from '@/lib/schemas'
import type {
  ActorRole,
  AiExplanationResult,
  DashboardSnapshot,
  TransferProposal,
} from '@/lib/types'
import { extractSnapshot, fetchAiExplanation, fetchDashboardSnapshot, postJson } from './apiClient'
import { countLabel, type LocaleCode } from './copy'
import { useDemoScenario } from './useDemoScenario'

export type BusyAction = 'role' | 'demo' | 'create' | 'decide' | 'google' | null

export interface ProposalNotice {
  kind: 'ok' | 'error'
  text: string
}

interface MutationOptions {
  method?: string
  action?: Exclude<BusyAction, null>
  skipRefresh?: boolean
}

type SetError = (message: string | null) => void
type SetBusyAction = (action: BusyAction) => void
type SetNotice = (notice: ProposalNotice | null) => void
type SetSnapshot = (snapshot: DashboardSnapshot) => void
type RefreshSnapshot = () => Promise<void>
type RunMutation = (url: string, body: unknown, options?: MutationOptions) => Promise<unknown>

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

async function syncSnapshotAfterMutation(params: {
  result: unknown
  options?: MutationOptions
  setSnapshot: SetSnapshot
  refresh: RefreshSnapshot
}): Promise<void> {
  if (params.options?.skipRefresh) return
  const inline = extractSnapshot(params.result)
  if (inline) params.setSnapshot(inline)
  else await params.refresh()
}

interface MutationParams {
  url: string
  body: unknown
  options?: MutationOptions
  setSnapshot: SetSnapshot
  refresh: RefreshSnapshot
  setError: SetError
  setBusyAction: SetBusyAction
  setNotice: SetNotice
}

async function executeMutation(params: MutationParams): Promise<unknown> {
  params.setError(null)
  params.setNotice(null)
  params.setBusyAction(params.options?.action ?? 'role')
  try {
    const result = await postJson(params.url, params.body, params.options?.method ?? 'POST')
    await syncSnapshotAfterMutation({ ...params, result })
    return result
  } catch (error) {
    const message = errorText(error, 'Operation failed')
    params.setError(message)
    if (params.url.startsWith('/api/proposals')) params.setNotice({ kind: 'error', text: message })
    return null
  } finally {
    params.setBusyAction(null)
  }
}

function useRunner(params: {
  setSnapshot: SetSnapshot
  refresh: RefreshSnapshot
  setError: SetError
  setBusyAction: SetBusyAction
  setNotice: SetNotice
}): RunMutation {
  const { setSnapshot, refresh, setError, setBusyAction, setNotice } = params
  return useCallback(
    (url: string, body: unknown, options?: MutationOptions) =>
      executeMutation({
        url,
        body,
        options,
        setSnapshot,
        refresh,
        setError,
        setBusyAction,
        setNotice,
      }),
    [setSnapshot, refresh, setBusyAction, setError, setNotice]
  )
}

function useGoogleSignIn(run: RunMutation, setError: SetError) {
  return useCallback(async () => {
    try {
      await run(
        '/api/auth/firebase',
        { idToken: await signInWithGoogleForToken() },
        { action: 'google' }
      )
    } catch (error) {
      setError(errorText(error, 'Google sign-in unavailable'))
    }
  }, [run, setError])
}

function extractProposal(result: unknown): TransferProposal | undefined {
  if (typeof result !== 'object' || result === null || !('proposal' in result)) return undefined
  return (result as { proposal?: TransferProposal }).proposal
}

function createdNotice(result: unknown): ProposalNotice {
  const proposal = extractProposal(result)
  if (!proposal) return { kind: 'ok', text: 'Transfer proposal submitted.' }
  return {
    kind: 'ok',
    text: `Requested ${proposal.id}: ${proposal.donorFacilityId} → ${proposal.recipientFacilityId} (${countLabel(proposal.quantity, 'unit')}) added below as PROPOSED.`,
  }
}

function useProposalActions(run: RunMutation, setNotice: SetNotice) {
  const decideProposal = useCallback(
    async (id: string, decision: 'APPROVED' | 'REJECTED', note: string) => {
      const result = await run(
        `/api/proposals/${id}`,
        { decision, note },
        { method: 'PATCH', action: 'decide' }
      )
      if (result) setNotice({ kind: 'ok', text: `${id} marked ${decision}.` })
    },
    [run, setNotice]
  )
  const createProposal = useCallback(
    async (input: ProposalCreateRequest) => {
      const result = await run('/api/proposals', input, { action: 'create' })
      if (result) setNotice(createdNotice(result))
    },
    [run, setNotice]
  )
  return { decideProposal, createProposal }
}

function useRoleSwitcher(run: RunMutation) {
  const [pendingRole, setPendingRole] = useState<ActorRole | null>(null)
  const switchRole = useCallback(
    async (role: ActorRole, facilityId?: string) => {
      setPendingRole(role)
      try {
        await run('/api/auth/demo', { role, facilityId }, { action: 'role' })
      } finally {
        setPendingRole(null)
      }
    },
    [run]
  )
  return { pendingRole, switchRole }
}

function useMutationActions(params: {
  setSnapshot: SetSnapshot
  refresh: RefreshSnapshot
  setError: SetError
  setBusyAction: SetBusyAction
}) {
  const [proposalNotice, setProposalNotice] = useState<ProposalNotice | null>(null)
  const run = useRunner({ ...params, setNotice: setProposalNotice })
  const signInGoogle = useGoogleSignIn(run, params.setError)
  const { pendingRole, switchRole } = useRoleSwitcher(run)
  const proposals = useProposalActions(run, setProposalNotice)
  return { run, switchRole, pendingRole, signInGoogle, proposalNotice, ...proposals }
}

function useExplanationRequest(setError: SetError) {
  const [explanation, setExplanation] = useState<AiExplanationResult | null>(null)
  const [isLoadingAi, setIsLoadingAi] = useState(false)
  const requestExplanation = useCallback(
    async (medicineId: string, recipientFacilityId: string, question?: string) => {
      setError(null)
      setIsLoadingAi(true)
      try {
        const focusQuestion = question?.trim() || undefined
        setExplanation(await fetchAiExplanation({ medicineId, recipientFacilityId, focusQuestion }))
      } catch (error) {
        setError(errorText(error, 'Unable to generate explanation'))
      } finally {
        setIsLoadingAi(false)
      }
    },
    [setError]
  )
  return { explanation, isLoadingAi, requestExplanation }
}

function useExplainState(setError: SetError) {
  const [selectedFacility, setSelectedFacility] = useState('FAC-A')
  const [selectedMedicine, setSelectedMedicine] = useState('MED-X')
  const [focusQuestion, setFocusQuestion] = useState('')
  const request = useExplanationRequest(setError)
  return {
    selectedFacility,
    setSelectedFacility,
    selectedMedicine,
    setSelectedMedicine,
    focusQuestion,
    setFocusQuestion,
    ...request,
  }
}

function useSnapshot(initialSnapshot: DashboardSnapshot, hasCookie: boolean) {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>(initialSnapshot)
  const refresh = useCallback(async () => {
    const next = await fetchDashboardSnapshot()
    if (next) setSnapshot(next)
  }, [])
  useEffect(() => {
    if (!hasCookie) {
      postJson('/api/auth/demo', { role: initialSnapshot.actor.role }).catch(() => undefined)
    }
  }, [hasCookie, initialSnapshot.actor.role])
  return { snapshot, setSnapshot, refresh }
}

function useDemoLoader(run: RunMutation, explain: ReturnType<typeof useExplainState>) {
  return useDemoScenario({
    runReset: async () =>
      Boolean(await run('/api/demo/reset', {}, { action: 'demo', skipRefresh: true })),
    runRoleSwitch: async (role) => {
      await run('/api/auth/demo', { role }, { action: 'demo' })
    },
    selectTarget: (medicineId, facilityId) => {
      explain.setSelectedMedicine(medicineId)
      explain.setSelectedFacility(facilityId)
    },
    explain: explain.requestExplanation,
  })
}

function useUiPreferences() {
  const [locale, setLocale] = useState<LocaleCode>('en')
  const [motionPaused, setMotionPaused] = useState(false)
  return { locale, setLocale, motionPaused, setMotionPaused }
}

export function useMediFlowState(initialSnapshot: DashboardSnapshot, hasCookie: boolean) {
  const { snapshot, setSnapshot, refresh } = useSnapshot(initialSnapshot, hasCookie)
  const prefs = useUiPreferences()
  const [busyAction, setBusyAction] = useState<BusyAction>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const { run, ...actions } = useMutationActions({
    setSnapshot,
    refresh,
    setError: setErrorMessage,
    setBusyAction,
  })
  const explainState = useExplainState(setErrorMessage)
  return {
    snapshot,
    ...prefs,
    isMutating: busyAction !== null,
    busyAction,
    errorMessage,
    firebaseReady: isFirebaseClientEnabled(),
    loadDemoScenario: useDemoLoader(run, explainState),
    ...actions,
    ...explainState,
  }
}
