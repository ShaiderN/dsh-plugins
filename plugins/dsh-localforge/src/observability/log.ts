/**
 * Plugin logger.
 *
 * Previously a standalone `pino` instance wrote JSON lines to stdout, outside
 * DSH's own log pipeline (and loaded pino on every start). The plugin now logs
 * through the Cordis `ctx.logger` that `apply()` binds via {@link bindLogger}.
 * Values whose keys look like secrets are redacted before formatting.
 */

interface SinkLike {
  info(...args: unknown[]): void
  warn(...args: unknown[]): void
  debug(...args: unknown[]): void
}

const SECRET_KEY = /authorization|api[-_]?key|bearer|token|secret|password/i

function redact(value: unknown, depth = 0): unknown {
  if (value === null || typeof value !== 'object' || depth > 4) return value
  if (Array.isArray(value)) return value.map(v => redact(v, depth + 1))
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    out[k] = SECRET_KEY.test(k) ? '[REDACTED]' : redact(v, depth + 1)
  }
  return out
}

let sink: SinkLike | undefined

/** Route plugin logs to the given Cordis logger; returns an unbind function. */
export function bindLogger(next: SinkLike): () => void {
  sink = next
  return () => { if (sink === next) sink = undefined }
}

function emit(level: keyof SinkLike, fields: unknown, message?: string): void {
  const target = sink
  if (target === undefined) return
  if (message === undefined) target[level](String(fields))
  else target[level](`${message} %o`, redact(fields))
}

/** Minimal pino-compatible surface used across the plugin. */
export const logger = {
  info: (fields: unknown, message?: string): void => emit('info', fields, message),
  warn: (fields: unknown, message?: string): void => emit('warn', fields, message),
  debug: (fields: unknown, message?: string): void => emit('debug', fields, message),
}
