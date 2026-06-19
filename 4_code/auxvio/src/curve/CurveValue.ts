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
    /**
     * ペンアップ（ブランキング）位置の t 値の昇順リスト。
     * 合成曲線で図形と図形の境目を表し、描画はここで線を繋がない（消灯ジャンプ）。
     * 単一曲線は空。音側（波形化）は現状これを無視する。
     */
    public readonly breaks: readonly number[] = [],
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

type Pt = readonly [number, number]

/**
 * 折れ線/多角形を「弧長比例」でトラバースする曲線。すべての直線系プリミティブの基盤。
 *
 * 各辺に辿る時間を辺の長さに比例して割り当てるため、t に対して常に等速で動く。
 * これはオシロスコープ上の輝度ムラ（遅い箇所が明るくなる）と音の倍音構成の両方に効く。
 *
 * @param points 頂点列（正規化座標）
 * @param closed true で最後→最初を閉じ、t を周期的に折り返す。false は終点で止まる線。
 */
export function makePolygonCurve(points: readonly Pt[], closed = true): CurveValue {
  const n = points.length
  const segCount = closed ? n : n - 1
  const segs: { a: Pt; b: Pt; len: number }[] = []
  for (let i = 0; i < segCount; i++) {
    const a = points[i]
    const b = points[(i + 1) % n]
    segs.push({ a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]) })
  }
  const total = segs.reduce((s, seg) => s + seg.len, 0)
  const first = points[0] ?? ([0, 0] as const)

  return new CurveValue((t) => {
    if (total === 0 || segs.length === 0) return [first[0], first[1]] as const
    // 閉曲線は周期的に折り返す。開曲線は [0,1] にクランプ（終点で止まる）。
    const u = closed ? t - Math.floor(t) : Math.min(Math.max(t, 0), 1)
    let d = u * total
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i]
      if (d <= seg.len || i === segs.length - 1) {
        const f = seg.len === 0 ? 0 : d / seg.len
        return [
          seg.a[0] + (seg.b[0] - seg.a[0]) * f,
          seg.a[1] + (seg.b[1] - seg.a[1]) * f,
        ] as const
      }
      d -= seg.len
    }
    return [first[0], first[1]] as const
  }, closed)
}

/** 線分 a→b（開曲線）。 */
export function makeLineCurve(a: Pt, b: Pt): CurveValue {
  return makePolygonCurve([a, b], false)
}

/**
 * 中心 + 幅 + 高さの軸並行長方形。始点は右下、反時計回り。
 *   右下 → 右上 → 左上 → 左下
 */
export function makeRectCurve(center: Pt, w: number, h: number): CurveValue {
  const [cx, cy] = center
  const hw = w / 2
  const hh = h / 2
  return makePolygonCurve(
    [
      [cx + hw, cy - hh],
      [cx + hw, cy + hh],
      [cx - hw, cy + hh],
      [cx - hw, cy - hh],
    ],
    true,
  )
}

/**
 * 正多角形。円と同じ「中心＋半径＋位相」パターンに辺数を加えたもの。
 * 頂点は半径 r の円周上に等間隔配置（円の離散化）。sides=3 で三角、4 で正方形…。
 *
 * @param sides 辺数（2未満は2にクランプ。小数は四捨五入）
 * @param phase 開始角（0..1 で1周）
 */
export function makeNgonCurve(
  center: Pt,
  r: number,
  sides: number,
  phase: number,
): CurveValue {
  const [cx, cy] = center
  const k = Math.max(2, Math.round(sides))
  const verts: Pt[] = []
  for (let i = 0; i < k; i++) {
    const a = 2 * Math.PI * (i / k + phase)
    verts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)])
  }
  return makePolygonCurve(verts, true)
}

/** 正三角形（`makeNgonCurve` の sides=3 別名）。 */
export function makeTriangleCurve(center: Pt, r: number, phase: number): CurveValue {
  return makeNgonCurve(center, r, 3, phase)
}

/**
 * 複数曲線を1本のトレース信号に時間的連結する（合成ドキュメント＝superpose の実体）。
 *
 * [0,1) を曲線数 N で等分し、スロット i で曲線 i を1周辿る。スロット境界は
 * ブランキング（pen-up）として `breaks` に記録し、描画はそこで線を繋がない＝
 * 図形が綺麗に分かれて見える（[tool-palette](../../../1_doc/design/tool-palette.md) の既定）。
 *
 * 注: 既定は「均等時間配分」。弧長比例配分（大小の図形で輝度を揃える）は将来の改良。
 */
export function makeSuperposeCurve(curves: readonly CurveValue[]): CurveValue {
  const list = curves.filter((c): c is CurveValue => c instanceof CurveValue)
  if (list.length === 0) return EMPTY_CURVE
  if (list.length === 1) return list[0]
  const n = list.length
  // スロット境界（図形間ブランキング）＋子の内部breaksをスロットに再マップ。
  // これで入れ子の合成（合成＋描画中ストローク等）でも全図形の境目が保たれる。
  const breaks: number[] = []
  for (let i = 0; i < n; i++) {
    const base = i / n
    if (i > 0) breaks.push(base)
    for (const cb of list[i].breaks) breaks.push(base + cb / n)
  }
  return new CurveValue(
    (t) => {
      const tt = t - Math.floor(t) // 周期的に折り返す
      let slot = Math.floor(tt * n)
      if (slot >= n) slot = n - 1
      const localT = tt * n - slot
      return list[slot].sample(localT)
    },
    true,
    breaks,
  )
}

/**
 * 自由曲線（手描き点列）。認識に失敗した点列をそのまま曲線にするフォールバック。
 * 開いた折れ線として弧長比例で辿る（生曲線も等しく曲線ASTの市民権を持つ＝ADR-0001）。
 */
export function makePenStrokeCurve(points: readonly Pt[]): CurveValue {
  if (points.length === 0) return EMPTY_CURVE
  if (points.length === 1) {
    const [p] = points
    return new CurveValue(() => [p[0], p[1]] as const, false)
  }
  return makePolygonCurve(points, false)
}
