import { describe, it, expect } from 'vitest'

import {
  appendToSuperpose,
  ensureSuperposeTerm,
  setAssignmentInCode,
  setBindingExpr,
  upsertBindingBefore,
  wrapBinding,
  formatNumber,
} from './codeEdit'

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

describe('appendToSuperpose — 合成に項を追記（鉛筆の連続描画）', () => {
  it('既存の superpose 行の末尾に式を追加する', () => {
    const src = 'freq = 220\nsketch = (superpose shape)'
    const out = appendToSuperpose(src, 'sketch', '(bezier-path [[0 0] [1 1]])')
    expect(out).toBe(
      'freq = 220\nsketch = (superpose shape (bezier-path [[0 0] [1 1]]))',
    )
  })

  it('複数項があっても末尾に足す（他は不変）', () => {
    const src = 'sketch = (superpose a b)'
    expect(appendToSuperpose(src, 'sketch', 'c')).toBe('sketch = (superpose a b c)')
  })

  it('連続追記でどんどん伸びる（リセットされない）', () => {
    let src = 'sketch = (superpose shape)'
    src = appendToSuperpose(src, 'sketch', 'A')
    src = appendToSuperpose(src, 'sketch', 'B')
    expect(src).toBe('sketch = (superpose shape A B)')
  })

  it('superpose 行が無ければ新規に作る', () => {
    const out = appendToSuperpose('r = 0.5', 'sketch', '(circle [0 0] 0.5 1 0)')
    expect(out).toBe('r = 0.5\nsketch = (superpose (circle [0 0] 0.5 1 0))')
  })

  it('空の superpose にも追記できる', () => {
    expect(appendToSuperpose('sketch = (superpose)', 'sketch', 'x')).toBe(
      'sketch = (superpose x)',
    )
  })
})

describe('ensureSuperposeTerm — 項を重複なく合成に含める', () => {
  it('未掲載の項は追記する', () => {
    expect(ensureSuperposeTerm('sketch = (superpose shape)', 'sketch', 'pen')).toBe(
      'sketch = (superpose shape pen)',
    )
  })

  it('既に在る項は追記しない（冪等）', () => {
    const src = 'sketch = (superpose shape pen)'
    expect(ensureSuperposeTerm(src, 'sketch', 'pen')).toBe(src)
  })

  it('部分一致では既存と誤判定しない（pen と pen2 は別）', () => {
    const src = 'sketch = (superpose shape pen2)'
    expect(ensureSuperposeTerm(src, 'sketch', 'pen')).toBe(
      'sketch = (superpose shape pen2 pen)',
    )
  })
})

describe('upsertBindingBefore — 束縛を指定行の前に挿入/更新', () => {
  const src = 'r = 0.5\nsketch = (superpose shape)'

  it('未定義なら beforeName 行の直前に挿入（前方参照を避ける）', () => {
    const out = upsertBindingBefore(src, 'path0', '(bezier-path [])', 'sketch')
    expect(out).toBe(
      'r = 0.5\npath0 = (bezier-path [])\nsketch = (superpose shape)',
    )
  })

  it('既存なら右辺を置き換える（位置は保つ）', () => {
    const s = 'path0 = (bezier-path [])\nsketch = (superpose path0)'
    const out = upsertBindingBefore(s, 'path0', '(bezier-path [[0 0]])', 'sketch')
    expect(out).toBe(
      'path0 = (bezier-path [[0 0]])\nsketch = (superpose path0)',
    )
  })

  it('beforeName 行が無ければ末尾に追記', () => {
    const out = upsertBindingBefore('r = 0.5', 'path0', '(circle [0 0] 1 1 0)', 'sketch')
    expect(out).toBe('r = 0.5\npath0 = (circle [0 0] 1 1 0)')
  })
})

describe('wrapBinding — RHS を変形ノードで包む（非破壊変形ツリー）', () => {
  it('out の右辺を変形で包む', () => {
    const out = wrapBinding('out = sketch', 'out', '(mirror ', ' 0)')
    expect(out).toBe('out = (mirror sketch 0)')
  })

  it('入れ子に重ねられる（変形ツリー）', () => {
    let src = 'out = sketch'
    src = wrapBinding(src, 'out', '(mirror ', ' 0)')
    src = wrapBinding(src, 'out', '(repeat ', ' 6)')
    expect(src).toBe('out = (repeat (mirror sketch 0) 6)')
  })

  it('他の行は不変', () => {
    const src = 'sketch = (superpose shape)\nout = sketch'
    const got = wrapBinding(src, 'out', '(rotate ', ' 0.1)')
    expect(got).toBe('sketch = (superpose shape)\nout = (rotate sketch 0.1)')
  })

  it('該当行が無ければ不変', () => {
    expect(wrapBinding('r = 0.5', 'out', '(mirror ', ' 0)')).toBe('r = 0.5')
  })
})

describe('formatNumber — 簡潔な数値表記', () => {
  it('余分な末尾0を出さない', () => {
    expect(formatNumber(0.5)).toBe('0.5')
    expect(formatNumber(0.8)).toBe('0.8')
    expect(formatNumber(3)).toBe('3')
  })
})
