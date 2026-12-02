/**
 * Periodic health probe against the configured LM Studio baseURL.
 *
 * Emits transitions on `onChange` for downstream observability (logging,
 * metrics, UI status dot). Bounded by a 5s timeout per probe so a hung
 * server can't lock the timer.
 */
export class HealthCheck {
    resolveApiKey;
    intervalMs;
    onChange;
    timer;
    stopped = true;
    failures = 0;
    healthy = false;
    running = false;
    initialized = false;
    getBaseURL;
    constructor(baseURL, resolveApiKey, intervalMs, onChange) {
        this.resolveApiKey = resolveApiKey;
        this.intervalMs = intervalMs;
        this.onChange = onChange;
        this.getBaseURL = typeof baseURL === 'function' ? baseURL : () => baseURL;
    }
    start() {
        if (!this.stopped)
            return;
        this.stopped = false;
        void this.loop();
    }
    stop() {
        this.stopped = true;
        if (this.timer !== undefined)
            clearTimeout(this.timer);
        this.timer = undefined;
    }
    /** Probe, then reschedule: normal interval while healthy, exponential backoff (max 5 min) while down. */
    async loop() {
        await this.tick();
        if (this.stopped)
            return;
        const delay = this.healthy ? this.intervalMs : Math.min(this.intervalMs * 2 ** Math.min(this.failures, 6), 300_000);
        this.timer = setTimeout(() => void this.loop(), delay);
        this.timer.unref?.();
    }
    isHealthy() { return this.healthy; }
    probeNow() {
        this.failures = 0;
        void this.tick();
    }
    async tick() {
        if (this.running)
            return;
        this.running = true;
        const url = this.getBaseURL();
        try {
            const key = await this.resolveApiKey();
            const r = await fetch(`${url.replace(/\/+$/, '')}/models`, {
                headers: { authorization: `Bearer ${key}` },
                signal: AbortSignal.timeout(5_000),
            });
            const next = r.ok;
            await r.body?.cancel().catch(() => { });
            this.failures = next ? 0 : this.failures + 1;
            if (!this.initialized || next !== this.healthy) {
                this.initialized = true;
                this.healthy = next;
                const errMsg = next
                    ? undefined
                    : `LM Studio server at ${url} returned HTTP ${r.status}.`;
                try {
                    this.onChange(next, errMsg);
                }
                catch { /* swallow observer errors */ }
            }
        }
        catch {
            this.failures++;
            if (!this.initialized || this.healthy) {
                this.initialized = true;
                this.healthy = false;
                const errMsg = `Cannot reach LM Studio server at ${url}. Start the Local Server in LM Studio or run "lms server start".`;
                try {
                    this.onChange(false, errMsg);
                }
                catch { /* same */ }
            }
        }
        finally {
            this.running = false;
        }
    }
}
