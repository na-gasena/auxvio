import { describe, it, expect } from 'vitest'

import { makeCircleCurve } from './CurveValue'
import {
  mirrorCurve,
  repeatCurve,
  rotateCurve,
  scaleCurve,
  twistCurve,
} from './transform'

const circle = makeCircleCurve([0, 0], 0.5, 1, 0) // sample(0)=[0.5,0]

describe('rotateCurve — 原点まわりに turns 回転（非破壊）', () => {
  it('0.25回転で t=0 の点が90°回る', () => {
    const c = rotateCurve(circle, 0.25)
    const [x, y] = c.sample(0)
    expect(x).toBeCloseTo(0)
    expect(y).toBeCloseTo(0.5)
  })

  it('closed/breaks を引き継ぐ', () => {
    expect(rotateCurve(circle, 0.1).closed).toBe(true)
  })
})

describe('scaleCurve — 各軸スケール', () => {
  it('sx,sy を掛ける', () => {
    const c = scaleCurve(circle, 2, 0.5)
    const [x, y] = c.sample(0)
    expect(x).toBeCloseTo(1.0) // 0.5*2
    expect(y).toBeCloseTo(0)
    const [x2, y2] = c.sample(0.25) // 元は [0,0.5]
    expect(x2).toBeCloseTo(0)
    expect(y2).toBeCloseTo(0.25) // 0.5*0.5
  })
})

describe('mirrorCurve — 軸反転', () => {
  it('axis=0 は x を反転', () => {
    const [x, y] = mirrorCurve(circle, 0).sample(0)
    expect(x).toBeCloseTo(-0.5)
    expect(y).toBeCloseTo(0)
  })

  it('axis=1 は y を反転', () => {
    const [x, y] = mirrorCurve(circle, 1).sample(0.25) // 元 [0,0.5]
    expect(x).toBeCloseTo(0)
    expect(y).toBeCloseTo(-0.5)
  })
})

describe('repeatCurve — 放射状にn複製（回転対称・合成）', () => {
  it('n個の回転コピーを時間連結し、境界に breaks を持つ', () => {
    const c = repeatCurve(circle, 4)
    expect(c.breaks).toEqual([0.25, 0.5, 0.75])
    // 最初のスロットは無回転コピー（t=0で元の点）
    expect(c.sample(0)[0]).toBeCloseTo(0.5)
    // 2番目のスロット先頭は 0.25回転（90°）コピーの t=0
    const [x, y] = c.sample(0.25)
    expect(x).toBeCloseTo(0)
    expect(y).toBeCloseTo(0.5)
  })

  it('n=1 は素通し', () => {
    expect(repeatCurve(circle, 1).breaks).toEqual([])
  })
})

describe('twistCurve — 半径に比例して各点を回す（ゆがみ）', () => {
  it('半径rの点を amount*r だけ回す', () => {
    const c = twistCurve(circle, 2) // 点[0.5,0] radius0.5 → 角 1rad
    const [x, y] = c.sample(0)
    expect(x).toBeCloseTo(0.5 * Math.cos(1))
    expect(y).toBeCloseTo(0.5 * Math.sin(1))
  })

  it('amount=0 は不変', () => {
    const [x, y] = twistCurve(circle, 0).sample(0)
    expect(x).toBeCloseTo(0.5)
    expect(y).toBeCloseTo(0)
  })
})
