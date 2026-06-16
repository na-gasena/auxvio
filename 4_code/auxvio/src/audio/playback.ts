/**
 * audio/playback — 発音まわりの純粋計算（DOM/AudioContext非依存・テスト可能部分）。
 */

/**
 * ループ再生する1周期バッファのピッチ係数を求める。
 * バッファの基本周波数 = sampleRate / bufferLength。
 * これを playbackRate で割り戻して目標周波数にする（DLOSy-II と同手法）。
 */
export function playbackRateFor(
  freq: number,
  bufferLength: number,
  sampleRate: number,
): number {
  const baseFreq = sampleRate / bufferLength
  return freq / baseFreq
}
