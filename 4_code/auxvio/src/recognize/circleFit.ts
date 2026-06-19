/**
 * recognize/circleFit — 手描き点列から円を当てる Kåsa 代数フィット（純粋・決定的）。
 *
 * 認識的逆変換トラックB（[inverse-transform-strategy](../../../1_doc/design/inverse-transform-strategy.md)）の中核。
 * Kåsa法は閉形式・乱数なしなので、同じ入力は必ず同じ出力＝決定性が保証される。
 * 残差（円らしさ）は半径で正規化し、スケール不変な「円かどうか」の判定材料にする。
 */

export interface CircleFit {
  readonly center: readonly [number, number]
  readonly r: number
}

type Pt = readonly [number, number]

/**
 * Kåsa 代数フィット。誤差 Σ((xi-a)²+(yi-b)²-R²)² を最小化する閉形式解。
 * (a,b,c) を解く線形最小二乗（2a·xi + 2b·yi - c = xi²+yi²）に帰着、R=√(a²+b²-c)。
 *
 * @returns 中心・半径。3点未満・共線・退化なら null。
 */
export function fitCircleKasa(points: readonly Pt[]): CircleFit | null {
  const n = points.length
  if (n < 3) return null

  let Sx = 0,
    Sy = 0,
    Sxx = 0,
    Syy = 0,
    Sxy = 0,
    Sxz = 0,
    Syz = 0,
    Sz = 0
  for (const [x, y] of points) {
    const z = x * x + y * y
    Sx += x
    Sy += y
    Sxx += x * x
    Syy += y * y
    Sxy += x * y
    Sxz += x * z
    Syz += y * z
    Sz += z
  }

  // 法線方程式 A·[a b c]ᵀ = rhs（[a,b]=中心, c=a²+b²-R²）
  const A: Matrix3 = [
    [4 * Sxx, 4 * Sxy, -2 * Sx],
    [4 * Sxy, 4 * Syy, -2 * Sy],
    [-2 * Sx, -2 * Sy, n],
  ]
  const rhs: Vec3 = [2 * Sxz, 2 * Syz, -Sz]

  const sol = solve3(A, rhs)
  if (!sol) return null
  const [a, b, c] = sol
  const r2 = a * a + b * b - c
  if (!(r2 > 0)) return null // 0/負/NaN は円ではない
  return { center: [a, b], r: Math.sqrt(r2) }
}

/**
 * 正規化残差 = RMS(|点-中心| - R) / R。
 * 半径で割るのでスケール不変。0 に近いほど円らしい。閾値判定に使う。
 */
export function circleResidual(points: readonly Pt[], fit: CircleFit): number {
  const [cx, cy] = fit.center
  if (points.length === 0 || fit.r <= 0) return Infinity
  let s = 0
  for (const [x, y] of points) {
    const d = Math.hypot(x - cx, y - cy) - fit.r
    s += d * d
  }
  return Math.sqrt(s / points.length) / fit.r
}

// --- 3x3 線形ソルバ（Cramer の公式・閉形式） ---

type Vec3 = [number, number, number]
type Matrix3 = [Vec3, Vec3, Vec3]

function det3(m: Matrix3): number {
  return (
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  )
}

function solve3(A: Matrix3, b: Vec3): Vec3 | null {
  const D = det3(A)
  if (Math.abs(D) < 1e-12) return null // 特異（共線など）
  const withCol = (i: number): Matrix3 =>
    A.map((row, r) => {
      const nr: Vec3 = [...row]
      nr[i] = b[r]
      return nr
    }) as Matrix3
  return [det3(withCol(0)) / D, det3(withCol(1)) / D, det3(withCol(2)) / D]
}
