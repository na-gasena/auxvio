import { describe, it, expect } from 'vitest'

import { playbackRateFor } from './playback'

describe('playbackRateFor — バッファ周期から目標周波数へのピッチ', () => {
  it('基本周波数(sampleRate/len)では rate=1', () => {
    // len=256, sr=44100 → baseFreq≈172.27Hz。その周波数なら等速
    const base = 44100 / 256
    expect(playbackRateFor(base, 256, 44100)).toBeCloseTo(1)
  })

  it('目標周波数が基本の2倍なら rate=2', () => {
    const base = 44100 / 256
    expect(playbackRateFor(base * 2, 256, 44100)).toBeCloseTo(2)
  })

  it('220Hz / len256 / 44100 の具体値', () => {
    const base = 44100 / 256 // ≈172.27
    expect(playbackRateFor(220, 256, 44100)).toBeCloseTo(220 / base)
  })
})
