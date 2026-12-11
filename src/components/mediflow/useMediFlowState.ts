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
import { fetchAiExplanation, fetchDashboardSnapshot, postJson } from './apiClient'
import { countLabel, type LocaleCode } from './copy'
import { useDemoScenario } from './useDemoScenario'

export interface ProposalNotice {
  kind: 'ok' | 'error'
  text: string
}

type SetError = (message: string | null) => void
type SetBusy = (isBusy: boolean) => void
type SetNotice = (notice: ProposalNotice | null) => void
type RefreshSnapshot = () => Promise<void>
type RunMutation = (url: string, body: unknown, method?: string) => Promise<unknown>

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

async function executeMutation(params: {
  url: string
  body: unknown
  method: string
  refresh: RefreshSnapshot
  setError: SetError
  setBusy: SetBusy
  setNotice: SetNotice
}): Promise<unknown> {
  params.setError(null)
  params.setNotice(null)
  params.setBusy(true)
  try {
    const result = await postJson(params.url, params.body, params.method)
    await params.refresh()
    return result
  } catch (error) {
    const message = errorText(error, 'Operation failed')
    params.setError(message)
    if (params.url.startsWith('/api/proposals')) params.setNotice({ kind: 'error', text: message })
    return null
  } finally {
    params.setBusy(false)
  }
}

function useRunner(
  refresh: RefreshSnapshot,
  setError: SetError,
  setBusy: SetBusy,
  setNotice: SetNotice
): RunMutation {
  return useCallback(
    (url: string, body: unknown, method = 'POST') =>
      executeMutation({ url, body, method, refresh, setError, setBusy, setNotice }),
    [refresh, setBusy, setError, setNotice]
  )
}

function useGoogleSignIn(run: RunMutation, setError: SetError) {
  return useCallback(async () => {
    try {
      await run('/api/auth/firebase', { idToken: await signInWithGoogleForToken() })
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
      const result = await run(`/api/proposals/${id}`, { decision, note }, 'PATCH')
      if (result) setNotice({ kind: 'ok', text: `${id} marked ${decision}.` })
    },
    [run, setNotice]
  )
  const createProposal = useCallback(
    async (input: ProposalCreateRequest) => {
      const result = await run('/api/proposals', input)
      if (result) setNotice(createdNotice(result))
    },
    [run, setNotice]
  )
  return { decideProposal, createProposal }
}

function useMutationActions(refresh: RefreshSnapshot, setError: SetError, setBusy: SetBusy) {
  const [proposalNotice, setProposalNotice] = useState<ProposalNotice | null>(null)
  const run = useRunner(refresh, setError, setBusy, setProposalNotice)
  const signInGoogle = useGoogleSignIn(run, setError)
  const switchRole = useCallback(
    (role: ActorRole, facilityId?: string) => run('/api/auth/demo', { role, facilityId }),
    [run]
  )
  const proposals = useProposalActions(run, setProposalNotice)
  return { run, switchRole, signInGoogle, proposalNotice, ...proposals }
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
  return { snapshot, refresh }
}

function useDemoLoader(run: RunMutation, explain: ReturnType<typeof useExplainState>) {
  return useDemoScenario({
    runMutation: async (url, body) => {
      await run(url, body)
    },
    selectTarget: (medicineId, facilityId) => {
      explain.setSelectedMedicine(medicineId)
      explain.setSelectedFacility(facilityId)
    },
    explain: explain.requestExplanation,
  })
}

export function useMediFlowState(initialSnapshot: DashboardSnapshot, hasCookie: boolean) {
  const { snapshot, refresh } = useSnapshot(initialSnapshot, hasCookie)
  const [locale, setLocale] = useState<LocaleCode>('en')
  const [motionPaused, setMotionPaused] = useState(false)
  const [isMutating, setIsMutating] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const { run, ...actions } = useMutationActions(refresh, setErrorMessage, setIsMutating)
  const explainState = useExplainState(setErrorMessage)
  const loadDemoScenario = useDemoLoader(run, explainState)
  return {
    snapshot,
    locale,
    setLocale,
    motionPaused,
    setMotionPaused,
    isMutating,
    errorMessage,
    firebaseReady: isFirebaseClientEnabled(),
    loadDemoScenario,
    ...actions,
    ...explainState,
  }
}
