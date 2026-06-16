import { describe, it, expect } from 'vitest'

import { CurveValue, makeCircleCurve } from './CurveValue'

describe('makeCircleCurve — パラメトリック円', () => {
  it('t=0 で (cx+r, cy)（位相0・速度1）', () => {
    const c = makeCircleCurve([0, 0], 0.5, 1, 0)
    const [x, y] = c.sample(0)
    expect(x).toBeCloseTo(0.5)
    expect(y).toBeCloseTo(0)
  })

  it('t=0.25 で上端 (cx, cy+r)', () => {
    const c = makeCircleCurve([0, 0], 0.5, 1, 0)
    const [x, y] = c.sample(0.25)
    expect(x).toBeCloseTo(0)
    expect(y).toBeCloseTo(0.5)
  })

  it('t=0.5 で左端 (cx-r, cy)', () => {
    const c = makeCircleCurve([0, 0], 0.5, 1, 0)
    const [x, y] = c.sample(0.5)
    expect(x).toBeCloseTo(-0.5)
    expect(y).toBeCloseTo(0)
  })

  it('中心オフセットが効く', () => {
    const c = makeCircleCurve([0.2, -0.1], 0.3, 1, 0)
    const [x, y] = c.sample(0)
    expect(x).toBeCloseTo(0.5)
    expect(y).toBeCloseTo(-0.1)
  })

  it('phase は開始角をずらす（phase=0.25 で t=0 が上端）', () => {
    const c = makeCircleCurve([0, 0], 0.5, 1, 0.25)
    const [x, y] = c.sample(0)
    expect(x).toBeCloseTo(0)
    expect(y).toBeCloseTo(0.5)
  })

  it('speed は周回数（speed=2 で t=0.25 が一周の半分=左端）', () => {
    const c = makeCircleCurve([0, 0], 0.5, 2, 0)
    const [x, y] = c.sample(0.25)
    expect(x).toBeCloseTo(-0.5)
    expect(y).toBeCloseTo(0)
  })

  it('閉曲線フラグが立つ', () => {
    expect(makeCircleCurve([0, 0], 0.5, 1, 0).closed).toBe(true)
  })

  it('CurveValue は任意の sample 関数で作れる', () => {
    const line = new CurveValue((t) => [t * 2 - 1, 0], false)
    expect(line.sample(0)).toEqual([-1, 0])
    expect(line.sample(1)).toEqual([1, 0])
    expect(line.closed).toBe(false)
  })
})
