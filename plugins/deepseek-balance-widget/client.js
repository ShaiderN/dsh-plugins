window.__ModuleLoader__.load({
  id: '@local/deepseek-balance-widget',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const dicts = {
      en: {
        title: 'DeepSeek balance', loading: 'Loading balance…', signedOut: 'Sign in to your DeepSeek account to see the balance.',
        unavailable: 'Balance unavailable', refresh: 'Refresh balance', none: 'No wallets found', bonus: 'bonus', footer: 'DeepSeek Platform · updates every minute',
      },
      ru: {
        title: 'Баланс DeepSeek', loading: 'Загружаю баланс…', signedOut: 'Войдите в аккаунт DeepSeek, чтобы увидеть баланс.',
        unavailable: 'Баланс недоступен', refresh: 'Обновить баланс', none: 'Кошельки не найдены', bonus: 'бонус', footer: 'DeepSeek Platform · обновление каждую минуту',
      },
    };

    function createWidget(ctx) {
      const readLocale = () => {
        try { return (ctx.locale && ctx.locale.getSnapshot().active) || 'en'; } catch (_) { return 'en'; }
      };
      const subscribeLocale = (fn) => {
        try { return ctx.locale ? ctx.locale.subscribe(fn) : () => {}; } catch (_) { return () => {}; }
      };

      async function fetchBalance(locale) {
        const account = ctx.remote && ctx.remote.account;
        if (!account || typeof account.getBalance !== 'function') throw new Error('account remote is not available');
        const result = await account.getBalance({
          version: '0.2.2-rc.5', locale,
          timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60,
        });
        // Remote calls resolve to { ok, value } envelopes.
        let value = result;
        if (result && typeof result === 'object' && 'ok' in result) {
          if (!result.ok) throw new Error((result.error && (result.error.message || result.error.code)) || 'request failed');
          value = result.value;
        }
        if (value === null || value === undefined) return { signedOut: true };
        if (value.status !== 'ready') throw new Error(value.status || 'failed');
        return {
          wallets: Array.isArray(value.value) ? value.value : [],
          bonusWallets: Array.isArray(value.bonusWallets) ? value.bonusWallets : [],
        };
      }

      return function DeepSeekBalanceWidget() {
        const locale = React.useSyncExternalStore(subscribeLocale, readLocale, readLocale);
        const text = String(locale).toLowerCase().startsWith('ru') ? dicts.ru : dicts.en;
        const [state, setState] = React.useState({ loading: true });
        const [busy, setBusy] = React.useState(false);
        const alive = React.useRef(true);
        const sectionRef = React.useRef(null);

        // sidebar.footer.action lays its entries out in a row; stack them vertically
        // so this widget sits under the LLMGate widget. Restored on unmount.
        React.useLayoutEffect(() => {
          let el = sectionRef.current && sectionRef.current.parentElement;
          while (el && el !== document.body) {
            if (window.getComputedStyle(el).display.includes('flex')) break;
            el = el.parentElement;
          }
          if (!el || el === document.body) return undefined;
          const previous = el.style.flexDirection;
          el.style.flexDirection = 'column';
          return () => { el.style.flexDirection = previous; };
        }, []);

        const load = React.useCallback(async () => {
          try {
            const next = await fetchBalance(locale);
            if (alive.current) setState({ ...next, loading: false });
          } catch (error) {
            if (alive.current) setState({ loading: false, error: (error && error.message) || String(error) });
          }
        }, [locale]);

        React.useEffect(() => {
          alive.current = true;
          load();
          const timer = window.setInterval(load, 60000);
          return () => { alive.current = false; window.clearInterval(timer); };
        }, [load]);

        const refresh = async () => {
          if (busy) return;
          setBusy(true);
          try { await load(); } finally { if (alive.current) setBusy(false); }
        };

        const textColor = 'var(--dsw-alias-text-primary, currentColor)';
        const muted = 'var(--dsw-alias-text-secondary, #777)';
        const line = 'var(--dsw-alias-border, rgba(127,127,127,.2))';
        const panel = 'var(--dsw-alias-surface, transparent)';
        const buttonStyle = { border: 0, padding: '3px 5px', background: 'transparent', color: muted, cursor: busy ? 'wait' : 'pointer', font: 'inherit', fontSize: 11 };
        const wrapper = { width: '100%', maxWidth: 430, margin: '0 auto 8px', boxSizing: 'border-box', padding: '7px 10px 8px', border: `1px solid ${line}`, borderRadius: 7, background: panel, color: textColor, fontFamily: 'inherit', fontSize: 12, lineHeight: 1.35 };
        const row = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 };
        const refreshButton = h('button', { type: 'button', style: buttonStyle, onClick: refresh, disabled: busy, title: text.refresh, 'aria-label': text.refresh }, busy ? '…' : '↻');

        const format = (wallet) => {
          const n = Number(wallet.balance);
          if (!Number.isFinite(n)) return `${wallet.balance} ${wallet.currency}`;
          try {
            return new Intl.NumberFormat(locale, { style: 'currency', currency: wallet.currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
          } catch (_) { return `${n.toFixed(2)} ${wallet.currency}`; }
        };

        let body;
        if (state.loading && !state.wallets) body = h('div', { style: row }, h('span', { style: { color: muted } }, text.loading), refreshButton);
        else if (state.signedOut) body = h('div', { style: row }, h('span', { style: { color: muted } }, text.signedOut), refreshButton);
        else if (state.error) body = h('div', { style: row }, h('span', { style: { color: muted }, title: state.error }, `${text.unavailable} · ${state.error}`), refreshButton);
        else {
          const items = [
            ...state.wallets.map((w, i) => ({ key: `m${i}`, label: w.currency, value: format(w), main: true })),
            ...state.bonusWallets.map((w, i) => ({ key: `b${i}`, label: `${w.currency} · ${text.bonus}`, value: format(w), main: false })),
          ];
          body = h(React.Fragment, null,
            h('div', { style: row },
              h('div', { style: { minWidth: 0, display: 'flex', flexWrap: 'wrap', gap: '2px 10px' } },
                items.length
                  ? items.filter((i) => i.main).map((i) => h('span', { key: i.key, style: { fontWeight: 600, fontVariantNumeric: 'tabular-nums' } }, i.value))
                  : h('span', { style: { color: muted } }, text.none)),
              refreshButton),
            ...items.filter((i) => !i.main).map((i) => h('div', { key: i.key, style: { ...row, marginTop: 2 } },
              h('span', { style: { color: muted } }, i.label),
              h('span', { style: { fontVariantNumeric: 'tabular-nums' } }, i.value))),
            h('div', { style: { color: muted, fontSize: 10, marginTop: 2 } }, text.footer));
        }

        return h('section', { ref: sectionRef, style: wrapper, 'aria-label': text.title },
          h('div', { style: { color: muted, marginBottom: 3, fontSize: 11 } }, text.title), body);
      };
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.account'],
      apply(ctx) {
        const Widget = createWidget(ctx);
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action', id: 'deepseek-balance-widget', order: 101,
        }, Widget));
      },
    };
  },
});
