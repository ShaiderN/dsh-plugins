/**
 * Plugin entry point for `dsh-localforge`.
 *
 * The plugin lives inside the dsh checkout at `plugins/dsh-localforge/`
 * and is linked into a profile via
 * `dsh plugin --profile web add link:./plugins/dsh-localforge`. Its
 * `cordis.patch.yml` declares a dormant bundle layer; this `apply`
 * function is what activates it.
 *
 * Responsibilities of this file:
 *  1. validate the user config (Schemastery);
 *  2. build per-request resolvers (config, credentials) for both the
 *     OpenAI route and the Anthropic route;
 *  3. construct the discovery cache, both adapters (OpenAI-compat and
 *     Anthropic-compat), the health check, and the metrics route;
 *  4. register everything on `ctx.llm` so the harness picks the routes
 *     up;
 *  5. install the settings section so the web UI's Models page writes
 *     the configuration the resolvers re-read on every operation.
 *
 * A change in the settings section (user edits `baseURL`, swaps the
 * API key, adds a model override, etc.) reaches the very next request
 * because the resolvers are thunks over a swap function (`setSource`).
 */
import { LlmError } from '@deepseek-ai/dsh-llm';
import { ConfigSchema } from "./config/schema.js";
import { ListingCache } from "./discovery/cache.js";
import { fetchListing } from "./discovery/fetcher.js";
import { ChatCompletionsAdapter } from "./adapter/chat-completions.js";
import { AnthropicMessagesAdapter } from "./adapter/anthropic-messages.js";
import { bindLogger, logger } from "./observability/log.js";
import { initMetrics, metricsRegistry } from "./observability/metrics.js";
import { HealthCheck } from "./observability/health.js";
import { buildReadDocumentTool, READ_DOCUMENT_TOOL_NAME } from "./document/tool.js";
/** The plugin's Cordis row id (must match `cordis.patch.yml`). */
export const name = 'llm-localforge';
/** Required service; `credentials`, `tools`, `connection` are optional and read on demand. */
export const inject = ['llm'];
/**
 * Exported so the Loader parses the row and keeps `.volatile()` fields live:
 * edits from the Models page / cordis.patch.yml reach the next request
 * without a remount (the old `settings.installSection` hook does not exist).
 */
export const Config = ConfigSchema;
const PROVIDERS = ['localforge', 'localforge-anthropic'];
const read = (v) => (v !== null && typeof v === 'object' && typeof v.get === 'function' ? v.get() : v);
export function apply(ctx, rawConfig) {
    ctx.effect(() => bindLogger(ctx.logger), 'localforge: logger');
    const config = (typeof rawConfig?.defaultConnection?.get === 'function'
        ? rawConfig
        : ConfigSchema(rawConfig));
    const snapshot = () => ({
        defaultConnection: read(config.defaultConnection),
        anthropicConnection: read(config.anthropicConnection),
        defaultContextWindow: read(config.defaultContextWindow),
        defaultMaxTokens: read(config.defaultMaxTokens),
        models: read(config.models),
        tokenizer: read(config.tokenizer),
        documents: read(config.documents),
    });
    const resolveConnFor = (protocol) => {
        const cfg = snapshot();
        const c = protocol === 'anthropic' ? cfg.anthropicConnection : cfg.defaultConnection;
        return {
            baseURL: c.baseURL,
            ...c.apiKeyEnv !== undefined ? { apiKeyEnv: c.apiKeyEnv } : {},
            requestTimeoutMs: c.requestTimeoutMs,
            streamIdleTimeoutMs: c.streamIdleTimeoutMs,
            discoveryTimeoutMs: c.discoveryTimeoutMs,
            listingCacheMs: c.listingCacheMs,
            maxConcurrentPerModel: c.maxConcurrentPerModel,
            retryPolicy: c.retryPolicy,
            defaultContextWindow: cfg.defaultContextWindow,
            defaultMaxTokens: cfg.defaultMaxTokens,
            documents: cfg.documents,
        };
    };
    const resolveApiKey = async (c) => {
        if (c.apiKeyEnv === undefined)
            return 'lm-studio'; // local servers accept any bearer
        const hit = await ctx.get('credentials')?.resolve(c.apiKeyEnv);
        const value = hit?.value;
        if (typeof value === 'string' && value.length > 0)
            return value;
        throw new LlmError(`no API key for ${String(c.apiKeyEnv)}; configure credentials or unset apiKeyEnv`, 'MISSING_CREDENTIAL');
    };
    const cacheFor = (protocol) => new ListingCache(async () => {
        const conn = resolveConnFor(protocol);
        const key = await resolveApiKey(conn).catch(() => 'lm-studio');
        return fetchListing(conn.baseURL, key, conn.discoveryTimeoutMs);
    }, () => resolveConnFor(protocol).listingCacheMs);
    const openaiCache = cacheFor('openai');
    const anthropicCache = cacheFor('anthropic');
    const shared = {
        resolveApiKey,
        resolveModels: () => snapshot().models,
        resolveEncoding: () => snapshot().tokenizer.encoding,
        resolveAttachments: () => ctx.get('attachments'),
    };
    const ccAdapter = new ChatCompletionsAdapter({ ...shared, resolveConn: () => resolveConnFor('openai'), cache: openaiCache });
    const anthAdapter = new AnthropicMessagesAdapter({ ...shared, resolveConn: () => resolveConnFor('anthropic'), cache: anthropicCache });
    // Provider directory (Models page). settingsNs must be this row's entry id.
    const settingsNs = ctx.fiber.entry?.options?.id ?? name;
    let currentError;
    const buildDirEntries = (error) => PROVIDERS.map(provider => ({
        provider,
        displayName: provider === 'localforge' ? 'LocalForge' : 'LocalForge (Anthropic)',
        settingsNs,
        settingsPath: [provider === 'localforge' ? 'defaultConnection' : 'anthropicConnection'],
        declared: false,
        defaultBaseURL: provider === 'localforge' ? 'http://localhost:1234/v1' : 'http://localhost:1234',
        ...error === undefined ? {} : { error },
    }));
    const dirHandle = ctx.llm.registerConfigurableProviders(buildDirEntries());
    const updateProviderError = (error) => {
        if (error === currentError)
            return;
        currentError = error;
        try {
            dirHandle.replace(buildDirEntries(error));
        }
        catch { /* registration may already be disposed */ }
    };
    ctx.llm.registerAdapter(['localforge'], ccAdapter);
    ctx.llm.registerAdapter(['localforge-anthropic'], anthAdapter);
    // One discovery for the namespace; the request's provider picks the protocol.
    ctx.llm.registerModelDiscovery(settingsNs, async (req, sig) => {
        const conn = resolveConnFor(req.provider === 'localforge-anthropic' ? 'anthropic' : 'openai');
        const baseURL = req.baseURL ?? conn.baseURL;
        const key = req.apiKey ?? await resolveApiKey(conn).catch(() => 'lm-studio');
        try {
            const models = await fetchListing(baseURL, key, conn.discoveryTimeoutMs, sig);
            updateProviderError(undefined);
            return models.map(m => ({
                id: m.id,
                ...m.contextWindow === undefined ? {} : { contextWindow: m.contextWindow },
                ...m.vision === undefined ? {} : { inputModalities: m.vision ? ['text', 'image'] : ['text'] },
            }));
        }
        catch (err) {
            updateProviderError(err instanceof Error ? err.message : String(err));
            throw err;
        }
    });
    let hc;
    if (config.healthCheck.enabled) {
        hc = new HealthCheck(() => resolveConnFor('openai').baseURL, () => resolveApiKey(resolveConnFor('openai')).catch(() => 'lm-studio'), config.healthCheck.intervalMs, (healthy, errMsg) => {
            updateProviderError(healthy ? undefined : errMsg);
            logger.info({ healthy }, 'localforge health changed');
        });
        const check = hc;
        ctx.effect(() => { check.start(); return () => check.stop(); }, 'localforge: health check');
    }
    // Volatile settings changed: drop listings so the next request sees the new endpoint.
    ctx.on('loader/volatile-update', (() => {
        openaiCache.invalidate();
        anthropicCache.invalidate();
        hc?.probeNow();
    }));
    // localforge_read_document — only offered on LocalForge model steps; other
    // providers have DSH's own read/read_image tools, and an extra schema there
    // costs tokens on every request.
    if (snapshot().documents.enabled) {
        ctx.inject(['tools'], (child) => {
            const tools = child.tools;
            if (tools === undefined)
                return;
            tools.register(buildReadDocumentTool(() => snapshot().documents), {
                when: ({ modelSelection }) => PROVIDERS.includes(modelSelection.provider ?? ''),
            });
            logger.debug({ tool: READ_DOCUMENT_TOOL_NAME }, 'localforge document tool registered');
        });
    }
    // Prometheus metrics (opt-in), served on the authenticated API channel.
    if (config.metrics.enabled) {
        ctx.effect(() => {
            let dispose;
            let closed = false;
            void initMetrics(config.metrics.prefix).then((d) => { if (closed)
                d();
            else
                dispose = d; });
            return () => { closed = true; dispose?.(); };
        }, 'localforge: metrics');
        ctx.inject(['connection'], (child) => {
            const connection = child;
            connection.effect(() => connection.connection.fetch.register({
                path: '/api/localforge/metrics',
                methods: ['GET'],
                requestBody: 'buffered',
                fetch: async () => {
                    const reg = metricsRegistry();
                    return reg === undefined
                        ? new Response('metrics starting', { status: 503 })
                        : new Response(await reg.metrics(), { headers: { 'content-type': reg.contentType } });
                },
            }));
        });
    }
    logger.info({ openai: resolveConnFor('openai').baseURL, anthropic: resolveConnFor('anthropic').baseURL }, 'localforge plugin applied');
}
// Public re-exports for tests and consumers
export { ChatCompletionsAdapter } from "./adapter/chat-completions.js";
export { AnthropicMessagesAdapter } from "./adapter/anthropic-messages.js";
export { ListingCache } from "./discovery/cache.js";
export { fetchListing } from "./discovery/fetcher.js";
export { ensureLoaded } from "./discovery/autoload.js";
export { Semaphore } from "./lifecycle/semaphore.js";
export { streamWithFallback } from "./lifecycle/fallback.js";
export { applyReasoningBudget, supportsReasoningEffort } from "./lifecycle/reasoning.js";
export { estimateInputTokens, fitsContext, } from "./lifecycle/token-estimator.js";
export { createTokenizer, counterFor, } from "./lifecycle/tokenizer.js";
export { applyPreset, SamplingPresets } from "./config/presets.js";
export { translate, mapFinishReason, mapUsage } from "./streaming/translate.js";
export { translateAnthropic } from "./streaming/anthropic-translate.js";
export { parseSse, DONE } from "./streaming/sse.js";
export { parseAnthropicSse } from "./streaming/anthropic-sse.js";
export { serializeRequest, serializeMessages, } from "./streaming/serialize.js";
export { serializeAnthropicRequest } from "./streaming/anthropic-serialize.js";
export { classifyDocumentPath, detectImageMediaType, extractPdfPureJs, extractPdfFile, extractImageFile, expandDocumentOrImagePath, expandTextWithLocalDocuments, inspectLocalPathOrDirectory, } from "./document/pdf-and-image.js";
export { buildReadDocumentTool, readDocumentForTool, visionAttachMarker, READ_DOCUMENT_TOOL_NAME, } from "./document/tool.js";
export { metricsRegistry } from "./observability/metrics.js";
export { logger } from "./observability/log.js";
