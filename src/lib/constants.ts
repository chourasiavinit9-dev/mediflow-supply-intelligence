// Domain thresholds, scoring weights, security ceilings, and UI labels for MediFlow.
export const SIMULATION_REFERENCE_DATE = '2026-12-10'
export const HISTORY_DAYS = 90

export const HOURS_PER_DAY = 24
export const BEARER_PREFIX = 'Bearer '

/** Essential medicines use these cover-day cut-offs; standard ones tighten each by the offset. */
export const RISK_THRESHOLDS = {
  CRITICAL_COVER_DAYS: 5,
  HIGH_COVER_DAYS: 10,
  MEDIUM_COVER_DAYS: 20,
  STANDARD_CRITICAL_OFFSET_DAYS: 2,
  STANDARD_HIGH_OFFSET_DAYS: 2,
  STANDARD_MEDIUM_OFFSET_DAYS: 4,
} as const

export const HTTP_STATUS = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
} as const

/** Field-length ceilings shared by every Zod request and session schema. */
export const INPUT_LIMITS = {
  ACTOR_UID_MAX: 128,
  ACTOR_EMAIL_MIN: 3,
  ACTOR_EMAIL_MAX: 254,
  ACTOR_NAME_MAX: 200,
  ID_TOKEN_MIN: 20,
  ID_TOKEN_MAX: 4096,
  PROPOSAL_QUANTITY_MAX: 500,
  /** A rejection must say why, so the requester can act on it. */
  REJECTION_REASON_MIN: 5,
  AI_SUMMARY_MIN: 10,
  AI_SUMMARY_MAX: 500,
  AI_WHY_MAX: 600,
  AI_FACILITY_NAME_MIN: 2,
  AI_FACILITY_NAME_MAX: 160,
  AI_FACILITY_LIST_MAX: 8,
  AI_ACTION_MIN: 5,
  AI_ACTION_MAX: 260,
  AI_ACTION_LIST_MAX: 6,
  AI_EFFECT_MIN: 10,
  AI_EFFECT_MAX: 400,
  PROPOSAL_ID_SUFFIX_MIN: 3,
  PROPOSAL_ID_SUFFIX_MAX: 8,
  PROPOSAL_ID_SUFFIX_LENGTH: 6,
} as const

export const FORECAST_CONFIG = {
  EWMA_ALPHA: 0.28,
  WEEKDAY_TREND_WEIGHT: 0.35,
  WEEKDAY_FACTOR_MIN: 0.75,
  WEEKDAY_FACTOR_MAX: 1.35,
  MIN_DAILY_DEMAND: 0.05,
  NO_DEMAND_COVER_DAYS: 999,
  /** Days of recorded consumption shown as evidence beside each forecast. */
  EVIDENCE_WINDOW_DAYS: 30,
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
  /** Simulated cost model so the planner can compare a transfer with a supplier purchase. */
  TRANSFER_COST_PER_KM_USD: 2.5,
  TRANSFER_FIXED_COST_USD: 15,
  PURCHASE_ORDER_FEE_USD: 40,
  /** EWMA vs plain average gap that counts as a rising or falling consumption trend. */
  TREND_BAND_RATIO: 0.05,
} as const

export const TRANSPORT_LIMITS = {
  MAX_TRANSIT_HOURS: 12,
} as const

export const TIMELINE_CONFIG = {
  HORIZON_DAYS: 14,
  MAX_ROWS: 10,
} as const

export const MAX_BLOCKED_TRANSFERS = 6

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
