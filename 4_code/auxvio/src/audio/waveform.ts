/**
 * audio/waveform — 曲線 → L/Rステレオ波形コンパイラ（XYscope原理）。
 *
 * オシロスコープ・ミュージックの原理: L(左)=X座標, R(右)=Y座標。
 * CurveValue を t ∈ [0,1) で等間隔サンプルし、1周期ぶんのステレオ波形にする。
 * これを Web Audio の AudioBuffer（loop=true）に流し playbackRate でピッチを付ける。
 *
 * 注: 現状は「t について等間隔」サンプル。円のような等速パラメトリック曲線では
 * 弧長等間隔と一致する。非等速な曲線（ペンストローク等、Phase 3）では弧長再サンプルを
 * 別途導入する（DLOSy-II の convertToWaveform 手法）。
 */
import type { CurveValue } from '../curve/CurveValue'

export interface StereoWave {
  /** L チャンネル = X 座標、-1..1。 */
  readonly x: Float32Array
  /** R チャンネル = Y 座標、-1..1。 */
  readonly y: Float32Array
}

function clamp(v: number): number {
  if (Number.isNaN(v)) return 0
  return v < -1 ? -1 : v > 1 ? 1 : v
}

/**
 * 曲線を resolution サンプルのステレオ波形にコンパイルする。
 * @param resolution 1周期のサンプル数（既定 256）
 */
export function compileToStereo(curve: CurveValue, resolution = 256): StereoWave {
  const x = new Float32Array(resolution)
  const y = new Float32Array(resolution)
  for (let i = 0; i < resolution; i++) {
    const t = i / resolution
    const [px, py] = curve.sample(t)
    x[i] = clamp(px)
    y[i] = clamp(py)
  }
  return { x, y }
}
