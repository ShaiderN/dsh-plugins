window.__ModuleLoader__.load({
  id: '@local/dsh-notepad',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useEffect, useMemo, useRef } = React;

    const NS = 'notepad';
    const PANEL_ID = 'notepad';
    const STORAGE_KEY = 'dsh-notepad:v1';
    const COLLAPSED_KEY = 'dsh-notepad:list-collapsed';

    const en = {
      panel: 'Notepad',
      title: 'Notepad',
      newNote: 'New note',
      search: 'Search notes',
      empty: 'No notes yet. Create the first one.',
      noMatches: 'Nothing found',
      untitled: 'Untitled',
      titlePlaceholder: 'Title',
      bodyPlaceholder: 'Start typing…',
      delete: 'Delete',
      confirmDelete: 'Delete this note?',
      cancel: 'Cancel',
      saved: 'Saved',
      selectHint: 'Select a note or create a new one',
      chars: 'characters',
      hideList: 'Hide notes list',
      showList: 'Show notes list',
    };
    const ru = {
      panel: 'Блокнот',
      title: 'Блокнот',
      newNote: 'Новая заметка',
      search: 'Поиск по заметкам',
      empty: 'Заметок пока нет. Создайте первую.',
      noMatches: 'Ничего не найдено',
      untitled: 'Без названия',
      titlePlaceholder: 'Заголовок',
      bodyPlaceholder: 'Начните писать…',
      delete: 'Удалить',
      confirmDelete: 'Удалить эту заметку?',
      cancel: 'Отмена',
      saved: 'Сохранено',
      selectHint: 'Выберите заметку или создайте новую',
      chars: 'символов',
      hideList: 'Скрыть список заметок',
      showList: 'Показать список заметок',
    };

    function loadNotes() {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed.filter(n => n && typeof n.id === 'string') : [];
      } catch (_e) {
        return [];
      }
    }
    function saveNotes(notes) {
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(notes)); } catch (_e) { /* storage full or blocked */ }
    }
    function newId() {
      return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    }
    function formatDate(ts) {
      try {
        return new Date(ts).toLocaleString(undefined, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      } catch (_e) { return ''; }
    }

    const CSS = `
.dshnp-page{display:flex;flex-direction:column;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);font-size:14px;line-height:1.6;box-sizing:border-box}
.dshnp-head{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:28px clamp(24px,4vw,48px) 16px;flex:none}
[data-platform='darwin'] .dshnp-head{padding-top:calc(28px + var(--dsh-frame-top-clearance,0px))}
.dshnp-head-left{display:flex;align-items:center;gap:10px;min-width:0}
.dshnp-icon-btn{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;flex:none}
.dshnp-icon-btn:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.dshnp-head h1{margin:0;font-size:20px;line-height:28px;font-weight:500}
.dshnp-btn{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 14px;border-radius:16px;border:0;font:inherit;font-size:13px;line-height:20px;cursor:pointer;background:var(--dsw-alias-brand-primary);color:#fff;white-space:nowrap}
.dshnp-btn:hover{filter:brightness(1.08)}
.dshnp-dark .dshnp-btn-primary{color:#000}
.dshnp-btn-ghost{background:transparent;color:var(--dsw-alias-label-secondary);border:1px solid var(--dsw-alias-border-l1)}
.dshnp-btn-ghost:hover{background:var(--dsw-alias-bg-layer-2);filter:none}
.dshnp-btn-danger{background:var(--dsw-alias-state-error-primary)}
.dshnp-body{display:flex;flex:1;min-height:0;gap:16px;padding:0 clamp(24px,4vw,48px) 24px}
.dshnp-list{display:flex;flex-direction:column;width:280px;flex:none;min-height:0;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}
.dshnp-search{margin:10px;height:34px;box-sizing:border-box;padding:0 12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);color:inherit;font:inherit;font-size:13px;outline:none}
.dshnp-search:focus{border-color:var(--dsw-alias-brand-primary)}
.dshnp-items{flex:1;min-height:0;overflow:auto;padding:0 6px 6px}
.dshnp-item{display:block;width:100%;text-align:left;border:0;background:transparent;color:inherit;font:inherit;padding:8px 10px;border-radius:8px;cursor:pointer}
.dshnp-item:hover{background:var(--dsw-alias-bg-layer-2)}
.dshnp-item[aria-current='true']{background:var(--dsw-alias-bg-layer-2);box-shadow:inset 2px 0 0 var(--dsw-alias-brand-primary)}
.dshnp-item-title{display:block;font-size:14px;line-height:20px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dshnp-item-sub{display:block;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dshnp-empty{padding:16px 12px;color:var(--dsw-alias-label-secondary);font-size:13px}
.dshnp-editor{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}
.dshnp-editor-title{flex:none;border:0;border-bottom:1px solid var(--dsw-alias-border-l1);background:transparent;color:inherit;font:inherit;font-size:18px;font-weight:500;line-height:26px;padding:14px 18px;outline:none}
.dshnp-editor-text{flex:1;min-height:0;resize:none;border:0;background:transparent;color:inherit;font:inherit;font-size:14px;line-height:1.6;padding:14px 18px;outline:none}
.dshnp-editor-title::placeholder,.dshnp-editor-text::placeholder,.dshnp-search::placeholder{color:var(--dsw-alias-label-secondary)}
.dshnp-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex:none;padding:8px 12px 8px 18px;border-top:1px solid var(--dsw-alias-border-l1);font-size:12px;color:var(--dsw-alias-label-secondary)}
.dshnp-foot-actions{display:flex;align-items:center;gap:8px}
.dshnp-hint{display:flex;flex:1;align-items:center;justify-content:center;color:var(--dsw-alias-label-secondary);font-size:14px;padding:24px;text-align:center}
@media (max-width:767px){.dshnp-body{flex-direction:column}.dshnp-list{width:auto;max-height:40%}}
`;

    function NoteIcon({ size }) {
      const s = size || 18;
      return h('svg', {
        width: s, height: s, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true,
        stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
      },
      h('rect', { x: 5, y: 4, width: 14, height: 17, rx: 2.5 }),
      h('path', { d: 'M8.5 2.5v3M12 2.5v3M15.5 2.5v3M8.5 10h7M8.5 13.5h7M8.5 17h4' }));
    }

    function PanelIcon({ collapsed }) {
      return h('svg', { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('rect', { x: 3.5, y: 4.5, width: 17, height: 15, rx: 2.5 }),
        h('path', { d: 'M9.5 4.5v15' }),
        h('path', { d: collapsed ? 'M13.5 10l2 2-2 2' : 'M15.5 10l-2 2 2 2' }));
    }

    function PlusIcon() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', 'aria-hidden': true },
        h('path', { d: 'M12 5v14M5 12h14' }));
    }

    // Active color scheme ('light' | 'dark'), fed by the theme service in apply().
    const themeStore = (() => {
      let value = 'light';
      const listeners = new Set();
      return {
        get: () => value,
        set(next) {
          if (next === value) return;
          value = next;
          listeners.forEach(fn => fn());
        },
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      };
    })();

    function schemeOf(snapshot) {
      const s = snapshot && snapshot.active && snapshot.active.colorScheme;
      if (s === 'dark' || s === 'light') return s;
      return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }

    function makePage(fallbackT) {
      return function NotepadPage(props) {
        const t = typeof props.t === 'function' ? props.t : fallbackT;
        const [notes, setNotes] = useState(loadNotes);
        const [selectedId, setSelectedId] = useState(() => {
          const list = loadNotes();
          return list.length ? [...list].sort((a, b) => b.updatedAt - a.updatedAt)[0].id : null;
        });
        const [query, setQuery] = useState('');
        const [collapsed, setCollapsed] = useState(() => {
          try { return window.localStorage.getItem(COLLAPSED_KEY) === '1'; } catch (_e) { return false; }
        });
        const toggleCollapsed = () => setCollapsed(prev => {
          const next = !prev;
          try { window.localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0'); } catch (_e) { /* ignore */ }
          return next;
        });
        const [confirming, setConfirming] = useState(false);
        const textRef = useRef(null);

        useEffect(() => {
          const onStorage = (e) => { if (e.key === STORAGE_KEY) setNotes(loadNotes()); };
          window.addEventListener('storage', onStorage);
          return () => window.removeEventListener('storage', onStorage);
        }, []);

        const commit = (next) => { setNotes(next); saveNotes(next); };

        const sorted = useMemo(() => [...notes].sort((a, b) => b.updatedAt - a.updatedAt), [notes]);
        const visible = useMemo(() => {
          const q = query.trim().toLowerCase();
          if (!q) return sorted;
          return sorted.filter(n => (n.title || '').toLowerCase().includes(q) || (n.body || '').toLowerCase().includes(q));
        }, [sorted, query]);
        const selected = notes.find(n => n.id === selectedId) || null;

        useEffect(() => { setConfirming(false); }, [selectedId]);

        const createNote = () => {
          const note = { id: newId(), title: '', body: '', createdAt: Date.now(), updatedAt: Date.now() };
          commit([note, ...notes]);
          setSelectedId(note.id);
          setQuery('');
          setTimeout(() => { textRef.current && textRef.current.focus(); }, 0);
        };
        const update = (patch) => {
          if (!selected) return;
          commit(notes.map(n => n.id === selected.id ? { ...n, ...patch, updatedAt: Date.now() } : n));
        };
        const remove = () => {
          if (!selected) return;
          const rest = notes.filter(n => n.id !== selected.id);
          commit(rest);
          const nextSel = [...rest].sort((a, b) => b.updatedAt - a.updatedAt)[0];
          setSelectedId(nextSel ? nextSel.id : null);
        };

        const titleOf = (n) => (n.title || '').trim() || ((n.body || '').trim().split('\n')[0] || '').slice(0, 80) || t('untitled');
        const previewOf = (n) => {
          const body = (n.body || '').replace(/\s+/g, ' ').trim();
          return formatDate(n.updatedAt) + (body ? ' · ' + body.slice(0, 80) : '');
        };

        const list = h('div', { className: 'dshnp-list' },
          h('input', {
            className: 'dshnp-search', type: 'search', placeholder: t('search'), 'aria-label': t('search'),
            value: query, onChange: e => setQuery(e.target.value),
          }),
          h('div', { className: 'dshnp-items', role: 'list' },
            visible.length === 0
              ? h('div', { className: 'dshnp-empty' }, notes.length === 0 ? t('empty') : t('noMatches'))
              : visible.map(n => h('button', {
                key: n.id, type: 'button', role: 'listitem', className: 'dshnp-item',
                'aria-current': n.id === selectedId ? 'true' : 'false',
                onClick: () => setSelectedId(n.id),
              },
              h('span', { className: 'dshnp-item-title' }, titleOf(n)),
              h('span', { className: 'dshnp-item-sub' }, previewOf(n))))));

        const editor = selected
          ? h('div', { className: 'dshnp-editor', key: selected.id },
            h('input', {
              className: 'dshnp-editor-title', placeholder: t('titlePlaceholder'), 'aria-label': t('titlePlaceholder'),
              value: selected.title || '', onChange: e => update({ title: e.target.value }),
            }),
            h('textarea', {
              ref: textRef, className: 'dshnp-editor-text', placeholder: t('bodyPlaceholder'), 'aria-label': t('bodyPlaceholder'),
              value: selected.body || '', onChange: e => update({ body: e.target.value }), spellCheck: true,
            }),
            h('div', { className: 'dshnp-foot' },
              h('span', null, t('saved') + ' · ' + formatDate(selected.updatedAt) + ' · ' + (selected.body || '').length + ' ' + t('chars')),
              h('div', { className: 'dshnp-foot-actions' },
                confirming
                  ? [
                    h('span', { key: 'q' }, t('confirmDelete')),
                    h('button', { key: 'c', type: 'button', className: 'dshnp-btn dshnp-btn-ghost', onClick: () => setConfirming(false) }, t('cancel')),
                    h('button', { key: 'd', type: 'button', className: 'dshnp-btn dshnp-btn-danger', onClick: remove }, t('delete')),
                  ]
                  : h('button', { type: 'button', className: 'dshnp-btn dshnp-btn-ghost', onClick: () => setConfirming(true) }, t('delete')))))
          : h('div', { className: 'dshnp-editor' }, h('div', { className: 'dshnp-hint' }, t('selectHint')));

        const scheme = React.useSyncExternalStore(themeStore.subscribe, themeStore.get);
        return h('div', { className: 'dshnp-page' + (scheme === 'dark' ? ' dshnp-dark' : '') },
          h('style', null, CSS),
          h('div', { className: 'dshnp-head' },
            h('div', { className: 'dshnp-head-left' },
              h('button', {
                type: 'button', className: 'dshnp-icon-btn',
                title: collapsed ? t('showList') : t('hideList'),
                'aria-label': collapsed ? t('showList') : t('hideList'),
                'aria-expanded': collapsed ? 'false' : 'true',
                onClick: toggleCollapsed,
              }, h(PanelIcon, { collapsed })),
              h('h1', null, t('title'))),
            h('button', { type: 'button', className: 'dshnp-btn dshnp-btn-primary', onClick: createNote }, h(PlusIcon), t('newNote'))),
          h('div', { className: 'dshnp-body' }, collapsed ? null : list, editor));
      };
    }

    return {
      inject: ['slots', 'locale', 'theme'],
      apply(ctx) {
        themeStore.set(schemeOf(ctx.theme && ctx.theme.getTheme()));
        ctx.on('theme/change', snapshot => themeStore.set(schemeOf(snapshot)));
        const dicts = { en, ru, zh: en, ja: en, es: en, fr: en, de: en, pt: en };
        ctx.effect(() => {
          const disposers = Object.keys(dicts).map(id => ctx.locale.register(NS, id, dicts[id]));
          return () => disposers.forEach(d => { try { d(); } catch (_e) { /* ignore */ } });
        }, 'notepad: dictionaries');
        const t = ctx.locale.bind(NS);
        const NotepadPage = makePage(t);

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main', key: PANEL_ID, locale: NS,
        }, NotepadPage));
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist', id: PANEL_ID, order: 11, locale: NS,
          label: () => t('panel'),
        }, NoteIcon));
      },
    };
  },
});
