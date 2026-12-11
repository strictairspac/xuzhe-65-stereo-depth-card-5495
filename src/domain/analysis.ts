import type { Item, Parameters, Result } from '../core/types'

export function evaluate(items: Item[], parameters: Parameters): Result {
  const hzLimit = Number(parameters.angle)
  const vtLimit = Number(parameters.vertical)
  const pixels = Number(parameters.canvas)
  const scale = Number(parameters.screen) / pixels
  const distance = Number(parameters.distance)
  const degrees = (delta: number) => 2 * Math.atan(delta * scale / (2 * distance)) * 180 / Math.PI

  const calibrations = items.map(item => {
    const offset = Number(item.values.rx) - Number(item.values.lx)
    const verticalOffset = Number(item.values.ry) - Number(item.values.ly)
    const horizontal = degrees(offset)
    const vertical = degrees(verticalOffset)
    const position = offset < 0 ? '屏前' : offset > 0 ? '屏后' : '屏面'
    const invalid = Math.max(Number(item.values.rx), Number(item.values.lx)) >= pixels
    const needsAdjust = Math.abs(horizontal) > hzLimit || Math.abs(vertical) > vtLimit || invalid
    return { item, offset, horizontal, vertical, position, invalid, needsAdjust }
  })

  const failures = calibrations.filter(value => value.needsAdjust).length
  const maxHorizontal = Math.max(0, ...calibrations.map(value => Math.abs(value.horizontal)))
  const maxVertical = Math.max(0, ...calibrations.map(value => Math.abs(value.vertical)))
  const format = (value: number) => `${value.toFixed(3)}°`
  return {
    headline: !items.length ? '等待左右眼同名点' : failures ? `${failures} 处需要重配准` : '图卡视差通过当前档位',
    summary: '柱图用绝对水平视角标出峰值。明细保留水平与垂直视差的正负，负水平视差位于屏前。',
    metrics: [
      { label: '最大水平视角', value: format(maxHorizontal), detail: `预算 ${format(hzLimit)}` },
      { label: '最大垂直视角', value: format(maxVertical), detail: `预算 ${format(vtLimit)}` },
      { label: '需要重配准', value: `${failures} / ${items.length}`, detail: '两个方向分别复核' },
    ],
    findings: calibrations.map(value => {
      const coordinate = value.invalid ? ' · 横坐标超出画布' : ''
      const details = `横向 ${format(value.horizontal)} · 纵向 ${format(value.vertical)} · 屏宽比 ${(value.offset / pixels * 100).toFixed(2)}%`
      return {
        id: value.item.id, title: value.item.name, detail: details + coordinate,
        value: value.position, tone: value.needsAdjust ? 'warn' : 'good',
      }
    }),
    plot: {
      title: '绝对水平视角', unit: '°', variant: 'bars',
      marks: calibrations.map(value => ({ label: value.item.name, value: Math.abs(value.horizontal), limit: hzLimit, group: value.position })),
    },
  }
}
