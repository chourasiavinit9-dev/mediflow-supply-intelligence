// Bilingual EN/HI UI copy dictionary and preset demo scenarios for MediFlow.
import type { ActorRole } from '@/lib/types'

export type LocaleCode = 'en' | 'hi'

export interface UiCopy {
  brand: string
  tagline: string
  whatIsTitle: string
  whatIsBody: string
  nav: { id: string; label: string }[]
  pauseMotion: string
  resumeMotion: string
  explainTitle: string
  explainSubtitle: string
  explainButton: string
  explaining: string
  scenariosTitle: string
  howItWorksTitle: string
  howSteps: string[]
  networkTitle: string
  networkIntro: string
  heatmapTitle: string
  expiryTitle: string
  proposalsTitle: string
  procurementTitle: string
  auditTitle: string
}

export const UI_COPY: Record<LocaleCode, UiCopy> = {
  en: {
    brand: 'MediFlow',
    tagline: 'Imbalances in. Verified, life-saving allocations out.',
    whatIsTitle: 'What is this?',
    whatIsBody:
      'MediFlow forecasts cross-facility medicine shortages from 90-day demand, spots FEFO expiry waste, and ranks constraint-checked transfers for human sign-off.',
    nav: [
      { id: 'overview', label: 'Overview' },
      { id: 'network', label: 'Network' },
      { id: 'stockout', label: 'Stockout' },
      { id: 'expiry', label: 'Expiry' },
      { id: 'proposals', label: 'Redistribution' },
      { id: 'procurement', label: 'Procurement' },
      { id: 'ai', label: 'AI Decision' },
    ],
    pauseMotion: 'Pause animations',
    resumeMotion: 'Resume animations',
    explainTitle: 'Ask Decision Intelligence',
    explainSubtitle: 'Select a facility & medicine to run Gemini reasoning over computed numbers',
    explainButton: 'Explain Decision (Why?)',
    explaining: 'Analyzing supply network...',
    scenariosTitle: 'Try a scenario',
    howItWorksTitle: 'How it works',
    howSteps: [
      'Deterministic EWMA + weekday forecast computes days of cover and FEFO expiry.',
      'Constraint checker validates stock, post-arrival shelf life, donor safety cover, and route.',
      'Authorised Approver signs off before any stock movement; Gemini explains the rationale.',
    ],
    networkTitle: 'Network Inventory: every facility on one screen',
    networkIntro:
      'Units on hand, days of cover, stockout risk and the soonest-expiring batch for every medicine at every facility.',
    heatmapTitle: 'Network Stockout Risk Heatmap',
    expiryTitle: 'Batch FEFO Expiry Intelligence',
    proposalsTitle: 'Smart Redistribution Proposals',
    procurementTitle: 'Intelligent Procurement Plan',
    auditTitle: 'Append-Only Audit Log',
  },
  hi: {
    brand: 'MediFlow',
    tagline: 'असंतुलन अंदर। सत्यापित, जीवन-रक्षक आवंटन बाहर।',
    whatIsTitle: 'यह क्या है?',
    whatIsBody:
      'MediFlow 90-दिन की मांग से दवा की कमी का अनुमान लगाता है, FEFO एक्सपायरी जोखिम पहचानता है और मानव स्वीकृति के लिए सुरक्षित ट्रांसफ़र सुझाता है।',
    nav: [
      { id: 'overview', label: 'सारांश' },
      { id: 'network', label: 'नेटवर्क' },
      { id: 'stockout', label: 'स्टॉकआउट' },
      { id: 'expiry', label: 'एक्सपायरी' },
      { id: 'proposals', label: 'पुनर्वितरण' },
      { id: 'procurement', label: 'खरीद' },
      { id: 'ai', label: 'एआई निर्णय' },
    ],
    pauseMotion: 'एनीमेशन रोकें',
    resumeMotion: 'एनीमेशन चलाएं',
    explainTitle: 'निर्णय इंटेलिजेंस से पूछें',
    explainSubtitle: 'कंप्यूटेड संख्याओं पर Gemini व्याख्या देखने के लिए केंद्र और दवा चुनें',
    explainButton: 'कारण समझें (Why?)',
    explaining: 'आपूर्ति नेटवर्क का विश्लेषण जारी...',
    scenariosTitle: 'उदाहरण आज़माएं',
    howItWorksTitle: 'यह कैसे काम करता है',
    howSteps: [
      'EWMA और साप्ताहिक ट्रेंड से स्टॉक कवर दिन और FEFO एक्सपायरी की गणना होती है।',
      'नियम इंजन स्टॉक, आगमन के बाद शेल्फ लाइफ, डोनर सुरक्षा और मार्ग जांचता है।',
      'किसी भी ट्रांसफ़र से पहले अधिकृत स्वीकर्ता की मंजूरी आवश्यक है।',
    ],
    networkTitle: 'नेटवर्क इन्वेंटरी: सभी केंद्र एक स्क्रीन पर',
    networkIntro:
      'हर केंद्र पर हर दवा की उपलब्ध इकाइयां, कवर के दिन, स्टॉकआउट जोखिम और सबसे पहले एक्सपायर होने वाला बैच।',
    heatmapTitle: 'नेटवर्क स्टॉकआउट जोखिम हीटमैप',
    expiryTitle: 'बैच FEFO एक्सपायरी इंटेलिजेंस',
    proposalsTitle: 'स्मार्ट संसाधन पुनर्वितरण प्रस्ताव',
    procurementTitle: 'इंटेलिजेंट खरीद योजना',
    auditTitle: 'अपेंड-ओनली ऑडिट लॉग',
  },
}

export const ROLE_OPTIONS: { role: ActorRole; label: string; badge: string }[] = [
  { role: 'PHARMACIST', label: 'Hospital Pharmacist (Fac A)', badge: 'Can Request' },
  { role: 'SUPPLY_MANAGER', label: 'Regional Supply Manager', badge: 'Sees All' },
  { role: 'APPROVER', label: 'Authorised Approver', badge: 'Can Approve / Reject' },
]

export const SCENARIO_PRESETS = [
  {
    label: 'Fac A · Med X (~4d cover)',
    facilityId: 'FAC-A',
    medicineId: 'MED-X',
    question: 'Why is Facility A running out of Medicine X and can Facility B cover it safely?',
  },
  {
    label: 'Fac B · Med Y (Shortage)',
    facilityId: 'FAC-B',
    medicineId: 'MED-Y',
    question: 'How does Facility A supply Medicine Y to Facility B under cold-chain rules?',
  },
  {
    label: 'Fac C · Med Y (Shortage)',
    facilityId: 'FAC-C',
    medicineId: 'MED-Y',
    question: 'Should Facility C procure Medicine Y or wait for a transfer from Facility A?',
  },
  {
    label: 'Fac A · Med Z (Shortage)',
    facilityId: 'FAC-A',
    medicineId: 'MED-Z',
    question: 'Explain how Facility C surplus resolves Medicine Z shortage at Facility A.',
  },
] as const

/** Formats a numeric count with the right singular or plural noun. */
export function countLabel(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`
}

/** Picks singular (`count === 1`) or plural phrasing for surrounding copy. */
export function chooseForm(count: number, singular: string, plural: string): string {
  return count === 1 ? singular : plural
}
