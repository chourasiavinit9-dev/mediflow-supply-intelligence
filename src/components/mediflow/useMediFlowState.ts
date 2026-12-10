// Client state hook managing demo roles, session hydration, proposals, and AI explanations.
'use client'

import { useCallback, useEffect, useState } from 'react'
import { isFirebaseClientEnabled, signInWithGoogleForToken } from '@/lib/firebase/client'
import type { ActorRole, AiExplanationResult, DashboardSnapshot } from '@/lib/types'
import { fetchAiExplanation, fetchDashboardSnapshot, postJson } from './apiClient'
import type { LocaleCode } from './copy'

function useRunner(
  refresh: () => Promise<void>,
  setError: (m: string | null) => void,
  setBusy: (v: boolean) => void
) {
  return useCallback(
    async (url: string, body: unknown, method = 'POST') => {
      setError(null)
      setBusy(true)
      try {
        await postJson(url, body, method)
        await refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Operation failed')
      } finally {
        setBusy(false)
      }
    },
    [refresh, setBusy, setError]
  )
}

function useMutationActions(
  refresh: () => Promise<void>,
  setError: (m: string | null) => void,
  setBusy: (v: boolean) => void
) {
  const run = useRunner(refresh, setError, setBusy)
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
    (input: {
      donorFacilityId: string
      recipientFacilityId: string
      medicineId: string
      quantity?: number
      note?: string
    }) => run('/api/proposals', input),
    [run]
  )
  const signInGoogle = useCallback(async () => {
    try {
      await run('/api/auth/firebase', { idToken: await signInWithGoogleForToken() })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in unavailable')
    }
  }, [run, setError])
  return { switchRole, decideProposal, createProposal, signInGoogle }
}

function useExplainState(setError: (msg: string | null) => void) {
  const [selectedFacility, setSelectedFacility] = useState('FAC-A')
  const [selectedMedicine, setSelectedMedicine] = useState('MED-X')
  const [focusQuestion, setFocusQuestion] = useState('')
  const [explanation, setExplanation] = useState<AiExplanationResult | null>(null)
  const [isLoadingAi, setIsLoadingAi] = useState(false)
  const requestExplanation = useCallback(
    async (medicineId: string, recipientFacilityId: string, question?: string) => {
      setError(null)
      setIsLoadingAi(true)
      try {
        setExplanation(
          await fetchAiExplanation({
            medicineId,
            recipientFacilityId,
            focusQuestion: question?.trim() || undefined,
          })
        )
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to generate explanation')
      } finally {
        setIsLoadingAi(false)
      }
    },
    [setError]
  )
  return {
    selectedFacility,
    setSelectedFacility,
    selectedMedicine,
    setSelectedMedicine,
    focusQuestion,
    setFocusQuestion,
    explanation,
    isLoadingAi,
    requestExplanation,
  }
}

export function useMediFlowState(initialSnapshot: DashboardSnapshot, hasCookie: boolean) {
  const [snapshot, setSnapshot] = useState<DashboardSnapshot>(initialSnapshot)
  const [locale, setLocale] = useState<LocaleCode>('en')
  const [motionPaused, setMotionPaused] = useState(false)
  const [isMutating, setIsMutating] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const refresh = useCallback(async () => {
    const next = await fetchDashboardSnapshot()
    if (next) setSnapshot(next)
  }, [])
  useEffect(() => {
    if (!hasCookie) void postJson('/api/auth/demo', { role: initialSnapshot.actor.role })
  }, [hasCookie, initialSnapshot.actor.role])
  const actions = useMutationActions(refresh, setErrorMessage, setIsMutating)
  const explain = useExplainState(setErrorMessage)
  return {
    snapshot,
    locale,
    setLocale,
    motionPaused,
    setMotionPaused,
    isMutating,
    errorMessage,
    firebaseReady: isFirebaseClientEnabled(),
    ...actions,
    ...explain,
  }
}
