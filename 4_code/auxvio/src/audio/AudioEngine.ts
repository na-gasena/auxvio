/**
 * audio/AudioEngine — AudioWorklet で StereoWave を発音する（XYscope原理・Phase 4-a）。
 *
 * scope-processor（[scopeProcessor.ts](./scopeProcessor.ts)）が波形テーブルを保持し連続位相で
 * 読み出す。波形/周波数は port メッセージで**再生を止めずに差し替え**るので、編集中（鉛筆の
 * ライブ発音等）もクリックが出ない。旧来の AudioBufferSourceNode 作り直し方式の根治。
 *
 * 公開インターフェース（ensureStarted/play/update/stop/setFreq/isPlaying）は旧版を温存し、
 * main.ts 側は変更不要。AudioContext は DOM 専用なので本体は手動確認（純粋計算は wavetable.test）。
 */
import { SCOPE_PROCESSOR_NAME, SCOPE_PROCESSOR_SOURCE } from './scopeProcessor'
import type { StereoWave } from './waveform'

export class AudioEngine {
  private ctx: AudioContext | null = null
  private node: AudioWorkletNode | null = null
  private gain: GainNode | null = null
  private freq = 220
  private volume = 0.25
  private playing = false
  private current: StereoWave | null = null
  private booting: Promise<void> | null = null

  /** ユーザー操作後に呼ぶ（AudioContext / Worklet をユーザージェスチャ内で起動）。 */
  async ensureStarted(): Promise<void> {
    if (this.node) {
      if (this.ctx?.state === 'suspended') await this.ctx.resume()
      return
    }
    if (!this.booting) this.booting = this.boot()
    await this.booting
  }

  private async boot(): Promise<void> {
    const ctx = new AudioContext()
    const url = URL.createObjectURL(
      new Blob([SCOPE_PROCESSOR_SOURCE], { type: 'application/javascript' }),
    )
    try {
      await ctx.audioWorklet.addModule(url)
    } finally {
      URL.revokeObjectURL(url)
    }
    const node = new AudioWorkletNode(ctx, SCOPE_PROCESSOR_NAME, {
      outputChannelCount: [2],
    })
    const gain = ctx.createGain()
    gain.gain.value = this.playing ? 1 : 0
    node.connect(gain)
    gain.connect(ctx.destination)

    this.ctx = ctx
    this.node = node
    this.gain = gain
    if (ctx.state === 'suspended') await ctx.resume()

    // 起動前に積まれた状態を反映
    this.post({ type: 'volume', volume: this.volume })
    this.post({ type: 'freq', freq: this.freq })
    if (this.current) {
      this.post({ type: 'wave', x: this.current.x, y: this.current.y })
    }
  }

  private post(msg: unknown): void {
    this.node?.port.postMessage(msg)
  }

  /** ゲインを滑らかに切り替え（プツッと鳴らないようランプ）。 */
  private setGain(target: number): void {
    if (!this.ctx || !this.gain) return
    const now = this.ctx.currentTime
    this.gain.gain.setTargetAtTime(target, now, 0.01)
  }

  get isPlaying(): boolean {
    return this.playing
  }

  setFreq(freq: number): void {
    this.freq = freq
    this.post({ type: 'freq', freq })
  }

  /** 波形をセットして発音。再生中なら即差し替え（クリックなし）。 */
  play(wave: StereoWave): void {
    this.current = wave
    this.playing = true
    this.post({ type: 'wave', x: wave.x, y: wave.y })
    this.setGain(1)
  }

  /** 再生中のみ波形を更新（つまみ/コード/描画のリアルタイム反映）。 */
  update(wave: StereoWave): void {
    this.current = wave
    if (this.playing) this.post({ type: 'wave', x: wave.x, y: wave.y })
  }

  stop(): void {
    this.playing = false
    this.setGain(0)
  }
}
