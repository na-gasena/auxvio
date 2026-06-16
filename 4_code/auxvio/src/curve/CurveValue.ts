/**
 * CurveValue — auxvio の共有表現の中心（ADR-0001）。
 *
 * パラメトリック曲線を `sample(t): [x, y]`（t ∈ [0,1)、座標は正規化 -1..1）として保持する。
 * 円などのプリミティブは式から直接サンプルでき、ペンストローク等は点列を補間する
 * sample 関数として表現する（Phase 3）。この CurveValue が Glisp の外部型 `Curve` の実体になり、
 * 映像（XY描画）・音（L/Rステレオ波形）の両方へコンパイルされる。
 */
export class CurveValue {
  constructor(
    /** t ∈ [0,1) → 正規化座標 [x, y]（-1..1 を意図）。 */
    public readonly sample: (t: number) => readonly [number, number],
    /** 閉曲線か（始点と終点が繋がるか）。音の周期性に関わる。 */
    public readonly closed: boolean = true,
  ) {}
}

/** 空曲線（型のデフォルト値・フォールバック用）。原点に留まる。 */
export const EMPTY_CURVE = new CurveValue(() => [0, 0], true)

/**
 * パラメトリック円。
 *   x = cx + r·cos(2π(t·speed + phase))
 *   y = cy + r·sin(2π(t·speed + phase))
 *
 * @param center [cx, cy] 中心（正規化座標）
 * @param r      半径
 * @param speed  1周あたりの周回数（音では基本周波数の整数倍に対応）
 * @param phase  開始位相（0..1 で1周）
 */
export function makeCircleCurve(
  center: readonly [number, number],
  r: number,
  speed: number,
  phase: number,
): CurveValue {
  const [cx, cy] = center
  return new CurveValue((t) => {
    const a = 2 * Math.PI * (t * speed + phase)
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as const
  }, true)
}
