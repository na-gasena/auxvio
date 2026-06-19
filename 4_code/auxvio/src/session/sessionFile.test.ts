import { describe, it, expect } from 'vitest'

import { corner, smooth } from '../tools/penTool'
import { deserializeSession, serializeSession } from './sessionFile'

const sample = {
  code: 'r = 0.5\nshape = (circle [0 0] r 1 0)\nsketch = (superpose shape)\nout = sketch',
  paths: [
    [corner([-1, 0]), smooth([0, 0.5], [0.3, 0]), corner([1, 0])],
    [corner([0.2, 0.2])],
  ],
}

describe('serialize/deserialize — セッション保存形式（往復）', () => {
  it('往復で一致する', () => {
    const restored = deserializeSession(serializeSession(sample))
    expect(restored.code).toBe(sample.code)
    expect(restored.paths).toEqual(sample.paths)
  })

  it('空パスでも往復する', () => {
    const s = { code: 'out = sketch', paths: [] }
    expect(deserializeSession(serializeSession(s)).paths).toEqual([])
  })

  it('version とコードを含む人間可読 JSON', () => {
    const json = serializeSession(sample)
    expect(json).toContain('"version"')
    expect(json).toContain('"code"')
    expect(json).toContain('\n') // 整形済み
  })
})

describe('deserializeSession — 検証（壊れた入力を弾く）', () => {
  it('不正な JSON は throw', () => {
    expect(() => deserializeSession('{not json')).toThrow()
  })

  it('code 欠落は throw', () => {
    expect(() => deserializeSession(JSON.stringify({ version: 1, paths: [] }))).toThrow()
  })

  it('paths の型不正は throw', () => {
    const bad = JSON.stringify({ version: 1, code: 'x', paths: [[{ p: [0] }]] })
    expect(() => deserializeSession(bad)).toThrow()
  })

  it('paths 欠落は空配列として受ける（前方互換）', () => {
    const got = deserializeSession(JSON.stringify({ version: 1, code: 'out = sketch' }))
    expect(got.paths).toEqual([])
  })
})
