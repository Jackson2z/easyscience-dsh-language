#!/usr/bin/env node
// 把 es-harness 的工作区包链接到本插件的 node_modules，供本地构建和 check-host 使用。
import { existsSync, lstatSync, mkdirSync, rmSync, symlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const harness = resolve(process.env.ES_HARNESS_DIR ?? join(repo, '../../../es-harness'))
const links = {
  '@deepseek-ai/cordis': 'vendor/cordis',
  '@deepseek-ai/dsh-typert-protocol': 'packages/typert/protocol',
  '@deepseek-ai/dsh-client-ui-primitives': 'packages/client/ui-primitives',
}

if (!existsSync(join(harness, 'packages'))) {
  throw new Error(`找不到 es-harness：${harness}。用 ES_HARNESS_DIR 指向 es-harness 工作区。`)
}
const scope = join(repo, 'node_modules', '@deepseek-ai')
mkdirSync(scope, { recursive: true })
for (const [name, relative] of Object.entries(links)) {
  const source = join(harness, relative)
  if (!existsSync(source)) throw new Error(`es-harness 缺少 ${relative}：${source}`)
  const destination = join(scope, name.slice('@deepseek-ai/'.length))
  if (existsSync(destination)) {
    if (!lstatSync(destination).isSymbolicLink()) throw new Error(`拒绝覆盖非链接目录：${destination}`)
    rmSync(destination)
  }
  symlinkSync(source, destination, process.platform === 'win32' ? 'junction' : 'dir')
  console.log(`链接 ${name} -> ${source}`)
}
console.log(`完成。es-harness：${harness}`)
