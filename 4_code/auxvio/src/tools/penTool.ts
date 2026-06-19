/**
 * tools/penTool — ペンツール（手動ベジェ）のドメインロジック（純粋・テスト可能）。
 *
 * ペンツールはアンカー（位置＋左右ハンドル）を置いて bezier-path を手で構築する。
 * 鉛筆（フリーハンド→フィット）と同じ `bezier-path` 構造に収束する（[tool-palette](../../../1_doc/design/tool-palette.md)）。
 * アンカー列 → フラットなポリベジェ制御点 → コードへ。DOM側（クリック/ドラッグ）は main.ts。
 */
import { formatNumber } from '../session/codeEdit'

type Pt = readonly [number, number]

/** アンカー = 位置 p ＋ 左右ハンドル（p からの相対ベクトル）。 */
export interface Anchor {
  readonly p: Pt
  readonly handleIn: Pt
  readonly handleOut: Pt
}

/** ハンドルなしのアンカー（角＝直線でつながる）。 */
export function corner(p: Pt): Anchor {
  return { p, handleIn: [0, 0], handleOut: [0, 0] }
}

/** 対称ハンドルのアンカー（なめらか）。out がドラッグ方向、in はその逆向き。 */
export function smooth(p: Pt, handleOut: Pt): Anchor {
  // `0 - x` で反転（`-x` だと x=0 のとき -0 になり、引き算で得た 0 と一致しない）
  return { p, handleIn: [0 - handleOut[0], 0 - handleOut[1]], handleOut }
}

/**
 * アンカー列 → フラットなポリベジェ制御点列（3k+1個）。
 * 区間 i は [p_i, p_i+out_i, p_{i+1}+in_{i+1}, p_{i+1}]。`makeBezierPathCurve` に渡せる。
 */
export function anchorsToPolybezier(anchors: readonly Anchor[]): [number, number][] {
  const n = anchors.length
  if (n === 0) return []
  const out: [number, number][] = [[anchors[0].p[0], anchors[0].p[1]]]
  for (let i = 0; i < n - 1; i++) {
    const a = anchors[i]
    const b = anchors[i + 1]
    out.push([a.p[0] + a.handleOut[0], a.p[1] + a.handleOut[1]])
    out.push([b.p[0] + b.handleIn[0], b.p[1] + b.handleIn[1]])
    out.push([b.p[0], b.p[1]])
  }
  return out
}

/**
 * フラットなポリベジェ制御点列 → アンカー列（`anchorsToPolybezier` の逆）。
 * 鉛筆のフィット結果（制御点）を、選択ツールで編集できるアンカーに戻すのに使う。
 * 端点のハンドルは 0（開いたパス）。(n-1)%3≠0 等の不正は各点を角アンカーとして扱う。
 */
export function polybezierToAnchors(cps: readonly Pt[]): Anchor[] {
  const n = cps.length
  if (n === 0) return []
  if (n === 1) return [corner(cps[0])]
  if ((n - 1) % 3 !== 0) return cps.map((p) => corner(p)) // 不正→折れ線アンカー
  const segCount = (n - 1) / 3
  const anchors: Anchor[] = []
  for (let i = 0; i <= segCount; i++) {
    const idx = 3 * i
    const p = cps[idx]
    const handleOut: Pt =
      i < segCount ? [cps[idx + 1][0] - p[0], cps[idx + 1][1] - p[1]] : [0, 0]
    const handleIn: Pt =
      i > 0 ? [cps[idx - 1][0] - p[0], cps[idx - 1][1] - p[1]] : [0, 0]
    anchors.push({ p, handleIn, handleOut })
  }
  return anchors
}

/** アンカー列を `(bezier-path [[x y] ...])` コードにする。 */
export function penPathCode(anchors: readonly Anchor[]): string {
  const pts = anchorsToPolybezier(anchors)
    .map(([x, y]) => `[${formatNumber(x)} ${formatNumber(y)}]`)
    .join(' ')
  return `(bezier-path [${pts}])`
}
