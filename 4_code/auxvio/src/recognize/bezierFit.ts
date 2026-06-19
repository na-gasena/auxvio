/**
 * recognize/bezierFit — 手描き点列を3次ベジェ列にフィットする（Schneider法・決定的）。
 *
 * フリーハンドの逆変換の「中段」（[tool-palette](../../../1_doc/design/tool-palette.md) の梯子）。
 * 生点列を、許容誤差内の連結3次ベジェ（編集可能なベクターパス）に当てはめる。
 * 一般的ベクターツールの鉛筆（Illustrator Pencil 等）と同じ仕組み。
 *
 * 出典: Philip J. Schneider, "An Algorithm for Automatically Fitting Digitized Curves",
 * Graphics Gems (1990)。閉形式の最小二乗＋誤差超過点での再帰分割＋固定回数の
 * Newton 再パラメータ化。乱数なし＝同じ入力は必ず同じ制御点（決定性）。
 *
 * 出力はフラットなポリベジェ制御点列 [P0,P1,P2,P3,P4,...]（3k+1個）。
 * [makeBezierPathCurve] にそのまま渡せる。
 */

type Pt = readonly [number, number]
type V = [number, number]
/** 1区間の4制御点。 */
type Bez = [V, V, V, V]

const sub = (a: Pt, b: Pt): V => [a[0] - b[0], a[1] - b[1]]
const add = (a: Pt, b: Pt): V => [a[0] + b[0], a[1] + b[1]]
const scale = (a: Pt, s: number): V => [a[0] * s, a[1] * s]
const dot = (a: Pt, b: Pt): number => a[0] * b[0] + a[1] * b[1]
const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1])
function normalize(v: Pt): V {
  const len = Math.hypot(v[0], v[1])
  return len === 0 ? [0, 0] : [v[0] / len, v[1] / len]
}

const MAX_REPARAM_ITER = 4

/**
 * 点列をポリベジェ制御点列（3k+1個）にフィットする。
 * @param points 手描き点列
 * @param maxError 許容誤差（座標単位。小さいほど忠実＝区間が増える）
 */
export function fitBezier(points: readonly Pt[], maxError: number): V[] {
  const pts = dedupe(points)
  if (pts.length < 2) {
    // 退化: 1点以下はそのまま返す（呼び出し側がフォールバック）
    return pts.map((p) => [p[0], p[1]] as V)
  }
  const tHat1 = computeLeftTangent(pts, 0)
  const tHat2 = computeRightTangent(pts, pts.length - 1)
  const segs = fitCubic(pts, 0, pts.length - 1, tHat1, tHat2, maxError)
  return flatten(segs)
}

/** 連続重複点を除く（接線計算がゼロ割れしないように）。 */
function dedupe(points: readonly Pt[]): Pt[] {
  const out: Pt[] = []
  for (const p of points) {
    const last = out[out.length - 1]
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p)
  }
  return out
}

/** 区間列のフラット化（接続アンカーを共有して 3k+1 個に）。 */
function flatten(segs: Bez[]): V[] {
  if (segs.length === 0) return []
  const out: V[] = [segs[0][0], segs[0][1], segs[0][2], segs[0][3]]
  for (let i = 1; i < segs.length; i++) {
    out.push(segs[i][1], segs[i][2], segs[i][3])
  }
  return out
}

/** 区間 [first,last] を再帰的にフィット（必要なら分割）。 */
function fitCubic(
  pts: readonly Pt[],
  first: number,
  last: number,
  tHat1: V,
  tHat2: V,
  error: number,
): Bez[] {
  const nPts = last - first + 1

  // 2点: ハンドルを 1/3 距離に置いた直線ベジェ（ヒューリスティック）
  if (nPts === 2) {
    const d = dist(pts[last], pts[first]) / 3
    return [
      [
        v(pts[first]),
        add(pts[first], scale(tHat1, d)),
        add(pts[last], scale(tHat2, d)),
        v(pts[last]),
      ],
    ]
  }

  // computeMaxError は距離の2乗を返すので、許容誤差も2乗で比較する（Schneider原典準拠）。
  const errorSq = error * error
  let u = chordLengthParameterize(pts, first, last)
  let bez = generateBezier(pts, first, last, u, tHat1, tHat2)
  let [maxErr, splitPoint] = computeMaxError(pts, first, last, bez, u)

  if (maxErr < errorSq) return [bez]

  // 分割の前に再パラメータ化で寄せる（分割を減らし、なめらかさを保つ）
  for (let i = 0; i < MAX_REPARAM_ITER; i++) {
    const uPrime = reparameterize(pts, first, last, u, bez)
    bez = generateBezier(pts, first, last, uPrime, tHat1, tHat2)
    ;[maxErr, splitPoint] = computeMaxError(pts, first, last, bez, uPrime)
    if (maxErr < errorSq) return [bez]
    u = uPrime
  }

  // 分割して再帰。分割点が端に張り付くと無限再帰になるのでクランプ。
  if (splitPoint <= first) splitPoint = first + 1
  if (splitPoint >= last) splitPoint = last - 1
  const tHatCenter = computeCenterTangent(pts, splitPoint)
  const left = fitCubic(pts, first, splitPoint, tHat1, tHatCenter, error)
  const right = fitCubic(
    pts,
    splitPoint,
    last,
    [-tHatCenter[0], -tHatCenter[1]],
    tHat2,
    error,
  )
  return [...left, ...right]
}

/**
 * 端点とその接線方向を固定し、最小二乗で中間制御点 P1,P2 を求める。
 * Bernstein 基底に対する正規方程式（2x2）を解く（Schneider の generateBezier）。
 */
function generateBezier(
  pts: readonly Pt[],
  first: number,
  last: number,
  u: number[],
  tHat1: V,
  tHat2: V,
): Bez {
  const nPts = last - first + 1
  const p0 = pts[first]
  const p3 = pts[last]

  // A[i] = [tHat1*B1(u), tHat2*B2(u)]
  const A: [V, V][] = []
  for (let i = 0; i < nPts; i++) {
    A.push([scale(tHat1, B1(u[i])), scale(tHat2, B2(u[i]))])
  }

  let c00 = 0,
    c01 = 0,
    c11 = 0,
    x0 = 0,
    x1 = 0
  for (let i = 0; i < nPts; i++) {
    const a0 = A[i][0]
    const a1 = A[i][1]
    c00 += dot(a0, a0)
    c01 += dot(a0, a1)
    c11 += dot(a1, a1)
    // tmp = 点 - （端点が担う Bernstein 寄与）
    const ui = u[i]
    const part = add(
      add(scale(p0, B0(ui)), scale(p0, B1(ui))),
      add(scale(p3, B2(ui)), scale(p3, B3(ui))),
    )
    const tmp = sub(pts[first + i], part)
    x0 += dot(a0, tmp)
    x1 += dot(a1, tmp)
  }

  const detC = c00 * c11 - c01 * c01
  const detX1 = x0 * c11 - c01 * x1
  const detX2 = c00 * x1 - x0 * c01

  let alphaL = detC === 0 ? 0 : detX1 / detC
  let alphaR = detC === 0 ? 0 : detX2 / detC

  // アルファが極小/負なら Wu-Barsky ヒューリスティック（1/3距離）に退避
  const segLen = dist(p0, p3)
  const epsilon = 1e-6 * segLen
  if (alphaL < epsilon || alphaR < epsilon) {
    const d = segLen / 3
    alphaL = d
    alphaR = d
  }
  return [
    v(p0),
    add(p0, scale(tHat1, alphaL)),
    add(p3, scale(tHat2, alphaR)),
    v(p3),
  ]
}

/** Newton-Raphson で各点のパラメータ u を曲線最近点へ寄せる。 */
function reparameterize(
  pts: readonly Pt[],
  first: number,
  last: number,
  u: number[],
  bez: Bez,
): number[] {
  const out: number[] = []
  for (let i = first; i <= last; i++) {
    out.push(newtonStep(bez, pts[i], u[i - first]))
  }
  return out
}

function newtonStep(bez: Bez, p: Pt, u: number): number {
  const qu = bezAt(bez, u)
  // 1次・2次導関数の制御点
  const q1: V[] = [
    scale(sub(bez[1], bez[0]), 3),
    scale(sub(bez[2], bez[1]), 3),
    scale(sub(bez[3], bez[2]), 3),
  ]
  const q2: V[] = [scale(sub(q1[1], q1[0]), 2), scale(sub(q1[2], q1[1]), 2)]
  const q1u = quadAt(q1, u)
  const q2u = linAt(q2, u)
  const numerator = dot(sub(qu, p), q1u)
  const denominator = dot(q1u, q1u) + dot(sub(qu, p), q2u)
  if (denominator === 0) return u
  return u - numerator / denominator
}

/** 区間 [first,last] の最大誤差²と、その位置（分割点）。 */
function computeMaxError(
  pts: readonly Pt[],
  first: number,
  last: number,
  bez: Bez,
  u: number[],
): [number, number] {
  let maxDist = 0
  let splitPoint = Math.floor((last - first + 1) / 2) + first
  for (let i = first + 1; i < last; i++) {
    const p = bezAt(bez, u[i - first])
    const d = sub(p, pts[i])
    const dist2 = d[0] * d[0] + d[1] * d[1]
    if (dist2 >= maxDist) {
      maxDist = dist2
      splitPoint = i
    }
  }
  return [maxDist, splitPoint]
}

function chordLengthParameterize(
  pts: readonly Pt[],
  first: number,
  last: number,
): number[] {
  const u: number[] = [0]
  for (let i = first + 1; i <= last; i++) {
    u.push(u[i - first - 1] + dist(pts[i], pts[i - 1]))
  }
  const total = u[u.length - 1]
  if (total === 0) return u.map(() => 0)
  return u.map((x) => x / total)
}

function computeLeftTangent(pts: readonly Pt[], end: number): V {
  return normalize(sub(pts[end + 1], pts[end]))
}
function computeRightTangent(pts: readonly Pt[], end: number): V {
  return normalize(sub(pts[end - 1], pts[end]))
}
function computeCenterTangent(pts: readonly Pt[], center: number): V {
  const v1 = sub(pts[center - 1], pts[center])
  const v2 = sub(pts[center], pts[center + 1])
  return normalize([(v1[0] + v2[0]) / 2, (v1[1] + v2[1]) / 2])
}

// --- Bernstein 基底とベジェ評価（導関数含む） ---
const B0 = (u: number) => (1 - u) ** 3
const B1 = (u: number) => 3 * u * (1 - u) ** 2
const B2 = (u: number) => 3 * u * u * (1 - u)
const B3 = (u: number) => u ** 3

/** 3次ベジェの点。 */
function bezAt(b: Bez, u: number): V {
  return add(
    add(scale(b[0], B0(u)), scale(b[1], B1(u))),
    add(scale(b[2], B2(u)), scale(b[3], B3(u))),
  )
}
/** 2次（1次導関数）の点。 */
function quadAt(q: V[], u: number): V {
  const mt = 1 - u
  return add(
    add(scale(q[0], mt * mt), scale(q[1], 2 * mt * u)),
    scale(q[2], u * u),
  )
}
/** 1次（2次導関数）の点。 */
function linAt(q: V[], u: number): V {
  return add(scale(q[0], 1 - u), scale(q[1], u))
}

const v = (p: Pt): V => [p[0], p[1]]
