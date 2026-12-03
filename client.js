window.__ModuleLoader__.load({
  id: '@mjc030225/dsh-prompt-polish',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    // Proof that this module generation actually executed in the page.
    if (typeof window !== 'undefined') {
      window.__promptPolishVersion = '0.1.6'
      console.info('[prompt-polish] module loaded 0.1.6')
    }

    const NS = 'prompt-polish'
    const ENDPOINT = '/plugin/dsh-prompt-polish'
    // Sentinel for the "type it yourself" choice of one question.
    const OTHER = '__other__'
    // Success and stale notes fade; a failure stays until the next click so its
    // reason never disappears before the user can read it.
    const NOTE_MS = { done: 3000, stale: 6000, warn: 6000 }
    const STRENGTHS = ['conservative', 'standard', 'bold']
    const HISTORY_LIMIT = 5
    /** Longest a browser request may stay open before it reports a timeout. */
    const CLIENT_TIMEOUT_MS = 70_000

    const en = {
      'action.idle': 'Polish',
      'action.busy': 'Polishing…',
      'action.done': 'Polished',
      'action.stale': 'Skipped',
      'action.failed': 'Polish failed',
      'action.undo': 'Restore',
      'action.more': 'Options',
      'aria': 'Rewrite the draft prompt with the default model',
      'aria.selection': 'Rewrite the selected text with the default model',
      'aria.undo': 'Put the original draft back',
      'hint.idle': 'Rewrite the draft into a clearer prompt',
      'hint.selection': 'Rewrite only the selected text',
      'hint.empty': 'Type a prompt first',
      'hint.locked': 'Wait for the current send to settle',
      'hint.shortcut': 'Shortcut: Cmd/Ctrl + Shift + P',
      'note.done': 'The draft was replaced with the polished prompt.',
      'note.selection': 'The selection was replaced with the polished text.',
      'note.undo': 'The original draft is back.',
      'note.stale': 'The draft changed while polishing, so the result was not applied.',
      'note.truncated': 'The model hit its output limit, so the rewrite may be cut off.',
      'note.chips': 'Some inline references could not be placed in the rewrite and were dropped.',
      'note.tooLong': 'That prompt is too long to polish (limit 8000 characters).',
      'note.noModel': 'No default model is configured. Choose one in Settings.',
      'note.modelFailed': 'The model request failed. Try again.',
      'note.empty': 'The model returned nothing usable. Try again.',
      'note.timeout': 'The model took too long to answer.',
      'note.badRequest': 'The request was malformed. Reload the page and retry.',
      'note.network': 'Cannot reach the DSH service.',
      'note.rejected': 'The request was rejected. Reload the page and retry.',
      'note.busy': 'A polish request is still running. Try again in a moment.',
      'dock.variants': 'Pick a rewrite',
      'dock.questions': 'Answer these and the rewrite gets precise',
      'dock.use': 'Use this',
      'dock.continue': 'Polish with these answers',
      'dock.other': 'Other…',
      'dock.placeholder': 'Type your own answer…',
      'dock.close': 'Dismiss',
      'dock.aria': 'Prompt polish result',
      'panel.strength': 'Rewrite strength',
      'panel.history': 'Recent results',
      'panel.empty': 'Nothing polished yet',
      'strength.conservative': 'Light',
      'strength.standard': 'Standard',
      'strength.bold': 'Bold',
      'strength.conservative.hint': 'Keep the wording, fix structure and ambiguity',
      'strength.standard.hint': 'Rewrite freely for clarity',
      'strength.bold.hint': 'Restructure aggressively for the most executable shape',
    }

    const zh = {
      'action.idle': '润色',
      'action.busy': '润色中…',
      'action.done': '已润色',
      'action.stale': '已跳过',
      'action.failed': '润色失败',
      'action.undo': '还原',
      'action.more': '选项',
      'aria': '用默认模型把草稿改写成更清晰的提示词',
      'aria.selection': '用默认模型改写选中的那段文字',
      'aria.undo': '把原草稿放回去',
      'hint.idle': '把草稿改写成更清晰的提示词',
      'hint.selection': '只改写选中的那段',
      'hint.empty': '请先输入提示词',
      'hint.locked': '等当前发送结束后再试',
      'hint.shortcut': '快捷键：Cmd/Ctrl + Shift + P',
      'note.done': '草稿已替换为润色后的提示词。',
      'note.selection': '选中的文字已替换为润色结果。',
      'note.undo': '原草稿已还原。',
      'note.stale': '润色期间草稿被改动，结果未应用。',
      'note.truncated': '模型达到输出上限，改写可能被截断。',
      'note.chips': '部分行内引用没能在改写结果里找到位置，已丢弃。',
      'note.tooLong': '提示词太长，无法润色（上限 8000 字）。',
      'note.noModel': '还没有设置默认模型，请先在设置里选一个。',
      'note.modelFailed': '模型调用失败，请重试。',
      'note.empty': '模型没有返回可用的内容，请重试。',
      'note.timeout': '模型响应超时。',
      'note.badRequest': '请求格式有误，请刷新页面后重试。',
      'note.network': '连不上 DSH 服务。',
      'note.rejected': '请求被拒绝，请刷新页面后重试。',
      'note.busy': '上一次润色还没结束，稍等一下再试。',
      'dock.variants': '挑一条更合适的写法',
      'dock.questions': '回答这几个问题，改写才能更准',
      'dock.use': '用这条',
      'dock.continue': '按这些回答重新润色',
      'dock.other': '其他…',
      'dock.placeholder': '自己写一个答案…',
      'dock.close': '收起',
      'dock.aria': '提示词润色结果',
      'panel.strength': '改写力度',
      'panel.history': '最近结果',
      'panel.empty': '还没有润色过',
      'strength.conservative': '轻改',
      'strength.standard': '标准',
      'strength.bold': '重写',
      'strength.conservative.hint': '保留原措辞，只理顺结构、消除歧义',
      'strength.standard.hint': '为了清晰可以自由改写',
      'strength.bold.hint': '大胆重构，取最可执行的写法',
    }

    /** Host error codes mapped to readable copy; unknown codes fall through. */
    const CODE_KEYS = {
      'prompt-required': 'hint.empty',
      'prompt-too-long': 'note.tooLong',
      'clarification-too-long': 'note.tooLong',
      'payload-too-large': 'note.tooLong',
      'model-unavailable': 'note.noModel',
      'model-failed': 'note.modelFailed',
      'empty-result': 'note.empty',
      'model-timeout': 'note.timeout',
      'invalid-json': 'note.badRequest',
      'untrusted-request': 'note.rejected',
    }

    const CSS = [
      // Composer button
      '.pp-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;',
      'height:28px;min-width:76px;padding:0 10px;border:none;border-radius:var(--dsw-radius-sm,8px);',
      'background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);',
      'font:inherit;font-size:13px;font-weight:500;line-height:1;cursor:pointer;white-space:nowrap;',
      'transition:background 100ms ease,color 100ms ease}',
      '@media (hover:hover){.pp-btn:hover:not(:disabled){',
      'background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));',
      'color:var(--dsw-alias-label-primary,#111827)}}',
      '.pp-btn:disabled{cursor:default;opacity:.5}',
      '.pp-btn[data-tone="done"]{color:var(--dsw-alias-state-success-primary,#15803d)}',
      '.pp-btn[data-tone="error"]{color:var(--dsw-alias-state-error-primary,#dc2626)}',
      '.pp-btn[data-tone="undo"]{color:var(--dsw-alias-state-business-primary,#4176e6)}',
      '.pp-icon{display:block;flex:none;width:14px;height:14px}',
      '.pp-more{display:inline-flex;align-items:center;justify-content:center;width:20px;height:28px;',
      'padding:0;border:none;border-radius:var(--dsw-radius-sm,8px);background:transparent;',
      'color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:10px;line-height:1;cursor:pointer}',
      '@media (hover:hover){.pp-more:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));',
      'color:var(--dsw-alias-label-primary,#111827)}}',
      '.pp-more[aria-expanded="true"]{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));',
      'color:var(--dsw-alias-label-primary,#111827)}',
      // Result card under the composer
      // The overlay anchor is a zero-height line at the composer's top edge, so
      // `bottom: 100%` puts the card above the input, the way the slash menu and
      // the model menu open.
      '.pp-dock{position:absolute;left:0;right:0;bottom:calc(100% + 6px);z-index:90;',
      'box-sizing:border-box;display:flex;flex-direction:column;gap:8px;padding:10px 12px;',
      'border:0.5px solid var(--dsw-alias-border-l1,rgba(127,127,127,.22));border-radius:12px;',
      'background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-layer-1,#fff));',
      'box-shadow:0 12px 32px rgba(0,0,0,.18);',
      'color:var(--dsw-alias-label-primary,#111827);font-size:13px;line-height:1.5}',
      '.pp-dock-head{display:flex;align-items:center;gap:8px}',
      '.pp-dock-title{flex:auto;min-width:0;color:var(--dsw-alias-label-secondary,#6b7280);font-size:12px}',
      '.pp-close{flex:none;width:20px;height:20px;padding:0;border:none;border-radius:999px;',
      'background:transparent;color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;',
      'font-size:14px;line-height:1;cursor:pointer}',
      '@media (hover:hover){.pp-close:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));',
      'color:var(--dsw-alias-label-primary,#111827)}}',
      '.pp-body{display:flex;flex-direction:column;gap:10px;max-height:38vh;overflow-y:auto}',
      '.pp-list{display:flex;flex-direction:column;gap:4px;margin:0;padding:0;list-style:none}',
      // Variant chooser rows
      '.pp-row{display:flex;align-items:flex-start;gap:6px;width:100%;margin:0;padding:6px 8px;',
      'border:0.5px solid var(--dsw-alias-border-l1,rgba(127,127,127,.22));border-radius:var(--dsw-radius-sm,8px);',
      'background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}',
      '@media (hover:hover){.pp-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08))}}',
      '.pp-index{flex:none;color:var(--dsw-alias-label-secondary,#6b7280);font-variant-numeric:tabular-nums}',
      '.pp-text{flex:auto;min-width:0;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;',
      '-webkit-line-clamp:2;-webkit-box-orient:vertical}',
      // Clarifying questions: full text, pickable answers
      '.pp-q{display:flex;flex-direction:column;gap:6px;margin:0;padding:0}',
      '.pp-q-text{margin:0;color:var(--dsw-alias-label-primary,#111827);font-size:14px;line-height:1.55;',
      'white-space:pre-wrap;overflow-wrap:anywhere}',
      '.pp-options{display:flex;flex-wrap:wrap;gap:6px}',
      '.pp-chip{max-width:100%;height:26px;padding:0 10px;overflow:hidden;text-overflow:ellipsis;',
      'white-space:nowrap;border:0.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.35));',
      'border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:12px;cursor:pointer}',
      '@media (hover:hover){.pp-chip:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}}',
      '.pp-chip[aria-pressed="true"]{border-color:var(--dsw-alias-state-business-primary,#4176e6);',
      'color:var(--dsw-alias-state-business-primary,#4176e6);',
      'background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#4176e6) 12%,transparent)}',
      '.pp-input{box-sizing:border-box;width:100%;height:30px;padding:0 8px;',
      'border:0.5px solid var(--dsw-alias-border-l2,rgba(127,127,127,.35));border-radius:var(--dsw-radius-sm,8px);',
      'background:var(--dsw-alias-bg-layer-2,rgba(127,127,127,.06));color:inherit;font:inherit}',
      '.pp-actions{display:flex;justify-content:flex-end;gap:8px}',
      '.pp-primary{height:26px;padding:0 12px;border:none;border-radius:999px;',
      'background:var(--dsw-alias-state-business-primary,#4176e6);color:#fff;font:inherit;',
      'font-size:12px;cursor:pointer}',
      '.pp-primary:disabled{cursor:default;opacity:.5}',
      // Options panel: strength + history
      '.pp-panel{display:flex;flex-direction:column;gap:8px}',
      '.pp-label{color:var(--dsw-alias-label-secondary,#6b7280);font-size:11px;letter-spacing:.03em;',
      'text-transform:uppercase}',
      '.pp-seg{display:flex;gap:2px;padding:2px;border-radius:999px;',
      'border:0.5px solid var(--dsw-alias-border-l1,rgba(127,127,127,.22));width:max-content}',
      '.pp-seg button{height:24px;padding:0 10px;border:none;border-radius:999px;background:transparent;',
      'color:var(--dsw-alias-label-secondary,#6b7280);font:inherit;font-size:12px;cursor:pointer}',
      '@media (hover:hover){.pp-seg button:hover:not([aria-pressed="true"]){',
      'background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));color:var(--dsw-alias-label-primary,#111827)}}',
      '.pp-seg button[aria-pressed="true"]{background:var(--dsw-alias-state-business-primary,#4176e6);color:#fff}',
      '.pp-hist{display:flex;flex-direction:column;gap:4px;margin:0;padding:0;list-style:none}',
      '.pp-hist button{display:flex;gap:6px;width:100%;padding:5px 8px;border:0.5px solid var(--dsw-alias-border-l1,rgba(127,127,127,.22));',
      'border-radius:var(--dsw-radius-sm,8px);background:transparent;color:inherit;font:inherit;',
      'font-size:12px;text-align:left;cursor:pointer;overflow:hidden}',
      '@media (hover:hover){.pp-hist button:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08))}}',
      '.pp-hist .pp-text{-webkit-line-clamp:1}',
      '.pp-muted{color:var(--dsw-alias-label-secondary,#6b7280);font-size:12px}',
      '.pp-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;',
      'clip:rect(0 0 0 0);white-space:nowrap;border:0}',
    ].join('')

    // ---------------------------------------------------------------- state --
    // One tiny store per Session: both slot entries render from it, so an answer
    // or a chosen rewrite updates the button and the card together.
    const INITIAL = {
      phase: 'idle',
      variants: [],
      questions: [],
      note: null,
      model: '',
      truncated: false,
      strength: 'standard',
      undo: null,
      history: [],
      panelOpen: false,
    }
    const stores = new Map()
    let lastSessionId = null

    /**
     * One store for the plugin's two entries.
     *
     * The button and the card are separate slot entries, and a brand-new Session
     * does not hand both the same id at the same instant — keying by id left
     * each entry with its own store, so a chosen strength and an open panel were
     * invisible to the other half. The composer only ever shows one Session at a
     * time, so a single store is correct; it resets when the Session changes.
     */
    /**
     * The one store behind both entries.
     *
     * Reading it must never mutate it: `storeOf` runs during render, and two
     * entries can pass different Session ids in the same pass, so any reset
     * here would wipe the result they are both trying to show. Resetting is an
     * explicit act, done when a Session is actually switched (`resetStore`),
     * never as a side effect of a read.
     */
    const store = { snapshot: INITIAL, listeners: new Set(), busy: false, controller: undefined }
    let storeSessionId = null

    function storeOf(sessionId) {
      const id = typeof sessionId === 'string' && sessionId !== '' ? sessionId : null
      if (id !== null) storeSessionId = id
      return store
    }

    /**
     * Clear the previous Session's result once a new Session has an id.
     *
     * Both entries call this after mount, so a switch resets the store even
     * when the button never re-renders. Waiting for the id matters: a new
     * Session starts without one, and resetting on that first null would wipe
     * the result the user is about to see in the same Session.
     */
    function useSessionReset(sessionId) {
      const id = typeof sessionId === 'string' && sessionId !== '' ? sessionId : null
      React.useEffect(() => {
        if (id === null) return
        // Module-level, not a ref: both entries remount on a switch (keyed by
        // Session), and a per-instance ref would be null again and skip the reset.
        if (lastResetSession !== null && lastResetSession !== id) resetStore()
        lastResetSession = id
      }, [id])
    }
    let lastResetSession = null

    /** Drop the previous Session's result and request. Called on a real switch. */
    function resetStore() {
      store.controller?.abort()
      store.controller = undefined
      store.busy = false
      publish(store, INITIAL)
    }

    function publish(store, patch) {
      store.snapshot = { ...store.snapshot, ...patch }
      for (const listener of [...store.listeners]) listener()
    }

    function subscribe(store, listener) {
      store.listeners.add(listener)
      return () => { store.listeners.delete(listener) }
    }

    /**
     * Subscribe to a store, using the external-store API.
     *
     * `useEffect` subscribes after the render that would have consumed the
     * update, so a publish landing in between is lost and the card stays shut
     * while the store already holds the result. `useSyncExternalStore` reads the
     * current value during render and cannot miss it.
     */
    function useStore(store) {
      return React.useSyncExternalStore(
        React.useCallback(listener => subscribe(store, listener), [store]),
        React.useCallback(() => store.snapshot, [store]),
        React.useCallback(() => store.snapshot, [store]),
      )
    }

    /** Turn a thrown request error into a note the renderers translate. */
    function describeError(error) {
      const code = error?.dshCode
      if (typeof code === 'string') {
        const key = CODE_KEYS[code]
        if (key !== undefined) return { key }
        return { text: error.message === '' ? code : `${code}: ${error.message}` }
      }
      const message = error instanceof Error ? error.message : ''
      if (message === '' || message === 'Failed to fetch' || message === 'Load failed') return { key: 'note.network' }
      return { text: message }
    }

    /**
     * Place each reference at the first spot its clipboard text survives in the
     * rewrite. A reference the model dropped cannot be positioned, so it is
     * reported instead of silently moved.
     */
    function rebuildReferences(text, occurrences) {
      const references = []
      let dropped = 0
      let cursor = 0
      for (const occurrence of occurrences) {
        const needle = occurrence.clipboardText
        const at = typeof needle === 'string' && needle !== '' ? text.indexOf(needle, cursor) : -1
        if (at === -1) {
          dropped += 1
          continue
        }
        references.push({
          source: occurrence.source,
          ref: occurrence.ref,
          offset: at,
          length: needle.length,
          label: occurrence.label,
          ...(occurrence.appearance === undefined ? {} : { appearance: occurrence.appearance }),
          clipboardText: needle,
          ...(occurrence.invalid === true ? { invalid: true } : {}),
        })
        cursor = at + needle.length
      }
      return { references, dropped }
    }

    /** Write text back, keeping references and quotes when the caller has them. */
    function writeDraft(inputActions, text, references, quotes) {
      const hasExtras = (references !== undefined && references.length > 0)
        || (quotes !== undefined && quotes.length > 0)
      if (!hasExtras) {
        inputActions.setDraft(text)
        return
      }
      inputActions.setDraft({
        text,
        references: references ?? [],
        ...(quotes === undefined || quotes.length === 0 ? {} : { quotes }),
      })
    }

    /** Remember one applied result so the panel can bring it back. */
    function pushHistory(store, text, model) {
      const entry = { text, model, at: Date.now() }
      const history = [entry, ...store.snapshot.history].slice(0, HISTORY_LIMIT)
      return history
    }

    /**
     * Ask the host for rewrites, then either replace the draft, offer a choice,
     * or surface the questions that would sharpen the answer.
     */
    async function runPolish(store, options) {
      const { prompt, clarification, selection, getDraft, getOccurrences, inputActions, sessionId } = options
      const sent = typeof prompt === 'string' ? prompt.trim() : ''
      if (store.busy) {
        // A request is still open for this Session. Silence here looks like a
        // dead button, so report it and let the next click retry.
        publish(store, { note: { tone: 'warn', key: 'note.busy' } })
        return
      }
      if (sent === '') {
        publish(store, { phase: 'idle', note: { tone: 'error', key: 'hint.empty' } })
        return
      }
      store.busy = true
      const controller = new AbortController()
      store.controller = controller
      publish(store, { phase: 'running', note: null, variants: [], questions: [], truncated: false })
      const release = () => {
        store.busy = false
        store.controller = undefined
      }
      const target = selection ?? null

      // Apply one rewrite, honouring the current draft and any selection.
      const apply = rewritten => {
        const current = typeof getDraft === 'function' ? getDraft() : sent
        const currentText = typeof current === 'string' ? current : sent
        if (target !== null) {
          // A selection edit leaves the rest of the draft untouched.
          if (currentText !== target.fullText) return 'stale'
          const next = currentText.slice(0, target.start) + rewritten + currentText.slice(target.end)
          writeDraft(inputActions, next, getOccurrences?.(), undefined)
          return 'applied'
        }
        if (currentText.trim() !== sent) return 'stale'
        const occurrences = getOccurrences?.() ?? []
        if (occurrences.length > 0) {
          const { references, dropped } = rebuildReferences(rewritten, occurrences)
          writeDraft(inputActions, rewritten, references, undefined)
          return dropped > 0 ? 'chips' : 'applied'
        }
        writeDraft(inputActions, rewritten, [], undefined)
        return 'applied'
      }

      try {
        const body = { prompt: sent, strength: store.snapshot.strength }
        // The host reads this Session's surface so the rewrite can resolve what
        // the draft refers to. Without an id there is simply no context.
        if (typeof sessionId === 'string' && sessionId !== '') body.sessionId = sessionId
        if (typeof clarification === 'string' && clarification.trim() !== '') {
          body.clarification = clarification.trim()
        }
        // Bound the whole exchange: a response that never settles must become a
        // visible failure, not a button stuck on "Polishing…".
        const deadline = setTimeout(() => { controller.abort() }, CLIENT_TIMEOUT_MS)
        let response
        try {
          response = await fetch(ENDPOINT, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
            signal: controller.signal,
          })
        } finally {
          clearTimeout(deadline)
        }
        // `json()` ignores the abort signal in some engines, so race it.
        const payload = await Promise.race([
          response.json().catch(() => undefined),
          new Promise(resolve => { setTimeout(() => { resolve(undefined) }, CLIENT_TIMEOUT_MS) }),
        ])
        if (payload === undefined) {
          throw Object.assign(new Error('the response body never arrived'), { dshCode: 'model-timeout' })
        }
        if (!response.ok || payload === undefined || payload.ok !== true) {
          throw Object.assign(new Error(payload?.error?.message ?? ''), {
            dshCode: payload?.error?.code ?? `http-${response.status}`,
          })
        }
        const truncated = payload.truncated === true
        if (payload.kind === 'questions') {
          release()
          const questions = Array.isArray(payload.questions)
            ? payload.questions.filter(question => question !== null
              && typeof question === 'object'
              && typeof question.question === 'string'
              && question.question.trim() !== '')
            : []
          publish(store, { phase: 'questions', questions, variants: [], model: payload.model ?? '' })
          return
        }
        const variants = Array.isArray(payload.variants) ? payload.variants.filter(v => looksLikePrompt(v)) : []
        if (variants.length === 0) throw Object.assign(new Error(''), { dshCode: 'empty-result' })
        if (variants.length === 1) {
          release()
          // Keep the pre-edit draft so the button can put it back.
          const before = typeof getDraft === 'function' ? getDraft() : sent
          const beforeOccurrences = getOccurrences?.() ?? []
          const outcome = apply(variants[0])
          if (outcome === 'stale') {
            publish(store, { phase: 'idle', note: { tone: 'stale', key: 'note.stale' } })
            return
          }
          const note = outcome === 'chips' ? { tone: 'warn', key: 'note.chips' }
            : truncated ? { tone: 'warn', key: 'note.truncated' }
              : { tone: 'done', key: target === null ? 'note.done' : 'note.selection' }
          publish(store, {
            phase: 'idle',
            variants: [],
            questions: [],
            truncated,
            note,
            model: payload.model ?? '',
            undo: { text: before, occurrences: beforeOccurrences },
            history: pushHistory(store, variants[0], payload.model ?? ''),
          })
          return
        }
        release()
        publish(store, { phase: 'variants', variants, questions: [], truncated, model: payload.model ?? '' })
      } catch (error) {
        release()
        if (error?.name === 'AbortError') {
          publish(store, { phase: 'idle' })
          return
        }
        const described = describeError(error)
        console.warn('[prompt-polish] request failed:', error?.dshCode ?? '', error?.message ?? error)
        publish(store, { phase: 'idle', note: { tone: 'error', ...described } })
      }
    }

    // ----------------------------------------------------------- components --
    /** Sparkle glyph, drawn at toolbar size. */
    function SparkleIcon() {
      return h('svg', {
        className: 'pp-icon',
        viewBox: '0 0 16 16',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
      },
        h('path', { d: 'M6 2.4 6.9 5 9.5 5.9 6.9 6.8 6 9.4 5.1 6.8 2.5 5.9 5.1 5Z' }),
        h('path', { d: 'M11.4 8.6 12 10.4 13.8 11 12 11.6 11.4 13.4 10.8 11.6 9 11 10.8 10.4Z' }),
      )
    }

    /** The composer button, its options toggle, and the undo face. */
    /**
     * One subscription to the whole input state, tolerant of a Session that has
     * not published one yet.
     *
     * The selector is applied outside any try/catch: a throw inside a hook call
     * would skip the component's later hooks and change the hook order between
     * renders, which React cannot reconcile.
     */
    function useInputState(useInput) {
      const state = useInput(selector => selector)
      return state === undefined || state === null ? EMPTY_INPUT : state
    }

    const EMPTY_INPUT = { draft: '', phase: 'plain', occurrences: [] }

    function PolishButton({ sessionId, useInput, inputActions, t }) {
      const store = storeOf(sessionId)
      useSessionReset(sessionId)
      const state = useStore(store)
      const inputState = useInputState(useInput)
      const draft = inputState.draft
      const inputPhase = inputState.phase
      const occurrences = inputState.occurrences

      const latestDraft = React.useRef(draft)
      latestDraft.current = draft
      const latestOccurrences = React.useRef(occurrences)
      latestOccurrences.current = occurrences

      React.useEffect(() => () => { store.controller?.abort() }, [store])

      React.useEffect(() => {
        const delay = state.note === null ? undefined : NOTE_MS[state.note.tone]
        if (delay === undefined) return undefined
        const timer = setTimeout(() => { publish(store, { note: null }) }, delay)
        return () => { clearTimeout(timer) }
      }, [store, state.note])

      const text = typeof draft === 'string' ? draft.trim() : ''
      const plain = inputPhase === 'plain'
      const busy = state.phase === 'running'
      // The undo face wins while the draft still holds what the plugin wrote.
      const canUndo = state.undo !== null && typeof draft === 'string' && draft === state.undo.text
      const note = state.note
      const noteText = note === null ? '' : note.key === undefined ? note.text : t(note.key)

      const runSelection = React.useCallback(() => {
        console.info('[prompt-polish] click', {
          draft: typeof latestDraft.current === 'string' ? latestDraft.current.slice(0, 40) : latestDraft.current,
          phase: inputPhase, busy, plain,
          storeKey: String(sessionId), storePhase: store.snapshot.phase,
        })
        if (busy) {
          publish(store, { note: { tone: 'warn', key: 'note.busy' } })
          return
        }
        if (!plain) {
          publish(store, { note: { tone: 'warn', key: 'hint.locked' } })
          return
        }
        const current = typeof latestDraft.current === 'string' ? latestDraft.current : ''
        let span
        try {
          span = inputActions.captureInsertion()
        } catch {
          span = undefined
        }
        const hasSelection = span !== undefined && typeof span.start === 'number'
          && typeof span.end === 'number' && span.end > span.start
        if (!hasSelection) {
          void runPolish(store, {
            prompt: current,
            getDraft: () => latestDraft.current,
            getOccurrences: () => latestOccurrences.current ?? [],
            inputActions,
            sessionId,
          })
          return
        }
        const selected = current.slice(span.start, span.end)
        if (selected.trim() === '') {
          // A stale or empty span is not a reason to do nothing: polish the
          // whole draft, which is what the user meant by clicking.
          void runPolish(store, {
            prompt: current,
            getDraft: () => latestDraft.current,
            getOccurrences: () => latestOccurrences.current ?? [],
            inputActions,
            sessionId,
          })
          return
        }
        void runPolish(store, {
          prompt: selected,
          selection: { start: span.start, end: span.end, fullText: current },
          getDraft: () => latestDraft.current,
          getOccurrences: () => latestOccurrences.current ?? [],
          inputActions,
          sessionId,
        })
      }, [busy, plain, inputActions, store])

      // Cmd/Ctrl + Shift + P, ignored while typing inside another field.
      React.useEffect(() => {
        const onKey = event => {
          const isPolishKey = (event.metaKey || event.ctrlKey) && event.shiftKey
            && (event.key === 'P' || event.key === 'p')
          if (!isPolishKey) return
          const active = document.activeElement
          if (active !== null && active !== undefined && active !== document.body) {
            const insideComposer = typeof active.closest === 'function'
              && active.closest('[data-dsh-composer], .composer, [contenteditable="true"]') !== null
            if (!insideComposer && active.tagName !== 'BODY') return
          }
          event.preventDefault()
          runSelection()
        }
        window.addEventListener('keydown', onKey)
        return () => { window.removeEventListener('keydown', onKey) }
      }, [runSelection])

      const restore = () => {
        const undo = state.undo
        if (undo === null) return
        writeDraft(inputActions, undo.text, undo.occurrences ?? [], undefined)
        publish(store, { undo: null, note: { tone: 'done', key: 'note.undo' } })
      }

      const disabled = busy || (text === '' && !canUndo) || !plain
      // A failure shows its reason on the button itself: a tooltip alone is
      // invisible when the user is looking at the composer.
      const failure = note !== null && note.tone === 'error' ? noteText : ''
      const label = busy ? t('action.busy')
        : canUndo ? t('action.undo')
          : failure !== '' ? failure.slice(0, 60)
            : note === null ? t('action.idle')
              : note.tone === 'stale' ? t('action.stale') : t('action.done')
      const title = busy ? t('action.busy')
        : canUndo ? t('aria.undo')
          : text === '' ? t('hint.empty')
            : !plain ? t('hint.locked')
              : note !== null ? noteText : t('hint.idle')

      return h(React.Fragment, null,
        h('button', {
          type: 'button',
          className: 'pp-btn',
          'data-tone': canUndo ? 'undo' : note === null ? undefined : note.tone,
          disabled,
          title,
          'aria-label': t('aria'),
          'aria-busy': busy || undefined,
          onClick: canUndo ? restore : runSelection,
        }, h(SparkleIcon, null), h('span', null, label)),
        h('button', {
          type: 'button',
          className: 'pp-more',
          'aria-label': t('action.more'),
          'aria-expanded': state.panelOpen ? 'true' : 'false',
          title: t('action.more'),
          onClick: () => { publish(store, { panelOpen: !state.panelOpen }) },
        }, '▾'),
        h('span', { className: 'pp-sr', role: 'status', 'aria-live': 'polite' }, noteText),
      )
    }

    /**
     * Whether a rewrite is safe to put in the composer.
     *
     * The host already refuses an unparseable reply, but a rewrite that still
     * carries JSON scaffolding must never reach the draft: that is how a raw
     * `{"variants": ...}` payload once replaced the user's text.
     * @param text - one candidate rewrite.
     * @returns false for empty text or text that is a JSON payload.
     */
    function looksLikePrompt(text) {
      if (typeof text !== 'string') return false
      const trimmed = text.trim()
      if (trimmed === '') return false
      if (!trimmed.includes('{') && !trimmed.includes('}')) return true
      // Braces are fine inside a prompt; a payload key at the start is not.
      if (!/^[{[]/.test(trimmed)) return true
      return !/"(variants|questions)"\s*:/.test(trimmed)
    }

    /** Shorten one rewrite for the chooser without losing its opening. */
    function preview(text) {
      const flat = text.replace(/\s+/g, ' ').trim()
      return flat.length > 160 ? `${flat.slice(0, 160)}…` : flat
    }

    /** Whether one question has a usable answer: a pick, or typed text. */
    function answered(question, answer) {
      if (answer === undefined) return false
      if (question.options.length === 0) return (answer.custom ?? '').trim() !== ''
      if (answer.option === undefined) return false
      if (answer.option === OTHER) return (answer.custom ?? '').trim() !== ''
      return true
    }

    /** The value one question contributes to the clarification. */
    function answerValue(question, answer) {
      if (answer === undefined) return ''
      if (question.options.length === 0 || answer.option === OTHER) return (answer.custom ?? '').trim()
      return typeof answer.option === 'string' ? answer.option : ''
    }

    /** The card under the composer: options, rewrite chooser, or questions. */
    function PolishDock({ sessionId, useInput, inputActions, t }) {
      const store = storeOf(sessionId)
      useSessionReset(sessionId)
      const state = useStore(store)
      const inputState = useInputState(useInput)
      const draft = inputState.draft
      const occurrences = inputState.occurrences
      const latestDraft = React.useRef(draft)
      latestDraft.current = draft
      const latestOccurrences = React.useRef(occurrences)
      latestOccurrences.current = occurrences
      const [answers, setAnswers] = React.useState({})

      React.useEffect(() => { setAnswers({}) }, [state.phase, state.questions])

      const open = state.phase === 'variants' || state.phase === 'questions'
      if (!open && !state.panelOpen) return null

      const dismiss = () => { publish(store, { phase: 'idle', variants: [], questions: [] }) }

      if (state.panelOpen) {
        return h('div', { className: 'pp-dock', role: 'group', 'aria-label': t('dock.aria') },
          h('div', { className: 'pp-dock-head' },
            h('span', { className: 'pp-dock-title' }, t('action.more')),
            h('button', {
              type: 'button',
              className: 'pp-close',
              'aria-label': t('dock.close'),
              onClick: () => { publish(store, { panelOpen: false }) },
            }, '×'),
          ),
          h('div', { className: 'pp-panel' },
            h('span', { className: 'pp-label' }, t('panel.strength')),
            h('div', { className: 'pp-seg', role: 'group', 'aria-label': t('panel.strength') },
              ...STRENGTHS.map(id => h('button', {
                type: 'button',
                key: id,
                'aria-pressed': state.strength === id ? 'true' : 'false',
                title: t(`strength.${id}.hint`),
                onClick: () => { publish(store, { strength: id }) },
              }, t(`strength.${id}`))),
            ),
            h('span', { className: 'pp-label' }, t('panel.history')),
            state.history.length === 0
              ? h('span', { className: 'pp-muted' }, t('panel.empty'))
              : h('ul', { className: 'pp-hist' }, state.history.map((entry, index) => h('li', { key: `${entry.at}-${index}` },
                h('button', {
                  type: 'button',
                  title: entry.text,
                  onClick: () => {
                    const before = typeof latestDraft.current === 'string' ? latestDraft.current : ''
                    writeDraft(inputActions, entry.text, latestOccurrences.current ?? [], undefined)
                    publish(store, {
                      panelOpen: false,
                      undo: { text: before, occurrences: latestOccurrences.current ?? [] },
                      note: { tone: 'done', key: 'note.done' },
                    })
                  },
                },
                  h('span', { className: 'pp-index' }, String(index + 1)),
                  h('span', { className: 'pp-text' }, preview(entry.text)),
                ),
              ))),
            h('span', { className: 'pp-muted' }, t('hint.shortcut')),
          ),
        )
      }

      const head = h('div', { className: 'pp-dock-head' },
        h('span', { className: 'pp-dock-title' },
          state.phase === 'variants' ? t('dock.variants') : t('dock.questions')),
        h('button', { type: 'button', className: 'pp-close', 'aria-label': t('dock.close'), onClick: dismiss }, '×'),
      )

      if (state.phase === 'variants') {
        const use = variant => {
          if (!looksLikePrompt(variant)) return
          const before = typeof latestDraft.current === 'string' ? latestDraft.current : ''
          const beforeOccurrences = latestOccurrences.current ?? []
          let dropped = 0
          if (beforeOccurrences.length > 0) {
            const rebuilt = rebuildReferences(variant, beforeOccurrences)
            writeDraft(inputActions, variant, rebuilt.references, undefined)
            dropped = rebuilt.dropped
          } else {
            writeDraft(inputActions, variant, [], undefined)
          }
          const note = dropped > 0 ? { tone: 'warn', key: 'note.chips' }
            : state.truncated ? { tone: 'warn', key: 'note.truncated' }
              : { tone: 'done', key: 'note.done' }
          publish(store, {
            phase: 'idle',
            variants: [],
            questions: [],
            note,
            undo: { text: before, occurrences: beforeOccurrences },
            history: pushHistory(store, variant, state.model),
          })
        }
        return h('div', { className: 'pp-dock', role: 'group', 'aria-label': t('dock.aria') },
          head,
          state.truncated ? h('span', { className: 'pp-muted' }, t('note.truncated')) : null,
          h('div', { className: 'pp-body' },
            h('ul', { className: 'pp-list' }, state.variants.map((variant, index) => h('li', { key: index },
              h('button', {
                type: 'button',
                className: 'pp-row',
                title: variant,
                'aria-label': `${t('dock.use')} ${index + 1}`,
                onClick: () => { use(variant) },
              },
                h('span', { className: 'pp-index' }, String(index + 1)),
                h('span', { className: 'pp-text' }, preview(variant)),
              ),
            ))),
          ),
        )
      }

      const ready = state.questions.every((question, index) => answered(question, answers[index]))
      const submit = () => {
        const clarification = state.questions
          .map((question, index) => `- ${question.question} → ${answerValue(question, answers[index])}`)
          .join('\n')
        void runPolish(store, {
          prompt: typeof latestDraft.current === 'string' ? latestDraft.current : '',
          clarification,
          getDraft: () => latestDraft.current,
          getOccurrences: () => latestOccurrences.current ?? [],
          inputActions,
          sessionId,
        })
      }

      return h('div', { className: 'pp-dock', role: 'group', 'aria-label': t('dock.aria') },
        head,
        h('div', { className: 'pp-body' },
          h('ul', { className: 'pp-list' }, state.questions.map((question, index) => {
            const answer = answers[index]
            const custom = answer !== undefined && answer.option === OTHER
            const choose = option => setAnswers(previous => ({
              ...previous,
              [index]: { ...previous[index], option },
            }))
            const write = value => setAnswers(previous => ({
              ...previous,
              [index]: { ...previous[index], option: OTHER, custom: value },
            }))
            return h('li', { className: 'pp-q', key: index },
              h('p', { className: 'pp-q-text' }, question.question),
              question.options.length === 0
                ? h('input', {
                  className: 'pp-input',
                  value: answer?.custom ?? '',
                  placeholder: t('dock.placeholder'),
                  'aria-label': question.question,
                  onChange: event => { write(event.target.value) },
                })
                : h('div', { className: 'pp-options', role: 'group', 'aria-label': question.question },
                  ...question.options.map(option => h('button', {
                    type: 'button',
                    key: option,
                    className: 'pp-chip',
                    'aria-pressed': answer !== undefined && answer.option === option,
                    onClick: () => { choose(option) },
                  }, option)),
                  h('button', {
                    type: 'button',
                    key: OTHER,
                    className: 'pp-chip',
                    'aria-pressed': custom,
                    onClick: () => { choose(OTHER) },
                  }, t('dock.other')),
                ),
              question.options.length > 0 && custom
                ? h('input', {
                  className: 'pp-input',
                  value: answer?.custom ?? '',
                  placeholder: t('dock.placeholder'),
                  'aria-label': t('dock.placeholder'),
                  autoFocus: true,
                  onChange: event => { write(event.target.value) },
                })
                : null,
            )
          })),
        ),
        h('div', { className: 'pp-actions' },
          h('button', {
            type: 'button',
            className: 'pp-primary',
            disabled: !ready || store.busy,
            onClick: submit,
          }, t('dock.continue')),
        ),
      )
    }

    // --------------------------------------------------------------- wiring --
    /** Style tag rendered once per entry; unmounting removes it. */
    function withStyle(node) {
      return h(React.Fragment, null, h('style', null, CSS), node)
    }

    /** Render nothing until the composer really provides its input face. */
    let warnedMissingFace = false
    function hasInputFace(props) {
      const ok = typeof props.useInput === 'function'
        && props.inputActions !== undefined
        && typeof props.inputActions.setDraft === 'function'
      if (!ok && !warnedMissingFace) {
        warnedMissingFace = true
        console.warn('[prompt-polish] the composer slot did not provide useInput/inputActions; the button stays hidden')
      }
      return ok
    }

    /**
     * Key each entry by its Session.
     *
     * A slot entry survives a Session switch, so without a key React reuses the
     * instance and its hooks stay bound to the previous Session's input face —
     * the button then acts on a draft that is no longer on screen. The key
     * forces a fresh mount per Session.
     */
    /**
     * Contain one entry's render failure.
     *
     * A throwing entry blanks its slot and leaves a dead button behind. The
     * boundary keeps the rest of the composer intact and logs once.
     */
    class EntryBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { failed: false }
      }

      static getDerivedStateFromError() {
        return { failed: true }
      }

      componentDidCatch(error) {
        console.error('[prompt-polish] entry failed:', error)
      }

      render() {
        return this.state.failed ? null : this.props.children
      }
    }

    function guarded(element, sessionId) {
      return withStyle(h(EntryBoundary, { key: `pp-boundary-${String(sessionId)}` }, element))
    }

    function ButtonEntry(props) {
      if (!hasInputFace(props)) return null
      return guarded(h(PolishButton, { ...props, key: String(props.sessionId) }), props.sessionId)
    }

    function DockEntry(props) {
      if (!hasInputFace(props)) return null
      return guarded(h(PolishDock, { ...props, key: String(props.sessionId) }), props.sessionId)
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'prompt-polish: dictionaries')
        ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
          name: 'conversation.input.right',
          id: 'prompt-polish',
          order: 75,
          locale: NS,
        }, ButtonEntry))
        ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
          name: 'conversation.input.overlay',
          id: 'prompt-polish',
          order: 70,
          locale: NS,
        }, DockEntry))
      },
    }
  },
})