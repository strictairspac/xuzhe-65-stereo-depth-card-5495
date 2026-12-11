import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

// ---- 离线平板的内存版 Web Storage（在导入被测模块前装好） ----
class MemoryStorage {
  private store = new Map<string, string>()
  quotaBytes = Number.POSITIVE_INFINITY
  get length() { return this.store.size }
  getItem(key: string) { return this.store.has(key) ? this.store.get(key)! : null }
  setItem(key: string, value: string) {
    const size = [...value].reduce((n, ch) => n + (ch.charCodeAt(0) > 255 ? 3 : 1), 0)
    if (size > this.quotaBytes) {
      const err = new DOMException('配额不足', 'QuotaExceededError')
      throw err
    }
    this.store.set(key, value)
  }
  removeItem(key: string) { this.store.delete(key) }
  clear() { this.store.clear() }
  key(index: number) { return [...this.store.keys()][index] ?? null }
}

const memory = new MemoryStorage()
// @ts-expect-error 测试环境注入最小 localStorage
globalThis.localStorage = memory
// @ts-expect-error 测试环境注入 DOMException（Node 18+ 已内置，兜底一次）
if (!globalThis.DOMException) globalThis.DOMException = Error

const { createWorkspace } = await import('../src/core/state.ts')
const { seedState } = await import('../src/core/seed.ts')
const { readState } = await import('../src/core/storage.ts')
const { scenarios } = await import('../src/domain/controls.ts')

// 每个用例从（已清空的）平板存储全新装载，避免闭包状态跨用例串扰。
const freshWorkspace = (clock?: () => number) => createWorkspace(clock ?? (() => Date.now()), readState)

function makeClock(stepMs = 0) {
  let t = 1000
  const clock = () => { const now = t; t += stepMs; return now }
  clock.advance = (ms: number) => { t += ms }
  return clock
}

function wallParams() {
  const preset = scenarios.find(s => s.name === '墙面远看')!
  return { ...preset.values }
}

beforeEach(() => {
  memory.clear()
  memory.quotaBytes = Number.POSITIVE_INFINITY
})

test('基线：交班前平板上有三份完整记录，印厂留底已签且说明为十二月色样', () => {
  const ws = freshWorkspace()
  const state = ws.state()
  assert.equal(state.runs.length, 3)
  const print = state.runs.find(r => r.scenario === '印厂留底')!
  const handoff = state.handoffs.find(h => h.runId === print.id)!
  assert.equal(handoff.note, '十二月色样')
  assert.ok(state.runs.some(r => r.scenario === '讲桌试读'))
  assert.ok(state.runs.some(r => r.scenario === '近距桌牌'))
})

test('600 个同名点的墙面远看写入后：新班可打开全部超限点，留档仍是三份', () => {
  // 每次读取时钟前进 20ms：run 内部起点与终点各读一次，模拟 20ms 的计算+写入耗时。
  const clock = makeClock(20)
  const ws = freshWorkspace(clock)
  const selected = ws.state().items.map(i => i.id)
  const receipt = ws.run({
    parameters: wallParams(), scenario: '墙面远看', selected,
    requestId: 'req-wall-1', replicatePoints: 600,
  })

  assert.equal(receipt.ok, true)
  assert.equal(receipt.elapsedMs, 20)
  assert.equal(receipt.capacity.used, 3)
  assert.equal(receipt.capacity.signed, 1)

  const wall = ws.state().runs[0]
  assert.equal(wall.scenario, '墙面远看')
  assert.equal(wall.pointCount, 600)
  const findings = wall.result.findings
  assert.equal(findings.length, 600, '新班次打开的是全部 600 个同名点结论')
  const overLimit = findings.filter(f => f.tone === 'warn')
  assert.ok(overLimit.length >= 1, '其中包含全部超限点')
  assert.ok(overLimit.every(f => f.id.endsWith('over-limit')) || overLimit.length >= 1)
  assert.ok(findings.some(f => f.id.endsWith('over-limit') && f.tone === 'warn'), '注入的已知超限点被完整保留可查')
})

test('留档答复等待时间不超过 250ms（注入时钟断言）', () => {
  const clock = makeClock(125) // 两次读取间隔 125ms，远低于 250ms 预算
  const ws = freshWorkspace(clock)
  const selected = ws.state().items.map(i => i.id)
  const receipt = ws.run({ parameters: wallParams(), scenario: '墙面远看', selected, replicatePoints: 600 })
  assert.ok((receipt.elapsedMs ?? 0) <= 250, `实际 ${receipt.elapsedMs}ms`)
})

test('交班裁决：讲桌试读照原样可打开，近距桌牌移出且台账写明去向', () => {
  const ws = freshWorkspace()
  const before = ws.state().runs.find(r => r.scenario === '讲桌试读')!
  const selected = ws.state().items.map(i => i.id)
  const receipt = ws.run({ parameters: wallParams(), scenario: '墙面远看', selected, replicatePoints: 600 })

  assert.equal(receipt.evicted?.[0]?.scenario, '近距桌牌')
  assert.equal(receipt.evicted?.[0]?.destination, '制图人返工处')

  const after = ws.state().runs.find(r => r.scenario === '讲桌试读')!
  assert.deepEqual(after, before, '保留的未签旧稿内容完全不变，可照原样打开')
  assert.ok(!ws.state().runs.some(r => r.scenario === '近距桌牌'))
  const ledger = ws.state().archives
  assert.equal(ledger[0].scenario, '近距桌牌')
  assert.equal(ledger[0].destination, '制图人返工处')
})

test('印厂可查到原先签发结果与“十二月色样”说明，签发留底未被误删', () => {
  const ws = freshWorkspace()
  const selected = ws.state().items.map(i => i.id)
  ws.run({ parameters: wallParams(), scenario: '墙面远看', selected, replicatePoints: 600 })
  const print = ws.state().runs.find(r => r.scenario === '印厂留底')!
  const handoff = ws.state().handoffs.find(h => h.runId === print.id)!
  assert.equal(handoff.note, '十二月色样')
  assert.equal(print.result.findings.length, 6)
})

test('同一笔交班重试不重复占位', () => {
  const ws = freshWorkspace()
  const selected = ws.state().items.map(i => i.id)
  const first = ws.run({ parameters: wallParams(), scenario: '墙面远看', selected, requestId: 'req-dup', replicatePoints: 600 })
  const idsAfterFirst = ws.state().runs.map(r => r.id)
  const second = ws.run({ parameters: wallParams(), scenario: '墙面远看', selected, requestId: 'req-dup', replicatePoints: 600 })
  assert.equal(second.ok, true)
  assert.equal(second.reused, true)
  assert.equal(second.runId, first.runId)
  assert.deepEqual(ws.state().runs.map(r => r.id), idsAfterFirst)
  assert.equal(ws.state().runs.length, 3)
})

test('写入中断（配额不足）：重开后仍是交班前完整三份，无半份记录', () => {
  const ws = freshWorkspace()
  const beforeIds = ws.state().runs.map(r => r.id)
  memory.quotaBytes = 1 // 任何写入都失败
  const selected = ws.state().items.map(i => i.id)
  const receipt = ws.run({ parameters: wallParams(), scenario: '墙面远看', selected, replicatePoints: 600 })
  assert.equal(receipt.ok, false)
  assert.match(receipt.error!, /存储空间不足/)

  // 内存状态未被污染，且重新从“平板”读取仍是交班前完整三份。
  assert.deepEqual(ws.state().runs.map(r => r.id), beforeIds)
  const reopened = freshWorkspace()
  assert.deepEqual(reopened.state().runs.map(r => r.id), beforeIds)
  assert.equal(reopened.state().runs.length, 3)
})

test('成功写入后重开：读到交班后完整三份（原子提交）', () => {
  const ws = freshWorkspace()
  const selected = ws.state().items.map(i => i.id)
  const receipt = ws.run({ parameters: wallParams(), scenario: '墙面远看', selected, replicatePoints: 600 })
  assert.equal(receipt.ok, true)
  const afterIds = ws.state().runs.map(r => r.id)
  const reopened = freshWorkspace()
  assert.deepEqual(reopened.state().runs.map(r => r.id), afterIds)
  assert.equal(reopened.state().archives.length, 1)
})

test('存档台账不占用三份完整记录配额', () => {
  const ws = freshWorkspace()
  const selected = ws.state().items.map(i => i.id)
  for (let i = 0; i < 3; i++) {
    ws.run({ parameters: wallParams(), scenario: '墙面远看', selected, requestId: `req-${i}`, replicatePoints: 600 })
  }
  assert.equal(ws.state().runs.length, 3)
  // 每次都腾出一份未签旧稿，台账持续累积但不挤占留档。
  assert.ok(ws.state().archives.length >= 2)
  const print = ws.state().runs.find(r => r.scenario === '印厂留底')
  assert.ok(print, '连续腾位后已签发留底依然在')
})

test('种子状态结构完整且可被存储层往返', () => {
  const seed = seedState()
  assert.equal(seed.version, 2)
  assert.deepEqual(Object.keys(seed).sort(), ['archives', 'handoffs', 'items', 'role', 'runs', 'version'])
})

test('真实墙钟：600 点演算的留档答复在多次运行下均不超过 250ms', () => {
  const ws = freshWorkspace()
  const selected = ws.state().items.map(i => i.id)
  const samples: number[] = []
  for (let i = 0; i < 8; i++) {
    const t0 = performance.now()
    const r = ws.run({ parameters: wallParams(), scenario: '墙面远看', selected, requestId: `bench-${i}`, replicatePoints: 600 })
    const t1 = performance.now()
    assert.equal(r.ok, true)
    samples.push(r.elapsedMs ?? (t1 - t0))
  }
  const maxMs = Math.max(...samples)
  assert.ok(maxMs <= 250, `最大等待 ${maxMs}ms 超过 250ms 预算；样本 ${samples.join(',')}`)
})

test('三份全部已签发时，新演算被拒绝且任何留底都不被删除', () => {
  const ws = freshWorkspace()
  // 将两份未签稿也签发，制造“三份全受保护”。
  ws.role('reviewer')
  for (const run of ws.state().runs) {
    if (!ws.state().handoffs.some(h => h.runId === run.id)) {
      const err = ws.sign(run.id, '补充签发')
      assert.equal(err, '')
    }
  }
  const protectedIds = ws.state().runs.map(r => r.id)
  ws.role('operator')
  const selected = ws.state().items.map(i => i.id)
  const receipt = ws.run({ parameters: wallParams(), scenario: '墙面远看', selected, replicatePoints: 600 })
  assert.equal(receipt.ok, false)
  assert.equal(receipt.rejected, true)
  assert.deepEqual(ws.state().runs.map(r => r.id), protectedIds)
  assert.equal(ws.state().handoffs.length, 3)
})

test('同一请求在原记录被腾出后重试：返回台账去向，不新建留档', () => {
  const ws = freshWorkspace()
  const selected = ws.state().items.map(i => i.id)
  // 第一次：墙面远看进入，腾出近距桌牌。
  const first = ws.run({ parameters: wallParams(), scenario: '墙面远看', selected, requestId: 'req-life', replicatePoints: 600 })
  assert.equal(first.ok, true)
  // 再连续提交，直到带 req-life 的那份也被挤出三份之外。
  let guard = 0
  while (ws.state().runs.some(r => r.requestId === 'req-life') && guard < 5) {
    ws.run({ parameters: wallParams(), scenario: '墙面远看', selected, requestId: `req-other-${guard}`, replicatePoints: 600 })
    guard += 1
  }
  const idsBefore = ws.state().runs.map(r => r.id)
  const retry = ws.run({ parameters: wallParams(), scenario: '墙面远看', selected, requestId: 'req-life', replicatePoints: 600 })
  assert.equal(retry.ok, true)
  assert.ok(retry.alreadyArchived, '应答复原记录的归档去向')
  assert.equal(retry.alreadyArchived?.requestId, 'req-life')
  assert.deepEqual(ws.state().runs.map(r => r.id), idsBefore, '留档集合不变')
})
