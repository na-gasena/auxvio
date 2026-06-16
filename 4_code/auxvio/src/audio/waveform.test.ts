import { describe, it, expect } from 'vitest'

import { CurveValue, makeCircleCurve } from '../curve/CurveValue'
import { compileToStereo } from './waveform'

describe('compileToStereo — 曲線→L/Rステレオ波形（XYscope原理）', () => {
  it('解像度ぶんのサンプルを返す（L=X, R=Y）', () => {
    const w = compileToStereo(makeCircleCurve([0, 0], 0.5, 1, 0), 64)
    expect(w.x).toHaveLength(64)
    expect(w.y).toHaveLength(64)
  })

  it('円を res=4 でサンプルすると四隅をなぞる', () => {
    const w = compileToStereo(makeCircleCurve([0, 0], 0.5, 1, 0), 4)
    // t=0,0.25,0.5,0.75 → 右,上,左,下
    expect(w.x[0]).toBeCloseTo(0.5)
    expect(w.y[0]).toBeCloseTo(0)
    expect(w.x[1]).toBeCloseTo(0)
    expect(w.y[1]).toBeCloseTo(0.5)
    expect(w.x[2]).toBeCloseTo(-0.5)
    expect(w.y[2]).toBeCloseTo(0)
    expect(w.x[3]).toBeCloseTo(0)
    expect(w.y[3]).toBeCloseTo(-0.5)
  })

  it('-1..1 にクランプする（曲線が枠外でも音は割れない）', () => {
    // r=2 の円は範囲外に出る → クランプされる
    const w = compileToStereo(makeCircleCurve([0, 0], 2, 1, 0), 8)
    for (let i = 0; i < w.x.length; i++) {
      expect(w.x[i]).toBeGreaterThanOrEqual(-1)
      expect(w.x[i]).toBeLessThanOrEqual(1)
      expect(w.y[i]).toBeGreaterThanOrEqual(-1)
      expect(w.y[i]).toBeLessThanOrEqual(1)
    }
  })

  it('Float32Array を返す（Web Audio バッファに直接使える）', () => {
    const w = compileToStereo(new CurveValue(() => [0, 0]), 16)
    expect(w.x).toBeInstanceOf(Float32Array)
    expect(w.y).toBeInstanceOf(Float32Array)
  })

  it('デフォルト解像度は 256', () => {
    const w = compileToStereo(makeCircleCurve([0, 0], 0.5, 1, 0))
    expect(w.x).toHaveLength(256)
  })
})
