import { describe, it, expect } from 'vitest'

import { setAssignmentInCode, setBindingExpr, formatNumber } from './codeEdit'

describe('setAssignmentInCode — つまみ操作をコード欄に書き戻す', () => {
  const code = 'r = 0.5\nspeed = 1\nshape = (circle [0 0] r speed 0)'

  it('該当行の右辺だけを差し替える（他行は不変）', () => {
    const out = setAssignmentInCode(code, 'r', 0.8)
    expect(out).toBe('r = 0.8\nspeed = 1\nshape = (circle [0 0] r speed 0)')
  })

  it('別の束縛も書き換えられる', () => {
    const out = setAssignmentInCode(code, 'speed', 3)
    expect(out).toContain('speed = 3')
    expect(out).toContain('r = 0.5')
  })

  it('shape 行の中の r/speed 参照は書き換えない（行頭一致のみ）', () => {
    const out = setAssignmentInCode(code, 'r', 0.8)
    expect(out).toContain('(circle [0 0] r speed 0)')
  })

  it('該当行が無ければ末尾に追記する', () => {
    const out = setAssignmentInCode('shape = (circle [0 0] r 1 0)', 'r', 0.3)
    expect(out).toBe('shape = (circle [0 0] r 1 0)\nr = 0.3')
  })

  it('インデントや余分な空白を許容する', () => {
    expect(setAssignmentInCode('  r   =   0.5', 'r', 0.2)).toBe('  r   =   0.2')
  })
})

describe('setBindingExpr — 束縛の右辺を任意の式文字列に差し替える', () => {
  const code = 'r = 0.5\nspeed = 1\nshape = (circle [0 0] r speed 0)'

  it('shape 行を別の形状式に差し替える（構成的ツール）', () => {
    const out = setBindingExpr(code, 'shape', '(triangle [0 0] r 0)')
    expect(out).toBe('r = 0.5\nspeed = 1\nshape = (triangle [0 0] r 0)')
  })

  it('他の束縛は不変', () => {
    const out = setBindingExpr(code, 'shape', '(rect [0 0] r r)')
    expect(out).toContain('r = 0.5')
    expect(out).toContain('speed = 1')
  })

  it('該当行が無ければ末尾に追記する', () => {
    const out = setBindingExpr('r = 0.5', 'shape', '(circle [0 0] r 1 0)')
    expect(out).toBe('r = 0.5\nshape = (circle [0 0] r 1 0)')
  })
})

describe('formatNumber — 簡潔な数値表記', () => {
  it('余分な末尾0を出さない', () => {
    expect(formatNumber(0.5)).toBe('0.5')
    expect(formatNumber(0.8)).toBe('0.8')
    expect(formatNumber(3)).toBe('3')
  })
})
