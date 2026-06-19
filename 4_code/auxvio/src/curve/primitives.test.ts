import { describe, it, expect } from 'vitest'

import { evalSource } from '../lang/glisp'
import { CurveValue } from './CurveValue'
import { createAuxvioEnv } from './primitives'

describe('circle プリミティブ — コード→曲線（順方向の起点）', () => {
  const env = createAuxvioEnv()

  it('(circle [0 0] 0.5 1 0) が CurveValue を返す', () => {
    const r = evalSource('(circle [0 0] 0.5 1 0)', env)
    expect(r.diagnostics.filter((d) => d.level === 'error')).toEqual([])
    expect(r.value).toBeInstanceOf(CurveValue)
  })

  it('返った曲線が円として正しい（t=0 で右端）', () => {
    const c = evalSource('(circle [0 0] 0.5 1 0)', env).value as CurveValue
    const [x, y] = c.sample(0)
    expect(x).toBeCloseTo(0.5)
    expect(y).toBeCloseTo(0)
  })

  it('prelude も併用できる（中心や半径を式で計算）', () => {
    const c = evalSource('(circle [0 0] (/ 1 2) 1 0)', env).value as CurveValue
    expect(c.sample(0)[0]).toBeCloseTo(0.5)
  })

  it('let束縛で曲線に名前を付けられる', () => {
    const c = evalSource('{c = (circle [0.2 0] 0.3 1 0) c}', env).value as CurveValue
    expect(c.sample(0)[0]).toBeCloseTo(0.5)
  })
})

describe('追加プリミティブ — コード→曲線（Phase 3-a）', () => {
  const env = createAuxvioEnv()
  const noErr = (src: string) => {
    const r = evalSource(src, env)
    expect(r.diagnostics.filter((d) => d.level === 'error')).toEqual([])
    return r.value as CurveValue
  }

  it('(line [-1 0] [1 0]) — 線分（開曲線）', () => {
    const c = noErr('(line [-1 0] [1 0])')
    expect(c).toBeInstanceOf(CurveValue)
    expect(c.sample(0)).toEqual([-1, 0])
    expect(c.sample(1)[0]).toBeCloseTo(1)
    expect(c.closed).toBe(false)
  })

  it('(rect [0 0] 1 1) — 中心＋幅高さの長方形', () => {
    const c = noErr('(rect [0 0] 1 1)')
    expect(c).toBeInstanceOf(CurveValue)
    expect(c.sample(0)).toEqual([0.5, -0.5])
    expect(c.closed).toBe(true)
  })

  it('(triangle [0 0] 0.5 0) — 正三角形', () => {
    const c = noErr('(triangle [0 0] 0.5 0)')
    expect(c).toBeInstanceOf(CurveValue)
    expect(c.sample(0)[0]).toBeCloseTo(0.5)
    expect(c.closed).toBe(true)
  })

  it('(ngon [0 0] 0.5 5 0) — 正多角形（辺数指定）', () => {
    const c = noErr('(ngon [0 0] 0.5 5 0)')
    expect(c).toBeInstanceOf(CurveValue)
    expect(c.sample(0)[0]).toBeCloseTo(0.5)
    expect(c.closed).toBe(true)
  })

  it('prelude と併用できる（式で半径・辺数を計算）', () => {
    const c = noErr('(ngon [0 0] (/ 1 2) (+ 2 1) 0)')
    expect(c.sample(0)[0]).toBeCloseTo(0.5)
  })

  it('(pen-stroke [[..] [..] ...]) — 点列の自由曲線（認識フォールバック）', () => {
    const c = noErr('(pen-stroke [[-0.5 0] [0 0.5] [0.5 0]])')
    expect(c).toBeInstanceOf(CurveValue)
    expect(c.sample(0)).toEqual([-0.5, 0])
    expect(c.sample(1)[0]).toBeCloseTo(0.5)
    // 開曲線（始点と終点が繋がらない）
    expect(c.closed).toBe(false)
  })

  it('(bezier-path [[..] ...]) — 3次ベジェ・パス（ペン/鉛筆の共通構造）', () => {
    const c = noErr('(bezier-path [[-1 0] [-0.5 1] [0.5 1] [1 0]])')
    expect(c).toBeInstanceOf(CurveValue)
    expect(c.sample(0)[0]).toBeCloseTo(-1)
    expect(c.sample(1)[0]).toBeCloseTo(1)
    // ハンドルで中央がふくらむ
    expect(c.sample(0.5)[1]).toBeGreaterThan(0.3)
    expect(c.closed).toBe(false)
  })

  it('(superpose c1 c2 ...) — 複数曲線の合成（可変長・時間的連結）', () => {
    const c = noErr('(superpose (circle [0 0] 0.3 1 0) (circle [0.5 0] 0.2 1 0))')
    expect(c).toBeInstanceOf(CurveValue)
    // 前半は1つ目の円、後半は2つ目の円
    expect(c.sample(0)[0]).toBeCloseTo(0.3)
    expect(c.sample(0.5)[0]).toBeCloseTo(0.7)
    // 図形間ブランキングを持つ
    expect(c.breaks).toEqual([0.5])
  })

  it('(superpose c) — 1本でも評価できる', () => {
    const c = noErr('(superpose (rect [0 0] 1 1))')
    expect(c).toBeInstanceOf(CurveValue)
    expect(c.sample(0)).toEqual([0.5, -0.5])
  })
})

describe('変形プリミティブ — 非破壊ラッパ（曲線→曲線）', () => {
  const env = createAuxvioEnv()
  const noErr = (src: string) => {
    const r = evalSource(src, env)
    expect(r.diagnostics.filter((d) => d.level === 'error')).toEqual([])
    return r.value as CurveValue
  }

  it('(rotate curve turns) — 元の式を壊さず回す', () => {
    const c = noErr('(rotate (circle [0 0] 0.5 1 0) 0.25)')
    expect(c.sample(0)[0]).toBeCloseTo(0)
    expect(c.sample(0)[1]).toBeCloseTo(0.5)
  })

  it('(scale curve sx sy)', () => {
    const c = noErr('(scale (circle [0 0] 0.5 1 0) 2 1)')
    expect(c.sample(0)[0]).toBeCloseTo(1)
  })

  it('(mirror curve axis)', () => {
    const c = noErr('(mirror (circle [0 0] 0.5 1 0) 0)')
    expect(c.sample(0)[0]).toBeCloseTo(-0.5)
  })

  it('(repeat curve n) — 放射状複製（合成）', () => {
    const c = noErr('(repeat (circle [0 0] 0.5 1 0) 4)')
    expect(c.breaks).toEqual([0.25, 0.5, 0.75])
  })

  it('(twist curve amount)', () => {
    const c = noErr('(twist (circle [0 0] 0.5 1 0) 0)')
    expect(c.sample(0)[0]).toBeCloseTo(0.5)
  })

  it('変形は入れ子にできる（変形ツリー）', () => {
    const c = noErr('(mirror (rotate (circle [0 0] 0.5 1 0) 0.25) 0)')
    expect(c).toBeInstanceOf(CurveValue)
  })
})
