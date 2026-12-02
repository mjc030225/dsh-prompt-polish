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
/** Cap on the model reply, in tokens. */
const MAX_OUTPUT_TOKENS = 3000
/** Most rewrites returned in one call. */
const MAX_VARIANTS = 3
/** Most questions returned in one call. */
const MAX_QUESTIONS = 3
/** Cooperative budget for one request. */
const REQUEST_TIMEOUT_MS = 90_000

/** Error carrying the HTTP status and stable code the route reports. */
class PolishError extends Error {
  constructor(status, code, message) {
    super(message)
    this.status = status
    this.code = code
  }
}

/** Instruction sent as the system prompt on every polish call. */
function systemPrompt() {
  return [
    'You rewrite a user\'s rough idea into prompts that a large language model can execute well.',
    '',
    'Rules:',
    '- Make the deliverable explicit: what to produce, and what the result must satisfy.',
    '- Preserve every fact, name, number, and constraint the input states. Never invent requirements, background, or context the input does not give.',
    '- Write in the same language as the input.',
    '- Cut filler and repetition; prefer concrete verbs and specific quantities.',
    '- Do not pad with generic advice such as "think step by step" or "be accurate".',
    '- When the input is already clear, tighten it and keep its structure instead of rewriting it from scratch.',
    '',
    'Reply with one JSON object and nothing else: no prose, no code fences.',
    '',
    '{"variants": ["...", "..."]}',
    'One variant when one clear improvement exists. Two or three only when the idea genuinely supports different readings, such as a different deliverable, scope, or audience. Variants must differ in substance, never as rewordings of the same prompt.',
    '',
    '{"questions": [{"question": "...", "options": ["...", "..."]}]}',
    'One to three questions, only when a missing detail would materially change what the user gets: what to produce, for whom, or within which limits. Give each question two to four short candidate answers the user can pick without typing; the candidates must be mutually exclusive, concrete, and use the vocabulary the input already uses. Do not add an "other" choice, the interface supplies one. Never ask for anything the input already states, and never ask about tone or formatting preferences.',
    '',
    'Prefer variants. Ask questions only when a guess would change the result.',
  ].join('\n')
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
 * @returns the questions or variants it asked for, or undefined when unusable.
 */
function readReply(text) {
  const trimmed = text.trim()
  const candidates = [trimmed]
  const start = trimmed.indexOf('{')
  const end = trimmed.lastIndexOf('}')
  if (start !== -1 && end > start) candidates.push(trimmed.slice(start, end + 1))
  if (trimmed.startsWith('```')) {
    candidates.push(trimmed.replace(/^```[a-z]*\s*/i, '').replace(/\s*```$/, ''))
  }
  for (const candidate of candidates) {
    let parsed
    try {
      parsed = JSON.parse(candidate)
    } catch {
      continue
    }
    if (parsed === null || typeof parsed !== 'object') continue
    const questions = questionList(parsed.questions)
    if (questions.length > 0) return { kind: 'questions', questions }
    const variants = stringList(parsed.variants, MAX_VARIANTS)
    if (variants.length > 0) return { kind: 'variants', variants }
  }
  // The model ignored the contract but still produced prose: keep it usable as
  // one rewrite rather than failing a click the user already paid for.
  if (trimmed !== '') return { kind: 'variants', variants: [trimmed] }
  return undefined
}

/**
 * Rewrite one prompt with the deployment's default model.
 * @param ctx - registrant context carrying `llm` and `agentDefaultModel`.
 * @param request - caller payload: the rough prompt and optional clarifying answer.
 * @param signal - caller cancellation, forwarded to the model call.
 * @returns questions to ask, or rewrites to offer, plus the route that produced it.
 */
async function polish(ctx, request, signal) {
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

  const llm = ctx.get('llm')
  if (llm === undefined) throw new PolishError(503, 'model-unavailable', 'This deployment mounts no model service.')
  const selection = ctx.get('agentDefaultModel')?.currentSelection()
  const provider = selection?.provider
  const model = selection?.model
  if (typeof provider !== 'string' || typeof model !== 'string') {
    throw new PolishError(503, 'model-unavailable', 'Choose a default model in Settings first.')
  }

  const userText = clarification === ''
    ? prompt
    : `Original idea:\n${prompt}\n\nAdditional detail from the user:\n${clarification}`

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
  const stream = llm.stream({
    provider,
    model,
    system: systemPrompt(),
    messages: [{ role: 'user', content: [{ type: 'text', text: userText }] }],
    temperature: 0.2,
    maxTokens: MAX_OUTPUT_TOKENS,
    signal,
  })
  for await (const chunk of stream) {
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
        if (chunk.reason?.kind === 'error' || chunk.reason?.kind === 'aborted') failure = chunk.reason.failure
        break
      }
      default:
        break
    }
  }
  if (failure !== undefined) {
    throw new PolishError(502, 'model-failed', failure.message ?? 'The model call failed.')
  }
  const text = order
    .map(index => partials.get(index))
    .filter(partial => partial !== undefined && partial.kind === 'text')
    .map(partial => partial.text)
    .join('')
  const reply = readReply(text)
  if (reply === undefined) throw new PolishError(502, 'empty-result', 'The model returned no text.')
  return { ...reply, model: `${provider}/${model}` }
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
async function handleRequest(ctx, req, res) {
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
  const timer = setTimeout(() => { controller.abort() }, REQUEST_TIMEOUT_MS)
  res.on('close', () => { controller.abort() })
  try {
    const body = await readBody(req, MAX_BODY_BYTES)
    let payload
    try {
      payload = JSON.parse(body)
    } catch {
      throw new PolishError(400, 'invalid-json', 'The request body is not valid JSON.')
    }
    const result = await polish(ctx, payload, controller.signal)
    if (!res.writableEnded) {
      sendJson(res, 200, {
        ok: true,
        kind: result.kind,
        ...(result.kind === 'questions' ? { questions: result.questions } : { variants: result.variants }),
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
export function apply(ctx) {
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE_PATH,
    handler: (req, res) => { void handleRequest(ctx, req, res) },
  }), 'prompt-polish: HTTP route')
}