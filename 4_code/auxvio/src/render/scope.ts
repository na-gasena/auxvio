/**
 * render/scope — Canvas2D で曲線を XY スコープ表示する。
 *
 * 正規化座標の曲線を画素にマップして折れ線で描く。閉曲線は始点に戻して閉じる。
 * 座標変換は projection.ts（テスト済み）に委譲。描画見た目は手動確認。
 */
import type { CurveValue } from '../curve/CurveValue'
import { normToCanvas } from './projection'

export interface ScopeStyle {
  readonly samples?: number
  readonly stroke?: string
  readonly glow?: string
  readonly background?: string
}

export function drawScope(
  ctx: CanvasRenderingContext2D,
  curve: CurveValue | null,
  style: ScopeStyle = {},
): void {
  const { width, height } = ctx.canvas
  const samples = style.samples ?? 512
  const stroke = style.stroke ?? '#00e5ff'
  const glow = style.glow ?? 'rgba(0,229,255,0.5)'
  const background = style.background ?? '#0b0b10'

  // 背景 + グリッド
  ctx.fillStyle = background
  ctx.fillRect(0, 0, width, height)
  ctx.strokeStyle = '#1c1c24'
  ctx.lineWidth = 1
  for (let i = 0; i <= 4; i++) {
    const gx = (i / 4) * width
    const gy = (i / 4) * height
    ctx.beginPath()
    ctx.moveTo(gx, 0)
    ctx.lineTo(gx, height)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, gy)
    ctx.lineTo(width, gy)
    ctx.stroke()
  }

  if (!curve) return

  ctx.strokeStyle = stroke
  ctx.lineWidth = 2
  ctx.shadowColor = glow
  ctx.shadowBlur = 6

  // 合成曲線は breaks（図形間ブランキング）で線を繋がない＝図形が分かれて見える。
  const breaks = curve.breaks
  const composite = breaks.length > 0
  // 合成では末尾→先頭のラップ線を引かないよう最後のサンプルを除く。
  const last = composite ? samples - 1 : samples

  ctx.beginPath()
  let prevT = 0
  for (let i = 0; i <= last; i++) {
    const t = (i % samples) / samples
    const [nx, ny] = curve.sample(t)
    const [px, py] = normToCanvas(nx, ny, width, height)
    // 直前サンプルとの間に break があればペンを上げる（moveTo）
    const penUp = i > 0 && breaks.some((b) => b > prevT && b <= t)
    if (i === 0 || penUp) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
    prevT = t
  }
  if (curve.closed && !composite) ctx.closePath()
  ctx.stroke()
  ctx.shadowBlur = 0
}
