import { describe, it, expect } from 'vitest'

import { evalSource } from '../lang/glisp'
import { CurveValue } from '../curve/CurveValue'
import { createAuxvioEnv } from '../curve/primitives'
import { recognize, recognizedToCode, snap, strokeToBezierCode } from './recognize'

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
    const rr = r + noise * Math.sin(i * 1.7)
    pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)])
  }
  return pts
}

describe('snap — 量子化スナップ', () => {
  it('刻みに丸める', () => {
    expect(snap(0.123, 0.05)).toBeCloseTo(0.1)
    expect(snap(0.137, 0.05)).toBeCloseTo(0.15)
    expect(snap(-0.04, 0.05)).toBeCloseTo(-0.05)
  })
})

describe('recognize — 手描き点列→プリミティブ認識（決定的）', () => {
  it('きれいな円は circle として認識する', () => {
    const rec = recognize(circlePoints(0.2, -0.1, 0.5, 32))
    expect(rec.kind).toBe('circle')
  })

  it('認識した円のパラメータは量子化スナップされる（手ブレ吸収）', () => {
    // 半径 0.48 → 0.05刻みで 0.5、中心 0.21,0.11 → 0.2,0.1
    const rec = recognize(circlePoints(0.21, 0.11, 0.48, 32))
    expect(rec.kind).toBe('circle')
    if (rec.kind === 'circle') {
      expect(rec.r).toBeCloseTo(0.5)
      expect(rec.center[0]).toBeCloseTo(0.2)
      expect(rec.center[1]).toBeCloseTo(0.1)
    }
  })

  it('決定的: わずかに違う入力でも同じ円コードに収束する', () => {
    const a = recognize(circlePoints(0.2, 0.1, 0.49, 32))
    const b = recognize(circlePoints(0.2, 0.1, 0.51, 32))
    expect(recognizedToCode(a)).toBe(recognizedToCode(b))
  })

  it('正方形は円と認識せず pen-stroke にフォールバックする', () => {
    const sq: [number, number][] = []
    // 各辺8点で正方形の輪郭
    const corners: [number, number][] = [
      [0.5, -0.5],
      [0.5, 0.5],
      [-0.5, 0.5],
      [-0.5, -0.5],
    ]
    for (let c = 0; c < 4; c++) {
      const [x0, y0] = corners[c]
      const [x1, y1] = corners[(c + 1) % 4]
      for (let k = 0; k < 8; k++) {
        const t = k / 8
        sq.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t])
      }
    }
    expect(recognize(sq).kind).toBe('pen-stroke')
  })

  it('半径が小さすぎても 0 にはならない（最小刻みで下支え）', () => {
    const rec = recognize(circlePoints(0, 0, 0.02, 32))
    if (rec.kind === 'circle') {
      expect(rec.r).toBeGreaterThan(0)
    }
  })
})

describe('recognizedToCode — 認識結果→Glispコード（順方向で再評価可能）', () => {
  const env = createAuxvioEnv()

  it('circle はそのまま評価できる円コードになる', () => {
    const rec = recognize(circlePoints(0.2, -0.1, 0.5, 32))
    const code = recognizedToCode(rec)
    expect(code).toMatch(/^\(circle \[/)
    const v = evalSource(code, env)
    expect(v.diagnostics.filter((d) => d.level === 'error')).toEqual([])
    expect(v.value).toBeInstanceOf(CurveValue)
  })

  it('pen-stroke は点列コードになり評価できる', () => {
    const sq: [number, number][] = [
      [0.5, -0.5],
      [0.5, 0.5],
      [-0.5, 0.5],
      [-0.5, -0.5],
      [0.2, -0.2],
    ]
    const rec = recognize(sq)
    const code = recognizedToCode(rec)
    expect(code).toMatch(/^\(pen-stroke \[/)
    const v = evalSource(code, env)
    expect(v.diagnostics.filter((d) => d.level === 'error')).toEqual([])
    expect(v.value).toBeInstanceOf(CurveValue)
  })
})

describe('strokeToBezierCode — 鉛筆の既定（点列→ベジェフィット→コード）', () => {
  const env = createAuxvioEnv()

  it('手描きストロークを評価可能な bezier-path コードにする', () => {
    const pts: [number, number][] = []
    for (let i = 0; i <= 30; i++) {
      const x = -1 + (2 * i) / 30
      pts.push([x, 0.5 * Math.sin(Math.PI * x)])
    }
    const code = strokeToBezierCode(pts)
    expect(code).toMatch(/^\(bezier-path \[/)
    const v = evalSource(code, env)
    expect(v.diagnostics.filter((d) => d.level === 'error')).toEqual([])
    expect(v.value).toBeInstanceOf(CurveValue)
  })

  it('決定的: 同じストロークは同じコード', () => {
    const pts: [number, number][] = [
      [-1, 0],
      [-0.3, 0.4],
      [0.3, 0.4],
      [1, 0],
    ]
    expect(strokeToBezierCode(pts)).toBe(strokeToBezierCode(pts))
  })

  it('点が少なすぎる退化入力は pen-stroke にフォールバック', () => {
    const code = strokeToBezierCode([[0.2, 0.2]])
    expect(code).toMatch(/^\(pen-stroke \[/)
  })
})
