import { describe, it, expect } from 'vitest'

import { CurveValue } from '../curve/CurveValue'
import { Sketch } from './Sketch'

describe('Sketch — コード↔GUI の双方向同期（構成的トラック）', () => {
  it('コードを評価して曲線を取り出せる（コード→映像/音の起点）', () => {
    const s = new Sketch()
    s.run('r = 0.5')
    s.run('shape = (circle [0 0] r 1 0)')
    const c = s.getCurve('shape')
    expect(c).toBeInstanceOf(CurveValue)
    expect(c!.sample(0)[0]).toBeCloseTo(0.5)
  })

  it('つまみ操作(setParam)が曲線に反映される（GUI→映像/音）', () => {
    const s = new Sketch()
    s.run('r = 0.5')
    s.run('shape = (circle [0 0] r 1 0)')
    // 「つまみを回す」
    s.setParam('r', 0.8)
    expect(s.getCurve('shape')!.sample(0)[0]).toBeCloseTo(0.8)
  })

  it('つまみ操作がコードにも反映される（GUI→コード）', () => {
    const s = new Sketch()
    s.run('r = 0.5')
    s.run('shape = (circle [0 0] r 1 0)')
    s.setParam('r', 0.8)
    const code = s.code()
    expect(code).toContain('r = 0.8')
    expect(code).toContain('circle')
  })

  it('コード編集がパラメータにも反映される（コード→GUI、逆向き）', () => {
    const s = new Sketch()
    s.run('r = 0.5')
    s.run('shape = (circle [0 0] r 1 0)')
    // コードエディタで r を書き換える
    s.run('r = 0.25')
    expect(s.getParam('r')).toBeCloseTo(0.25)
    expect(s.getCurve('shape')!.sample(0)[0]).toBeCloseTo(0.25)
  })

  it('壊れたコードでも落ちない（ライブコーディング耐性）', () => {
    const s = new Sketch()
    expect(() => s.run('(circle [0 0]')).not.toThrow()
  })
})
