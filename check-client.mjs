import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const bundle = readFileSync(new URL('./lib/client.js', import.meta.url), 'utf8')

let exported
globalThis.window = {
  __ModuleLoader__: {
    load: ({ factory }) => {
      exported = factory(specifier => {
        if (specifier === 'react') return { createElement: () => null }
        if (specifier === '@deepseek-ai/dsh-client-ui-primitives') return { MarkdownText: () => null }
        throw new Error(`unexpected require: ${specifier}`)
      })
    },
  },
}
// The bundle registers itself through the loader sink; evaluating it is the browser boot.
new Function(bundle)()
assert.equal(typeof exported.apply, 'function')
assert.deepEqual(exported.inject, ['connection', 'slots', 'uiSession'])

const calls = []
const published = []
const statusListeners = []
let running = false
let pendingWires = []
const handlers = {
  pending: () => pendingWires,
  answer: () => ({ ok: true }),
  cancel: () => ({ ok: true }),
  retry: () => pendingWires[0],
  setMode: () => ({ mode: 'auto' }),
  currentMode: () => ({ mode: 'review' }),
  setCurrentMode: () => ({ mode: 'auto' }),
  latestDecision: () => ({
    answer: 'writing',
    p: 0.9,
    band: 'high',
    mode: 'live',
    probabilities: { writing: 0.9, research: 0.05 },
    sessionId: 'session-1',
    at: 1,
  }),
  translateDisplay: () => ({ text: '一加一等于二。' }),
}
const rpc = {
  call: async (channel, endpoint, payload) => {
    calls.push({ channel, endpoint, payload })
    const method = endpoint.slice('eshLanguage/'.length)
    const handler = handlers[method]
    if (handler === undefined) throw new Error(`unexpected endpoint: ${endpoint}`)
    return { ok: true, value: handler(payload.args) }
  },
}
const uiSession = {
  registerPendingInteraction: () => (interaction) => {
    published.push(interaction)
    return () => {
      const index = published.indexOf(interaction)
      if (index >= 0) published.splice(index, 1)
    }
  },
  sessionStatus: {
    getSnapshot: () => new Map([['session-1', { running }]]),
    subscribe: (listener) => {
      statusListeners.push(listener)
      return () => {
        const index = statusListeners.indexOf(listener)
        if (index >= 0) statusListeners.splice(index, 1)
      }
    },
  },
}
let registration
let dockRegistration
let teardown
const ctx = {
  connection: { rpc },
  uiSession,
  slots: {
    inject: (_name, register) => register(),
    register: (contribution, component) => {
      if (contribution.name === 'conversation.composer') registration = { contribution, component }
      if (contribution.name === 'conversation.composer.dock') dockRegistration = { contribution, component }
      return () => {}
    },
  },
  effect: (factory) => {
    teardown = factory()
    return () => {}
  },
}
exported.apply(ctx)
assert.equal(registration.contribution.name, 'conversation.composer')
assert.equal(registration.contribution.priority, 2)
assert.equal(typeof registration.component, 'function')
assert.equal(dockRegistration.contribution.id, 'es-sciencecome-layers')
assert.equal(typeof dockRegistration.component, 'function')

pendingWires = [{
  requestId: 'review-1',
  sessionId: 'session-1',
  original: '先只比较夜间数据。',
  english: 'First, compare only nighttime data.',
  status: 'review',
  mode: 'review',
}]
running = true
for (const listener of statusListeners) listener()
await new Promise(resolve => setTimeout(resolve, 1000))
assert.equal(published.length, 1)
const review = published[0]
assert.equal(review.kind, 'language-review')
assert.equal(review.sessionId, 'session-1')
assert.ok(calls.some(call => call.endpoint === 'eshLanguage/pending'))
assert.ok(calls.some(call => call.endpoint === 'eshLanguage/latestDecision'))
assert.equal(registration.contribution.select({ pendingInteraction: review }), review)
assert.equal(registration.contribution.select({ pendingInteraction: { kind: 'approval' } }), null)

await review.api.answer('review-1', 'Edited English.')
const answer = calls.findLast(call => call.endpoint === 'eshLanguage/answer')
assert.deepEqual(answer.payload.args, { requestId: 'review-1', english: 'Edited English.' })

await review.api.retry('review-1')
assert.equal(calls.findLast(call => call.endpoint === 'eshLanguage/retry').payload.args.requestId, 'review-1')

await review.api.setMode('session-1', 'auto')
assert.deepEqual(calls.findLast(call => call.endpoint === 'eshLanguage/setMode').payload.args, { sessionId: 'session-1', mode: 'auto' })

pendingWires = []
await new Promise(resolve => setTimeout(resolve, 1000))
assert.equal(published.length, 0)

running = false
for (const listener of statusListeners) listener()
teardown()
console.log('client wiring checks passed')
