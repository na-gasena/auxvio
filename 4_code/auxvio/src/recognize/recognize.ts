/**
 * recognize/recognize — 手描き点列→プリミティブ認識の決定化レイヤー（純粋）。
 *
 * トラックB（[inverse-transform-strategy](../../../1_doc/design/inverse-transform-strategy.md)）。
 * 逆変換は本質的に多対一で曖昧。これを「決定的」にするのがこのモジュールの全責務:
 *   ① 固定アルゴリズム（Kåsa、閉形式・乱数なし）
 *   ② 固定の残差閾値 τ（未満で初めて「認識成功」、でなければ pen-stroke）
 *   ③ パラメータ量子化スナップ（連続値を離散グリッドへ→手ブレを吸収しコードも綺麗に）
 * 同じ手描きが必ず同じコードを生む＝可逆な創作の土台。
 *
 * 現状は円のみ認識（多角形は 3-b の続き）。失敗時は生の点列 pen-stroke にフォールバックし、
 * 「生曲線も核の市民権を持つ」（点列も等しく曲線AST）を保つ。
 */
import { formatNumber } from '../session/codeEdit'
import { fitBezier } from './bezierFit'
import { circleResidual, fitCircleKasa } from './circleFit'

type Pt = readonly [number, number]

/** 鉛筆ツールのベジェフィット既定許容誤差（正規化座標 -1..1 基準）。 */
export const BEZIER_FIT_TOLERANCE = 0.03

/**
 * 円と認める正規化残差の上限（半径の ~8%）。これ未満で認識成功。
 * 手描き円の揺らぎ（RMS ~3-6%）は通し、一様サンプルした正方形周（~11.6%）は弾く。
 * 三角/四角そのものの判定は将来の角検出（多角形トラック）の役目で、ここは円vs非円の閾値。
 */
export const CIRCLE_TAU = 0.08

/** 量子化スナップの刻み。 */
export const SNAP = { center: 0.05, r: 0.05 } as const

export type Recognized =
  | {
      readonly kind: 'circle'
      readonly center: readonly [number, number]
      readonly r: number
      readonly residual: number
    }
  | { readonly kind: 'pen-stroke'; readonly points: readonly Pt[] }

/** 値を step 刻みの最近グリッドへ丸める（決定化の鍵）。 */
export function snap(value: number, step: number): number {
  return Math.round(value / step) * step
}

/**
 * 点列を認識して決定的なプリミティブ記述に変換する。
 * 円フィットの残差が τ 未満なら円（パラメータは量子化）、でなければ pen-stroke。
 */
export function recognize(points: readonly Pt[], tau = CIRCLE_TAU): Recognized {
  const fit = fitCircleKasa(points)
  if (fit) {
    const residual = circleResidual(points, fit)
    if (residual < tau) {
      return {
        kind: 'circle',
        center: [
          snap(fit.center[0], SNAP.center),
          snap(fit.center[1], SNAP.center),
        ],
        // 0 半径を避けるため最小1刻みで下支え
        r: Math.max(SNAP.r, snap(fit.r, SNAP.r)),
        residual,
      }
    }
  }
  return { kind: 'pen-stroke', points }
}

/** 認識結果を Glisp コード文字列にする（順方向で再評価でき、三すくみに合流）。 */
export function recognizedToCode(rec: Recognized): string {
  if (rec.kind === 'circle') {
    const [cx, cy] = rec.center
    return `(circle [${formatNumber(cx)} ${formatNumber(cy)}] ${formatNumber(rec.r)} 1 0)`
  }
  return pointsToCode('pen-stroke', rec.points)
}

/**
 * 鉛筆ツールの既定: 手描きストロークをベジェフィットして `(bezier-path ...)` コードにする。
 * フリーハンド逆変換の梯子の中段（[tool-palette](../../../1_doc/design/tool-palette.md)）。
 * 退化入力（フィット不能）は pen-stroke にフォールバック。primitive 昇格は別操作（オンデマンド）。
 */
export function strokeToBezierCode(
  points: readonly Pt[],
  maxError = BEZIER_FIT_TOLERANCE,
): string {
  const ctrl = fitBezier(points, maxError)
  if (ctrl.length < 4 || (ctrl.length - 1) % 3 !== 0) {
    return pointsToCode('pen-stroke', points)
  }
  return pointsToCode('bezier-path', ctrl)
}

/** 点列を `(name [[x y] ...])` のコード文字列にする。 */
function pointsToCode(name: string, points: readonly Pt[]): string {
  const pts = points
    .map(([x, y]) => `[${formatNumber(x)} ${formatNumber(y)}]`)
    .join(' ')
  return `(${name} [${pts}])`
}
