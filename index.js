/**
 * Host half of the prompt polish bundle.
 *
 * Owns the one thing the browser cannot do itself: one model call that turns a
 * rough idea into executable prompts. The composer button posts to a named HTTP
 * route; nothing here touches session state or the conversation log.
 */

/** Exact path the composer button posts to. */
const ROUTE_PATH = '/plugin/dsh-prompt-polish'
/** Largest accepted request body, in bytes. */
const MAX_BODY_BYTES = 256 * 1024
/** Longest prompt accepted for rewriting, in characters. */
const MAX_PROMPT_CHARS = 8000
/** Longest clarifying answer accepted alongside the prompt, in characters. */
const MAX_CLARIFICATION_CHARS = 4000
/** Most rewrites returned in one call. */
const MAX_VARIANTS = 3
/** Most questions returned in one call. */
const MAX_QUESTIONS = 3

/** How far a rewrite may move away from the original wording. */
const STRENGTHS = ['conservative', 'standard', 'bold']

const STRENGTH_RULES = {
  conservative: 'Change as little as possible: fix structure and ambiguity, keep the original wording wherever it already works.',
  standard: 'Rewrite freely for clarity, but keep every specific the input gives.',
  bold: 'Restructure aggressively: pick the shape that makes the request most executable, even if the wording changes a lot.',
}

/** Error carrying the HTTP status and stable code the route reports. */
class PolishError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

/**
 * Deployment defaults, overridable from the bundle row's `config`.
 *
 * A real Schemastery schema is what the Loader validates against and what the
 * Config inspector projects. It is imported optionally: a profile that cannot
 * resolve the package still gets a working plugin, just without schema
 * validation and defaults, so the route applies its own fallbacks.
 */
/**
 * Load Schemastery from wherever this deployment keeps it.
 *
 * A profile-installed bundle resolves its peers normally, but a linked checkout
 * is resolved through its real path, where the profile's `node_modules` is not
 * an ancestor. The profile directory is therefore tried as a second base.
 */
async function loadSchemastery() {
  try {
    const { default: z } = await import('@deepseek-ai/schemastery')
    return z
  } catch {
    const bases = [process.env.DSH_PROFILE_DIR, process.env.DSH_INSTALL_DIR].filter(base => typeof base === 'string' && base !== '')
    for (const base of bases) {
      try {
        const { createRequire } = await import('node:module')
        const requireFrom = createRequire(`${base}/package.json`)
        const resolved = requireFrom.resolve('@deepseek-ai/schemastery')
        const loaded = await import(`file://${resolved}`)
        const z = loaded.default ?? loaded
        if (z !== undefined) return z
      } catch {
        // Try the next base.
      }
    }
    return undefined
  }
}

export let Config
const z = await loadSchemastery()
try {
  if (z === undefined) throw new Error('schemastery unavailable')
  Config = z.object({
    provider: z.string(),
    model: z.string(),
    maxTokens: z.number().default(3000),
    temperature: z.number().default(0.2),
    strength: z.union(STRENGTHS.map(id => z.const(id))).default('standard'),
    maxVariants: z.number().default(3),
    timeoutMs: z.number().default(90_000),
    context: z.boolean().default(true),
    contextMessages: z.number().default(1),
    instruction: z.string(),
  })
} catch {
  // No Schemastery in this deployment: every option keeps its built-in fallback.
  Config = undefined
}

/** Instruction sent as the system prompt on every polish call. */
function systemPrompt(options) {
  const lines = [
    'You rewrite a user\'s rough idea into prompts that a large language model can execute well.',
    '',
    'Rules:',
    '- Make the deliverable explicit: what to produce, and what the result must satisfy.',
    '- Preserve every fact, name, number, and constraint the input states. Never invent requirements, background, or context the input does not give.',
    '- Write in the same language as the input.',
    '- Cut filler and repetition; prefer concrete verbs and specific quantities.',
    '- Do not pad with generic advice such as "think step by step" or "be accurate".',
    '- When the input is already clear, tighten it and keep its structure instead of rewriting it from scratch.',
  ]
  const strength = STRENGTH_RULES[options.strength]
  if (strength !== undefined) lines.push(`- ${strength}`)
  // Stated unconditionally: the rule is inert when no conversation is supplied,
  // and a conditional one would alternate the prompt's shape between calls.
  lines.push('- A recent conversation may precede the input. Use it only to resolve pronouns, shorthand, and unfinished thoughts; never rewrite it, never quote it, and never let it change the deliverable.')
  if (typeof options.instruction === 'string' && options.instruction.trim() !== '') {
    lines.push('', 'Additional instruction from the deployment:', options.instruction.trim())
  }
  lines.push(
    '',
    'Reply with exactly one JSON object and nothing else: no prose, no code fences, no second object.',
    'Never return both keys. Either rewrite the idea (variants) or ask (questions) — never both in one reply.',
    '',
    '{"variants": ["...", "..."]}',
    `One variant when one clear improvement exists. Two or ${options.maxVariants} only when the idea genuinely supports different readings, such as a different deliverable, scope, or audience. Variants must differ in substance, never as rewordings of the same prompt.`,
    '',
    '{"questions": [{"question": "...", "options": ["...", "..."]}]}',
    'One to three questions, only when a missing detail would materially change what the user gets: what to produce, for whom, or within which limits. Give each question two to four short candidate answers the user can pick without typing; the candidates must be mutually exclusive, concrete, and use the vocabulary the input already uses. Do not add an "other" choice, the interface supplies one. Never ask for anything the input already states, and never ask about tone or formatting preferences.',
    '',
    'Prefer variants. Ask questions only when a guess would change the result.',
  )
  return lines.join('\n')
}

/** Keep the non-empty trimmed strings of one array field, bounded. */
function stringList(value, limit) {
  if (!Array.isArray(value)) return []
  return value
    .filter(item => typeof item === 'string')
    .map(item => item.trim())
    .filter(item => item !== '')
    .slice(0, limit)
}

/**
 * Normalize the questions field: each entry is a question plus pickable options.
 * @param value - the model's `questions` value.
 * @returns at most MAX_QUESTIONS well-formed questions.
 */
function questionList(value) {
  if (!Array.isArray(value)) return []
  const questions = []
  for (const item of value) {
    if (typeof item === 'string') {
      const question = item.trim()
      if (question !== '') questions.push({ question, options: [] })
    } else if (item !== null && typeof item === 'object') {
      const question = typeof item.question === 'string' ? item.question.trim() : ''
      if (question !== '') questions.push({ question, options: stringList(item.options, 4) })
    }
    if (questions.length >= MAX_QUESTIONS) break
  }
  return questions
}

/**
 * Read the model's JSON reply.
 * @param text - raw model output.
 * @param maxVariants - cap on returned rewrites.
 * @returns the questions or variants it asked for, or undefined when unusable.
 */
/**
 * Every balanced top-level `{...}` in the text, outermost only.
 *
 * Models routinely answer with two objects side by side, or wrap one in prose.
 * Parsing each candidate separately recovers both; parsing the whole text never
 * would, because two concatenated objects are not valid JSON.
 * @param text - raw model output.
 * @returns the candidate substrings, in order.
 */
function jsonObjects(text) {
  const found = []
  let depth = 0
  let from = -1
  let inString = false
  let escaped = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (inString) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') { inString = true; continue }
    if (char === '{') {
      if (depth === 0) from = index
      depth += 1
    } else if (char === '}') {
      if (depth === 0) continue
      depth -= 1
      if (depth === 0 && from !== -1) {
        found.push(text.slice(from, index + 1))
        from = -1
      }
    }
  }
  return found
}

/**
 * Read the model's reply, accepting several objects and both payload kinds.
 * @param text - raw model output.
 * @param maxVariants - cap on returned rewrites.
 * @returns the questions or variants it asked for, or undefined when unusable.
 */
function readReply(text, maxVariants) {
  const trimmed = text.trim()
  if (trimmed === '') return undefined

  const questions = []
  const variants = []
  const seenQuestion = new Set()
  const seenVariant = new Set()

  const collect = parsed => {
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return
    for (const question of questionList(parsed.questions)) {
      if (seenQuestion.has(question.question)) continue
      seenQuestion.add(question.question)
      questions.push(question)
    }
    for (const variant of stringList(parsed.variants, maxVariants * 2)) {
      if (seenVariant.has(variant)) continue
      seenVariant.add(variant)
      variants.push(variant)
    }
  }

  for (const candidate of [trimmed, ...jsonObjects(trimmed)]) {
    try {
      collect(JSON.parse(candidate))
    } catch {
      // Not JSON on its own; the next candidate may be.
    }
  }

  // A fenced block whose braces did not survive the scan above.
  if (questions.length === 0 && variants.length === 0 && trimmed.startsWith('```')) {
    const inner = trimmed.replace(/^```[a-z]*\s*/i, '').replace(/\s*```$/, '')
    for (const candidate of [inner, ...jsonObjects(inner)]) {
      try {
        collect(JSON.parse(candidate))
      } catch {
        // Ignore a fenced block that still is not JSON.
      }
    }
  }

  // Questions win: they gate the next attempt, so offering both at once would
  // leave the rewrite list stale the moment an answer arrives.
  if (questions.length > 0) return { kind: 'questions', questions: questions.slice(0, MAX_QUESTIONS) }
  if (variants.length > 0) return { kind: 'variants', variants: variants.slice(0, maxVariants) }

  // No JSON at all: the model answered in prose, which is a usable rewrite.
  // Text that looks like JSON but did not parse is not: writing it back would
  // put `{"variants": ...}` in the user's draft.
  if (trimmed.includes('{') || trimmed.includes('}')) {
    throw new PolishError(502, 'unparseable-reply', 'The model reply was not valid JSON.')
  }
  return { kind: 'variants', variants: [trimmed] }
}

/** One recent conversation turn, reduced to what a rewrite needs. */
const MAX_TURN_CHARS = 1500

/**
 * The conversation a Session already has, oldest turn first.
 *
 * A rewrite that sees only the draft cannot resolve "this", "the previous one",
 * or a half-finished thought that continues an earlier turn. The surface is the
 * exact model-visible history, so the context matches what the agent itself saw.
 * @param ctx - registrant context.
 * @param sessionId - Session named by the request.
 * @param limit - how many trailing turns to keep.
 * @returns role/text pairs, empty when no backend or no Session is available.
 */
async function readConversation(ctx, sessionId, limit) {
  const query = ctx.get('sessionQuery')
  if (query === undefined || typeof sessionId !== 'string' || sessionId === '') return []
  let snapshot
  try {
    snapshot = await query.readSurface(sessionId)
  } catch {
    // No readable history is not a failure of the polish itself.
    return []
  }
  const events = Array.isArray(snapshot?.events) ? snapshot.events : []
  const turns = []
  for (const event of events) {
    const role = event?.type === 'user/message' ? 'user'
      : event?.type === 'assistant/message' ? 'assistant'
        : null
    if (role === null) continue
    const message = role === 'user' ? event.data : event.data?.message
    const blocks = Array.isArray(message?.content) ? message.content : []
    const text = blocks
      .filter(block => block?.type === 'text' && typeof block.text === 'string')
      .map(block => block.text)
      .join('\n')
      .trim()
    if (text === '') continue
    turns.push({ role, text: text.length > MAX_TURN_CHARS ? `${text.slice(0, MAX_TURN_CHARS)}…` : text })
  }
  return turns.slice(-limit)
}

/**
 * Rewrite one prompt with the deployment's default model.
 * @param ctx - registrant context carrying `llm` and `agentDefaultModel`.
 * @param config - resolved bundle configuration.
 * @param request - caller payload: the rough prompt and optional clarifying answer.
 * @param signal - caller cancellation, forwarded to the model call.
 * @returns questions to ask, or rewrites to offer, plus the route that produced it.
 */
async function polish(ctx, config, request, signal) {
  const body = request !== null && typeof request === 'object' ? request : {}
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : ''
  if (prompt === '') throw new PolishError(400, 'prompt-required', 'The prompt to polish is empty.')
  if (prompt.length > MAX_PROMPT_CHARS) {
    throw new PolishError(413, 'prompt-too-long', `The prompt exceeds ${MAX_PROMPT_CHARS} characters.`)
  }
  const clarification = typeof body.clarification === 'string' ? body.clarification.trim() : ''
  if (clarification.length > MAX_CLARIFICATION_CHARS) {
    throw new PolishError(413, 'clarification-too-long', `The clarification exceeds ${MAX_CLARIFICATION_CHARS} characters.`)
  }

  // A per-request strength wins over the bundle default; both fall back to standard.
  const requested = typeof body.strength === 'string' && STRENGTHS.includes(body.strength) ? body.strength : undefined
  const configured = typeof config.strength === 'string' && STRENGTHS.includes(config.strength) ? config.strength : undefined
  const strength = requested ?? configured ?? 'standard'

  const llm = ctx.get('llm')
  if (llm === undefined) throw new PolishError(503, 'model-unavailable', 'This deployment mounts no model service.')
  // An explicit config route wins; otherwise follow the deployment default.
  const selection = config.provider !== undefined && config.model !== undefined
    ? { provider: config.provider, model: config.model }
    : ctx.get('agentDefaultModel')?.currentSelection()
  const provider = selection?.provider
  const model = selection?.model
  if (typeof provider !== 'string' || typeof model !== 'string') {
    throw new PolishError(503, 'model-unavailable', 'Choose a default model in Settings first.')
  }
  // A reasoning model may refuse an unset effort or spend its whole budget
  // thinking; carry the route's own selection through, and cap reasoning so the
  // reply arrives.
  const reasoningEffort = typeof selection?.reasoningEffort === 'string' && selection.reasoningEffort !== ''
    ? selection.reasoningEffort
    : undefined

  const maxVariants = Number.isInteger(config.maxVariants) && config.maxVariants > 0
    ? Math.min(config.maxVariants, 5)
    : MAX_VARIANTS

  // Recent turns resolve what the draft refers to; they are never rewritten.
  const contextLimit = Number.isInteger(config.contextMessages) && config.contextMessages > 0
    ? Math.min(config.contextMessages, 20)
    : 1
  const conversation = config.context === false
    ? []
    : await readConversation(ctx, body.sessionId, contextLimit)

  const blocks = []
  if (conversation.length > 0) {
    blocks.push('Recent conversation, for context only. Do not rewrite or copy it:')
    for (const turn of conversation) blocks.push(`[${turn.role}] ${turn.text}`)
    blocks.push('')
    blocks.push('Rewrite only the message below, using the conversation solely to resolve what it refers to:')
  }
  blocks.push(clarification === ''
    ? prompt
    : `Original idea:\n${prompt}\n\nAdditional detail from the user:\n${clarification}`)
  const userText = blocks.join('\n')

  // Mirror the canonical assembler: deltas build a block, and a `block-end`
  // closes it with authoritative text. Delta-only and block-only adapters both
  // produce the same answer.
  const partials = new Map()
  const order = []
  const ensure = (index, kind) => {
    let partial = partials.get(index)
    if (partial === undefined) {
      partial = { kind, text: '', closed: false }
      partials.set(index, partial)
      order.push(index)
    }
    return partial
  }

  let failure
  let finish
  const stream = llm.stream({
    provider,
    model,
    system: systemPrompt({
      strength,
      instruction: config.instruction,
      maxVariants,
    }),
    messages: [{ role: 'user', content: [{ type: 'text', text: userText }] }],
    temperature: Number.isFinite(config.temperature) ? config.temperature : 0.2,
    maxTokens: Number.isFinite(config.maxTokens) && config.maxTokens > 0 ? config.maxTokens : 3000,
    ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
    signal,
  })
  // Hard ceiling on the whole exchange, independent of adapter cooperation.
  let timedOut = false
  const ceiling = setTimeout(() => { timedOut = true }, 60_000)
  for await (const chunk of stream) {
    if (timedOut) break
    switch (chunk?.type) {
      case 'text-delta': {
        const partial = ensure(chunk.index, 'text')
        if (!partial.closed) partial.text += chunk.text
        break
      }
      case 'block-end': {
        const partial = ensure(chunk.index, chunk.block.type)
        if (!partial.closed) {
          partial.closed = true
          if (chunk.block.type === 'text') partial.text = chunk.block.text
        }
        break
      }
      case 'finish': {
        finish = chunk.reason
        if (chunk.reason?.kind === 'error' || chunk.reason?.kind === 'aborted') failure = chunk.reason.failure
        break
      }
      default:
        break
    }
  }
  clearTimeout(ceiling)
  if (timedOut) {
    throw new PolishError(504, 'model-timeout', 'The model did not answer in time.')
  }
  if (failure !== undefined) {
    throw new PolishError(502, 'model-failed', failure.message ?? 'The model call failed.')
  }
  const text = order
    .map(index => partials.get(index))
    .filter(partial => partial !== undefined && partial.kind === 'text')
    .map(partial => partial.text)
    .join('')
  const reply = readReply(text, maxVariants)
  if (reply === undefined) throw new PolishError(502, 'empty-result', 'The model returned no text.')
  // A capped reply usually means a cut-off rewrite; say so instead of pretending.
  const truncated = finish?.kind === 'max-tokens'
  return { ...reply, truncated, strength, model: `${provider}/${model}` }
}

/** Write one JSON response, tolerating a socket the caller already dropped. */
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  try {
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': Buffer.byteLength(body),
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    })
    res.end(body)
  } catch {
    // The connection closed while the model call ran; there is nobody to answer.
  }
}

/**
 * Read one request body as UTF-8 text.
 * @param req - the incoming request.
 * @param limit - largest accepted body in bytes.
 * @returns the decoded body.
 */
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', chunk => {
      size += chunk.length
      if (size > limit) {
        reject(new PolishError(413, 'payload-too-large', `The request body exceeds ${limit} bytes.`))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/** Answer one browser request end to end. */
async function handleRequest(ctx, config, req, res) {
  const rejection = ctx.get('connection')?.requestRejection({ headers: req.headers })
  if (rejection !== undefined) {
    sendJson(res, rejection, { ok: false, error: { code: 'untrusted-request', message: 'This request is not from the authenticated page.' } })
    return
  }
  if (req.method !== 'POST') {
    try {
      res.writeHead(405, { allow: 'POST' }).end()
    } catch {
      // Same story: the caller is gone.
    }
    return
  }

  const controller = new AbortController()
  const timeout = Number.isFinite(config.timeoutMs) && config.timeoutMs > 0 ? config.timeoutMs : 90_000
  const timer = setTimeout(() => { controller.abort() }, timeout)
  res.on('close', () => { controller.abort() })
  try {
    const body = await readBody(req, MAX_BODY_BYTES)
    let payload
    try {
      payload = JSON.parse(body)
    } catch {
      throw new PolishError(400, 'invalid-json', 'The request body is not valid JSON.')
    }
    const result = await polish(ctx, config, payload, controller.signal)
    if (!res.writableEnded) {
      sendJson(res, 200, {
        ok: true,
        kind: result.kind,
        ...(result.kind === 'questions' ? { questions: result.questions } : { variants: result.variants }),
        truncated: result.truncated,
        strength: result.strength,
        model: result.model,
      })
    }
  } catch (error) {
    if (res.writableEnded) return
    if (error instanceof PolishError) {
      sendJson(res, error.status, { ok: false, error: { code: error.code, message: error.message } })
      return
    }
    const message = error instanceof Error ? error.message : 'The polish request failed.'
    sendJson(res, 500, { ok: false, error: { code: 'internal-error', message } })
  } finally {
    clearTimeout(timer)
  }
}

/** The route lives on the browser HTTP carrier, so this plugin activates with it. */
export const inject = ['webServer']

/** Register the route the composer button posts to. */
export function apply(ctx, config = {}) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE_PATH,
    handler: (req, res) => { void handleRequest(ctx, config, req, res) },
  }), 'prompt-polish: HTTP route')
}