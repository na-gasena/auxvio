/**
 * curve/transform — 曲線→曲線の非破壊変形（変形ツリー）。
 *
 * tool-palette の方針: 変形はプリミティブを壊さず**ノードで包む**（`(rotate (circle …) …)`）。
 * 各変形は元曲線をサンプルして点を写すだけ＝純粋・合成可能。closed/breaks は引き継ぐ。
 * GUI の変形ツールはこれらで `out` 束縛を包む（元の式と r つまみは生きたまま）。
 */
import { CurveValue, makeSuperposeCurve } from './CurveValue'

/** 点ごとの写像で新しい曲線を作る（closed/breaks 引き継ぎ）。 */
function mapCurve(
  curve: CurveValue,
  f: (x: number, y: number) => readonly [number, number],
): CurveValue {
  return new CurveValue(
    (t) => {
      const [x, y] = curve.sample(t)
      return f(x, y)
    },
    curve.closed,
    curve.breaks,
  )
}

/** 原点まわりに turns（0..1 で1周）回転。 */
export function rotateCurve(curve: CurveValue, turns: number): CurveValue {
  const a = 2 * Math.PI * turns
  const ca = Math.cos(a)
  const sa = Math.sin(a)
  return mapCurve(curve, (x, y) => [x * ca - y * sa, x * sa + y * ca])
}

/** 各軸スケール。 */
export function scaleCurve(curve: CurveValue, sx: number, sy: number): CurveValue {
  return mapCurve(curve, (x, y) => [x * sx, y * sy])
}

/** 軸反転。axis=0 で x を、それ以外で y を反転。 */
export function mirrorCurve(curve: CurveValue, axis: number): CurveValue {
  return Math.round(axis) === 0
    ? mapCurve(curve, (x, y) => [-x, y])
    : mapCurve(curve, (x, y) => [x, -y])
}

/**
 * 放射状に n 複製（回転対称）。各コピーを k/n 回転して時間連結（合成）。
 * makeSuperposeCurve に委ねるので図形間ブランキングもそのまま効く。
 */
export function repeatCurve(curve: CurveValue, n: number): CurveValue {
  const k = Math.max(1, Math.round(n))
  const copies: CurveValue[] = []
  for (let i = 0; i < k; i++) copies.push(rotateCurve(curve, i / k))
  return makeSuperposeCurve(copies)
}

/**
 * ねじり（ゆがみ）。各点をその半径に比例した角度 amount·r だけ回す。
 * 局所ドラッグ式 warp の前段＝決定的なパラメトリック変形。
 */
export function twistCurve(curve: CurveValue, amount: number): CurveValue {
  return mapCurve(curve, (x, y) => {
    const r = Math.hypot(x, y)
    const a = amount * r
    const ca = Math.cos(a)
    const sa = Math.sin(a)
    return [x * ca - y * sa, x * sa + y * ca]
  })
}
