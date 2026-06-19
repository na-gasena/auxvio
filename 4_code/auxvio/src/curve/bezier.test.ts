import { describe, it, expect } from 'vitest'

import { evalCubic, makeBezierPathCurve } from './bezier'
import { CurveValue } from './CurveValue'

describe('evalCubic — 3次ベジェ1区間の評価', () => {
  const p0: [number, number] = [-1, 0]
  const p1: [number, number] = [-1 / 3, 0]
  const p2: [number, number] = [1 / 3, 0]
  const p3: [number, number] = [1, 0]

  it('t=0 で始点、t=1 で終点', () => {
    expect(evalCubic(p0, p1, p2, p3, 0)).toEqual([-1, 0])
    const [ex, ey] = evalCubic(p0, p1, p2, p3, 1)
    expect(ex).toBeCloseTo(1)
    expect(ey).toBeCloseTo(0)
  })

  it('等間隔の制御点なら直線パラメータ（t=0.5 で中点）', () => {
    const [x, y] = evalCubic(p0, p1, p2, p3, 0.5)
    expect(x).toBeCloseTo(0)
    expect(y).toBeCloseTo(0)
  })

  it('ハンドルを上げると曲がる（t=0.5 が y>0）', () => {
    const [, y] = evalCubic([-1, 0], [-0.5, 1], [0.5, 1], [1, 0], 0.5)
    expect(y).toBeGreaterThan(0)
  })
})

describe('makeBezierPathCurve — ポリベジェ（3k+1制御点）→ CurveValue', () => {
  it('1区間: 始点・終点・閉曲線フラグ', () => {
    const c = makeBezierPathCurve([
      [-1, 0],
      [-1 / 3, 0],
      [1 / 3, 0],
      [1, 0],
    ])
    expect(c).toBeInstanceOf(CurveValue)
    expect(c.sample(0)[0]).toBeCloseTo(-1)
    expect(c.sample(1)[0]).toBeCloseTo(1)
    expect(c.closed).toBe(false)
  })

  it('2区間（7点）を連結して辿る', () => {
    // 区間A: (-1,0)→(0,0)、区間B: (0,0)→(1,0)、いずれも直線的
    const c = makeBezierPathCurve([
      [-1, 0],
      [-2 / 3, 0],
      [-1 / 3, 0],
      [0, 0],
      [1 / 3, 0],
      [2 / 3, 0],
      [1, 0],
    ])
    expect(c.sample(0)[0]).toBeCloseTo(-1)
    expect(c.sample(1)[0]).toBeCloseTo(1)
    // 弧長比例トラバースなので中央 t≒0.5 が x≒0
    expect(c.sample(0.5)[0]).toBeCloseTo(0, 1)
  })

  it('制御点が足りない（<4）ときは折れ線フォールバック', () => {
    const c = makeBezierPathCurve([
      [-1, 0],
      [1, 0],
    ])
    expect(c).toBeInstanceOf(CurveValue)
    expect(c.sample(0)[0]).toBeCloseTo(-1)
  })

  it('曲がった区間は中央がふくらむ', () => {
    const c = makeBezierPathCurve([
      [-1, 0],
      [-0.5, 1],
      [0.5, 1],
      [1, 0],
    ])
    // 弧長中央あたりで y>0
    expect(c.sample(0.5)[1]).toBeGreaterThan(0.3)
  })
})
