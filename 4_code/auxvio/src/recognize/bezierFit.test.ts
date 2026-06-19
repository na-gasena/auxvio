import { describe, it, expect } from 'vitest'

import { makeBezierPathCurve } from '../curve/bezier'
import { fitBezier } from './bezierFit'

type Pt = [number, number]

/** 曲線を密にサンプルし、各入力点の最近傍距離の最大（往復誤差）を測る。 */
function maxRoundTripError(input: readonly Pt[], ctrl: readonly Pt[]): number {
  const curve = makeBezierPathCurve(ctrl)
  const N = 2000
  const samples: [number, number][] = []
  for (let i = 0; i <= N; i++) samples.push(curve.sample(i / N) as [number, number])
  let worst = 0
  for (const [px, py] of input) {
    let best = Infinity
    for (const [sx, sy] of samples) {
      const d = Math.hypot(px - sx, py - sy)
      if (d < best) best = d
    }
    if (best > worst) worst = best
  }
  return worst
}

describe('fitBezier — Schneider 曲線フィット（点列→ポリベジェ制御点）', () => {
  it('制御点列は 3k+1 個（連結3次ベジェ）', () => {
    const pts: Pt[] = []
    for (let i = 0; i <= 20; i++) pts.push([i / 20, Math.sin(i / 20)])
    const ctrl = fitBezier(pts, 0.01)
    expect((ctrl.length - 1) % 3).toBe(0)
    expect(ctrl.length).toBeGreaterThanOrEqual(4)
  })

  it('端点を保つ（始点・終点はフィット後も一致）', () => {
    const pts: Pt[] = [
      [-1, 0],
      [-0.5, 0.5],
      [0, 0.7],
      [0.5, 0.5],
      [1, 0],
    ]
    const ctrl = fitBezier(pts, 0.05)
    expect(ctrl[0][0]).toBeCloseTo(-1)
    expect(ctrl[0][1]).toBeCloseTo(0)
    expect(ctrl[ctrl.length - 1][0]).toBeCloseTo(1)
    expect(ctrl[ctrl.length - 1][1]).toBeCloseTo(0)
  })

  it('直線上の点はほぼ誤差ゼロでフィットする', () => {
    const pts: Pt[] = []
    for (let i = 0; i <= 10; i++) pts.push([-1 + (2 * i) / 10, 0])
    const ctrl = fitBezier(pts, 0.01)
    expect(maxRoundTripError(pts, ctrl)).toBeLessThan(0.01)
  })

  it('正弦波の点列を許容誤差内でフィットする', () => {
    const pts: Pt[] = []
    for (let i = 0; i <= 40; i++) {
      const x = -1 + (2 * i) / 40
      pts.push([x, 0.6 * Math.sin(Math.PI * x)])
    }
    const tol = 0.02
    const ctrl = fitBezier(pts, tol)
    // 往復誤差が許容の数倍以内（フィット品質）
    expect(maxRoundTripError(pts, ctrl)).toBeLessThan(tol * 3)
  })

  it('半円の弧を許容誤差内でフィットする', () => {
    const pts: Pt[] = []
    for (let i = 0; i <= 30; i++) {
      const a = Math.PI * (i / 30) // 0..π
      pts.push([0.5 * Math.cos(a), 0.5 * Math.sin(a)])
    }
    const tol = 0.02
    const ctrl = fitBezier(pts, tol)
    expect(maxRoundTripError(pts, ctrl)).toBeLessThan(tol * 3)
  })

  it('決定的: 同じ入力は同じ制御点', () => {
    const pts: Pt[] = []
    for (let i = 0; i <= 25; i++) pts.push([i / 25, Math.cos(i / 5)])
    expect(fitBezier(pts, 0.02)).toEqual(fitBezier(pts, 0.02))
  })

  it('2点はそのまま1区間の直線ベジェ（4制御点）', () => {
    const ctrl = fitBezier(
      [
        [-1, 0],
        [1, 0],
      ],
      0.01,
    )
    expect(ctrl.length).toBe(4)
    expect(ctrl[0][0]).toBeCloseTo(-1)
    expect(ctrl[3][0]).toBeCloseTo(1)
  })

  it('点が1個未満/同一点だけなら空または単点でも例外を出さない', () => {
    expect(() => fitBezier([], 0.01)).not.toThrow()
    expect(() =>
      fitBezier(
        [
          [0.3, 0.3],
          [0.3, 0.3],
          [0.3, 0.3],
        ],
        0.01,
      ),
    ).not.toThrow()
  })
})
