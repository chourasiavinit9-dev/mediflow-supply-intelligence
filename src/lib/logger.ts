// Structured server logger ensuring debug output and raw secrets stay out of client responses.
type LogMeta = Record<string, unknown>

function serializeMeta(meta?: LogMeta): string {
  if (!meta) return ''
  try {
    return ` ${JSON.stringify(meta)}`
  } catch {
    return ''
  }
}

export const logger = {
  info(event: string, meta?: LogMeta): void {
    console.info(`[mediflow] ${event}${serializeMeta(meta)}`)
  },
  warn(event: string, meta?: LogMeta): void {
    console.warn(`[mediflow] ${event}${serializeMeta(meta)}`)
  },
  error(event: string, meta?: LogMeta): void {
    console.error(`[mediflow] ${event}${serializeMeta(meta)}`)
  },
}
