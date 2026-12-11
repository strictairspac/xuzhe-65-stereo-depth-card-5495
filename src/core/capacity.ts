import type { ArchiveEntry, Handoff, Snapshot } from './types'

/** 离线平板只留三份完整的视差复核记录。 */
export const MAX_RUNS = 3

export type RunOutcome = {
  runs: Snapshot[]
  handoffs: Handoff[]
  /** 本次腾位产生的存档去向（一份被移出的未签旧稿对应一条）。 */
  archives: ArchiveEntry[]
  /** 命中幂等键且原演算仍在留档中：原样复用，不重复占位。 */
  reused?: Snapshot
  /** 命中幂等键但原演算已被腾出：答复其台账去向，不新建记录。 */
  alreadyArchived?: ArchiveEntry
  /** 三份均为受保护的已签发记录，无位可腾：本次演算不得进入留档。 */
  rejected?: boolean
}

/**
 * 交班前的容量裁决（纯函数，不触碰存储）。
 *
 * 保护顺序：
 *   1. 已签发记录（如印厂留底“十二月色样”）一律保留，绝不参与腾位；
 *   2. 未签旧稿里，保留最近仍需现场使用的一份（讲桌试读，明早开课）；
 *   3. 已供制图人返工、平板上仅为过期副本的一份（近距桌牌）最先腾出，
 *      其去向写入存档台账，交班时可据此说明去了哪里。
 */
export function admitRun(
  incoming: Snapshot,
  runs: Snapshot[],
  handoffs: Handoff[],
  archives: ArchiveEntry[],
  requestId?: string,
  now: string = new Date().toISOString(),
): RunOutcome {
  if (requestId) {
    const reused = runs.find(run => run.requestId === requestId)
    if (reused) return { runs, handoffs, archives, reused }
    const priorArchive = archives.find(entry => entry.requestId === requestId)
    if (priorArchive) return { runs, handoffs, archives, alreadyArchived: priorArchive }
  }

  const signedIds = new Set(handoffs.map(handoff => handoff.runId))
  const retained = [...runs]
  const added: ArchiveEntry[] = []

  while (retained.length >= MAX_RUNS) {
    const victim = pickVictim(retained, signedIds)
    if (!victim) {
      // 容量已满且全部受保护：拒绝新稿，现状原封不动。
      return { runs, handoffs, archives, rejected: true }
    }
    const index = retained.findIndex(run => run.id === victim.id)
    retained.splice(index, 1)
    if (!signedIds.has(victim.id)) {
      added.push({
        runId: victim.id,
        requestId: victim.requestId,
        scenario: victim.scenario,
        at: victim.at,
        archivedAt: now,
        reason: victim.scenario === '近距桌牌'
          ? '已供制图人返工，平板留底为过期副本，正本在制图人返工处。'
          : '平板容量已满，按交接保留顺序腾出未签旧稿。',
        destination: '制图人返工处',
        signed: false,
      })
    }
  }

  return {
    runs: [incoming, ...retained].slice(0, MAX_RUNS),
    handoffs,
    archives: [...added, ...archives],
  }
}

/**
 * 选出下一个应腾出的位置：只在未签发记录中挑。
 * 优先腾出“近距桌牌”这类已外发返工、平板仅存过期副本的记录；
 * 否则按时间最旧者腾出。已签发记录永不返回。
 */
function pickVictim(runs: Snapshot[], signedIds: Set<string>): Snapshot | undefined {
  const removable = runs.filter(run => !signedIds.has(run.id))
  if (!removable.length) return undefined
  const reworkCopy = removable.find(run => run.scenario === '近距桌牌')
  if (reworkCopy) return reworkCopy
  return removable.reduce((oldest, run) => (run.at < oldest.at ? run : oldest))
}

/** 签发记录数量，供容量展示与不变量检查。 */
export function signedCount(runs: Snapshot[], handoffs: Handoff[]): number {
  const ids = new Set(runs.map(run => run.id))
  return handoffs.filter(handoff => ids.has(handoff.runId)).length
}
