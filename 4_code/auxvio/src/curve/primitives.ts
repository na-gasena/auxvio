/**
 * curve/primitives — auxvio の曲線プリミティブを Glisp 環境に登録する。
 *
 * host-api.md の理想では `g.extern` + `g.def` + `g.prelude.with` だが、糖衣が未実装のため
 * 下位API（makeType / makeTypedFn / host / extendEnv）で組み立てる（ADR-0002）。
 * ここで作る環境が「コード→曲線」の出発点。Phase 3 で rect / triangle / pen-stroke を足す。
 */
import {
  createPreludeEnv,
  extendEnv,
  host,
  makeType,
  makeTypedFn,
  numberType,
  type Env,
} from '../lang/glisp'
import {
  CurveValue,
  EMPTY_CURVE,
  makeCircleCurve,
  makeLineCurve,
  makeNgonCurve,
  makeRectCurve,
  makeTriangleCurve,
} from './CurveValue'

/** Glisp の外部型 `Curve`。実体は CurveValue インスタンス。 */
export const CurveType = makeType(
  'Curve',
  (v: unknown): v is CurveValue => v instanceof CurveValue,
  EMPTY_CURVE,
)

/**
 * 2要素ベクトル型（中心座標 [x y] 用）。
 * shape を `vector` にしないと静的型チェックで弾かれる: 既定の primitive shape は
 * 同一性比較されるため、ベクトルリテラル（タプル型 [number number]）が適合せず
 * 既定値に落ちてしまう（2026-06-17 デバッグで判明）。element は数値ベクトルを受ける。
 */
const Vec2Type = makeType(
  'vec2',
  (v: unknown): v is [number, number] => Array.isArray(v) && v.length >= 2,
  [0, 0],
  { kind: 'vector', element: numberType },
)

const v2 = (x: unknown) => x as [number, number]
const num = (x: unknown) => x as number

/** circle プリミティブ: `(circle [cx cy] r speed phase) → Curve` */
function makeCirclePrimitive() {
  return makeTypedFn(
    [Vec2Type, numberType, numberType, numberType],
    CurveType,
    (center, r, speed, phase) =>
      makeCircleCurve(v2(center), num(r), num(speed), num(phase)),
    ['center', 'r', 'speed', 'phase'],
  )
}

/** line プリミティブ: `(line [x1 y1] [x2 y2]) → Curve`（開曲線） */
function makeLinePrimitive() {
  return makeTypedFn(
    [Vec2Type, Vec2Type],
    CurveType,
    (a, b) => makeLineCurve(v2(a), v2(b)),
    ['a', 'b'],
  )
}

/** rect プリミティブ: `(rect [cx cy] w h) → Curve` */
function makeRectPrimitive() {
  return makeTypedFn(
    [Vec2Type, numberType, numberType],
    CurveType,
    (center, w, h) => makeRectCurve(v2(center), num(w), num(h)),
    ['center', 'w', 'h'],
  )
}

/** triangle プリミティブ: `(triangle [cx cy] r phase) → Curve`（正三角形） */
function makeTrianglePrimitive() {
  return makeTypedFn(
    [Vec2Type, numberType, numberType],
    CurveType,
    (center, r, phase) => makeTriangleCurve(v2(center), num(r), num(phase)),
    ['center', 'r', 'phase'],
  )
}

/** ngon プリミティブ: `(ngon [cx cy] r sides phase) → Curve`（正多角形） */
function makeNgonPrimitive() {
  return makeTypedFn(
    [Vec2Type, numberType, numberType, numberType],
    CurveType,
    (center, r, sides, phase) =>
      makeNgonCurve(v2(center), num(r), num(sides), num(phase)),
    ['center', 'r', 'sides', 'phase'],
  )
}

/**
 * auxvio の標準環境 = Glisp prelude（+, sin, cos …）に曲線プリミティブを重ねたもの。
 */
export function createAuxvioEnv(): Env {
  return extendEnv(createPreludeEnv(), {
    circle: host(makeCirclePrimitive()),
    line: host(makeLinePrimitive()),
    rect: host(makeRectPrimitive()),
    triangle: host(makeTrianglePrimitive()),
    ngon: host(makeNgonPrimitive()),
  })
}
