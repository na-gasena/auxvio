/**
 * audio/wavetable — ウェーブテーブルの位相読み取り（純粋・テスト可能）。
 *
 * AudioWorklet（Phase 4-a）の心臓部。現在の波形（L/R 各1周期）を「テーブル」とみなし、
 * 連続位相を進めながら線形補間で読む。波形を差し替えても位相は連続なので、
 * 旧 AudioBufferSourceNode 作り直し方式のようなクリックが出ない。
 * worklet 本体（AudioWorkletGlobalScope）からも import して単一実装にする。
 */

/** テーブルを位相 phase（小数・整数インデックス）で線形補間して読む。範囲外はループ。 */
export function sampleAt(table: ArrayLike<number>, phase: number): number {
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

/**
 * 出力1サンプルあたりに進める位相量。
 * テーブル長 length の1周を 1/freq 秒（= sampleRate/freq サンプル）で辿る
 * → 増分 = length / (sampleRate/freq) = freq*length/sampleRate。
 */
export function phaseIncrement(
  freq: number,
  length: number,
  sampleRate: number,
): number {
  return (freq * length) / sampleRate
}
