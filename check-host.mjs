import { createServer } from 'node:http'
import { Context } from '@deepseek-ai/cordis'
import EsLanguageService from './lib/index.js'

const server = createServer((request, response) => {
  let body = ''
  request.on('data', chunk => { body += chunk })
  request.on('end', () => {
    const data = JSON.parse(body)
    response.setHeader('content-type', 'application/json')
    if (request.url === '/decision/catalog') {
      response.end(JSON.stringify({
        ok: true,
        answer: 'writing',
        p: 0.9,
        band: 'high',
        mode: 'live',
        probabilities: { writing: 0.9, research: 0.05, literature: 0.02 },
      }))
      return
    }
    response.end(JSON.stringify({
      text: data.text.includes('夜间') ? 'Compare only nighttime data.' : 'Translated.',
    }))
  })
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const serviceUrl = `http://127.0.0.1:${server.address().port}`

function message(id, text) {
  return { role: 'user', id, source: { kind: 'user' }, content: [{ type: 'text', text }] }
}

function payload(sessionId, text) {
  return {
    agent: { session: { id: sessionId } },
    messages: [message('m1', text)],
    signal: new AbortController().signal,
  }
}

const ctx = new Context()
ctx.plugin(EsLanguageService, { serviceUrl, defaultMode: 'auto', reviewTimeoutMs: 5000 })
await new Promise(resolve => setTimeout(resolve, 100))
if (ctx.esLanguage === undefined) throw new Error('service not mounted')

{
  const input = payload('auto-session', '先只比较夜间数据。')
  const decision = await ctx.waterfall('agent/pre-step', input, () =>
    Promise.resolve({ kind: 'enter', messages: input.messages }))
  const text = decision.messages[0].content[0].text
  if (text !== 'Compare only nighttime data.') throw new Error(`auto text: ${text}`)
  await new Promise(resolve => setTimeout(resolve, 100))
  const latest = await ctx.esLanguage.latestDecision()
  if (latest?.answer !== 'writing' || latest.p !== 0.9) throw new Error('latest decision mismatch')
  const display = await ctx.esLanguage.translateDisplay('One plus one is two.')
  if (display.text !== 'Translated.') throw new Error('display translation mismatch')
  console.log('auto ok:', text)
}

{
  await ctx.esLanguage.setMode('review-session', 'review')
  const input = payload('review-session', '先只比较夜间数据。')
  const pendingDecision = ctx.waterfall('agent/pre-step', input, () =>
    Promise.resolve({ kind: 'enter', messages: input.messages }))
  await new Promise(resolve => setTimeout(resolve, 100))
  const reviews = await ctx.esLanguage.pending()
  if (reviews.length !== 1) throw new Error(`pending reviews: ${reviews.length}`)
  const review = reviews[0]
  if (review.original !== '先只比较夜间数据。') throw new Error('original mismatch')
  if (review.english !== 'Compare only nighttime data.') throw new Error(`english: ${review.english}`)
  if (review.decision?.answer !== 'writing') throw new Error('review decision missing')
  await ctx.esLanguage.answer(review.requestId, 'Edited English translation.')
  const decision = await pendingDecision
  const text = decision.messages[0].content[0].text
  if (text !== 'Edited English translation.') throw new Error(`review text: ${text}`)
  console.log('review ok:', text)
}

{
  await ctx.esLanguage.setMode('cancel-session', 'review')
  const input = payload('cancel-session', '先只比较夜间数据。')
  const pendingDecision = ctx.waterfall('agent/pre-step', input, () =>
    Promise.resolve({ kind: 'enter', messages: input.messages }))
  await new Promise(resolve => setTimeout(resolve, 100))
  const reviews = await ctx.esLanguage.pending()
  await ctx.esLanguage.cancel(reviews[0].requestId)
  const decision = await pendingDecision
  if (decision.kind !== 'reject') throw new Error(`cancel decision: ${decision.kind}`)
  console.log('cancel ok')
}

{
  await ctx.esLanguage.setMode('residue-session', 'review')
  const input = payload('residue-session', '先只比较夜间数据。')
  const pendingDecision = ctx.waterfall('agent/pre-step', input, () =>
    Promise.resolve({ kind: 'enter', messages: input.messages }))
  await new Promise(resolve => setTimeout(resolve, 100))
  const reviews = await ctx.esLanguage.pending()
  let rejected = false
  try {
    await ctx.esLanguage.answer(reviews[0].requestId, '仍含中文')
  } catch (error) {
    rejected = error.message === 'chinese_residue'
  }
  if (!rejected) throw new Error('Chinese residue was not rejected')
  await ctx.esLanguage.cancel(reviews[0].requestId)
  await pendingDecision
  console.log('residue ok')
}

server.close()
console.log('all host checks passed')
