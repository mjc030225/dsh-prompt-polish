window.__ModuleLoader__.load({
  id: '@mjc030225/dsh-prompt-polish',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'prompt-polish'
    const ENDPOINT = '/plugin/dsh-prompt-polish'
    // Sentinel for the "type it yourself" choice of one question.
    const OTHER = '__other__'
    // Success and stale notes fade; a failure stays until the next click so its
    // reason never disappears before the user can read it.
    const NOTE_MS = { done: 3000, stale: 6000 }

    const en = {
      'action.idle': 'Polish',
      'action.busy': 'Polishing…',
      'action.done': 'Polished',
      'action.stale': 'Skipped',
      'action.failed': 'Polish failed',
      'aria': 'Rewrite the draft prompt with the default model',
      'hint.idle': 'Rewrite the draft into a clearer prompt',
      'hint.empty': 'Type a prompt first',
      'hint.locked': 'Wait for the current send to settle',
      'note.done': 'The draft was replaced with the polished prompt.',
      'note.stale': 'The draft changed while polishing, so the result was not applied.',
      'note.tooLong': 'That prompt is too long to polish (limit 8000 characters).',
      'note.noModel': 'No default model is configured. Choose one in Settings.',
      'note.modelFailed': 'The model request failed. Try again.',
      'note.empty': 'The model returned nothing usable. Try again.',
      'note.badRequest': 'The request was malformed. Reload the page and retry.',
      'note.network': 'Cannot reach the DSH service.',
      'note.rejected': 'The request was rejected. Reload the page and retry.',
      'dock.variants': 'Pick a rewrite',
      'dock.questions': 'Answer these and the rewrite gets precise',
      'dock.use': 'Use this',
      'dock.continue': 'Polish with these answers',
      'dock.other': 'Other…',
      'dock.placeholder': 'Type your own answer…',
      'dock.close': 'Dismiss',
      'dock.aria': 'Prompt polish result',
    }

    const zh = {
      'action.idle': '润色',
      'action.busy': '润色中…',
      'action.done': '已润色',
      'action.stale': '已跳过',
      'action.failed': '润色失败',
      'aria': '用默认模型把草稿改写成更清晰的提示词',
      'hint.idle': '把草稿改写成更清晰的提示词',
      'hint.empty': '请先输入提示词',
      'hint.locked': '等当前发送结束后再试',
      'note.done': '草稿已替换为润色后的提示词。',
      'note.stale': '润色期间草稿被改动，结果未应用。',
      'note.tooLong': '提示词太长，无法润色（上限 8000 字）。',
      'note.noModel': '还没有设置默认模型，请先在设置里选一个。',
      'note.modelFailed': '模型调用失败，请重试。',
      'note.empty': '模型没有返回可用的内容，请重试。',
      'note.badRequest': '请求格式有误，请刷新页面后重试。',
      'note.network': '连不上 DSH 服务。',
      'note.rejected': '请求被拒绝，请刷新页面后重试。',
      'dock.variants': '挑一条更合适的写法',
      'dock.questions': '回答这几个问题，改写才能更准',
      'dock.use': '用这条',
      'dock.continue': '按这些回答重新润色',
      'dock.other': '其他…',
      'dock.placeholder': '自己写一个答案…',
      'dock.close': '收起',
      'dock.aria': '提示词润色结果',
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
      '.pp-icon{display:block;flex:none;width:14px;height:14px}',
      // Result card under the composer
      '.pp-dock{display:flex;flex-direction:column;gap:8px;margin:0 0 6px;padding:10px 12px;',
      'border:0.5px solid var(--dsw-alias-border-l1,rgba(127,127,127,.22));border-radius:12px;',
      'background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#111827);',
      'font-size:13px;line-height:1.5}',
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
      '.pp-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;',
      'clip:rect(0 0 0 0);white-space:nowrap;border:0}',
    ].join('')

    // ---------------------------------------------------------------- state --
    // One tiny store per Session: both slot entries render from it, so an answer
    // or a chosen rewrite updates the button and the card together.
    const INITIAL = { phase: 'idle', variants: [], questions: [], note: null, model: '' }
    const stores = new Map()

    function storeOf(sessionId) {
      const key = typeof sessionId === 'string' ? sessionId : 'default'
      let store = stores.get(key)
      if (store === undefined) {
        store = { snapshot: INITIAL, listeners: new Set(), busy: false, controller: undefined }
        stores.set(key, store)
      }
      return store
    }

    function publish(store, patch) {
      store.snapshot = { ...store.snapshot, ...patch }
      for (const listener of [...store.listeners]) listener()
    }

    function subscribe(store, listener) {
      store.listeners.add(listener)
      return () => { store.listeners.delete(listener) }
    }

    function useStore(store) {
      const [snapshot, setSnapshot] = React.useState(store.snapshot)
      React.useEffect(() => {
        setSnapshot(store.snapshot)
        return subscribe(store, () => { setSnapshot(store.snapshot) })
      }, [store])
      return snapshot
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
     * Ask the host for rewrites, then either replace the draft, offer a choice,
     * or surface the questions that would sharpen the answer.
     */
    async function runPolish(store, options) {
      const { prompt, clarification, getDraft, inputActions } = options
      const sent = typeof prompt === 'string' ? prompt.trim() : ''
      if (store.busy) return
      if (sent === '') {
        publish(store, { phase: 'idle', note: { tone: 'error', key: 'hint.empty' } })
        return
      }
      store.busy = true
      const controller = new AbortController()
      store.controller = controller
      publish(store, { phase: 'running', note: null, variants: [], questions: [] })
      const release = () => {
        store.busy = false
        store.controller = undefined
      }
      try {
        const body = { prompt: sent }
        if (typeof clarification === 'string' && clarification.trim() !== '') {
          body.clarification = clarification.trim()
        }
        const response = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
          signal: controller.signal,
        })
        const payload = await response.json().catch(() => undefined)
        if (!response.ok || payload === undefined || payload.ok !== true) {
          throw Object.assign(new Error(payload?.error?.message ?? ''), {
            dshCode: payload?.error?.code ?? `http-${response.status}`,
          })
        }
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
        const variants = Array.isArray(payload.variants) ? payload.variants.filter(v => typeof v === 'string' && v.trim() !== '') : []
        if (variants.length === 0) throw Object.assign(new Error(''), { dshCode: 'empty-result' })
        if (variants.length === 1) {
          // Never overwrite text the user typed while the model was working.
          const current = typeof getDraft === 'function' ? getDraft() : sent
          release()
          if (typeof current === 'string' && current.trim() !== sent) {
            publish(store, { phase: 'idle', note: { tone: 'stale', key: 'note.stale' } })
            return
          }
          inputActions.setDraft(variants[0])
          publish(store, { phase: 'idle', variants: [], questions: [], note: { tone: 'done', key: 'note.done' }, model: payload.model ?? '' })
          return
        }
        release()
        publish(store, { phase: 'variants', variants, questions: [], model: payload.model ?? '' })
      } catch (error) {
        release()
        if (error?.name === 'AbortError') {
          publish(store, { phase: 'idle' })
          return
        }
        publish(store, { phase: 'idle', note: { tone: 'error', ...describeError(error) } })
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

    /** The composer button. */
    function PolishButton({ sessionId, useInput, inputActions, t }) {
      const store = storeOf(sessionId)
      const state = useStore(store)
      const draft = useInput(selector => selector.draft)
      const inputPhase = useInput(selector => selector.phase)
      const latestDraft = React.useRef(draft)
      latestDraft.current = draft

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
      const disabled = busy || text === '' || !plain
      const note = state.note
      const noteText = note === null ? '' : note.key === undefined ? note.text : t(note.key)

      const label = busy ? t('action.busy')
        : note === null ? t('action.idle')
          : note.tone === 'error' ? t('action.failed')
            : note.tone === 'stale' ? t('action.stale') : t('action.done')
      const title = busy ? t('action.busy')
        : text === '' ? t('hint.empty')
          : !plain ? t('hint.locked')
            : note !== null ? noteText
              : state.phase === 'variants' ? t('dock.variants')
                : state.phase === 'questions' ? t('dock.questions')
                  : t('hint.idle')

      return h(React.Fragment, null,
        h('button', {
          type: 'button',
          className: 'pp-btn',
          'data-tone': note === null ? undefined : note.tone,
          disabled,
          title,
          'aria-label': t('aria'),
          'aria-busy': busy || undefined,
          onClick: () => {
            void runPolish(store, {
              prompt: text,
              getDraft: () => latestDraft.current,
              inputActions,
            })
          },
        }, h(SparkleIcon, null), h('span', null, label)),
        h('span', { className: 'pp-sr', role: 'status', 'aria-live': 'polite' }, noteText),
      )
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

    /** The card under the composer: rewrite chooser or clarifying questions. */
    function PolishDock({ sessionId, useInput, inputActions, t }) {
      const store = storeOf(sessionId)
      const state = useStore(store)
      const draft = useInput(selector => selector.draft)
      const latestDraft = React.useRef(draft)
      latestDraft.current = draft
      const [answers, setAnswers] = React.useState({})

      React.useEffect(() => { setAnswers({}) }, [state.phase, state.questions])

      const open = state.phase === 'variants' || state.phase === 'questions'
      if (!open) return null

      const dismiss = () => { publish(store, { phase: 'idle', variants: [], questions: [] }) }
      const head = h('div', { className: 'pp-dock-head' },
        h('span', { className: 'pp-dock-title' },
          state.phase === 'variants' ? t('dock.variants') : t('dock.questions')),
        h('button', { type: 'button', className: 'pp-close', 'aria-label': t('dock.close'), onClick: dismiss }, '×'),
      )

      if (state.phase === 'variants') {
        return h('div', { className: 'pp-dock', role: 'group', 'aria-label': t('dock.aria') },
          head,
          h('div', { className: 'pp-body' },
            h('ul', { className: 'pp-list' }, state.variants.map((variant, index) => h('li', { key: index },
              h('button', {
                type: 'button',
                className: 'pp-row',
                title: variant,
                'aria-label': `${t('dock.use')} ${index + 1}`,
                onClick: () => {
                  inputActions.setDraft(variant)
                  publish(store, { phase: 'idle', variants: [], questions: [], note: { tone: 'done', key: 'note.done' } })
                },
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
          inputActions,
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

    function ButtonEntry(props) {
      if (!hasInputFace(props)) return null
      return withStyle(h(PolishButton, props))
    }

    function DockEntry(props) {
      if (!hasInputFace(props)) return null
      return withStyle(h(PolishDock, props))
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
        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'prompt-polish',
          order: 70,
          locale: NS,
        }, DockEntry))
      },
    }
  },
})