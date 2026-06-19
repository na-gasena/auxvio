/**
 * audio/scopeProcessor — XYスコープ発音 AudioWorkletProcessor のソース（Phase 4-a）。
 *
 * AudioWorkletGlobalScope で動く自己完結 JS を**文字列**で持ち、AudioEngine が Blob URL 化して
 * `audioWorklet.addModule` する（bundler 非依存で dev/build どちらでも確実に動く）。
 *
 * 読み取り（sampleAt）と位相増分（freq*len/sampleRate）は [audio/wavetable.ts](./wavetable.ts)
 * と同一実装＝そちらがテスト済みの「双子」。挙動を変えるときは両方を揃えること。
 *
 * 現在の波形（L/R 各1周期テーブル）を保持し連続位相で線形補間読み。波形/周波数は port で
 * 再生を止めずに差し替えるのでクリックが出ない（旧 BufferSource 作り直し方式の根治）。
 */
export const SCOPE_PROCESSOR_NAME = 'scope-processor'

export const SCOPE_PROCESSOR_SOURCE = /* js */ `
function sampleAt(table, phase) {
  const n = table.length
  if (n === 0) return 0
  if (n === 1) return table[0]
  let p = phase % n
  if (p < 0) p += n
  const i0 = Math.floor(p)
  const frac = p - i0
  const i1 = i0 + 1 === n ? 0 : i0 + 1
  return table[i0] * (1 - frac) + table[i1] * frac
}

class ScopeProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.x = new Float32Array(0)
    this.y = new Float32Array(0)
    this.phase = 0
    this.freq = 220
    this.volume = 0.25
    this.increment = 0
    this.port.onmessage = (e) => {
      const m = e.data
      if (m.type === 'wave') {
        this.x = m.x
        this.y = m.y
        if (this.phase >= this.x.length) this.phase = 0
      } else if (m.type === 'freq') {
        this.freq = m.freq
      } else if (m.type === 'volume') {
        this.volume = m.volume
      }
      this.increment = this.x.length ? (this.freq * this.x.length) / sampleRate : 0
    }
  }

  process(inputs, outputs) {
    const out = outputs[0]
    if (!out || out.length < 2) return true
    const L = out[0]
    const R = out[1]
    const n = this.x.length
    for (let i = 0; i < L.length; i++) {
      if (n === 0) {
        L[i] = 0
        R[i] = 0
        continue
      }
      L[i] = sampleAt(this.x, this.phase) * this.volume
      R[i] = sampleAt(this.y, this.phase) * this.volume
      this.phase += this.increment
      if (this.phase >= n) this.phase -= n
    }
    return true
  }
}

registerProcessor(${JSON.stringify('scope-processor')}, ScopeProcessor)
`
