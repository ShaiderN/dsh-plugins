/**
 * Prometheus metrics for the plugin.
 *
 * Metrics are opt-in (`metrics.enabled`). While disabled every instrument is
 * a no-op and `prom-client` is never loaded. `initMetrics()` builds real
 * instruments with the configured prefix; previously the prefix was applied
 * after the instruments had already been created at import time, so it never
 * took effect. Label cardinality is bounded (`model`, `kind`/`code`).
 */

type Labels = Record<string, string | number>

interface CounterLike { inc(labels: Labels, value?: number): void }
interface GaugeLike { inc(labels: Labels): void; dec(labels: Labels): void; reset(): void }
interface HistogramLike { observe(labels: Labels, value: number): void }

interface RegistryLike { contentType: string; metrics(): Promise<string>; clear(): void }

const noopCounter: CounterLike = { inc() {} }
const noopGauge: GaugeLike = { inc() {}, dec() {}, reset() {} }
const noopHistogram: HistogramLike = { observe() {} }

/** Live instruments; fields are swapped by {@link initMetrics}, so read them at call time. */
export const metrics: {
  ttft: HistogramLike
  tokens: CounterLike
  queueDepth: GaugeLike
  errors: CounterLike
  cacheHits: CounterLike
  fallbacks: CounterLike
} = {
  ttft: noopHistogram,
  tokens: noopCounter,
  queueDepth: noopGauge,
  errors: noopCounter,
  cacheHits: noopCounter,
  fallbacks: noopCounter,
}

let registry: RegistryLike | undefined

/** The active registry, or undefined while metrics are disabled. */
export function metricsRegistry(): RegistryLike | undefined {
  return registry
}

/**
 * Create real Prometheus instruments under `prefix`.
 * @returns a disposer that clears the registry and restores no-op instruments.
 */
export async function initMetrics(rawPrefix: string): Promise<() => void> {
  const prefix = rawPrefix.replace(/[^a-zA-Z0-9_]/g, '_')
  const prom = await import('prom-client')
  const reg = new prom.Registry()
  const registers = [reg]
  metrics.ttft = new prom.Histogram({
    name: `${prefix}_ttft_seconds`, help: 'Time to first token, in seconds',
    labelNames: ['model'], buckets: [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10], registers,
  })
  metrics.tokens = new prom.Counter({ name: `${prefix}_tokens_total`, help: 'Tokens processed by kind', labelNames: ['model', 'kind'], registers })
  metrics.queueDepth = new prom.Gauge({ name: `${prefix}_queue_depth`, help: 'Currently pending stream requests per model', labelNames: ['model'], registers })
  metrics.errors = new prom.Counter({ name: `${prefix}_errors_total`, help: 'Errors by model and code', labelNames: ['model', 'code'], registers })
  metrics.cacheHits = new prom.Counter({ name: `${prefix}_listing_cache_total`, help: 'Listing cache hits vs misses', labelNames: ['outcome'], registers })
  metrics.fallbacks = new prom.Counter({ name: `${prefix}_fallback_total`, help: 'Model fallback activations', labelNames: ['from', 'to', 'reason'], registers })
  registry = reg
  return () => {
    reg.clear()
    if (registry === reg) registry = undefined
    metrics.ttft = noopHistogram
    metrics.tokens = noopCounter
    metrics.queueDepth = noopGauge
    metrics.errors = noopCounter
    metrics.cacheHits = noopCounter
    metrics.fallbacks = noopCounter
  }
}
