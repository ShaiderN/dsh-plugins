/**
 * A counting semaphore with `acquire`/`release` and abort-aware waiting.
 *
 * Used to serialize concurrent stream calls against one model on LM Studio,
 * which is fragile under heavy parallelism on quantized small models.
 *
 * Fix: the abort listener is now removed when a waiter receives its permit
 * (previously it stayed attached to the caller's signal for its lifetime).
 */
export class Semaphore {
    capacity;
    available;
    waiters = [];
    constructor(capacity) {
        this.capacity = capacity;
        if (!Number.isInteger(capacity) || capacity < 1) {
            throw new RangeError(`Semaphore capacity must be a positive integer, got ${capacity}`);
        }
        this.available = capacity;
    }
    /** True when no permit is held and nobody waits (safe to discard). */
    get idle() {
        return this.available === this.capacity && this.waiters.length === 0;
    }
    async acquire(signal) {
        if (signal?.aborted)
            throw new DOMException('aborted', 'AbortError');
        if (this.available > 0) {
            this.available--;
            return;
        }
        return new Promise((resolve, reject) => {
            const onAbort = () => {
                const i = this.waiters.indexOf(waiter);
                if (i >= 0)
                    this.waiters.splice(i, 1);
                reject(new DOMException('aborted', 'AbortError'));
            };
            const waiter = {
                resolve: () => {
                    signal?.removeEventListener('abort', onAbort);
                    resolve();
                },
            };
            this.waiters.push(waiter);
            signal?.addEventListener('abort', onAbort, { once: true });
        });
    }
    /** Release one permit, handing it FIFO to the next waiter when one is queued. */
    release() {
        const next = this.waiters.shift();
        if (next !== undefined) {
            next.resolve();
            return;
        }
        if (this.available < this.capacity)
            this.available++;
    }
}
