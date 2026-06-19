import { describe, it, expect } from 'vitest'

import { ccToValue, keyToNote, midiNoteToFreq, parseMidiMessage } from './midi'

describe('midiNoteToFreq — MIDIノート→Hz（A4=69=440）', () => {
  it('基準 A4', () => {
    expect(midiNoteToFreq(69)).toBeCloseTo(440)
  })
  it('オクターブで倍/半', () => {
    expect(midiNoteToFreq(81)).toBeCloseTo(880)
    expect(midiNoteToFreq(57)).toBeCloseTo(220)
  })
  it('C4 ≈ 261.63', () => {
    expect(midiNoteToFreq(60)).toBeCloseTo(261.6256, 3)
  })
})

describe('ccToValue — CC(0..127)→範囲', () => {
  it('両端と中央', () => {
    expect(ccToValue(0, 0, 1)).toBeCloseTo(0)
    expect(ccToValue(127, 0, 1)).toBeCloseTo(1)
    expect(ccToValue(64, 0, 1)).toBeCloseTo(64 / 127)
  })
  it('任意レンジ', () => {
    expect(ccToValue(127, 0.1, 0.9)).toBeCloseTo(0.9)
  })
  it('範囲外はクランプ', () => {
    expect(ccToValue(200, 0, 1)).toBeCloseTo(1)
    expect(ccToValue(-5, 0, 1)).toBeCloseTo(0)
  })
})

describe('keyToNote — PCキー→MIDIノート（a=base, 半音上がり）', () => {
  it('a が基準、k が1オクターブ上', () => {
    expect(keyToNote('a', 60)).toBe(60)
    expect(keyToNote('k', 60)).toBe(72)
    expect(keyToNote('w', 60)).toBe(61) // 黒鍵
  })
  it('大文字も可、未割当は null', () => {
    expect(keyToNote('A', 60)).toBe(60)
    expect(keyToNote('z', 60)).toBeNull()
  })
})

describe('parseMidiMessage — 生バイト→イベント', () => {
  it('noteOn（velocity>0）', () => {
    expect(parseMidiMessage([0x90, 69, 100])).toEqual({
      type: 'noteOn',
      note: 69,
      velocity: 100,
    })
  })
  it('velocity 0 の noteOn は noteOff 扱い', () => {
    expect(parseMidiMessage([0x90, 69, 0])).toEqual({ type: 'noteOff', note: 69 })
  })
  it('noteOff（0x80）', () => {
    expect(parseMidiMessage([0x80, 69, 0])).toEqual({ type: 'noteOff', note: 69 })
  })
  it('CC（0xB0）', () => {
    expect(parseMidiMessage([0xb0, 1, 64])).toEqual({
      type: 'cc',
      controller: 1,
      value: 64,
    })
  })
  it('チャンネルは無視（下位ニブル）', () => {
    expect(parseMidiMessage([0x93, 60, 80])).toEqual({
      type: 'noteOn',
      note: 60,
      velocity: 80,
    })
  })
  it('未対応/短すぎは null', () => {
    expect(parseMidiMessage([0xf0, 0, 0])).toBeNull()
    expect(parseMidiMessage([0x90, 60])).toBeNull()
  })
})
