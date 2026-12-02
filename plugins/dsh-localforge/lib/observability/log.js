/**
 * Plugin logger.
 *
 * Previously a standalone `pino` instance wrote JSON lines to stdout, outside
 * DSH's own log pipeline (and loaded pino on every start). The plugin now logs
 * through the Cordis `ctx.logger` that `apply()` binds via {@link bindLogger}.
 * Values whose keys look like secrets are redacted before formatting.
 */
const SECRET_KEY = /authorization|api[-_]?key|bearer|token|secret|password/i;
function redact(value, depth = 0) {
    if (value === null || typeof value !== 'object' || depth > 4)
        return value;
    if (Array.isArray(value))
        return value.map(v => redact(v, depth + 1));
    const out = {};
    for (const [k, v] of Object.entries(value)) {
        out[k] = SECRET_KEY.test(k) ? '[REDACTED]' : redact(v, depth + 1);
    }
    return out;
}
let sink;
/** Route plugin logs to the given Cordis logger; returns an unbind function. */
export function bindLogger(next) {
    sink = next;
    return () => { if (sink === next)
        sink = undefined; };
}
function emit(level, fields, message) {
    const target = sink;
    if (target === undefined)
        return;
    if (message === undefined)
        target[level](String(fields));
    else
        target[level](`${message} %o`, redact(fields));
}
/** Minimal pino-compatible surface used across the plugin. */
export const logger = {
    info: (fields, message) => emit('info', fields, message),
    warn: (fields, message) => emit('warn', fields, message),
    debug: (fields, message) => emit('debug', fields, message),
};
