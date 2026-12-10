// Client state hook managing demo roles, session hydration, proposals, and AI explanations.
'use client'

import { useCallback, useEffect, useState } from 'react'
import { isFirebaseClientEnabled, signInWithGoogleForToken } from '@/lib/firebase/client'
import type { ProposalCreateRequest } from '@/lib/schemas'
import type { ActorRole, AiExplanationResult, DashboardSnapshot } from '@/lib/types'
import { fetchAiExplanation, fetchDashboardSnapshot, postJson } from './apiClient'
import type { LocaleCode } from './copy'
import { useDemoScenario } from './useDemoScenario'

type SetError = (message: string | null) => void
type SetBusy = (isBusy: boolean) => void
type RefreshSnapshot = () => Promise<void>
type RunMutation = (url: string, body: unknown, method?: string) => Promise<void>

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

function useRunner(refresh: RefreshSnapshot, setError: SetError, setBusy: SetBusy): RunMutation {
  return useCallback(
    async (url, body, method = 'POST') => {
      setError(null)
      setBusy(true)
      try {
        await postJson(url, body, method)
        await refresh()
      } catch (error) {
        setError(errorText(error, 'Operation failed'))
      } finally {
        setBusy(false)
      }
    },
    [refresh, setBusy, setError]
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

function useMutationActions(refresh: RefreshSnapshot, setError: SetError, setBusy: SetBusy) {
  const run = useRunner(refresh, setError, setBusy)
  const signInGoogle = useGoogleSignIn(run, setError)
  const switchRole = useCallback(
    (role: ActorRole, facilityId?: string) => run('/api/auth/demo', { role, facilityId }),
    [run]
  )
  const decideProposal = useCallback(
    (id: string, decision: 'APPROVED' | 'REJECTED', note: string) =>
      run(`/api/proposals/${id}`, { decision, note }, 'PATCH'),
    [run]
  )
  const createProposal = useCallback(
    (input: ProposalCreateRequest) => run('/api/proposals', input),
    [run]
  )
  return { run, switchRole, decideProposal, createProposal, signInGoogle }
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
    runMutation: run,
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
