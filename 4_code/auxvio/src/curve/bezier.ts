/**
 * curve/bezier — 3次ベジェ・パス（ポリベジェ）の表現と評価。
 *
 * ペンツール（手動）と鉛筆ツール（フィット）が収束する共通構造（[tool-palette](../../../1_doc/design/tool-palette.md)）。
 * 制御点はSVG互換のフラット列 [P0,P1,P2,P3,P4,P5,P6,...]（3k+1個）。
 * 区間 i は points[3i..3i+3] の4点。連結区間は接続アンカーを共有する。
 *
 * sample(t) は弧長比例で辿る（[CurveValue.makePolygonCurve] を再利用）。区間を細かく
 * ポリラインに落としてから等速トラバースするので、映像の輝度ムラ無し・音の倍音安定が
 * そのまま効く（円・多角形と同じ原理）。
 */
import { CurveValue, EMPTY_CURVE, makePenStrokeCurve, makePolygonCurve } from './CurveValue'

type Pt = readonly [number, number]

/** 3次ベジェ1区間の点 B(t)。t∈[0,1]。 */
export function evalCubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): [number, number] {
  const mt = 1 - t
  const a = mt * mt * mt
  const b = 3 * mt * mt * t
  const c = 3 * mt * t * t
  const d = t * t * t
  return [
    a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
    a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1],
  ]
}

/**
 * ポリベジェ制御点列 → CurveValue。
 * @param points フラット制御点列（3k+1個）。4未満や (len-1)%3≠0 は折れ線フォールバック。
 * @param closed 閉path（既定 false=開いたストローク）
 * @param samplesPerSeg 各区間のポリライン化解像度
 */
export function makeBezierPathCurve(
  points: readonly Pt[],
  closed = false,
  samplesPerSeg = 24,
): CurveValue {
  const n = points.length
  if (n === 0) return EMPTY_CURVE
  // 有効なポリベジェでなければ生点列の折れ線として扱う（堅牢なフォールバック）
  if (n < 4 || (n - 1) % 3 !== 0) return makePenStrokeCurve(points)

  const segCount = (n - 1) / 3
  const polyline: Pt[] = [points[0]]
  for (let i = 0; i < segCount; i++) {
    const p0 = points[3 * i]
    const p1 = points[3 * i + 1]
    const p2 = points[3 * i + 2]
    const p3 = points[3 * i + 3]
    // s=0 は前区間の終点と重複するので 1..samplesPerSeg
    for (let s = 1; s <= samplesPerSeg; s++) {
      polyline.push(evalCubic(p0, p1, p2, p3, s / samplesPerSeg))
    }
  }
  return makePolygonCurve(polyline, closed)
}
