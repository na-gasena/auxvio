import { describe, it, expect } from 'vitest'

import { createPreludeEnv, evalSource, evalValue } from './glisp'

describe('lang/glisp アダプタ — workspace import が端から端まで通る', () => {
  const env = createPreludeEnv()

  it('glisp を import して算術を評価できる', () => {
    const r = evalSource('(+ 1 2)', env)
    expect(r.value).toBe(3)
    expect(r.diagnostics.filter((d) => d.level === 'error')).toEqual([])
  })

  it('prelude に三角関数がある（円生成の素地）', () => {
    expect(evalValue('(cos 0)', env)).toBe(1)
    expect(evalValue('(sin 0)', env)).toBe(0)
  })

  it('let束縛とネストした式を評価できる', () => {
    expect(evalValue('{a = 3 b = 4 (+ a b)}', env)).toBe(7)
  })

  it('壊れたコードでも例外を投げず診断を返す（ライブコーディング耐性）', () => {
    const r = evalSource('(+ 1 undefined-name)', env)
    expect(() => r.value).not.toThrow()
    expect(r.diagnostics.some((d) => d.level === 'error')).toBe(true)
  })
})
