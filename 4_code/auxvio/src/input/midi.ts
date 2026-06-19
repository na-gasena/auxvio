/**
 * input/midi — 演奏入力のマッピング（純粋・テスト可能）。Phase 4-b。
 *
 * Web MIDI / PCキーボードの生入力を auxvio のパラメータへ写す純粋関数群。
 * DOM（requestMIDIAccess / keydown）は main.ts、ここは算法のみ。
 */

/** MIDIノート番号 → 周波数(Hz)。A4=69=440Hz の平均律。 */
export function midiNoteToFreq(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12)
}

/** MIDI CC 値(0..127) を [min,max] へ線形写像（範囲外はクランプ）。 */
export function ccToValue(cc: number, min: number, max: number): number {
  const t = Math.min(127, Math.max(0, cc)) / 127
  return min + (max - min) * t
}

/** PCキーボードの鍵盤配列（a を基準に半音ずつ）。 */
const KEY_SEMITONES: Record<string, number> = {
  a: 0,
  w: 1,
  s: 2,
  e: 3,
  d: 4,
  f: 5,
  t: 6,
  g: 7,
  y: 8,
  h: 9,
  u: 10,
  j: 11,
  k: 12,
  o: 13,
  l: 14,
  p: 15,
}

/** PCキー → MIDIノート番号（未割当キーは null）。 */
export function keyToNote(key: string, baseNote = 60): number | null {
  const semi = KEY_SEMITONES[key.toLowerCase()]
  return semi === undefined ? null : baseNote + semi
}

export type MidiEvent =
  | { readonly type: 'noteOn'; readonly note: number; readonly velocity: number }
  | { readonly type: 'noteOff'; readonly note: number }
  | { readonly type: 'cc'; readonly controller: number; readonly value: number }

/** MIDI 生バイト列 → イベント（未対応・短すぎは null）。チャンネル(下位ニブル)は無視。 */
export function parseMidiMessage(data: ArrayLike<number>): MidiEvent | null {
  if (data.length < 3) return null
  const status = data[0] & 0xf0
  if (status === 0x90) {
    return data[2] > 0
      ? { type: 'noteOn', note: data[1], velocity: data[2] }
      : { type: 'noteOff', note: data[1] }
  }
  if (status === 0x80) return { type: 'noteOff', note: data[1] }
  if (status === 0xb0) return { type: 'cc', controller: data[1], value: data[2] }
  return null
}
