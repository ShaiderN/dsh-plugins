window.__ModuleLoader__.load({
  id: '@local/chat-text-search',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    /** Plain text of one Chat node, or '' when the node carries no searchable text. */
    function nodeText(node) {
      const data = node && node.data;
      if (!data) return '';
      if (node.kind === 'user' || node.kind === 'steering' || node.kind === 'context' || node.kind === 'turn-trigger') {
        const content = Array.isArray(data.content) ? data.content : [];
        return content.filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n');
      }
      if (node.kind === 'assistant-step') {
        const blocks = Array.isArray(data.blocks) ? data.blocks : [];
        return blocks.filter((b) => b && (b.kind === 'text' || b.kind === 'reasoning') && typeof b.text === 'string').map((b) => b.text).join('\n');
      }
      return '';
    }

    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    /** Chat rows of one node inside the given conversation root. */
    function findRows(root, key) {
      return Array.from(root.querySelectorAll(`[data-chat-node-key="${CSS.escape(key)}"]`));
    }

    function isShown(element) {
      return element.isConnected && element.closest('[hidden]') === null && element.getBoundingClientRect().height > 0;
    }

    /**
     * Chat folds completed Turns and process groups with hidden="until-found" and
     * reopens them on `beforematch`, the browser find-in-page signal. Send the same
     * signal to every hidden ancestor, outermost first.
     */
    function revealAncestors(row) {
      const hidden = [];
      for (let el = row; el !== null; el = el.parentElement) {
        if (el.hasAttribute('hidden')) hidden.unshift(el);
      }
      for (const el of hidden) el.dispatchEvent(new Event('beforematch'));
      return hidden.length;
    }

    function highlight(row) {
      const style = row.style;
      const previous = { outline: style.outline, outlineOffset: style.outlineOffset, borderRadius: style.borderRadius, transition: style.transition };
      style.transition = 'outline-color 0.4s';
      style.outline = '2px solid var(--dsw-alias-brand-primary, currentColor)';
      style.outlineOffset = '4px';
      style.borderRadius = '8px';
      setTimeout(() => { Object.assign(style, previous); }, 2200);
    }

    /**
     * Load history through seq, reveal folded ancestors, and scroll the node's row
     * to the centre of the Chat scrollport.
     * @returns 'ok' | 'no-chat' | 'no-row'
     */
    async function jumpToNode({ root, key, seq, session, isCurrent }) {
      if (session && typeof session.loadThrough === 'function' && seq !== null) {
        try { await session.loadThrough(seq); } catch { /* the row lookup below reports the failure */ }
      }
      if (!isCurrent()) return 'stale';
      if (root.querySelector('[data-chat-flow]') === null) return 'no-chat';
      const deadline = Date.now() + 4000;
      let revealed = false;
      let row = null;
      while (Date.now() < deadline) {
        if (!isCurrent()) return 'stale';
        const rows = findRows(root, key);
        row = rows.find(isShown) || null;
        if (row !== null) break;
        if (!revealed && rows.length > 0) {
          for (const candidate of rows) revealAncestors(candidate);
          revealed = true;
        }
        await nextFrame();
      }
      if (row === null) return 'no-row';
      row.scrollIntoView({ block: 'center', behavior: 'auto' });
      // Reveal and fold transitions can still move layout; correct once they settle.
      await delay(revealed ? 350 : 120);
      if (!isCurrent()) return 'stale';
      const settled = findRows(root, key).find(isShown) || row;
      if (settled.isConnected) {
        settled.scrollIntoView({ block: 'center', behavior: 'smooth' });
        highlight(settled);
      }
      return 'ok';
    }

    function createSearch(getSessions) {
      return function ChatTextSearch(props) {
        const [open, setOpen] = React.useState(false);
        const [query, setQuery] = React.useState('');
        const [current, setCurrent] = React.useState(0);
        const [status, setStatus] = React.useState(null);
        const inputRef = React.useRef(null);
        const anchorRef = React.useRef(null);
        const jumpIdRef = React.useRef(0);
        const sessionId = props.sessionId;
        const chat = props.useChat((snapshot) => snapshot);
        const needle = query.trim().toLocaleLowerCase();
        const matches = React.useMemo(() => {
          if (!needle || !chat || !Array.isArray(chat.order)) return [];
          return chat.order.map((key) => chat.nodes.get(key))
            .filter((node) => node && nodeText(node).toLocaleLowerCase().includes(needle));
        }, [chat, needle]);
        const selectedIndex = matches.length ? Math.min(current, matches.length - 1) : 0;
        const selected = matches[selectedIndex];

        React.useEffect(() => { setCurrent(0); setQuery(''); setStatus(null); jumpIdRef.current++; }, [sessionId]);
        React.useEffect(() => { if (open && inputRef.current) inputRef.current.focus(); }, [open]);

        const jump = (node) => {
          if (!node) return;
          const id = ++jumpIdRef.current;
          const root = (anchorRef.current && (anchorRef.current.closest('[data-conversation-scroll]')
            || anchorRef.current.closest('[data-conversation-root]'))) || document;
          const binding = getSessions()?.binding?.(sessionId);
          const rawSeq = node.anchorSeq;
          const seq = Number.isSafeInteger(rawSeq) && rawSeq >= 0 ? rawSeq : null;
          setStatus({ kind: 'pending', text: 'Переход…' });
          jumpToNode({
            root, key: String(node.key), seq, session: binding && binding.session,
            isCurrent: () => jumpIdRef.current === id,
          }).then((result) => {
            if (jumpIdRef.current !== id) return;
            if (result === 'ok') setStatus(null);
            else if (result === 'no-chat') setStatus({ kind: 'error', text: 'Откройте вкладку Chat, чтобы перейти к сообщению.' });
            else if (result === 'no-row') setStatus({ kind: 'error', text: 'Сообщение не отображается в ленте Chat.' });
          }, () => {
            if (jumpIdRef.current === id) setStatus({ kind: 'error', text: 'Не удалось перейти к сообщению.' });
          });
        };

        const step = (delta) => {
          if (!matches.length) return;
          const next = (selectedIndex + delta + matches.length) % matches.length;
          setCurrent(next);
          jump(matches[next]);
        };

        const stop = (event) => { event.preventDefault(); event.stopPropagation(); };
        const buttonStyle = {
          border: '1px solid var(--dsw-alias-border-l1, currentColor)', background: 'transparent',
          color: 'var(--dsw-alias-label-primary, currentColor)', borderRadius: '6px',
          padding: '5px 8px', cursor: 'pointer', font: 'inherit',
        };
        const preview = selected ? nodeText(selected).replace(/\s+/g, ' ').trim() : '';
        const panel = open ? h('div', {
          style: { display: 'flex', flexDirection: 'column', gap: '7px', width: 'min(360px, 85vw)', padding: '8px', marginBottom: '5px', border: '1px solid var(--dsw-alias-border-l1, currentColor)', borderRadius: '8px', background: 'var(--dsw-alias-bg-layer-1, transparent)', color: 'var(--dsw-alias-label-primary, currentColor)' },
        },
          h('div', { style: { display: 'flex', gap: '5px', alignItems: 'center' } },
            h('input', {
              ref: inputRef, type: 'search', value: query, placeholder: 'Поиск в этом чате',
              'aria-label': 'Поиск текста в открытом чате',
              onChange: (event) => { setQuery(event.target.value); setCurrent(0); setStatus(null); },
              onKeyDown: (event) => {
                if (event.key === 'Enter') {
                  stop(event);
                  if (event.ctrlKey || event.metaKey) jump(selected);
                  else step(event.shiftKey ? -1 : 1);
                } else if (event.key === 'Escape') { stop(event); setOpen(false); }
              },
              style: { flex: 1, minWidth: 0, padding: '7px 9px', borderRadius: '6px', border: '1px solid var(--dsw-alias-border-l1, currentColor)', background: 'var(--dsw-alias-bg-layer-1, transparent)', color: 'inherit', font: 'inherit' },
            }),
            h('button', { type: 'button', style: buttonStyle, disabled: !matches.length, onClick: (e) => { stop(e); step(-1); }, 'aria-label': 'Предыдущее совпадение', title: 'Предыдущее (Shift+Enter)' }, '↑'),
            h('button', { type: 'button', style: buttonStyle, disabled: !matches.length, onClick: (e) => { stop(e); step(1); }, 'aria-label': 'Следующее совпадение', title: 'Следующее (Enter)' }, '↓'),
            h('button', { type: 'button', style: buttonStyle, onClick: (e) => { stop(e); setOpen(false); }, 'aria-label': 'Закрыть поиск' }, '×'),
          ),
          h('div', { role: 'status', 'aria-live': 'polite', style: { fontSize: '12px', color: 'var(--dsw-alias-label-secondary, currentColor)' } },
            query.trim() ? (matches.length ? `${selectedIndex + 1} из ${matches.length} в загруженной части чата` : 'Совпадений в загруженной части чата нет') : 'Введите текст для поиска'),
          selected ? h('button', {
            type: 'button', onClick: (e) => { stop(e); jump(selected); }, title: 'Перейти к сообщению (Ctrl+Enter)',
            style: { ...buttonStyle, textAlign: 'left', fontSize: '12px', lineHeight: 1.4, maxHeight: '60px', overflow: 'hidden' },
          }, preview.length > 160 ? `${preview.slice(0, 160)}…` : preview) : null,
          status ? h('div', { role: status.kind === 'error' ? 'alert' : 'status', style: { fontSize: '12px', color: status.kind === 'error' ? 'var(--dsw-alias-state-error-primary, #c44)' : 'var(--dsw-alias-label-secondary, currentColor)' } }, status.text) : null,
          h('div', { style: { fontSize: '11px', color: 'var(--dsw-alias-label-secondary, currentColor)' } }, 'Enter / Shift+Enter — следующее / предыдущее с переходом · Esc — закрыть'),
        ) : null;
        return h('div', { ref: anchorRef, style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end' } }, panel,
          h('button', { type: 'button', style: buttonStyle, onClick: (e) => { stop(e); setOpen((v) => !v); }, 'aria-expanded': open, 'aria-label': 'Найти в чате', title: 'Найти в чате' }, '⌕'));
      };
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        const ChatTextSearch = createSearch(() => ctx.get('sessions'));
        ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
          name: 'conversation.input.right', id: 'chat-text-search', order: -10,
        }, ChatTextSearch));
      },
    };
  },
});
