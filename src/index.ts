/**
 * EasyScience language boundary, host face.
 *
 * Every plain user prompt that contains natural Chinese is translated to
 * English before the step is admitted, so the model-visible session history is
 * English. The default review mode holds the step until the Client confirms or
 * edits the translation; any translation failure is held as an error instead
 * of releasing the Chinese original. Model calls stay behind the local
 * ScienceCome language service, which owns the Magpie route and credentials.
 */
import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'esh-language'

/** How a Chinese prompt reaches the model. */
export type LanguageMode = 'auto' | 'review'

/** Plugin row configuration. */
export interface Config {
  /** Local ScienceCome language service; loopback only. */
  serviceUrl?: string
  /** Initial mode for a Session with no explicit choice. */
  defaultMode?: LanguageMode
  /** How long a held step waits for the Client before it is dropped. */
  reviewTimeoutMs?: number
  /** Upper bound of one translated prompt. */
  maxTextBytes?: number
  /** Upper bound of one translation service call. */
  translateTimeoutMs?: number
  /** Run the catalog decision layer for every plain prompt. */
  decision?: boolean
  /** Upper bound of one decision service call; failures are display-only. */
  decisionTimeoutMs?: number
}

/** One text block of a model-facing message. */
interface ContentBlockLike {
  readonly type: string
  readonly text?: string
}

/** The user-role message fields the language boundary reads and rewrites. */
interface UserMessageLike {
  readonly role: string
  readonly id: string
  readonly source: { readonly kind: string }
  readonly content: readonly ContentBlockLike[]
}

/** The entered-step decision the loop consumes. */
type PreStepDecisionLike =
  | { readonly kind: 'reject' }
  | {
    readonly kind: 'enter'
    readonly messages: readonly UserMessageLike[]
    readonly startsRequestSeries?: true
  }

/** Payload of the agent-scoped `agent/pre-step` waterfall. */
interface PreStepPayloadLike {
  readonly agent: { readonly session: { readonly id: string } }
  readonly messages: readonly UserMessageLike[]
  readonly signal: AbortSignal
}

declare module '@deepseek-ai/cordis' {
  interface Events {
    'agent/pre-step'(
      payload: PreStepPayloadLike,
      next: () => Promise<PreStepDecisionLike>,
    ): Promise<PreStepDecisionLike>
  }

  interface Context {
    /** Boundary service, present once this plugin is mounted. */
    eshLanguage: EshLanguageService
  }
}

/** One held pre-step waiting for a human or an automatic decision. */
interface ReviewEntry {
  readonly requestId: string
  readonly sessionId: string
  readonly original: string
  english: string
  status: 'review' | 'error'
  error: string | undefined
  readonly decision: DecisionWire | undefined
  /** Settle the held step and remove the entry. */
  readonly settle: (outcome: ReviewOutcome) => void
}

/** What a held step can resolve to. */
type ReviewOutcome =
  | { readonly kind: 'send'; readonly english: string }
  | { readonly kind: 'cancel' }

/** One catalog decision as the Client reads it. */
export interface DecisionWire {
  readonly answer: string
  readonly p: number
  readonly band: string
  readonly mode: string
  readonly probabilities: Readonly<Record<string, number>>
}

/** Latest decision plus the Session and time that produced it. */
export interface LatestDecisionWire extends DecisionWire {
  readonly sessionId: string
  readonly at: number
}

/** Review state as the Client reads it. */
export interface PendingReviewWire {
  readonly requestId: string
  readonly sessionId: string
  readonly original: string
  readonly english: string
  readonly status: 'review' | 'error'
  readonly error?: string
  readonly mode: LanguageMode
  readonly decision?: DecisionWire
}

const HAN = /[㐀-鿿豈-﫿]|[\u{20000}-\u{2FA1F}]/u
const FENCED = /```[\s\S]*?```|~~~[\s\S]*?~~~/gu
const INLINE = /`[^`\n]*`/gu

/** True only for Han outside fenced and inline code. */
function hasNaturalHan(text: string): boolean {
  return HAN.test(text.replace(FENCED, '').replace(INLINE, ''))
}

/** Join every text block of one message in order. */
function joinedText(message: UserMessageLike): string | undefined {
  const parts = message.content
    .filter((block): block is ContentBlockLike & { text: string } =>
      block.type === 'text' && typeof block.text === 'string')
    .map(block => block.text)
  return parts.length === 0 ? undefined : parts.join('\n\n')
}

/** Replace every text block with one English block at the first text position. */
function replacedContent(message: UserMessageLike, english: string): readonly ContentBlockLike[] {
  const content: ContentBlockLike[] = []
  let inserted = false
  for (const block of message.content) {
    if (block.type !== 'text') {
      content.push(block)
      continue
    }
    if (!inserted) {
      content.push({ type: 'text', text: english })
      inserted = true
    }
  }
  return content
}

/** A plain prompt the boundary owns: user role and the user's own source. */
function isPlainPrompt(message: UserMessageLike): boolean {
  return message.role === 'user' && message.source.kind === 'user'
}

/** User-facing label for a stable service error code; never includes the text. */
function errorLabel(code: unknown): string {
  switch (code) {
    case 'translation_failed':
      return '翻译服务调用失败'
    case 'chinese_residue_in_target':
      return '译文仍含中文，已拒绝'
    case 'translation_empty':
    case 'empty_translation':
      return '翻译服务返回空译文'
    case 'text_too_large':
      return '原文超过可翻译长度'
    case 'text_invalid_unicode':
      return '原文编码无效'
    case 'unsupported_direction':
      return '翻译方向不受支持'
    default:
      return typeof code === 'string' ? `翻译失败（${code}）` : '翻译失败'
  }
}

/** Error message without any prompt text. */
function safeMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Host half of the language boundary.
 */
export default class EshLanguageService extends TypertRemoteService {
  private readonly serviceUrl: string
  private readonly reviewTimeoutMs: number
  private readonly maxTextBytes: number
  private readonly translateTimeoutMs: number
  private readonly decisionEnabled: boolean
  private readonly decisionTimeoutMs: number
  private mode: LanguageMode
  private latest: LatestDecisionWire | undefined
  private readonly reviews = new Map<string, ReviewEntry>()

  /**
   * @param ctx - host context.
   * @param config - the plugin row's configuration.
   */
  constructor(ctx: Context, config: Config = {}) {
    super(ctx, 'eshLanguage', { namespace: 'eshLanguage' })
    this.serviceUrl = (config.serviceUrl ?? 'http://127.0.0.1:18088').replace(/\/+$/, '')
    this.mode = config.defaultMode === 'auto' ? 'auto' : 'review'
    this.reviewTimeoutMs = config.reviewTimeoutMs ?? 600_000
    this.maxTextBytes = config.maxTextBytes ?? 12_000
    this.translateTimeoutMs = config.translateTimeoutMs ?? 60_000
    this.decisionEnabled = config.decision !== false
    this.decisionTimeoutMs = config.decisionTimeoutMs ?? 8_000
    ctx.effect(() => {
      const dispose = ctx.on('agent/pre-step', async (payload, next) => {
        const decision = await next()
        return await this.enter(payload, decision)
      })
      return () => {
        dispose()
        for (const entry of [...this.reviews.values()]) entry.settle({ kind: 'cancel' })
        this.reviews.clear()
      }
    }, 'esh-language: pre-step boundary')
  }

  /** Current mode of one Session. */
  private modeOf(): LanguageMode {
    return this.mode
  }

  /** Wire value of one held review. */
  private wire(entry: ReviewEntry): PendingReviewWire {
    return {
      requestId: entry.requestId,
      sessionId: entry.sessionId,
      original: entry.original,
      english: entry.english,
      status: entry.status,
      ...entry.error === undefined ? {} : { error: entry.error },
      mode: this.modeOf(),
      ...entry.decision === undefined ? {} : { decision: entry.decision },
    }
  }

  /** Rewrite admitted user prompts; a cancelled review drops the whole step. */
  private async enter(
    payload: PreStepPayloadLike,
    decision: PreStepDecisionLike,
  ): Promise<PreStepDecisionLike> {
    if (decision.kind !== 'enter') return decision
    const messages = [...decision.messages]
    let changed = false
    for (let index = 0; index < messages.length; index += 1) {
      const message = messages[index]
      if (!isPlainPrompt(message)) continue
      const original = joinedText(message)
      if (original === undefined || original.trim() === '') continue
      const needsTranslation = hasNaturalHan(original)
      const english = await this.resolve(
        payload.agent.session.id,
        original,
        needsTranslation,
        payload.signal,
      )
      if (english === undefined) return { kind: 'reject' }
      if (!needsTranslation) continue
      messages[index] = { ...message, content: replacedContent(message, english) }
      changed = true
    }
    return changed ? { ...decision, messages } : decision
  }

  /**
   * Translate one prompt and run the catalog decision in parallel; in review
   * mode or after a translation failure, hold the step for the Client.
   * Returns the admitted text, or undefined when the user cancels.
   */
  private async resolve(
    sessionId: string,
    original: string,
    needsTranslation: boolean,
    signal: AbortSignal,
  ): Promise<string | undefined> {
    const decisionPromise = this.decide(original)
    const record = (decision: DecisionWire | undefined): void => {
      if (decision === undefined) return
      this.latest = { sessionId, at: Date.now(), ...decision }
    }
    let english = original
    let failure: string | undefined
    if (needsTranslation) {
      try {
        english = await this.translate(original)
      } catch (error) {
        failure = errorLabel(safeMessage(error))
      }
    }
    const status = failure === undefined ? 'review' : 'error'
    if (!needsTranslation) {
      void decisionPromise.then(record)
      return original
    }
    if (this.modeOf() === 'auto' && status === 'review') {
      // The decision is display-only in auto mode; do not delay admission for it.
      void decisionPromise.then(record)
      return english
    }
    const decision = await decisionPromise
    record(decision)
    const outcome = await this.hold(sessionId, original, english, status, failure, decision, signal)
    return outcome.kind === 'send' ? outcome.english : undefined
  }

  /** Publish one review and wait for its Client answer, cancellation, or timeout. */
  private hold(
    sessionId: string,
    original: string,
    english: string,
    status: 'review' | 'error',
    error: string | undefined,
    decision: DecisionWire | undefined,
    signal: AbortSignal,
  ): Promise<ReviewOutcome> {
    const requestId = randomUUID()
    return new Promise<ReviewOutcome>((resolve) => {
      let settled = false
      const settle = (outcome: ReviewOutcome): void => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        signal.removeEventListener('abort', onAbort)
        this.reviews.delete(requestId)
        resolve(outcome)
      }
      const timer = setTimeout(() => { settle({ kind: 'cancel' }) }, this.reviewTimeoutMs)
      const onAbort = (): void => { settle({ kind: 'cancel' }) }
      if (signal.aborted) {
        settle({ kind: 'cancel' })
        return
      }
      signal.addEventListener('abort', onAbort, { once: true })
      this.reviews.set(requestId, { requestId, sessionId, original, english, status, error, decision, settle })
    })
  }

  /** Call the local language service; never returns Chinese for a successful call. */
  private async translate(text: string, source = 'zh', target = 'en'): Promise<string> {
    const controller = new AbortController()
    const timer = setTimeout(() => { controller.abort() }, this.translateTimeoutMs)
    try {
      const response = await fetch(`${this.serviceUrl}/text/translate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, source, target }),
        signal: controller.signal,
      })
      const body = await response.json().catch(() => undefined) as
        | { readonly text?: unknown; readonly error?: { readonly code?: unknown } }
        | undefined
      if (!response.ok) throw new Error(String(body?.error?.code ?? `http_${response.status}`))
      if (typeof body?.text !== 'string' || body.text.trim() === '') throw new Error('empty_translation')
      return body.text
    } finally {
      clearTimeout(timer)
    }
  }

  /** Run the catalog decision layer; a failure is display-only. */
  private async decide(text: string): Promise<DecisionWire | undefined> {
    if (!this.decisionEnabled) return undefined
    const controller = new AbortController()
    const timer = setTimeout(() => { controller.abort() }, this.decisionTimeoutMs)
    try {
      const response = await fetch(`${this.serviceUrl}/decision/catalog`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      })
      const body = await response.json().catch(() => undefined) as {
        readonly ok?: unknown
        readonly answer?: unknown
        readonly p?: unknown
        readonly band?: unknown
        readonly mode?: unknown
        readonly probabilities?: unknown
      } | undefined
      if (!response.ok || body?.ok !== true) return undefined
      if (typeof body.answer !== 'string' || body.answer === '') return undefined
      const probabilities: Record<string, number> = {}
      if (typeof body.probabilities === 'object' && body.probabilities !== null) {
        for (const [key, value] of Object.entries(body.probabilities)) {
          if (typeof value === 'number' && Number.isFinite(value)) probabilities[key] = value
        }
      }
      return {
        answer: body.answer,
        p: typeof body.p === 'number' && Number.isFinite(body.p) ? body.p : 0,
        band: typeof body.band === 'string' ? body.band : '',
        mode: typeof body.mode === 'string' ? body.mode : '',
        probabilities,
      }
    } catch {
      return undefined
    } finally {
      clearTimeout(timer)
    }
  }

  /** Every review still waiting for its Client. */
  @Remote
  async pending(): Promise<PendingReviewWire[]> {
    return [...this.reviews.values()].map(entry => this.wire(entry))
  }

  /** Latest catalog decision, for the Client's decision chip. */
  @Remote
  async latestDecision(): Promise<LatestDecisionWire | null> {
    return this.latest ?? null
  }

  /** Translate one settled assistant answer for display; the Session log stays English. */
  @Remote
  async translateDisplay(text: string): Promise<{ text: string }> {
    if (text.trim() === '') return { text }
    if (Buffer.byteLength(text, 'utf8') > this.maxTextBytes) throw new Error('text_too_large')
    return { text: await this.translate(text, 'en', 'zh') }
  }

  /** Answer one review with the English text that will actually be admitted. */
  @Remote
  async answer(requestId: string, english: string): Promise<{ ok: true }> {
    const entry = this.reviews.get(requestId)
    if (entry === undefined) throw new Error('review_not_found')
    if (entry.status !== 'review') throw new Error('review_not_ready')
    const text = english.trim()
    if (text === '') throw new Error('english_empty')
    if (Buffer.byteLength(text, 'utf8') > this.maxTextBytes) throw new Error('english_too_large')
    if (hasNaturalHan(text)) throw new Error('chinese_residue')
    entry.settle({ kind: 'send', english: text })
    return { ok: true }
  }

  /** Drop one held prompt instead of sending it. */
  @Remote
  async cancel(requestId: string): Promise<{ ok: true }> {
    this.reviews.get(requestId)?.settle({ kind: 'cancel' })
    return { ok: true }
  }

  /** Retry the translation of a held error entry. */
  @Remote
  async retry(requestId: string): Promise<PendingReviewWire> {
    const entry = this.reviews.get(requestId)
    if (entry === undefined) throw new Error('review_not_found')
    if (entry.status !== 'error') throw new Error('review_not_error')
    try {
      entry.english = await this.translate(entry.original)
      entry.status = 'review'
      entry.error = undefined
    } catch (error) {
      entry.error = errorLabel(safeMessage(error))
    }
    return this.wire(entry)
  }

  /** Read the current mode. */
  @Remote
  async currentMode(): Promise<{ mode: LanguageMode }> {
    return { mode: this.modeOf() }
  }

  /** Set the mode for later prompts. */
  @Remote
  async setCurrentMode(mode: string): Promise<{ mode: LanguageMode }> {
    if (mode !== 'auto' && mode !== 'review') throw new Error('invalid_mode')
    this.mode = mode
    return { mode }
  }

  /** Set the Session's mode for later prompts (all Sessions share one mode). */
  @Remote
  async setMode(sessionId: string, mode: string): Promise<{ mode: LanguageMode }> {
    if (mode !== 'auto' && mode !== 'review') throw new Error('invalid_mode')
    this.mode = mode
    return { mode }
  }
}
