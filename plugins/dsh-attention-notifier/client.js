window.__ModuleLoader__.load({
  id: '@local/dsh-attention-notifier',
  factory() {
    // Toast titles: short and English-only, independent of the UI language.
    const TITLES = {
      done: 'Work complete',
      approval: 'Need approval',
      question: 'Need answer',
    };
    // One toast per chat and kind; a repeat inside this window is ignored.
    const DEDUPE_MS = 4000;

    return {
      // `uiSession` owns the session status snapshot (running state plus the
      // pending-interaction registry fed by the approval and question panels),
      // `sessions` owns the session list titles and the main-view retention.
      inject: ['sessions', 'uiSession'],
      apply(ctx) {
        const sessions = ctx.sessions;
        const status = ctx.uiSession.sessionStatus;

        // The Desktop shell grants every non-media permission, so this is
        // already 'granted' there. A plain browser tab needs the page allowed.
        const permissionGranted = () => {
          try {
            return typeof Notification !== 'undefined' && Notification.permission === 'granted';
          } catch (error) {
            return false;
          }
        };

        // Notify only while the window is unfocused, minimized or hidden.
        const unfocused = () => {
          try {
            if (document.visibilityState !== 'visible') return true;
            return !document.hasFocus();
          } catch (error) {
            return false;
          }
        };

        const listRow = (sessionId) => {
          try {
            return sessions.list.getSnapshot().byId[sessionId];
          } catch (error) {
            return undefined;
          }
        };

        const sessionTitle = (sessionId) => {
          const row = listRow(sessionId);
          if (row !== undefined && typeof row.displayTitle === 'string' && row.displayTitle.trim() !== '') {
            return row.displayTitle;
          }
          if (row !== undefined && typeof row.title === 'string' && row.title.trim() !== '') {
            return row.title;
          }
          return String(sessionId);
        };

        // Child agents raise their own events; their parent reports the result.
        const isSubagent = (sessionId) => {
          const row = listRow(sessionId);
          return row !== undefined && row.origin === 'subagent';
        };

        // The chat the window itself shows: its title in the toast would only
        // repeat what is already on screen once the user returns.
        const isOpenInWindow = (sessionId) => {
          const row = listRow(sessionId);
          if (row === undefined || row.retainedBy === undefined) return false;
          return (row.retainedBy.mainView ?? 0) > 0;
        };

        // Toast bookkeeping: per done-kind recency, plus the interaction keys
        // already announced so a later window blur does not repeat them.
        const shown = new Map();
        const announced = new Set();

        /** Ask the Host half to run one Win32 window action (focus or flash). */
        const windowAction = (action) => {
          try {
            const request = fetch('/attention-notifier/' + action, {
              method: 'POST',
              headers: { 'content-type': 'text/plain' },
              cache: 'no-store',
            });
            if (request !== undefined && typeof request.catch === 'function') request.catch(() => {});
          } catch (error) {
            // The Host half may be absent outside the Desktop app.
          }
        };

        /** Restore and foreground the Desktop window. */
        const raiseWindow = () => windowAction('focus');

        /** Flash the taskbar button until the window is focused. */
        const flashWindow = () => windowAction('flash');

        /** Show one toast; `onActivate` runs when the user clicks it. */
        const showToast = (title, body, onActivate) => {
          if (!permissionGranted()) return false;
          try {
            const notification = new Notification(title, body ? { body } : {});
            notification.onclick = () => {
              try {
                onActivate();
              } catch (error) {
                // Activation failures must not break the notification.
              }
              try {
                notification.close();
              } catch (error) {
                // Already closed.
              }
            };
            return true;
          } catch (error) {
            console.warn('attention-notifier: could not show a notification', error);
            return false;
          }
        };

        /** Click action: raise the window, then show the chat the toast is about. */
        const activate = (sessionId) => {
          try {
            window.focus();
          } catch (error) {
            // The OS owns activation; the Host route does the real work.
          }
          raiseWindow();
          const uiWorkspace = ctx.get('uiWorkspace');
          if (uiWorkspace !== undefined && typeof uiWorkspace.openSession === 'function' && sessionId !== undefined) {
            try {
              uiWorkspace.openSession(sessionId);
            } catch (error) {
              // The session may be archived or closed already.
            }
          }
        };

        /**
         * Decide whether this event deserves a toast, then show it.
         * @returns whether a toast was displayed.
         */
        const publish = (sessionId, kind, interactionKey) => {
          if (kind !== 'done' && interactionKey !== undefined && announced.has(interactionKey)) return false;
          if (!unfocused()) return false;
          if (!permissionGranted()) return false;
          const key = String(sessionId) + '|' + kind;
          const now = Date.now();
          const last = shown.get(key);
          if (last !== undefined && now - last < DEDUPE_MS) return false;
          shown.set(key, now);
          if (interactionKey !== undefined) announced.add(interactionKey);
          // Background chats need their name in the toast; the chat already open
          // in the window does not.
          const body = isOpenInWindow(sessionId) ? '' : sessionTitle(sessionId);
          const displayed = showToast(TITLES[kind] || TITLES.done, body, () => activate(sessionId));
          if (displayed) flashWindow();
          return displayed;
        };

        // Last observed facts per session; the first sighting is only a baseline.
        const state = new Map();

        const observe = () => {
          let snapshot;
          try {
            snapshot = status.getSnapshot();
          } catch (error) {
            return;
          }
          const seen = new Set();
          for (const [sessionId, current] of snapshot) {
            seen.add(sessionId);
            const previous = state.get(sessionId);
            const interaction = current.pendingInteraction;
            state.set(sessionId, {
              running: current.running,
              interactionKey: interaction === undefined ? undefined : interaction.key,
            });
            if (previous === undefined) continue;
            if (isSubagent(sessionId)) continue;
            if (previous.running === true && current.running === false) {
              publish(sessionId, 'done');
            }
            if (interaction !== undefined && interaction.key !== previous.interactionKey) {
              publish(sessionId, interaction.kind === 'approval' ? 'approval' : 'question', interaction.key);
            }
          }
          for (const sessionId of [...state.keys()]) {
            if (!seen.has(sessionId)) state.delete(sessionId);
          }
        };

        // A prompt can appear while the window is focused and stay unanswered
        // after the user looks away: announce it on that first look-away too.
        const announcePending = () => {
          if (!unfocused()) return;
          let snapshot;
          try {
            snapshot = status.getSnapshot();
          } catch (error) {
            return;
          }
          for (const [sessionId, current] of snapshot) {
            const interaction = current.pendingInteraction;
            if (interaction === undefined) continue;
            if (isSubagent(sessionId)) continue;
            publish(sessionId, interaction.kind === 'approval' ? 'approval' : 'question', interaction.key);
          }
        };

        ctx.effect(() => {
          observe();
          return status.subscribe(observe);
        }, 'attention-notifier: session status');

        ctx.effect(() => {
          const onFocusChange = () => announcePending();
          window.addEventListener('blur', onFocusChange);
          document.addEventListener('visibilitychange', onFocusChange);
          return () => {
            window.removeEventListener('blur', onFocusChange);
            document.removeEventListener('visibilitychange', onFocusChange);
          };
        }, 'attention-notifier: focus listener');
      },
    };
  },
});
