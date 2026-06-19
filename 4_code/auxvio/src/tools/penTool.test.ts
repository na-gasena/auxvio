import { describe, it, expect } from 'vitest'

import { evalSource } from '../lang/glisp'
import { CurveValue } from '../curve/CurveValue'
import { createAuxvioEnv } from '../curve/primitives'
import {
  anchorsToPolybezier,
  corner,
  penPathCode,
  polybezierToAnchors,
  smooth,
} from './penTool'

describe('corner / smooth — アンカー生成', () => {
  it('corner はハンドルなし（直線用）', () => {
    expect(corner([0.2, 0.3])).toEqual({
      p: [0.2, 0.3],
      handleIn: [0, 0],
      handleOut: [0, 0],
    })
  })

  it('smooth は対称ハンドル（out と in が逆向き）', () => {
    const a = smooth([0, 0], [0.4, 0])
    expect(a.handleOut).toEqual([0.4, 0])
    expect(a.handleIn).toEqual([-0.4, 0])
  })
})

describe('anchorsToPolybezier — アンカー列→フラット制御点（3k+1）', () => {
  it('corner 2点は直線（制御点＝アンカーの重複）', () => {
    const cps = anchorsToPolybezier([corner([-1, 0]), corner([1, 0])])
    expect(cps).toEqual([
      [-1, 0],
      [-1, 0],
      [1, 0],
      [1, 0],
    ])
  })

  it('smooth 2点はハンドルが効く', () => {
    const cps = anchorsToPolybezier([
      smooth([-1, 0], [0, 0.5]),
      smooth([1, 0], [0, -0.5]),
    ])
    // [p0, p0+out0, p1+in1, p1]
    expect(cps[0]).toEqual([-1, 0])
    expect(cps[1]).toEqual([-1, 0.5])
    expect(cps[2]).toEqual([1, 0.5]) // in1 = -out1 = [0,0.5]
    expect(cps[3]).toEqual([1, 0])
  })

  it('3アンカーは 3k+1 = 7 制御点', () => {
    const cps = anchorsToPolybezier([
      corner([-1, 0]),
      corner([0, 0.5]),
      corner([1, 0]),
    ])
    expect(cps.length).toBe(7)
    expect((cps.length - 1) % 3).toBe(0)
  })

  it('1アンカーは単点、0アンカーは空', () => {
    expect(anchorsToPolybezier([corner([0.3, 0.3])])).toEqual([[0.3, 0.3]])
    expect(anchorsToPolybezier([])).toEqual([])
  })
})

describe('polybezierToAnchors — 制御点→アンカー（anchorsToPolybezier の逆）', () => {
  it('4制御点（1区間）は2アンカー', () => {
    const anchors = polybezierToAnchors([
      [-1, 0],
      [-1, 0.5],
      [1, 0.5],
      [1, 0],
    ])
    expect(anchors.length).toBe(2)
    expect(anchors[0].p).toEqual([-1, 0])
    expect(anchors[0].handleOut).toEqual([0, 0.5]) // P1 - P0
    expect(anchors[0].handleIn).toEqual([0, 0]) // 端点
    expect(anchors[1].p).toEqual([1, 0])
    expect(anchors[1].handleIn).toEqual([0, 0.5]) // P2 - P3
    expect(anchors[1].handleOut).toEqual([0, 0])
  })

  it('anchorsToPolybezier の逆（端点ハンドルが0なら往復一致）', () => {
    const original = [
      { p: [-1, 0] as const, handleIn: [0, 0] as const, handleOut: [0, 0.4] as const },
      smooth([0, 0.5], [0.3, 0]),
      { p: [1, 0] as const, handleIn: [0, 0.4] as const, handleOut: [0, 0] as const },
    ]
    const round = polybezierToAnchors(anchorsToPolybezier(original))
    expect(round).toEqual(original)
  })

  it('退化（空/単点）も例外なく扱う', () => {
    expect(polybezierToAnchors([])).toEqual([])
    expect(polybezierToAnchors([[0.2, 0.2]])).toEqual([corner([0.2, 0.2])])
  })
})

describe('penPathCode — アンカー列→評価可能な bezier-path コード', () => {
  const env = createAuxvioEnv()

  it('2アンカー以上で bezier-path コードを生成し評価できる', () => {
    const code = penPathCode([
      smooth([-1, 0], [0, 0.6]),
      smooth([1, 0], [0, -0.6]),
    ])
    expect(code).toMatch(/^\(bezier-path \[/)
    const v = evalSource(code, env)
    expect(v.diagnostics.filter((d) => d.level === 'error')).toEqual([])
    expect(v.value).toBeInstanceOf(CurveValue)
  })

  it('決定的: 同じアンカーは同じコード', () => {
    const a = [corner([-1, 0]), corner([0.5, 0.5]), corner([1, 0])]
    expect(penPathCode(a)).toBe(penPathCode(a))
  })
})
