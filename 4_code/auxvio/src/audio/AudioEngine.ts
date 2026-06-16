/**
 * audio/AudioEngine — Web Audio で StereoWave を発音する（XYscope原理）。
 *
 * L=waveX, R=waveY の2chバッファをループ再生し、playbackRate でピッチを付ける。
 * DLOSy-II の playFreqWithDrawing を TS 移植。リアルタイム編集中は update() で
 * バッファを差し替える（ソースを作り直す素朴方式。Phase 4 で AudioWorklet 化を検討）。
 *
 * 注: AudioContext は DOM 環境専用。ユニットテストは playback.ts（純粋計算）側で行い、
 * ここは手動（ブラウザ）で確認する。
 */
import type { StereoWave } from './waveform'
import { playbackRateFor } from './playback'

export class AudioEngine {
  private ctx: AudioContext | null = null
  private source: AudioBufferSourceNode | null = null
  private gain: GainNode | null = null
  private current: StereoWave | null = null
  private freq = 220
  private volume = 0.25
  private playing = false

  /** ユーザー操作後に呼ぶ（AudioContext はユーザー操作で resume が必要）。 */
  async ensureStarted(): Promise<void> {
    if (!this.ctx) this.ctx = new AudioContext()
    if (this.ctx.state === 'suspended') await this.ctx.resume()
  }

  get isPlaying(): boolean {
    return this.playing
  }

  setFreq(freq: number): void {
    this.freq = freq
    if (this.playing && this.current) this.rebuild()
  }

  /** 波形をセットして発音。再生中なら即差し替え（リアルタイム反映）。 */
  play(wave: StereoWave): void {
    this.current = wave
    this.playing = true
    this.rebuild()
  }

  /** 再生中のみ波形を更新（つまみ/コード変更のリアルタイム反映）。 */
  update(wave: StereoWave): void {
    this.current = wave
    if (this.playing) this.rebuild()
  }

  stop(): void {
    this.playing = false
    this.teardownSource()
  }

  private rebuild(): void {
    if (!this.ctx || !this.current) return
    this.teardownSource()
    const ctx = this.ctx
    const len = this.current.x.length
    if (len === 0) return

    const buffer = ctx.createBuffer(2, len, ctx.sampleRate)
    buffer.getChannelData(0).set(this.current.x)
    buffer.getChannelData(1).set(this.current.y)

    const source = ctx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.playbackRate.value = playbackRateFor(this.freq, len, ctx.sampleRate)

    const gain = ctx.createGain()
    gain.gain.value = this.volume

    source.connect(gain)
    gain.connect(ctx.destination)
    source.start()

    this.source = source
    this.gain = gain
  }

  private teardownSource(): void {
    if (this.source) {
      try {
        this.source.stop()
      } catch {
        // 既に停止済みは無視
      }
      this.source.disconnect()
      this.source = null
    }
    if (this.gain) {
      this.gain.disconnect()
      this.gain = null
    }
  }
}
