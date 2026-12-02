/**
 * Model fallback chain.
 *
 * A model's `fallback: [a, b, c]` lists alternative model ids to try if the
 * primary fails with a recoverable error (`TRANSPORT`, `TIMEOUT`, `SERVER`,
 * `RATE_LIMIT`). Non-recoverable errors propagate immediately.
 *
 * Fallback happens only BEFORE the first chunk is yielded. The original
 * switched models mid-stream: chunks already delivered from model A (with
 * their block indices) were followed by a complete second answer from model
 * B, producing duplicated/corrupted blocks. Once output has started, a
 * failure now propagates and the harness retry policy decides what to do.
 */
import { LlmError } from '@deepseek-ai/dsh-llm';
import { metrics } from "../observability/metrics.js";
const RECOVERABLE = new Set(['TRANSPORT', 'TIMEOUT', 'SERVER', 'RATE_LIMIT']);
export async function* streamWithFallback(primary, chain, signal) {
    if (chain.length === 0) {
        throw new LlmError('fallback chain is empty', 'INVALID_REQUEST');
    }
    let lastErr;
    for (let i = 0; i < chain.length; i++) {
        const model = chain[i];
        if (model === undefined)
            continue;
        if (signal?.aborted)
            throw new LlmError('aborted', 'ABORTED');
        let started = false;
        try {
            for await (const chunk of primary(model)) {
                if (signal?.aborted)
                    throw new LlmError('aborted', 'ABORTED');
                started = true;
                yield chunk;
            }
            return;
        }
        catch (err) {
            lastErr = err;
            const code = err instanceof LlmError ? err.code : undefined;
            const isRecoverable = code !== undefined && RECOVERABLE.has(code);
            if (started || !isRecoverable)
                throw err;
            const next = chain[i + 1];
            if (next !== undefined)
                metrics.fallbacks.inc({ from: model, to: next, reason: code });
        }
    }
    throw lastErr ?? new LlmError('all fallbacks exhausted', 'TRANSPORT');
}
