import { test } from 'node:test'
import assert from 'node:assert/strict'
import { admitRun, MAX_RUNS, signedCount } from '../src/core/capacity.ts'
import type { Handoff, Snapshot } from '../src/core/types.ts'

function makeRun(id: string, scenario: string, at: string, requestId?: string): Snapshot {
  return {
    id, at, scenario, requestId,
    parameters: {}, inputs: [], pointCount: 6,
    result: { headline: '', summary: '', metrics: [], findings: [], plot: { title: '', unit: '', marks: [], variant: 'bars' } },
  }
}

const print = makeRun('r-print', '印厂留底', '2026-12-11T09:00:00.000Z')
const lectern = makeRun('r-lectern', '讲桌试读', '2026-12-11T09:40:00.000Z')
const desk = makeRun('r-desk', '近距桌牌', '2026-12-11T10:20:00.000Z')
const handoffs: Handoff[] = [{ runId: print.id, at: print.at, note: '十二月色样' }]

test('容量上限恒定为三份完整记录', () => {
  assert.equal(MAX_RUNS, 3)
})

test('第四份写入：腾出近距桌牌，保留讲桌试读与已签发印厂留底', () => {
  const wall = makeRun('r-wall', '墙面远看', '2026-12-11T11:00:00.000Z')
  const out = admitRun(wall, [desk, lectern, print], handoffs, [])

  assert.equal(out.runs.length, 3)
  assert.deepEqual(out.runs.map(r => r.id), ['r-wall', 'r-lectern', 'r-print'])
  assert.ok(out.runs.some(r => r.id === print.id), '已签发的十二月色样必须保留')
  assert.ok(out.runs.some(r => r.id === lectern.id), '明早开课的讲桌试读必须照原样保留')
  assert.ok(!out.runs.some(r => r.id === desk.id), '近距桌牌被腾出')

  assert.equal(out.archives.length, 1)
  const entry = out.archives[0]
  assert.equal(entry.runId, desk.id)
  assert.equal(entry.destination, '制图人返工处')
  assert.equal(entry.signed, false)
  assert.match(entry.reason, /制图人返工/)
})

test('已签发记录永不参与腾位：三份全受保护时新演算被拒绝，留档原样不动', () => {
  const allSigned: Handoff[] = [
    { runId: print.id, at: print.at, note: '十二月色样' },
    { runId: lectern.id, at: lectern.at, note: '另一份签发' },
    { runId: desk.id, at: desk.at, note: '第三份签发' },
  ]
  const wall = makeRun('r-wall', '墙面远看', '2026-12-11T11:00:00.000Z')
  const out = admitRun(wall, [desk, lectern, print], allSigned, [])
  assert.equal(out.rejected, true)
  assert.deepEqual(out.runs.map(r => r.id), [desk.id, lectern.id, print.id])
  assert.equal(out.archives.length, 0)
  assert.equal(signedCount(out.runs, allSigned), 3)
})

test('同一 requestId 重试不重复占位，直接复用原记录', () => {
  const wall = makeRun('r-wall', '墙面远看', '2026-12-11T11:00:00.000Z', 'req-7')
  const first = admitRun(wall, [desk, lectern, print], handoffs, [])
  assert.equal(first.runs.length, 3)

  const retry: Snapshot = { ...makeRun('r-wall-retry', '墙面远看', '2026-12-11T11:01:00.000Z'), requestId: 'req-7' }
  const second = admitRun(retry, first.runs, handoffs, first.archives, 'req-7')
  assert.equal(second.reused?.id, 'r-wall')
  assert.deepEqual(second.runs, first.runs, '重试后留档集合不变')
  assert.equal(second.archives.length, first.archives.length, '重试不产生新的腾出记录')
})

test('已腾出请求的重试命中台账，不会再占一个位置', () => {
  const a = makeRun('a', '讲桌试读', '2026-12-11T09:00:00.000Z', 'req-a')
  const b = makeRun('b', '讲桌试读', '2026-12-11T09:05:00.000Z', 'req-b')
  const c = makeRun('c', '讲桌试读', '2026-12-11T09:10:00.000Z', 'req-c')
  // d 以 req-x 进入，最旧的 a 被腾出。
  const first = admitRun(makeRun('d', '墙面远看', '2026-12-11T09:15:00.000Z', 'req-x'), [c, b, a], [], [])
  assert.equal(first.archives[0].runId, 'a')
  assert.ok(first.runs.some(r => r.requestId === 'req-x'))

  // 第二次提交：留档 [e, d, c]，b 被腾出；d 仍在。
  const second = admitRun(makeRun('e', '墙面远看', '2026-12-11T09:20:00.000Z', 'req-y'), first.runs, [], first.archives)
  assert.ok(second.runs.some(r => r.id === 'd'))

  // 第三次提交：留档 [f, e, d]，c 被腾出；d 仍在。
  const third = admitRun(makeRun('f', '墙面远看', '2026-12-11T09:25:00.000Z', 'req-z'), second.runs, [], second.archives)
  assert.ok(third.runs.some(r => r.id === 'd'))

  // 第四次提交：d 终于被挤出留档，进入台账（其 requestId 为 req-x）。
  const fourth = admitRun(makeRun('h', '墙面远看', '2026-12-11T09:30:00.000Z', 'req-w'), third.runs, [], third.archives)
  const ledgerOfD = fourth.archives.find(entry => entry.runId === 'd')
  assert.ok(ledgerOfD, 'd 已进入台账')
  assert.equal(ledgerOfD!.requestId, 'req-x')

  // 用原 req-x 重试：命中台账，不允许重新占位。
  const retry = admitRun(
    makeRun('g', '墙面远看', '2026-12-11T09:35:00.000Z'),
    fourth.runs, [], fourth.archives, 'req-x',
  )
  assert.equal(retry.reused, undefined)
  assert.equal(retry.alreadyArchived?.runId, 'd')
  assert.equal(retry.runs.length, MAX_RUNS, '重试不新增任何留档')
  assert.deepEqual(retry.runs, fourth.runs)
})

test('未签发且无返工外发时，按时间最旧者腾出', () => {
  const a = makeRun('a', '讲桌试读', '2026-12-11T09:00:00.000Z')
  const b = makeRun('b', '讲桌试读', '2026-12-11T09:05:00.000Z')
  const c = makeRun('c', '讲桌试读', '2026-12-11T09:10:00.000Z')
  const out = admitRun(makeRun('d', '墙面远看', '2026-12-11T09:15:00.000Z'), [c, b, a], [], [])
  assert.deepEqual(out.runs.map(r => r.id), ['d', 'c', 'b'])
  assert.equal(out.archives[0].runId, 'a')
})

test('台账是追加式的，多次腾位都能追溯去向', () => {
  const runs = [desk, lectern, print].map(r => ({ ...r, scenario: r.scenario === '近距桌牌' ? '讲桌试读' : r.scenario }))
  const first = admitRun(makeRun('w1', '墙面远看', '2026-12-11T11:00:00.000Z'), runs, handoffs, [])
  const second = admitRun(makeRun('w2', '墙面远看', '2026-12-11T11:30:00.000Z'), first.runs, handoffs, first.archives)
  assert.equal(second.runs.length, 3)
  assert.equal(second.archives.length, 2)
  assert.equal(new Set(second.archives.map(e => e.runId)).size, 2)
})
