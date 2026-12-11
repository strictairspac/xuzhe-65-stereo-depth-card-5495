import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  {
    "key": "canvas",
    "label": "图卡像素宽",
    "type": "number",
    "min": 200,
    "max": 12000,
    "step": 1,
    "unit": "px"
  },
  {
    "key": "screen",
    "label": "显示宽度",
    "type": "number",
    "min": 80,
    "max": 3000,
    "step": 1,
    "unit": "mm"
  },
  {
    "key": "distance",
    "label": "观看距离",
    "type": "number",
    "min": 180,
    "max": 8000,
    "step": 1,
    "unit": "mm"
  },
  {
    "key": "angle",
    "label": "水平视角上限",
    "type": "number",
    "min": 0.05,
    "max": 10,
    "step": 0.05,
    "unit": "°"
  },
  {
    "key": "vertical",
    "label": "垂直角度上限",
    "type": "number",
    "min": 0.01,
    "max": 5,
    "step": 0.01,
    "unit": "°"
  }
]

export const scenarios: Scenario[] = [
  {
    "name": "讲桌试读",
    "description": "常规距离下核对整组。",
    "values": {
      "canvas": 1920,
      "screen": 420,
      "distance": 800,
      "angle": 0.55,
      "vertical": 0.1
    }
  },
  {
    "name": "近距桌牌",
    "description": "缩短观看距离，采用更严阈值。",
    "values": {
      "canvas": 1920,
      "screen": 420,
      "distance": 350,
      "angle": 0.45,
      "vertical": 0.08
    }
  },
  {
    "name": "墙面远看",
    "description": "用更宽显示面与更远观看位置。",
    "values": {
      "canvas": 1920,
      "screen": 930,
      "distance": 2500,
      "angle": 0.55,
      "vertical": 0.1
    }
  }
]
