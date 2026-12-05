window.__ModuleLoader__.load({
  id: '@local/deepseek-balance-widget',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    // Balance polling cadence. The price-window tag below re-renders on its own
    // at every price change, so it does not wait for this poll.
    const REFRESH_MS = 5 * 60 * 1000;

    const dicts = {
      en: {
        title: 'DeepSeek balance', loading: 'Loading balance…', signedOut: 'Sign in to your DeepSeek account to see the balance.',
        unavailable: 'Balance unavailable', refresh: 'Refresh balance', none: 'No wallets found', bonus: 'bonus',
        peak: 'PEAK', offPeak: 'OFF-PEAK',
        peakNote: 'PEAK is full price, OFF-PEAK is half price. Peak windows (MSK): 04:00–07:00 and 09:00–13:00, Monday to Friday. Everything else — the rest of the day, whole weekends and Chinese public holidays — is off-peak.',
        footer: 'DeepSeek Platform · updates every 5 minutes',
      },
      ru: {
        title: 'Баланс DeepSeek', loading: 'Загружаю баланс…', signedOut: 'Войдите в аккаунт DeepSeek, чтобы увидеть баланс.',
        unavailable: 'Баланс недоступен', refresh: 'Обновить баланс', none: 'Кошельки не найдены', bonus: 'бонус',
        peak: 'PEAK', offPeak: 'OFF-PEAK',
        peakNote: 'PEAK — полная цена, OFF-PEAK — половина цены. Пиковые часы (МСК): 04:00–07:00 и 09:00–13:00 по будням. В остальное время, по выходным и в праздники КНР действует OFF-PEAK.',
        footer: 'DeepSeek Platform · обновление каждые 5 минут',
      },
    };

    // >>> deepseek pricing window
    // DeepSeek bills PEAK prices on weekdays and OFF-PEAK (half price) the rest
    // of the time, including whole weekends and Chinese public holidays.
    // Peak windows are 01:00-04:00 and 06:00-10:00 UTC, i.e. 04:00-07:00 and
    // 09:00-13:00 Moscow time. Moscow keeps UTC+3 all year, so a fixed offset is
    // exact here and no time-zone database is needed.
    // Source: https://api-docs.deepseek.com/quick_start/pricing
    const PRICING_OFFSET_MS = 3 * 60 * 60 * 1000;
    const PRICING_EDGE_HOURS = [4, 7, 9, 13];
    const PEAK_WINDOWS = [[4 * 60, 7 * 60], [9 * 60, 13 * 60]];
    // Chinese public holidays per the State Council. They are off-peak in full.
    // Update this table each November, when the next year's schedule is
    // published; years outside the table fall back to plain weekdays.
    const HOLIDAY_RANGES = [
      '2026-01-01..2026-01-03', // New Year
      '2026-02-15..2026-02-23', // Spring Festival
      '2026-04-04..2026-04-06', // Qingming
      '2026-05-01..2026-05-05', // Labour Day
      '2026-06-19..2026-06-21', // Dragon Boat
      '2026-09-25..2026-09-27', // Mid-Autumn
      '2026-10-01..2026-10-07', // National Day
      '2027-01-01..2027-01-03', // New Year
      '2027-02-05..2027-02-13', // Spring Festival
      '2027-04-03..2027-04-05', // Qingming
      '2027-05-01..2027-05-05', // Labour Day
      '2027-06-09..2027-06-09', // Dragon Boat
      '2027-09-15..2027-09-15', // Mid-Autumn
      '2027-10-01..2027-10-07', // National Day
    ];
    const DAY_MS = 24 * 60 * 60 * 1000;
    const MINUTE_MS = 60 * 1000;
    const HOLIDAYS = new Set();
    for (const range of HOLIDAY_RANGES) {
      const bounds = String(range).split('..');
      const first = Date.parse(`${bounds[0]}T00:00:00Z`);
      const last = Date.parse(`${bounds[1] || bounds[0]}T00:00:00Z`);
      if (!Number.isFinite(first) || !Number.isFinite(last)) continue;
      for (let t = first; t <= last; t += DAY_MS) HOLIDAYS.add(new Date(t).toISOString().slice(0, 10));
    }

    // Moscow wall clock of an instant, read off a UTC-shifted date.
    const moscowWall = (ms) => {
      const shifted = new Date(ms + PRICING_OFFSET_MS);
      return {
        date: shifted.toISOString().slice(0, 10),
        weekday: shifted.getUTCDay(),
        minutes: shifted.getUTCHours() * 60 + shifted.getUTCMinutes(),
      };
    };

    // Peak pricing needs a Moscow weekday that is not a Chinese public holiday,
    // inside one of the two windows. Peak windows fall between 04:00 and 13:00
    // Moscow time, where the Moscow and Beijing calendar dates are the same, so
    // the Moscow date matches the State Council table directly.
    function isPeakAt(ms) {
      const wall = moscowWall(ms);
      if (wall.weekday === 0 || wall.weekday === 6) return false;
      if (HOLIDAYS.has(wall.date)) return false;
      for (const window of PEAK_WINDOWS) {
        if (wall.minutes >= window[0] && wall.minutes < window[1]) return true;
      }
      return false;
    }

    // The single peak or off-peak stretch that contains `ms`: when it started
    // and when the price next changes. Price changes only ever land on one of
    // the four Moscow clock times above: the weekend and holiday date switch
    // happens at 19:00 Moscow time, where pricing is off-peak either way.
    function pricingWindow(ms) {
      const peak = isPeakAt(ms);
      const midnight = Math.floor((ms + PRICING_OFFSET_MS) / DAY_MS) * DAY_MS - PRICING_OFFSET_MS;
      let start = null;
      let end = null;
      // Longest single stretch is a National Day week glued to a weekend, so
      // two weeks either way is enough to close the interval.
      for (let day = -16; day <= 16; day += 1) {
        for (const hour of PRICING_EDGE_HOURS) {
          const edge = midnight + day * DAY_MS + hour * 60 * 60 * 1000;
          if (isPeakAt(edge) === isPeakAt(edge - MINUTE_MS)) continue;
          if (edge <= ms) { if (start === null || edge > start) start = edge; }
          else if (end === null || edge < end) end = edge;
        }
      }
      return { peak, start: start === null ? ms : start, end: end === null ? ms : end };
    }

    const pad2 = (value) => String(value).padStart(2, '0');
    const clockText = (wall) => `${pad2(Math.floor(wall.minutes / 60))}:${pad2(wall.minutes % 60)}`;

    function weekdayText(wall, locale) {
      try {
        return new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${wall.date}T12:00:00Z`));
      } catch (_) { return wall.date.slice(5); }
    }

    // "04:00–07:00" inside one day, and a weekday-qualified range when the
    // stretch crosses midnight or a weekend, e.g. "13:00 Fri–04:00 Mon".
    function pricingRange(window, locale) {
      const from = moscowWall(window.start);
      const to = moscowWall(window.end);
      return from.date === to.date
        ? `${clockText(from)}–${clockText(to)}`
        : `${clockText(from)} ${weekdayText(from, locale)}–${clockText(to)} ${weekdayText(to, locale)}`;
    }
    // <<< deepseek pricing window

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
        const [pricing, setPricing] = React.useState(() => pricingWindow(Date.now()));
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

        // The price window flips exactly at its edges and after the tab slept,
        // so re-render then, not on the slow balance poll.
        React.useEffect(() => {
          let timer = 0;
          const sync = () => {
            const now = Date.now();
            const next = pricingWindow(now);
            setPricing(next);
            timer = window.setTimeout(sync, Math.max(1000, next.end - now + 1000));
          };
          const wake = () => { window.clearTimeout(timer); sync(); };
          sync();
          window.addEventListener('focus', wake);
          document.addEventListener('visibilitychange', wake);
          return () => {
            window.clearTimeout(timer);
            window.removeEventListener('focus', wake);
            document.removeEventListener('visibilitychange', wake);
          };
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
          const timer = window.setInterval(load, REFRESH_MS);
          return () => { alive.current = false; window.clearInterval(timer); };
        }, [load]);

        const refresh = async () => {
          if (busy) return;
          setBusy(true);
          try { await load(); } finally { if (alive.current) setBusy(false); }
        };

        const textColor = 'var(--dsw-alias-label-primary, currentColor)';
        const muted = 'var(--dsw-alias-label-secondary, #777)';
        const line = 'var(--dsw-alias-border-l1, rgba(127,127,127,.2))';
        const panel = 'transparent';
        const cheap = 'var(--dsw-alias-state-success-primary, #2e7d32)';
        const pricey = 'var(--dsw-alias-state-warn-primary, #a15c00)';
        const buttonStyle = { border: 0, padding: '3px 5px', background: 'transparent', color: muted, cursor: busy ? 'wait' : 'pointer', font: 'inherit', fontSize: 11 };
        const wrapper = { width: '100%', maxWidth: 430, margin: '0 auto 8px', boxSizing: 'border-box', padding: '7px 10px 8px', border: `1px solid ${line}`, borderRadius: 7, background: panel, color: textColor, fontFamily: 'inherit', fontSize: 12, lineHeight: 1.35 };
        const row = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 };
        const labelStyle = { color: muted, minWidth: 0 };
        const valueStyle = { fontVariantNumeric: 'tabular-nums', flexShrink: 0 };
        // The state tokens are fill-grade colours in the light theme, too light
        // for 12px text, so the words keep the readable secondary label colour
        // and the small dot carries the green/amber signal.
        const stateDot = { display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: pricing.peak ? pricey : cheap, marginRight: 5, verticalAlign: 'middle' };
        const periodStyle = { color: muted, fontWeight: 600 };
        const rangeStyle = { color: muted, whiteSpace: 'nowrap' };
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
          const periodName = pricing.peak ? text.peak : text.offPeak;
          const periodRange = pricingRange(pricing, locale);
          const items = [
            ...state.wallets.map((w, i) => ({ key: `m${i}`, label: w.currency, value: format(w), main: true })),
            ...state.bonusWallets.map((w, i) => ({
              key: `b${i}`, label: `${w.currency} · ${text.bonus}`, value: format(w), main: false,
              // The price window belongs to the account, not to one wallet, so
              // only the first bonus row carries it.
              tag: i === 0,
            })),
          ];
          body = h(React.Fragment, null,
            h('div', { style: row },
              h('div', { style: { minWidth: 0, display: 'flex', flexWrap: 'wrap', gap: '2px 10px' } },
                items.length
                  ? items.filter((i) => i.main).map((i) => h('span', { key: i.key, style: { fontWeight: 600, fontVariantNumeric: 'tabular-nums' } }, i.value))
                  : h('span', { style: { color: muted } }, text.none)),
              refreshButton),
            ...items.filter((i) => !i.main).map((i) => h('div', { key: i.key, style: { ...row, marginTop: 2 } },
              h('span', { style: labelStyle, title: i.tag ? text.peakNote : undefined },
                i.tag ? `${i.label} · ` : i.label,
                i.tag
                  ? h('span', null,
                    h('span', { style: stateDot, 'aria-hidden': 'true' }),
                    h('span', { style: periodStyle }, periodName),
                    ' ',
                    // The range wraps as a unit, so a narrow sidebar never
                    // splits "04:00" from "Mon".
                    h('span', { style: rangeStyle }, `(${periodRange})`))
                  : null),
              h('span', { style: valueStyle }, i.value))),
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
