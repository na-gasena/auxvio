import { describe, it, expect } from 'vitest'

import { circleResidual, fitCircleKasa } from './circleFit'

/** 中心(cx,cy)・半径rの円周上の点をn個生成（ノイズ任意）。 */
function circlePoints(
  cx: number,
  cy: number,
  r: number,
  n: number,
  noise = 0,
): [number, number][] {
  const pts: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n
    // ノイズは決定的（sinで揺らす）に留める＝テストの再現性
    const rr = r + noise * Math.sin(i * 1.7)
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)])
  }
  return pts
}

describe('fitCircleKasa — Kåsa代数フィット（閉形式・決定的）', () => {
  it('完全な円を厳密に復元する', () => {
    const pts = circlePoints(0.2, -0.1, 0.5, 24)
    const fit = fitCircleKasa(pts)
    expect(fit).not.toBeNull()
    expect(fit!.center[0]).toBeCloseTo(0.2, 6)
    expect(fit!.center[1]).toBeCloseTo(-0.1, 6)
    expect(fit!.r).toBeCloseTo(0.5, 6)
  })

  it('原点中心・単位半径も復元する', () => {
    const fit = fitCircleKasa(circlePoints(0, 0, 1, 36))
    expect(fit!.center[0]).toBeCloseTo(0, 6)
    expect(fit!.center[1]).toBeCloseTo(0, 6)
    expect(fit!.r).toBeCloseTo(1, 6)
  })

  it('軽いノイズがあっても近い中心・半径を返す', () => {
    const fit = fitCircleKasa(circlePoints(0.1, 0.1, 0.4, 40, 0.02))
    expect(fit!.center[0]).toBeCloseTo(0.1, 1)
    expect(fit!.center[1]).toBeCloseTo(0.1, 1)
    expect(fit!.r).toBeCloseTo(0.4, 1)
  })

  it('決定的: 同じ入力は同じ出力（乱数なし）', () => {
    const pts = circlePoints(0.3, 0.2, 0.6, 30)
    expect(fitCircleKasa(pts)).toEqual(fitCircleKasa(pts))
  })

  it('点が3未満なら null', () => {
    expect(fitCircleKasa([[0, 0], [1, 1]])).toBeNull()
  })

  it('共線（直線上）の点は円にならず null', () => {
    const line: [number, number][] = [
      [-1, 0],
      [-0.5, 0],
      [0, 0],
      [0.5, 0],
      [1, 0],
    ]
    expect(fitCircleKasa(line)).toBeNull()
  })
})

describe('circleResidual — 正規化残差（円らしさ）', () => {
  it('完全な円は残差ほぼ0', () => {
    const pts = circlePoints(0, 0, 0.5, 24)
    const fit = fitCircleKasa(pts)!
    expect(circleResidual(pts, fit)).toBeCloseTo(0, 6)
  })

  it('正方形の点列は残差が大きい（円ではない）', () => {
    const sq: [number, number][] = [
      [0.5, -0.5],
      [0.5, 0],
      [0.5, 0.5],
      [0, 0.5],
      [-0.5, 0.5],
      [-0.5, 0],
      [-0.5, -0.5],
      [0, -0.5],
    ]
    const fit = fitCircleKasa(sq)!
    expect(circleResidual(sq, fit)).toBeGreaterThan(0.1)
  })

  it('半径でスケール正規化される（大小の円で同じ歪みは同じ残差）', () => {
    const small = circlePoints(0, 0, 0.2, 24, 0.01)
    const big = circlePoints(0, 0, 0.8, 24, 0.04) // 歪みも4倍 → 比率同じ
    const eSmall = circleResidual(small, fitCircleKasa(small)!)
    const eBig = circleResidual(big, fitCircleKasa(big)!)
    expect(eBig).toBeCloseTo(eSmall, 2)
  })
})
