import { describe, it, expect } from 'vitest'

import { normToCanvas } from './projection'

describe('normToCanvas — 正規化座標(-1..1) → キャンバス画素', () => {
  it('原点(0,0)は中央', () => {
    expect(normToCanvas(0, 0, 256, 256)).toEqual([128, 128])
  })

  it('右端 x=1 はキャンバス右、y は反転（上が +）', () => {
    // x=1 → 右端(256), y=1 → 上端(0)：Canvasのy下向きを反転
    expect(normToCanvas(1, 1, 256, 256)).toEqual([256, 0])
  })

  it('左下 x=-1,y=-1 は左下', () => {
    expect(normToCanvas(-1, -1, 256, 256)).toEqual([0, 256])
  })

  it('非正方形でも各軸独立にスケール', () => {
    expect(normToCanvas(0, 0, 400, 200)).toEqual([200, 100])
  })
})
