export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type PlotBlock = { x: number; y: number; width: number; height: number; label?: string; tone?: Tone }
export type PlotPath = { points: [number, number][]; tone?: Tone }
export type PlotLayout = { width: number; height: number; blocks?: PlotBlock[]; paths?: PlotPath[] }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack'; layout?: PlotLayout }
export type Result = { headline: string; summary: string; metrics: Metric[]; findings: Finding[]; plot: Plot }
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'
export type Snapshot = {
  id: string
  at: string
  scenario: string
  parameters: Parameters
  inputs: string[]
  result: Result
  /** 提交时携带的幂等键：同一笔交班重试不会重复占位。 */
  requestId?: string
  /** 本批同名点数量（如墙面远看的 600 个同名点）。 */
  pointCount?: number
}
export type Handoff = { runId: string; at: string; note: string }
/** 被腾出平板的未签旧稿去向，只保留轻量台账，不占三份完整记录的配额。 */
export type ArchiveEntry = {
  runId: string
  requestId?: string
  scenario: string
  at: string
  archivedAt: string
  reason: string
  destination: string
  signed: boolean
}
/** 一次演算提交的留档答复。 */
export type RunReceipt = {
  ok: boolean
  error?: string
  runId?: string
  /** 命中同一幂等键且原记录仍在留档：直接复用。 */
  reused?: boolean
  /** 命中同一幂等键但原记录已被腾出：随附其台账去向。 */
  alreadyArchived?: ArchiveEntry
  /** 三份留档均为受保护签发记录，无位可腾。 */
  rejected?: boolean
  evicted?: ArchiveEntry[]
  /** 从点下计算到收到留档答复的等待毫秒数。 */
  elapsedMs?: number
  capacity: { used: number; limit: number; signed: number }
}
export type State = {
  items: Item[]
  runs: Snapshot[]
  handoffs: Handoff[]
  archives: ArchiveEntry[]
  role: Role
  /** 存储版本，供旧版本地状态迁移。 */
  version: 2
}
