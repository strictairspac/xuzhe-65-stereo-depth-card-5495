// 仅测试环境使用：让 Node 原生 ESM 解析源码里 Vite 风格的无扩展名相对导入，
// 以及 .json 的默认导入。生产构建仍完全由 Vite 处理，源码不为此改动。
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('.') && !/\.[a-zA-Z0-9]+$/.test(specifier)) {
    const baseUrl = new URL(specifier, context.parentURL)
    const basePath = fileURLToPath(baseUrl)
    for (const candidate of [`${basePath}.ts`, `${basePath}/index.ts`]) {
      if (existsSync(candidate)) {
        return nextResolve(pathToFileURL(candidate).href, context)
      }
    }
  }
  return nextResolve(specifier, context)
}

export async function load(url, context, nextLoad) {
  if (url.endsWith('.json')) {
    const source = readFileSync(fileURLToPath(url), 'utf8')
    return { format: 'json', source, shortCircuit: true }
  }
  return nextLoad(url, context)
}
