import { meta } from './workspace'
import { seedState } from './seed'
import type { ArchiveEntry, State } from './types'

const key = meta.slug + ':workspace:v2'
const legacyKey = meta.slug + ':workspace:v1'

function normalize(raw: unknown): State | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const data = raw as Record<string, unknown>
  if (!Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return undefined
  if (!['operator', 'reviewer', 'reader'].includes(data.role as string)) return undefined
  return {
    items: data.items as State['items'],
    runs: data.runs as State['runs'],
    handoffs: data.handoffs as State['handoffs'],
    archives: Array.isArray(data.archives) ? (data.archives as ArchiveEntry[]) : [],
    role: data.role as State['role'],
    version: 2,
  }
}

export function readState(): State | undefined {
  try {
    const current = normalize(JSON.parse(localStorage.getItem(key) ?? 'null'))
    if (current) return current
    // 首次升级：旧版站点状态只缺存档台账与版本号，原样迁移，不丢已签发留底。
    const legacy = normalize(JSON.parse(localStorage.getItem(legacyKey) ?? 'null'))
    return legacy
  } catch {
    return undefined
  }
}

export type WriteResult = { ok: true } | { ok: false; error: string; quota: boolean }

/**
 * 原子提交：先在内存完成全部裁决与序列化，再进行唯一一次 setItem。
 * 若写入中断（含配额不足），localStorage 中要么是交班前完整状态，
 * 要么是交班后完整状态，不会出现半份记录。
 */
export function writeState(state: State): WriteResult {
  const payload = JSON.stringify(state)
  try {
    localStorage.setItem(key, payload)
    return { ok: true }
  } catch (error) {
    const quota = error instanceof DOMException && (
      error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED'
    )
    return {
      ok: false,
      quota,
      error: quota
        ? '平板存储空间不足，本次留档未写入；原有三份记录保持不变。'
        : '浏览器无法保存本次更改，请重试或先导出交接凭证。',
    }
  }
}

/** 演示环境重置：恢复交班前的三份完整记录。 */
export function resetState(): State {
  const fresh = seedState()
  writeState(fresh)
  return fresh
}
