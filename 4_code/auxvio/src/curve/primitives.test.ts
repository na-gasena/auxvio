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
