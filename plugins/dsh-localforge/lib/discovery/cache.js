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
import { metrics } from "../observability/metrics.js";
export class ListingCache {
    fetcher;
    ttlMs;
    entry;
    inflight;
    generation = 0;
    hits = 0;
    misses = 0;
    constructor(fetcher, ttlMs) {
        this.fetcher = fetcher;
        this.ttlMs = ttlMs;
    }
    async get() {
        if (this.entry !== undefined && this.entry.expiresAt > Date.now()) {
            this.hits++;
            metrics.cacheHits.inc({ outcome: 'hit' });
            return this.entry.listing;
        }
        if (this.inflight !== undefined && this.inflight.generation === this.generation) {
            return this.inflight.promise;
        }
        this.misses++;
        metrics.cacheHits.inc({ outcome: 'miss' });
        const generation = this.generation;
        const promise = (async () => {
            try {
                const fresh = await this.fetcher();
                if (generation === this.generation) {
                    const ttl = this.ttlMs();
                    this.entry = { expiresAt: ttl > 0 ? Date.now() + ttl : Number.POSITIVE_INFINITY, listing: fresh };
                }
                return fresh;
            }
            finally {
                if (this.inflight?.promise === promise)
                    this.inflight = undefined;
            }
        })();
        this.inflight = { generation, promise };
        return promise;
    }
    /** The cached listing when still fresh, without probing. */
    peek() {
        return this.entry !== undefined && this.entry.expiresAt > Date.now() ? this.entry.listing : undefined;
    }
    invalidate() {
        this.entry = undefined;
        this.generation++;
    }
    stats() {
        return { hits: this.hits, misses: this.misses, cached: this.entry !== undefined };
    }
}
