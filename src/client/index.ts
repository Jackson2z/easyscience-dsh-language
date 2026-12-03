/**
 * EasyScience language boundary, browser face.
 *
 * Polls the Host for prompts held before model admission and publishes one
 * `language-review` pending interaction per Session, so the conversation
 * composer seat renders the original next to an editable English translation.
 * The Host owns translation and validation; this face only presents and
 * answers.
 */
import { createElement, useEffect, useState } from 'react'
import { MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives'
import type { Context } from '@deepseek-ai/cordis'

/** Untyped element factory: props carry DOM handlers whose React types the build does not need. */
const h = createElement as unknown as (type: unknown, props?: Record<string, unknown> | null, ...children: unknown[]) => unknown

/** Cordis plugin name used by loader diagnostics. */
export const name = 'esh-language'

/** Client services this face uses. */
export const inject = ['connection', 'slots', 'uiSession']

interface RpcResult {
  readonly ok: boolean
  readonly value?: unknown
  readonly error?: { readonly message?: string } | undefined
}

interface Rpc {
  call(channel: string, endpoint: string, payload: unknown): Promise<RpcResult>
}

interface SlotsFace {
  inject(name: string, register: () => unknown): unknown
  register(contribution: Record<string, unknown>, component: unknown): unknown
}

interface SessionStatusLike {
  readonly running?: boolean
}

interface UiSessionFace {
  registerPendingInteraction<T extends PendingInteractionLike>(
    precedence: (interaction: T) => number,
  ): (interaction: T, delegate: () => Promise<void>) => () => void
  readonly sessionStatus: {
    getSnapshot(): ReadonlyMap<string, SessionStatusLike>
    subscribe(listener: () => void): () => void
  }
}

interface PendingInteractionLike {
  readonly key: string
  readonly kind: string
  readonly sessionId: string
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    connection: { rpc: Rpc }
    slots: SlotsFace
    uiSession: UiSessionFace
  }
}

/** One catalog decision as the Client reads it. */
interface DecisionWire {
  readonly answer: string
  readonly p: number
  readonly band: string
  readonly mode: string
  readonly probabilities: Readonly<Record<string, number>>
}

/** Latest decision plus the Session that produced it. */
interface LatestDecisionWire extends DecisionWire {
  readonly sessionId: string
  readonly at: number
}

/** One Host-held prompt as the Client reads it. */
interface PendingWire {
  readonly requestId: string
  readonly sessionId: string
  readonly original: string
  readonly english: string
  readonly status: 'review' | 'error'
  readonly error?: string
  readonly mode: 'auto' | 'review'
  readonly decision?: DecisionWire
}

/** Host calls this face makes. */
interface ReviewApi {
  answer(requestId: string, english: string): Promise<void>
  cancel(requestId: string): Promise<void>
  retry(requestId: string): Promise<PendingWire>
  setMode(sessionId: string, mode: 'auto' | 'review'): Promise<void>
  currentMode(): Promise<'auto' | 'review'>
  setCurrentMode(mode: 'auto' | 'review'): Promise<void>
  latestDecision(): Promise<LatestDecisionWire | null>
  translateDisplay(text: string): Promise<string>
}

/** Standard Session props the composer seat supplies to this face. */
interface PanelProps {
  readonly matched: PendingReview
  readonly inputActions?: { setDraft(text: string): void }
}

/** One assistant answer block offered by the Chat display slot. */
interface AssistantTextProps {
  readonly text: string
  readonly streaming: boolean
  readonly textInteractionSource: boolean
  readonly labels: unknown
  readonly fileMentions?: unknown
  readonly pathImages?: unknown
}

/** One published review; identity is the Host request id. */
class PendingReview implements PendingInteractionLike {
  readonly kind = 'language-review'
  readonly key: string
  wire: PendingWire
  /** Remove this seat now that its Host request settled. */
  dismiss: () => void = () => {}

  constructor(wire: PendingWire, readonly api: ReviewApi) {
    this.wire = wire
    this.key = `language-review:${wire.requestId}`
  }

  get sessionId(): string {
    return this.wire.sessionId
  }
}

/** Unwrap one Remote result without hiding its business error. */
async function call<T>(rpc: Rpc, method: string, args: Record<string, unknown>): Promise<T> {
  const result = await rpc.call('/api', `eshLanguage/${method}`, { args })
  if (!result.ok) throw new Error(result.error?.message ?? 'language_rpc_failed')
  return result.value as T
}

/** User-facing label for a stable Host error message. */
function panelError(error: unknown): string {
  const code = error instanceof Error ? error.message : String(error)
  switch (code) {
    case 'chinese_residue':
      return '英文里仍有中文，请删除后再发送'
    case 'english_empty':
      return '英文译文不能为空'
    case 'english_too_large':
      return '英文译文太长'
    case 'review_not_found':
      return '这次确认已结束'
    case 'review_not_ready':
      return '这次确认目前不可发送'
    case 'review_not_error':
      return '当前不是翻译失败状态'
    case 'language_rpc_failed':
      return '语言服务不可达'
    default:
      return code.startsWith('翻译失败') ? code : `语言服务错误（${code}）`
  }
}

/** Shared caption style. */
const CAPTION: Record<string, unknown> = {
  fontSize: '12px',
  color: 'rgba(128,128,128,0.9)',
  marginBottom: '4px',
}

/** Chip style shared by the mode and decision buttons. */
const CHIP_STYLE: Record<string, unknown> = {
  padding: '2px 8px',
  borderRadius: '999px',
  border: '1px solid rgba(128,128,128,0.35)',
  background: 'transparent',
  color: 'rgba(128,128,128,0.95)',
  fontSize: '11px',
  cursor: 'pointer',
}

/** Catalog domain labels as the user reads them. */
const DOMAIN_LABELS: Readonly<Record<string, string>> = {
  hpc: '超算与传输',
  ops: '运维与网络',
  sim: 'CFD 与仿真',
  viz: '作图与可视化',
  wrf: 'WRF 模拟',
  comms: '通讯协作',
  agents: 'Agent 调度',
  memory: '记忆宫殿',
  writing: '写作',
  research: '科研实验',
  governance: '技能治理',
  literature: '文献',
  engineering: '工程与代码',
}

/** Chinese label for one catalog domain slug. */
function domainLabel(key: string): string {
  return DOMAIN_LABELS[key] ?? key
}

/** One probability as a whole percentage. */
function percent(value: number): string {
  const bounded = Math.max(0, Math.min(1, value))
  return `${Math.round(bounded * 100)}%`
}

/** One review seat: original on the left, editable English on the right. */
function LanguageReviewPanel(props: PanelProps): unknown {
  const review = props.matched
  const wire = review.wire
  const [english, setEnglish] = useState(wire.english)
  const [status, setStatus] = useState(wire.status)
  const [error, setError] = useState(wire.error ?? '')
  const [busy, setBusy] = useState(false)
  const [auto, setAuto] = useState(wire.mode === 'auto')

  useEffect(() => {
    setEnglish(wire.english)
    setStatus(wire.status)
    setError(wire.error ?? '')
  }, [wire.requestId, wire.status, wire.english, wire.error])

  const send = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await review.api.answer(wire.requestId, english)
      review.dismiss()
    } catch (caught) {
      setError(panelError(caught))
    } finally {
      setBusy(false)
    }
  }

  const cancel = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    try {
      props.inputActions?.setDraft(wire.original)
      await review.api.cancel(wire.requestId)
      review.dismiss()
    } catch (caught) {
      setError(panelError(caught))
    } finally {
      setBusy(false)
    }
  }

  const retry = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const next = await review.api.retry(wire.requestId)
      setEnglish(next.english)
      setStatus(next.status)
      setError(next.error ?? '')
    } catch (caught) {
      setError(panelError(caught))
    } finally {
      setBusy(false)
    }
  }

  const toggleAuto = async (checked: boolean): Promise<void> => {
    setAuto(checked)
    setError('')
    try {
      await review.api.setMode(wire.sessionId, checked ? 'auto' : 'review')
    } catch (caught) {
      setError(panelError(caught))
    }
  }

  const decision = wire.decision
  const alternatives = decision === undefined
    ? ''
    : Object.entries(decision.probabilities)
      .filter(([key]) => key !== decision.answer)
      .sort((left, right) => right[1] - left[1])
      .slice(0, 4)
      .map(([key, value]) => `${domainLabel(key)} ${percent(value)}`)
      .join(' · ')
  const decisionRow = decision === undefined
    ? null
    : h(
      'div',
      {
        style: { ...CAPTION, marginBottom: 0 },
        title: alternatives === '' ? undefined : `其他：${alternatives}`,
      },
      `认知层 · ${domainLabel(decision.answer)} ${percent(decision.p)}`
        + `${decision.band === '' ? '' : `（${decision.band}）`}`
        + `${alternatives === '' ? '' : ` · 其他 ${alternatives}`}`,
    )

  const footer = h(
    'div',
    { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
    h(
      'label',
      { style: { fontSize: '12px', color: 'rgba(128,128,128,0.95)' } },
      h('input', {
        type: 'checkbox',
        checked: auto,
        onChange: (event: { target: { checked: boolean } }) => { void toggleAuto(event.target.checked) },
      }),
      ' 自动模式（以后的中文直接发送英文）',
    ),
    h('span', { style: { color: '#d33', fontSize: '12px' } }, error),
    h('span', { style: { flex: '1' } }),
    h('button', { type: 'button', disabled: busy, onClick: () => { void cancel() } }, '取消'),
    status === 'error'
      ? h('button', { type: 'button', disabled: busy, onClick: () => { void retry() } }, '重试翻译')
      : h('button', { type: 'button', disabled: busy, onClick: () => { void send() } }, '发送英文'),
  )

  if (status === 'error') {
    return h(
      'div',
      {
        style: {
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          padding: '10px 12px',
          width: '100%',
          boxSizing: 'border-box',
        },
      },
      decisionRow,
      h('div', { style: CAPTION }, '中文原文（尚未发送）'),
      h(
        'pre',
        {
          style: {
            whiteSpace: 'pre-wrap',
            margin: 0,
            maxHeight: '180px',
            overflow: 'auto',
            fontSize: '13px',
          },
        },
        wire.original,
      ),
      h('div', { style: { color: '#d33', fontSize: '13px' } }, `英文译文未就绪：${wire.error ?? error}`),
      footer,
    )
  }

  return h(
    'div',
    {
      style: {
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        padding: '10px 12px',
        width: '100%',
        boxSizing: 'border-box',
      },
    },
    decisionRow,
    h(
      'div',
      { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', alignItems: 'stretch' } },
      h(
        'div',
        { style: { minWidth: 0 } },
        h('div', { style: CAPTION }, '中文原文'),
        h(
          'pre',
          {
            style: {
              whiteSpace: 'pre-wrap',
              margin: 0,
              maxHeight: '240px',
              overflow: 'auto',
              fontSize: '13px',
            },
          },
          wire.original,
        ),
      ),
      h(
        'div',
        { style: { minWidth: 0 } },
        h('div', { style: CAPTION }, '英文译文（可编辑，发送给模型的就是这里）'),
        h('textarea', {
          value: english,
          onChange: (event: { target: { value: string } }) => { setEnglish(event.target.value) },
          spellCheck: false,
          style: {
            width: '100%',
            minHeight: '160px',
            maxHeight: '240px',
            resize: 'vertical',
            boxSizing: 'border-box',
            fontSize: '13px',
            fontFamily: 'inherit',
          },
        }),
      ),
    ),
    footer,
  )
}

/**
 * Install the review poller and the composer seat.
 * @param ctx - Client root context.
 */
export function apply(ctx: Context): void {
  const rpc = ctx.connection.rpc
  const api: ReviewApi = {
    answer: async (requestId, english) => { await call(rpc, 'answer', { requestId, english }) },
    cancel: async (requestId) => { await call(rpc, 'cancel', { requestId }) },
    retry: async (requestId) => await call<PendingWire>(rpc, 'retry', { requestId }),
    setMode: async (sessionId, mode) => { await call(rpc, 'setMode', { sessionId, mode }) },
    currentMode: async () => (await call<{ mode: 'auto' | 'review' }>(rpc, 'currentMode', {})).mode,
    setCurrentMode: async (mode) => { await call(rpc, 'setCurrentMode', { mode }) },
    latestDecision: async () => await call<LatestDecisionWire | null>(rpc, 'latestDecision', {}),
    translateDisplay: async (text) => (await call<{ text: string }>(rpc, 'translateDisplay', { text })).text,
  }
  const publish = ctx.uiSession.registerPendingInteraction<PendingReview>(() => -1)
  const active = new Map<string, { readonly review: PendingReview; readonly unpublish: () => void }>()
  const decisionState: { value: LatestDecisionWire | null; listeners: Set<() => void> } = {
    value: null,
    listeners: new Set(),
  }
  const setDecision = (value: LatestDecisionWire): void => {
    decisionState.value = value
    for (const listener of decisionState.listeners) listener()
  }
  let timer: ReturnType<typeof setInterval> | undefined
  let inFlight = false
  const displayCache = new Map<string, Promise<string>>()
  const translateDisplay = (text: string): Promise<string> => {
    const cached = displayCache.get(text)
    if (cached !== undefined) return cached
    const pending = api.translateDisplay(text)
    displayCache.set(text, pending)
    pending.catch(() => { displayCache.delete(text) })
    if (displayCache.size > 200) {
      const oldest = displayCache.keys().next().value
      if (oldest !== undefined) displayCache.delete(oldest)
    }
    return pending
  }

  const sync = async (): Promise<void> => {
    if (inFlight) return
    inFlight = true
    try {
      const [pendingResult, decisionResult] = await Promise.allSettled([
        call<PendingWire[]>(rpc, 'pending', {}),
        api.latestDecision(),
      ])
      if (decisionResult.status === 'fulfilled' && decisionResult.value !== null) {
        setDecision(decisionResult.value)
      }
      if (pendingResult.status !== 'fulfilled') return
      const list = pendingResult.value
      const seen = new Set<string>()
      for (const wire of list) {
        seen.add(wire.requestId)
        const existing = active.get(wire.requestId)
        if (existing !== undefined) {
          existing.review.wire = wire
          continue
        }
        const review = new PendingReview(wire, api)
        const unpublish = publish(review, async () => {
          try {
            await api.cancel(wire.requestId)
          } catch {
            // Teardown cannot surface a Client error; the Host times the hold out.
          }
        })
        const item = { review, unpublish }
        review.dismiss = () => {
          unpublish()
          active.delete(wire.requestId)
        }
        active.set(wire.requestId, item)
      }
      for (const [requestId, item] of active) {
        if (seen.has(requestId)) continue
        item.unpublish()
        active.delete(requestId)
      }
    } catch {
      // Keep the last published state; the next tick retries.
    } finally {
      inFlight = false
    }
  }

  const start = (): void => {
    if (timer !== undefined) return
    void sync()
    timer = setInterval(() => { void sync() }, 800)
  }
  const stop = (): void => {
    if (timer === undefined) return
    clearInterval(timer)
    timer = undefined
    // One last look clears a seat whose Host request settled as the turn ended.
    void sync()
  }

  ctx.effect(() => {
    const status = ctx.uiSession.sessionStatus
    const reconcile = (): void => {
      const running = [...status.getSnapshot().values()].some(item => item.running === true)
      if (running) start()
      else stop()
    }
    const off = status.subscribe(reconcile)
    reconcile()
    return () => {
      off()
      stop()
      for (const item of active.values()) item.unpublish()
      active.clear()
    }
  }, 'esh-language: review polling')

  ctx.slots.inject('conversation.composer', () => ctx.slots.register({
    name: 'conversation.composer',
    priority: 2,
    select: ({ pendingInteraction }: { pendingInteraction?: PendingInteractionLike | undefined }) =>
      pendingInteraction?.kind === 'language-review' ? pendingInteraction : null,
  }, LanguageReviewPanel))

  /** One small chip below the composer: switch between confirm and auto. */
  const LanguageModeChip = (): unknown => {
    const [mode, setMode] = useState<'auto' | 'review' | null>(null)
    useEffect(() => {
      let live = true
      api.currentMode()
        .then(value => { if (live) setMode(value) })
        .catch(() => {})
      return () => { live = false }
    }, [])
    if (mode === null) return null
    const next = mode === 'auto' ? 'review' : 'auto'
    return h('button', {
      type: 'button',
      title: 'ScienceCome 翻译层：中文先译成英文',
      onClick: () => {
        setMode(next)
        void api.setCurrentMode(next).catch(() => { setMode(mode) })
      },
      style: { ...CHIP_STYLE, margin: '2px 0 0 2px' },
    }, mode === 'auto' ? '译·自动' : '译·确认')
  }

  /** Latest catalog decision, expandable into its alternatives. */
  const DecisionChip = (): unknown => {
    const [decision, setDecision] = useState<LatestDecisionWire | null>(decisionState.value)
    const [open, setOpen] = useState(false)
    useEffect(() => {
      const off = (): void => {
        decisionState.listeners.delete(listener)
      }
      const listener = (): void => { setDecision(decisionState.value) }
      decisionState.listeners.add(listener)
      setDecision(decisionState.value)
      return off
    }, [])
    if (decision === null) return null
    const label = domainLabel(decision.answer)
    const alternatives = Object.entries(decision.probabilities)
      .filter(([key]) => key !== decision.answer)
      .sort((left, right) => right[1] - left[1])
      .slice(0, 4)
    return h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-start' } },
      h('button', {
        type: 'button',
        title: 'ScienceCome 决策层：技能清单第一层判定',
        onClick: () => { setOpen(value => !value) },
        style: { ...CHIP_STYLE, margin: '2px 0 0 2px' },
      }, `认知 · ${label} ${percent(decision.p)}`),
      open
        ? h(
          'div',
          {
            style: {
              display: 'flex',
              flexDirection: 'column',
              gap: '3px',
              padding: '8px 10px',
              border: '1px solid rgba(128,128,128,0.3)',
              borderRadius: '8px',
              background: 'rgba(128,128,128,0.06)',
              fontSize: '12px',
              maxWidth: '360px',
            },
          },
          h('div', { style: CAPTION }, `决策层 · catalog · ${decision.mode === '' ? 'live' : decision.mode}`),
          h('div', { style: { fontWeight: 600 } }, `${label}（${decision.answer}） ${percent(decision.p)}`),
          ...alternatives.map(([key, value]) => h(
            'div',
            { key, style: { color: 'rgba(128,128,128,0.95)' } },
            `${domainLabel(key)}（${key}） ${percent(value)}`,
          )),
        )
        : null,
    )
  }

  /** Both ScienceCome layers in the composer dock: translation mode and decision. */
  const ScienceComeDock = (): unknown => h(
    'div',
    { style: { display: 'flex', gap: '4px', alignItems: 'flex-start', flexWrap: 'wrap' } },
    h(LanguageModeChip),
    h(DecisionChip),
  )
  ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
    name: 'conversation.composer.dock',
    id: 'es-sciencecome-layers',
    order: 60,
  }, ScienceComeDock))

  /** Settled assistant answers render in Chinese; the English original stays one click away. */
  const TranslatedAssistantText = (props: { matched: AssistantTextProps }): unknown => {
    const owner = props.matched
    const [translated, setTranslated] = useState<string | null>(null)
    const [failed, setFailed] = useState(false)
    const [showOriginal, setShowOriginal] = useState(false)
    useEffect(() => {
      setTranslated(null)
      setFailed(false)
      setShowOriginal(false)
      if (owner.streaming || owner.text.trim() === '' || !/[A-Za-z]/.test(owner.text)) return
      let live = true
      translateDisplay(owner.text)
        .then(value => { if (live) setTranslated(value) })
        .catch(() => { if (live) setFailed(true) })
      return () => { live = false }
    }, [owner.text, owner.streaming])
    const display = translated !== null && !showOriginal ? translated : owner.text
    return h(
      'div',
      { style: { display: 'flex', flexDirection: 'column', gap: '2px' } },
      h(MarkdownText, {
        text: display,
        streaming: owner.streaming,
        labels: owner.labels,
        fileMentions: owner.fileMentions,
        pathImages: owner.pathImages,
        textInteractionSource: owner.textInteractionSource,
      }),
      translated !== null
        ? h('button', {
          type: 'button',
          onClick: () => { setShowOriginal(value => !value) },
          style: { ...CHIP_STYLE, alignSelf: 'flex-start', fontSize: '10px', padding: '1px 6px' },
        }, showOriginal ? '显示中文' : '英文原文')
        : failed
          ? h('span', { style: { fontSize: '11px', color: 'rgba(128,128,128,0.9)' } }, '中文显示暂不可用')
          : null,
    )
  }
  ctx.slots.inject('conversation.chat.assistant.text', () => ctx.slots.register({
    name: 'conversation.chat.assistant.text',
    priority: 1,
    select: (owner: AssistantTextProps) => owner,
  }, TranslatedAssistantText))
}
