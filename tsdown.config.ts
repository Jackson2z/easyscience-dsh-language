/**
 * Builds the plugin's two faces: the host entry Node loads and the browser
 * entry the harness's module loader wraps. Bare specifiers stay external so
 * the harness's own packages are the ones in use.
 */
import { createRequire } from 'node:module'
import { defineConfig } from 'tsdown'
import ts from 'typescript'

const { name: packageId } = createRequire(import.meta.url)('./package.json') as { name: string }

/** The host entry uses standard decorators, which plain Node cannot run yet; TypeScript lowers them. */
const lowerDecorators = {
  name: 'lower-decorators',
  transform(code: string, id: string) {
    if (!/\/src\/index\.ts$/.test(id.replaceAll('\\', '/'))) return undefined
    const output = ts.transpileModule(code, {
      fileName: id,
      compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, sourceMap: true },
    })
    return { code: output.outputText, map: output.sourceMapText ?? undefined }
  },
}

const host = {
  name: 'host',
  entry: { index: 'src/index.ts' },
  tsconfig: 'tsconfig.host.json',
  outDir: 'lib',
  platform: 'node',
  format: 'esm',
  target: 'es2023',
  sourcemap: true,
  dts: true,
  deps: { neverBundle: [/^[^./]/] },
  plugins: [lowerDecorators],
  outExtensions: () => ({ js: '.js', dts: '.d.ts' }),
} as const

const client = {
  name: 'client',
  entry: { client: 'src/client/index.ts' },
  tsconfig: 'tsconfig.client.json',
  outDir: 'lib',
  platform: 'browser',
  format: 'cjs',
  target: 'es2023',
  sourcemap: true,
  dts: true,
  deps: {
    neverBundle: ['@deepseek-ai/cordis', 'react', 'react/jsx-runtime', '@deepseek-ai/dsh-client-ui-primitives'],
  },
  outExtensions: () => ({ js: '.js', dts: '.d.ts' }),
  outputOptions: (options: Record<string, unknown>, _format: unknown, { cjsDts }: { cjsDts: boolean }) => cjsDts ? options : {
    ...options,
    banner: `window.__ModuleLoader__.load({ id: ${JSON.stringify(packageId)}, factory: (require) => {`,
    intro: 'var module = { exports: {} }; var exports = module.exports;',
    footer: 'return module.exports; } });',
  },
} as const

export default defineConfig([host, client])
