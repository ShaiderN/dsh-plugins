/**
 * Ensure a model is loaded on LM Studio before use.
 *
 * LM Studio 0.4+ exposes `POST {root}/api/v0/models/{id}/load`. Older builds
 * and other OpenAI-compatible servers (Ollama, vLLM, llama.cpp) do not; there
 * the server loads on demand, so we return immediately instead of polling.
 *
 * Fixes over the original:
 *  - the poll re-read the 30 s listing cache, so a model that finished loading
 *    was never observed and every cold request stalled for the full timeout;
 *    the poll now forces a fresh listing each round;
 *  - a server whose listing carries no load state (compat-only) or that
 *    rejects the load POST is treated as "loads on demand" — no 30 s stall;
 *  - the sleep between polls honours the abort signal.
 */

import type { LmStudioLoadedModel } from './cache.ts'

const POLL_INTERVAL_MS = 500

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new DOMException('aborted', 'AbortError')); return }
    const onAbort = (): void => { clearTimeout(timer); reject(new DOMException('aborted', 'AbortError')) }
    const timer = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve() }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/**
 * @param listing - cached listing reader (`fresh: true` must bypass the cache).
 */
export async function ensureLoaded(
  baseURL: string,
  modelId: string,
  apiKey: string,
  timeoutMs: number,
  signal?: AbortSignal,
  listing: (fresh?: boolean) => Promise<LmStudioLoadedModel[]> = async () => [],
): Promise<void> {
  if (signal?.aborted) throw new DOMException('aborted', 'AbortError')

  // 1. already loaded? — or a server that reports no load state at all
  const initial = await listing()
  const hit = initial.find(m => m.id === modelId)
  if (hit?.state === 'loaded') return
  if (!initial.some(m => m.state !== undefined)) return // compat-only server: loads on demand

  // 2. ask the server to load
  const root = baseURL.replace(/\/v1\/?$/, '')
  let accepted = false
  try {
    const r = await fetch(`${root}/api/v0/models/${encodeURIComponent(modelId)}/load`, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}` },
      ...signal !== undefined ? { signal } : {},
    })
    accepted = r.ok
    await r.body?.cancel().catch(() => {})
  } catch (err) {
    if (signal?.aborted) throw err
  }
  if (!accepted) return // old build: LM Studio JIT-loads on the chat request itself

  // 3. poll a fresh listing until loaded or deadline
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    await sleep(POLL_INTERVAL_MS, signal)
    const current = await listing(true)
    if (current.find(m => m.id === modelId)?.state === 'loaded') return
  }
  throw new Error(`autoload: ${modelId} not loaded within ${timeoutMs}ms`)
}
