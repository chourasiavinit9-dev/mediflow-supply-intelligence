// Prompt input sanitization and XSS disarming helpers for user-supplied text.
import { SECURITY_LIMITS } from '../constants'

export function sanitizePromptInput(raw: string): string {
  const stripped = raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, ' ')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[`{}<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return stripped.slice(0, SECURITY_LIMITS.MAX_PROMPT_INPUT_CHARS)
}

export function sanitizeNoteInput(raw: string): string {
  return sanitizePromptInput(raw).slice(0, SECURITY_LIMITS.MAX_NOTES_CHARS)
}
