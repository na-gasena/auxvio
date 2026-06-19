import { describe, it, expect } from 'vitest'

import { canvasToNorm, normToCanvas } from './projection'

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

describe('canvasToNorm — キャンバス画素 → 正規化座標(-1..1)（描画入力）', () => {
  it('中央は原点', () => {
    expect(canvasToNorm(128, 128, 256, 256)).toEqual([0, 0])
  })

  it('右上画素 (w,0) は (1,1)（y反転）', () => {
    expect(canvasToNorm(256, 0, 256, 256)).toEqual([1, 1])
  })

  it('normToCanvas の逆（往復で戻る）', () => {
    const [px, py] = normToCanvas(0.3, -0.6, 560, 560)
    const [x, y] = canvasToNorm(px, py, 560, 560)
    expect(x).toBeCloseTo(0.3)
    expect(y).toBeCloseTo(-0.6)
  })
})
