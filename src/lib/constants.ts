// Domain thresholds, scoring weights, security ceilings, and UI labels for MediFlow.
export const SIMULATION_REFERENCE_DATE = '2026-12-10'
export const HISTORY_DAYS = 90

export const RISK_THRESHOLDS = {
  CRITICAL_COVER_DAYS: 5,
  HIGH_COVER_DAYS: 10,
  MEDIUM_COVER_DAYS: 20,
} as const

export const FORECAST_CONFIG = {
  EWMA_ALPHA: 0.28,
  WEEKDAY_TREND_WEIGHT: 0.35,
  WEEKDAY_FACTOR_MIN: 0.75,
  WEEKDAY_FACTOR_MAX: 1.35,
  MIN_DAILY_DEMAND: 0.05,
  NO_DEMAND_COVER_DAYS: 999,
} as const

export const SIMULATION_CONFIG = {
  DEFAULT_SEED: 20_261_210,
  PEAK_WEEKDAY_BOOST: 1.12,
  SUNDAY_FACTOR: 0.85,
  JITTER_MIN: 0.86,
  JITTER_RANGE: 0.28,
} as const

export const SAFETY_STOCK_DAYS = {
  ESSENTIAL: 10,
  STANDARD: 5,
  DONOR_HOLD_HORIZON_DAYS: 14,
} as const

export const EXPIRY_THRESHOLDS = {
  USE_FIRST_HORIZON_DAYS: 30,
  MIN_POST_ARRIVAL_SHELF_LIFE_DAYS: 5,
  DISCOUNT_WINDOW_DAYS: 7,
} as const

export const PROCUREMENT_CONFIG = {
  ORDER_CYCLE_DAYS: 30,
} as const

export const PROPOSAL_SCORING = {
  QUANTITY_WEIGHT: 30,
  EXPIRY_RESCUE_WEIGHT: 30,
  DONOR_COVER_WEIGHT: 20,
  TRANSPORT_WEIGHT: 20,
  ESSENTIAL_BONUS: 20,
  MAX_CANDIDATES: 12,
  MAX_DISTANCE_KM: 60,
  MAX_SCORE: 100,
  UNKNOWN_EXPIRY_RESCUE_RATIO: 0.35,
  COVER_SCORE_RANGE_DAYS: 25,
  TARGET_COVER_BUFFER_DAYS: 12,
} as const

export const SECURITY_LIMITS = {
  MAX_PROMPT_INPUT_CHARS: 400,
  MAX_NOTES_CHARS: 240,
  MAX_REQUEST_BODY_BYTES: 65_536,
  AI_TIMEOUT_MS: 12_000,
  AI_CACHE_TTL_MS: 300_000,
  RATE_LIMIT_AUTH_MAX: 20,
  RATE_LIMIT_AI_MAX: 12,
  RATE_LIMIT_WINDOW_MS: 60_000,
  SESSION_COOKIE_NAME: 'mediflow_session',
  SESSION_TTL_SECONDS: 43_200,
  SESSION_SECRET_MIN_CHARS: 32,
  AUDIT_LOG_SNAPSHOT_LIMIT: 40,
  AUDIT_LOG_TABLE_ROWS: 12,
} as const

export const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.8-flash',
] as const

export const API_ERRORS = {
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  RATE_LIMITED: 'RATE_LIMITED',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
} as const

export const DEMO_ACTORS = {
  PHARMACIST: {
    uid: 'demo-pharmacist-a',
    email: 'pharmacist.a@mediflow.demo',
    name: 'Dr. Ananya Rao (Pharmacist, Facility A)',
    role: 'PHARMACIST' as const,
    facilityId: 'FAC-A',
  },
  SUPPLY_MANAGER: {
    uid: 'demo-manager-reg',
    email: 'manager@mediflow.demo',
    name: 'Vikram Nair (Regional Supply Manager)',
    role: 'SUPPLY_MANAGER' as const,
    facilityId: null,
  },
  APPROVER: {
    uid: 'demo-approver-chief',
    email: 'approver@mediflow.demo',
    name: 'Dr. Meera Iyer (Authorised Approver)',
    role: 'APPROVER' as const,
    facilityId: null,
  },
} as const

export const DISCLAIMER_TEXT = {
  en: 'Simulated supply-chain data only. Decision support only — not medical advice. Authorised human approval is required before any transfer or procurement.',
  hi: 'केवल सिमुलेटेड आपूर्ति डेटा। केवल निर्णय सहायता — चिकित्सीय सलाह नहीं। किसी भी ट्रांसफ़र या खरीद से पहले अधिकृत मानव स्वीकृति आवश्यक है।',
} as const
