// Typed domain errors mapped to stable HTTP status codes without leaking internal detail.
import { API_ERRORS, HTTP_STATUS } from './constants'

export class AppError extends Error {
  readonly code: string
  readonly status: number
  readonly publicMessage: string

  constructor(code: string, status: number, publicMessage: string) {
    super(publicMessage)
    this.name = 'AppError'
    this.code = code
    this.status = status
    this.publicMessage = publicMessage
  }
}

export function unauthorizedError(message = 'Authentication required'): AppError {
  return new AppError(API_ERRORS.UNAUTHORIZED, HTTP_STATUS.UNAUTHORIZED, message)
}

export function forbiddenError(message = 'Action not permitted for current role'): AppError {
  return new AppError(API_ERRORS.FORBIDDEN, HTTP_STATUS.FORBIDDEN, message)
}

export function notFoundError(message = 'Requested resource was not found'): AppError {
  return new AppError(API_ERRORS.NOT_FOUND, HTTP_STATUS.NOT_FOUND, message)
}

export function conflictError(message = 'Proposal state prevents this transition'): AppError {
  return new AppError(API_ERRORS.CONFLICT, HTTP_STATUS.CONFLICT, message)
}

export function payloadTooLargeError(): AppError {
  return new AppError(
    API_ERRORS.PAYLOAD_TOO_LARGE,
    HTTP_STATUS.PAYLOAD_TOO_LARGE,
    'Request payload too large'
  )
}
