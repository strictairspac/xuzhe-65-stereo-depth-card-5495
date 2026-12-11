import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {
    "key": "lx",
    "label": "左图横坐标",
    "type": "number",
    "min": 0,
    "max": 12000,
    "step": 1,
    "unit": "px"
  },
  {
    "key": "ly",
    "label": "左图纵坐标",
    "type": "number",
    "min": 0,
    "max": 12000,
    "step": 1,
    "unit": "px"
  },
  {
    "key": "rx",
    "label": "右图横坐标",
    "type": "number",
    "min": 0,
    "max": 12000,
    "step": 1,
    "unit": "px"
  },
  {
    "key": "ry",
    "label": "右图纵坐标",
    "type": "number",
    "min": 0,
    "max": 12000,
    "step": 1,
    "unit": "px"
  }
]

export const seedRecords: Item[] = [
  {
    "id": "D01",
    "name": "石阶顶",
    "group": "岸线图卡",
    "values": {
      "lx": 537,
      "ly": 408,
      "rx": 525,
      "ry": 411
    },
    "note": "近处一级"
  },
  {
    "id": "D02",
    "name": "海堤外栏",
    "group": "岸线图卡",
    "values": {
      "lx": 1181,
      "ly": 517,
      "rx": 1209,
      "ry": 520
    },
    "note": "水平视差明显"
  },
  {
    "id": "D03",
    "name": "灯笼轮廓",
    "group": "门街图卡",
    "values": {
      "lx": 314,
      "ly": 218,
      "rx": 292,
      "ry": 221
    },
    "note": "边缘纹样"
  },
  {
    "id": "D04",
    "name": "门楣中线",
    "group": "门街图卡",
    "values": {
      "lx": 748,
      "ly": 255,
      "rx": 766,
      "ry": 256
    },
    "note": "远于中线"
  },
  {
    "id": "D05",
    "name": "花台石口",
    "group": "门街图卡",
    "values": {
      "lx": 1015,
      "ly": 654,
      "rx": 1008,
      "ry": 657
    },
    "note": "上缘同名点"
  },
  {
    "id": "D06",
    "name": "岸外标灯",
    "group": "岸线图卡",
    "values": {
      "lx": 1633,
      "ly": 508,
      "rx": 1642,
      "ry": 508
    },
    "note": "远处轮廓"
  }
]
