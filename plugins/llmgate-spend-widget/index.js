/**
 * Host half of the LLMGate spend widget.
 *
 * The API key never reaches the browser: the Client calls the exact route
 * below, and this plugin resolves the key from the DSH credential store
 * (the same `LLMGATE_API_KEY` reference the LLM provider uses), queries
 * LiteLLM's `/key/info`, and returns only the budget fields.
 */
export const inject = ['connection', 'credentials']

export const ROUTE = '/api/llmgate-spend/key-info'
const DEFAULTS = { baseUrl: 'http://localhost:4000', credential: 'LLMGATE_API_KEY', cacheMs: 30_000, timeoutMs: 15_000 }

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })
}

function pickNumber(...values) {
  for (const value of values) {
    if (value === undefined || value === null || value === '') continue
    const n = Number(value)
    if (Number.isFinite(n)) return n
  }
  return null
}

export function apply(ctx, config = {}) {
  const options = { ...DEFAULTS, ...(config || {}) }
  const baseUrl = String(options.baseUrl).replace(/\/+$/, '')
  let cache // { at, key, payload }
  let inflight // Promise<Response-payload> shared by concurrent tabs

  async function query(force) {
    const hit = await ctx.credentials.resolve(options.credential)
    const key = hit && hit.value
    if (!key) return { status: 409, body: { error: 'not-configured', credential: options.credential } }
    if (!force && cache && cache.key === key && Date.now() - cache.at < options.cacheMs) return cache.payload
    if (inflight) return inflight
    inflight = (async () => {
      try {
        const response = await fetch(`${baseUrl}/key/info`, {
          headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' },
          signal: AbortSignal.timeout(options.timeoutMs),
        })
        if (!response.ok) return { status: 502, body: { error: 'upstream', upstreamStatus: response.status } }
        const data = await response.json()
        const info = data.info || data.key_info || (data.key_info_response && data.key_info_response.info) || data
        const spend = pickNumber(info.spend, info.total_spend, info.current_spend, data.spend)
        if (spend === null) return { status: 502, body: { error: 'no-spend' } }
        const payload = {
          status: 200,
          body: {
            spend,
            maxBudget: pickNumber(info.max_budget, data.max_budget),
            softBudget: pickNumber(info.soft_budget),
            keyAlias: info.key_alias || info.key_name || '',
            budgetDuration: info.budget_duration || null,
            budgetResetAt: info.budget_reset_at || null,
            fetchedAt: new Date().toISOString(),
          },
        }
        cache = { at: Date.now(), key, payload }
        return payload
      } catch (error) {
        const timedOut = error && (error.name === 'TimeoutError' || error.name === 'AbortError')
        return { status: 504, body: { error: timedOut ? 'timeout' : 'network', message: String((error && error.message) || error) } }
      } finally {
        inflight = undefined
      }
    })()
    return inflight
  }

  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTE,
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const force = new URL(request.url, 'http://local').searchParams.has('force')
      const { status, body } = await query(force)
      return json(status, body)
    },
  }), 'llmgate-spend-widget: key-info route')
}
