import { fields } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import { admitRun, MAX_RUNS, signedCount } from './capacity'
import { seedState } from './seed'
import type { Clock } from './clock'
import type {
  ArchiveEntry,
  Item,
  Parameters,
  Role,
  RunReceipt,
  Snapshot,
  State,
} from './types'

export type RunRequest = {
  parameters: Parameters
  scenario: string
  selected: string[]
  requestId?: string
  /** 演示用：把同名点复制到该数量（如墙面远看的 600 个同名点）。 */
  replicatePoints?: number
}

export function createWorkspace(clock: Clock = () => Date.now(), load: () => State | undefined = readState) {
  let current: State = load() ?? seedState()
  const observers = new Set<() => void>()

  function notify() {
    for (const refresh of observers) refresh()
  }

  /** 唯一写入口：内存里先算好下一状态，再做一次原子提交。 */
  function commit(next: State): string {
    const result = writeState(next)
    if (!result.ok) return result.error
    current = next
    notify()
    return ''
  }

  function receipt(error: string, quota = false): RunReceipt {
    return {
      ok: false,
      error,
      capacity: { used: current.runs.length, limit: MAX_RUNS, signed: signedCount(current.runs, current.handoffs) },
      ...(quota ? { evicted: [] } : {}),
    }
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },

    /**
     * 演算并留档。计时起点为“点下计算”，终点为收到存储层留档答复，
     * 容量裁决与原子写入均在同一笔同步提交内完成，目标等待 ≤250ms。
     */
    run(request: RunRequest): RunReceipt {
      const start = clock()
      if (current.role === 'reader') return receipt('访客仅可查看已有结论。')
      const { parameters, scenario, selected, requestId, replicatePoints } = request
      let items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return receipt('请至少选择一条记录。')
      const validationError = validateFields(controls, parameters)
      if (validationError) return receipt(validationError)

      if (replicatePoints && replicatePoints > items.length) {
        const grown = [...items]
        let n = 0
        while (grown.length < replicatePoints - 1) {
          const origin = items[n % items.length]
          grown.push({ ...origin, id: `${origin.id}-r${grown.length}`, name: `${origin.name}${grown.length + 1}` })
          n += 1
        }
        // 巡展墙面批次固定带一个已知超限点，供新班次核对“全部超限点”的打开完整性。
        const probe = items[0]
        grown.push({
          ...probe,
          id: `${probe.id}-over-limit`,
          name: '墙面超限校验点',
          values: { ...probe.values, rx: Number(probe.values.lx) + 900, ry: Number(probe.values.ly) + 60 },
          note: '墙面远看批次注入的已知超限点',
        })
        items = grown
      }

      let run: Snapshot
      try {
        run = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          result: evaluate(items, parameters),
          requestId,
          pointCount: items.length,
        }
      } catch {
        return receipt('演算未完成，请检查当前输入和参数。')
      }

      // 纯函数裁决：先腾位再写入，避免第四份撞上配额；重试命中同一 requestId 时原样复用。
      const decision = admitRun(run, current.runs, current.handoffs, current.archives, requestId, run.at)
      if (decision.reused) {
        return {
          ok: true,
          reused: true,
          runId: decision.reused.id,
          evicted: [],
          elapsedMs: clock() - start,
          capacity: { used: current.runs.length, limit: MAX_RUNS, signed: signedCount(current.runs, current.handoffs) },
        }
      }
      if (decision.alreadyArchived) {
        return {
          ok: true,
          alreadyArchived: decision.alreadyArchived,
          runId: decision.alreadyArchived.runId,
          evicted: [],
          elapsedMs: clock() - start,
          capacity: { used: current.runs.length, limit: MAX_RUNS, signed: signedCount(current.runs, current.handoffs) },
        }
      }
      if (decision.rejected) {
        return {
          ...receipt('三份留档均为已签发受保护记录，没有可腾出的位置；新演算未留档，原记录保持不变。'),
          rejected: true,
        }
      }

      const evicted = decision.archives.filter(entry =>
        !current.archives.some(prior => prior.runId === entry.runId),
      )
      const next: State = {
        ...current,
        runs: decision.runs,
        handoffs: decision.handoffs,
        archives: decision.archives,
      }
      const writeError = commit(next)
      if (writeError) return receipt(writeError, true)

      return {
        ok: true,
        runId: run.id,
        evicted,
        elapsedMs: clock() - start,
        capacity: { used: next.runs.length, limit: MAX_RUNS, signed: signedCount(next.runs, next.handoffs) },
      }
    },

    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },

    /** 恢复交班前的演示基线（三份完整记录，仅演示身份可用）。 */
    resetDemo() {
      current = seedState()
      const result = writeState(current)
      if (result.ok) notify()
      return result.ok ? '' : result.error
    },
  }
}

export const workspace = createWorkspace()
export type { ArchiveEntry }
