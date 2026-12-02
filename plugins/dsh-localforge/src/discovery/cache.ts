/**
 * TTL-bounded cache for one LM Studio listing probe.
 *
 * The native `/api/v0/models` endpoint discloses load state and per-model
 * context, but is not part of LM Studio's OpenAI-compat contract; the fetcher
 * tries native first and falls back to `/v1/models`.
 *
 * A single stream call reads the listing several times (resolveModel, the
 * autoload short-circuit, vision gating). Concurrent misses now share one
 * in-flight probe instead of each hitting the server, and `invalidate()` also
 * drops an in-flight probe so a settings change is never answered with the
 * old endpoint's listing.
 */

import { metrics } from '../observability/metrics.ts'

export interface LmStudioLoadedModel {
  id: string
  name?: string
  contextWindow?: number
  maxTokens?: number
  state?: 'loaded' | 'not-loaded'
  vision?: boolean
}

export class ListingCache {
  private entry: { expiresAt: number; listing: LmStudioLoadedModel[] } | undefined
  private inflight: { generation: number; promise: Promise<LmStudioLoadedModel[]> } | undefined
  private generation = 0
  private hits = 0
  private misses = 0

  constructor(
    private readonly fetcher: () => Promise<LmStudioLoadedModel[]>,
    private readonly ttlMs: () => number,
  ) {}

  async get(): Promise<LmStudioLoadedModel[]> {
    if (this.entry !== undefined && this.entry.expiresAt > Date.now()) {
      this.hits++
      metrics.cacheHits.inc({ outcome: 'hit' })
      return this.entry.listing
    }
    if (this.inflight !== undefined && this.inflight.generation === this.generation) {
      return this.inflight.promise
    }
    this.misses++
    metrics.cacheHits.inc({ outcome: 'miss' })
    const generation = this.generation
    const promise = (async () => {
      try {
        const fresh = await this.fetcher()
        if (generation === this.generation) {
          const ttl = this.ttlMs()
          this.entry = { expiresAt: ttl > 0 ? Date.now() + ttl : Number.POSITIVE_INFINITY, listing: fresh }
        }
        return fresh
      } finally {
        if (this.inflight?.promise === promise) this.inflight = undefined
      }
    })()
    this.inflight = { generation, promise }
    return promise
  }

  /** The cached listing when still fresh, without probing. */
  peek(): LmStudioLoadedModel[] | undefined {
    return this.entry !== undefined && this.entry.expiresAt > Date.now() ? this.entry.listing : undefined
  }

  invalidate(): void {
    this.entry = undefined
    this.generation++
  }

  stats(): { hits: number; misses: number; cached: boolean } {
    return { hits: this.hits, misses: this.misses, cached: this.entry !== undefined }
  }
}
