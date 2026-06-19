import { describe, it, expect } from 'vitest'

import { phaseIncrement, sampleAt } from './wavetable'

describe('sampleAt — 位相での線形補間読み取り（ループ）', () => {
  const t = [0, 1, 2, 3]

  it('整数位相はその値', () => {
    expect(sampleAt(t, 0)).toBe(0)
    expect(sampleAt(t, 2)).toBe(2)
  })

  it('小数位相は線形補間', () => {
    expect(sampleAt(t, 1.5)).toBeCloseTo(1.5)
    expect(sampleAt(t, 2.25)).toBeCloseTo(2.25)
  })

  it('末尾→先頭にラップして補間する', () => {
    // index3(=3) と index0(=0) の中間
    expect(sampleAt(t, 3.5)).toBeCloseTo(1.5)
  })

  it('長さを超える位相はラップ', () => {
    expect(sampleAt(t, 4)).toBeCloseTo(0)
    expect(sampleAt(t, 5.5)).toBeCloseTo(sampleAt(t, 1.5))
  })

  it('負の位相もラップ', () => {
    expect(sampleAt(t, -0.5)).toBeCloseTo(1.5) // → 3.5
  })

  it('単一要素は常にその値、空は0', () => {
    expect(sampleAt([5], 0.7)).toBe(5)
    expect(sampleAt([], 3)).toBe(0)
  })
})

describe('phaseIncrement — 出力1サンプルあたりの位相増分', () => {
  it('基本周波数(sampleRate/length)で増分1', () => {
    expect(phaseIncrement(44100 / 256, 256, 44100)).toBeCloseTo(1)
  })

  it('周波数に比例（2倍で増分2倍）', () => {
    const base = phaseIncrement(220, 256, 44100)
    expect(phaseIncrement(440, 256, 44100)).toBeCloseTo(base * 2)
  })

  it('= freq*length/sampleRate', () => {
    expect(phaseIncrement(440, 256, 44100)).toBeCloseTo((440 * 256) / 44100)
  })
})
