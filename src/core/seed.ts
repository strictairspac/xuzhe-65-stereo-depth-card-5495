import { scenarios } from '../domain/controls'
import { evaluate } from '../domain/analysis'
import { seedRecords } from '../domain/records'
import type { Handoff, Snapshot, State } from './types'

const BASE_TIME = '2026-12-11T09:00:00.000Z'

function seedRun(
  id: string,
  scenarioName: string,
  offsetMinutes: number,
  requestId?: string,
): Snapshot {
  const preset = scenarios.find(item => item.name === scenarioName)
  const parameters = preset ? { ...preset.values } : { ...scenarios[0].values }
  const at = new Date(new Date(BASE_TIME).getTime() + offsetMinutes * 60_000).toISOString()
  return {
    id,
    at,
    scenario: scenarioName,
    parameters,
    inputs: seedRecords.map(item => item.name + ' · ' + item.id),
    result: evaluate(seedRecords, parameters),
    requestId,
    pointCount: seedRecords.length,
  }
}

/**
 * 交班前平板上的三份完整复核记录：
 *  - 印厂留底：已签发，说明“十二月色样”，受保护不可删；
 *  - 讲桌试读：未签，明早开课要照原样打开；
 *  - 近距桌牌：未签，刚供制图人返工，今晚可能要查。
 */
export function seedState(): State {
  const printRun = seedRun('seed-print-0001', '印厂留底', 0)
  const lecternRun = seedRun('seed-lectern-0002', '讲桌试读', 40)
  const deskRun = seedRun('seed-desk-0003', '近距桌牌', 80)

  const handoffs: Handoff[] = [
    { runId: printRun.id, at: printRun.at, note: '十二月色样' },
  ]

  return {
    items: structuredClone(seedRecords),
    runs: [deskRun, lecternRun, printRun],
    handoffs,
    archives: [],
    role: 'operator',
    version: 2,
  }
}
