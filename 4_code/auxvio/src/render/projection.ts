/**
 * render/projection — 座標変換の純粋計算（DOM非依存・テスト可能）。
 */

/**
 * 正規化座標 (-1..1, 数学のy上向き) → キャンバス画素 [px, py]。
 * Canvas の y は下向きなので反転する。
 */
export function normToCanvas(
  x: number,
  y: number,
  width: number,
  height: number,
): [number, number] {
  const px = ((x + 1) / 2) * width
  const py = ((1 - y) / 2) * height
  return [px, py]
}
