window.__ModuleLoader__.load({
  id: '@local/llmgate-spend-widget',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const ROUTE = 'api/llmgate-spend/key-info';
    const POLL_MS = 60000;
    const LEGACY_STORAGE_KEY = 'llmgate-spend-widget:v1';

    const dicts = {
      en: {
        title: 'LLMGate spend', loading: 'Loading spend…', refresh: 'Refresh spend', of: 'of',
        unavailable: 'Spend unavailable', notConfigured: 'Add the LLMGATE_API_KEY credential to see LLMGate spend.',
        timeout: 'request timed out', network: 'network error', noSpend: 'response has no spend field',
        resets: 'resets', updated: 'updated', perDay: 'per day', perPeriod: 'per',
      },
      ru: {
        title: 'Расходы LLMGate', loading: 'Загружаю расходы…', refresh: 'Обновить', of: 'из',
        unavailable: 'Расходы недоступны', notConfigured: 'Добавьте учётные данные LLMGATE_API_KEY, чтобы видеть расходы LLMGate.',
        timeout: 'истекло время ожидания', network: 'ошибка сети', noSpend: 'в ответе нет поля spend',
        resets: 'сброс', updated: 'обновлено', perDay: 'в день', perPeriod: 'за',
      },
    };

    async function fetchSpend(force) {
      const response = await fetch(force ? `${ROUTE}?force=1` : ROUTE, {
        credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' },
      });
      let body = null;
      try { body = await response.json(); } catch (_) { /* non-JSON error page */ }
      if (response.ok && body) return { data: body };
      if (body && body.error === 'not-configured') return { notConfigured: true };
      return { error: (body && (body.error === 'upstream' ? `HTTP ${body.upstreamStatus}` : body.error)) || `HTTP ${response.status}` };
    }

    function createWidget(ctx) {
      const readLocale = () => { try { return (ctx.locale && ctx.locale.getSnapshot().active) || 'en'; } catch (_) { return 'en'; } };
      const subscribeLocale = (fn) => { try { return ctx.locale ? ctx.locale.subscribe(fn) : () => {}; } catch (_) { return () => {}; } };

      return function LlmgateSpendWidget() {
        const locale = React.useSyncExternalStore(subscribeLocale, readLocale, readLocale);
        const text = String(locale).toLowerCase().startsWith('ru') ? dicts.ru : dicts.en;
        const [state, setState] = React.useState({ loading: true });
        const [busy, setBusy] = React.useState(false);
        const alive = React.useRef(true);
        const running = React.useRef(false);

        const load = React.useCallback(async (force) => {
          if (running.current) return;
          running.current = true;
          try {
            const next = await fetchSpend(force);
            if (alive.current) setState((prev) => (next.error && prev.data ? { ...prev, stale: next.error } : { ...next, loading: false }));
          } catch (error) {
            if (alive.current) setState((prev) => (prev.data ? { ...prev, stale: String(error && error.message || error) } : { loading: false, error: String(error && error.message || error) }));
          } finally { running.current = false; }
        }, []);

        React.useEffect(() => {
          alive.current = true;
          // The old version kept the raw API key in localStorage; drop it.
          try { window.localStorage.removeItem(LEGACY_STORAGE_KEY); } catch (_) {}
          load(false);
          // Poll only while the page is visible; refresh as soon as it becomes visible again.
          const tick = () => { if (document.visibilityState === 'visible') load(false); };
          const timer = window.setInterval(tick, POLL_MS);
          document.addEventListener('visibilitychange', tick);
          return () => { alive.current = false; window.clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
        }, [load]);

        const refresh = async () => {
          if (busy) return;
          setBusy(true);
          try { await load(true); } finally { if (alive.current) setBusy(false); }
        };

        const money = (value) => {
          const abs = Math.abs(value);
          return new Intl.NumberFormat(locale, {
            style: 'currency', currency: 'USD',
            minimumFractionDigits: 2, maximumFractionDigits: abs > 0 && abs < 1 ? 4 : 2,
          }).format(value);
        };
        const timeOf = (iso) => {
          const d = iso ? new Date(iso) : null;
          if (!d || Number.isNaN(d.getTime())) return '';
          const sameDay = d.toDateString() === new Date().toDateString();
          return new Intl.DateTimeFormat(locale, sameDay ? { hour: '2-digit', minute: '2-digit' } : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(d);
        };

        const textColor = 'var(--dsw-alias-label-primary, currentColor)';
        const muted = 'var(--dsw-alias-label-secondary, #777)';
        const line = 'var(--dsw-alias-border-l1, rgba(127,127,127,.2))';
        const panel = 'var(--dsw-alias-bg-layer-1, transparent)';
        const buttonStyle = { border: 0, padding: '3px 5px', background: 'transparent', color: muted, cursor: busy ? 'wait' : 'pointer', font: 'inherit', fontSize: 11 };
        const wrapper = { width: '100%', maxWidth: 430, margin: '0 auto 8px', boxSizing: 'border-box', padding: '7px 10px 8px', border: `1px solid ${line}`, borderRadius: 7, background: panel, color: textColor, fontFamily: 'inherit', fontSize: 12, lineHeight: 1.35 };
        const row = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 };
        const refreshButton = h('button', { type: 'button', style: buttonStyle, onClick: refresh, disabled: busy, title: text.refresh, 'aria-label': text.refresh }, busy ? '…' : '↻');
        const errorText = (code) => ({ timeout: text.timeout, network: text.network, 'no-spend': text.noSpend }[code] || code);

        let body;
        if (state.loading && !state.data) {
          body = h('div', { style: row }, h('span', { style: { color: muted } }, text.loading), refreshButton);
        } else if (state.notConfigured) {
          body = h('div', { style: row }, h('span', { style: { color: muted } }, text.notConfigured), refreshButton);
        } else if (state.error) {
          body = h('div', { style: row }, h('span', { style: { color: muted }, title: state.error }, `${text.unavailable} · ${errorText(state.error)}`), refreshButton);
        } else {
          const d = state.data;
          const max = d.maxBudget > 0 ? d.maxBudget : null;
          const ratio = max ? Math.min(100, Math.max(0, (d.spend / max) * 100)) : null;
          const barColor = ratio == null ? null
            : ratio >= 90 ? 'var(--dsw-alias-state-error-primary, #e5484d)'
            : ratio >= 70 ? 'var(--dsw-alias-state-warn-primary, #f5a524)'
            : 'var(--dsw-alias-brand-primary, #6c7cff)';
          const period = d.budgetDuration === '1d' ? text.perDay : d.budgetDuration ? `${text.perPeriod} ${d.budgetDuration}` : '';
          const footer = [
            d.keyAlias,
            d.budgetResetAt ? `${text.resets} ${timeOf(d.budgetResetAt)}` : '',
            state.stale ? `⚠ ${errorText(state.stale)}` : `${text.updated} ${timeOf(d.fetchedAt)}`,
          ].filter(Boolean).join(' · ');
          body = h(React.Fragment, null,
            h('div', { style: row },
              h('div', { style: { minWidth: 0, fontVariantNumeric: 'tabular-nums' } },
                h('span', { style: { fontWeight: 600 } }, money(d.spend)),
                max ? h('span', { style: { color: muted, marginLeft: 5 } }, `${text.of} ${money(max)}${period ? ` ${period}` : ''}`) : null,
                ratio != null ? h('span', { style: { color: muted, marginLeft: 5 } }, `· ${ratio.toFixed(0)}%`) : null),
              refreshButton),
            ratio != null ? h('div', {
              role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(ratio),
              style: { marginTop: 6, height: 5, borderRadius: 8, background: 'var(--dsw-alias-bg-layer-2, rgba(127,127,127,.14))', overflow: 'hidden' },
            }, h('div', { style: { width: `${ratio}%`, height: '100%', borderRadius: 8, background: barColor, transition: 'width .25s ease' } })) : null,
            h('div', { style: { color: muted, fontSize: 10, marginTop: ratio != null ? 4 : 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }, title: footer }, footer));
        }

        return h('section', { style: wrapper, 'aria-label': text.title },
          h('div', { style: { color: muted, marginBottom: 3, fontSize: 11 } }, text.title), body);
      };
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const Widget = createWidget(ctx);
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action', id: 'llmgate-spend-widget', order: 100,
        }, Widget));
      },
    };
  },
});
