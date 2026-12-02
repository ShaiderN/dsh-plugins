/**
 * Token counting via `gpt-tokenizer` (MIT, pure JS).
 *
 * Fixes over the original:
 *  - every encoding name mapped to the same default (`cl100k_base`) encoder,
 *    so `tokenizer.encoding` silently did nothing; each encoding now loads
 *    its own table (lazily, only when selected);
 *  - counts are memoized per text (bounded LRU). The pre-flight re-counts the
 *    whole conversation on every request; history blocks are identical from
 *    turn to turn, so only new text is actually encoded.
 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const modules = new Map();
function moduleFor(encoding) {
    let mod = modules.get(encoding);
    if (mod === undefined) {
        mod = require(`gpt-tokenizer/encoding/${encoding}`);
        modules.set(encoding, mod);
    }
    return mod;
}
/** Map a model id to an encoding (heuristic; override with `tokenizer.encoding`). */
function pickEncodingForModel(modelId) {
    const m = modelId.toLowerCase();
    if (/\bgpt-4o\b/.test(m))
        return 'o200k_base';
    if (/\bo[1-9]\b/.test(m))
        return 'o200k_base';
    if (/\bgpt-(?:5|oss)\b/.test(m))
        return 'o200k_base';
    // Qwen, Llama-3, Mistral, DeepSeek: cl100k_base is a close-enough approximation.
    return 'cl100k_base';
}
const MEMO_LIMIT = 4_096;
const MIN_MEMO_CHARS = 256;
const memos = new Map();
/** A memoized counter for one encoding. */
export function counterFor(encoding) {
    const mod = moduleFor(encoding);
    let memo = memos.get(encoding);
    if (memo === undefined) {
        memo = new Map();
        memos.set(encoding, memo);
    }
    const table = memo;
    const raw = (text) => (mod.countTokens !== undefined ? mod.countTokens(text) : mod.encode(text).length);
    return (text) => {
        if (text.length < MIN_MEMO_CHARS)
            return raw(text);
        const cached = table.get(text);
        if (cached !== undefined) {
            table.delete(text);
            table.set(text, cached); // refresh LRU position
            return cached;
        }
        const n = raw(text);
        table.set(text, n);
        if (table.size > MEMO_LIMIT) {
            const oldest = table.keys().next().value;
            if (oldest !== undefined)
                table.delete(oldest);
        }
        return n;
    };
}
export function createTokenizer(modelId, explicit) {
    const encoding = explicit ?? pickEncodingForModel(modelId);
    const mod = moduleFor(encoding);
    const count = counterFor(encoding);
    return {
        encoding,
        count,
        countMany: texts => texts.map(count),
        encode: text => mod.encode(text),
        decode: tokens => mod.decode([...tokens]),
        fits: (text, limit) => mod.isWithinTokenLimit(text, limit) !== false,
    };
}
/** Expose the heuristic for tests and consumers. */
export const _internal = { pickEncodingForModel };
