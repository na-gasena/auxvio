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
import { makeBezierPathCurve } from './bezier'
import {
  CurveValue,
  EMPTY_CURVE,
  makeCircleCurve,
  makeLineCurve,
  makeNgonCurve,
  makePenStrokeCurve,
  makeRectCurve,
  makeSuperposeCurve,
  makeTriangleCurve,
} from './CurveValue'
import {
  mirrorCurve,
  repeatCurve,
  rotateCurve,
  scaleCurve,
  twistCurve,
} from './transform'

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

/**
 * 点列型（vec2 の配列）。pen-stroke の引数用。
 * shape を vector-of-Vec2 にすることで、リテラル `[[x y] ...]`（tuple-of-tuple）が
 * 静的型チェックの tuple→vector カバリアント照合を通る（発見1の応用）。
 */
const PointListType = makeType(
  'points',
  (v: unknown): v is [number, number][] =>
    Array.isArray(v) && v.every((p) => Array.isArray(p) && p.length >= 2),
  [],
  { kind: 'vector', element: Vec2Type },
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

/** pen-stroke プリミティブ: `(pen-stroke [[x y] ...]) → Curve`（自由曲線フォールバック） */
function makePenStrokePrimitive() {
  return makeTypedFn(
    [PointListType],
    CurveType,
    (points) => makePenStrokeCurve(points as [number, number][]),
    ['points'],
  )
}

/** bezier-path プリミティブ: `(bezier-path [[x y] ...]) → Curve`（ポリベジェ制御点） */
function makeBezierPathPrimitive() {
  return makeTypedFn(
    [PointListType],
    CurveType,
    (points) => makeBezierPathCurve(points as [number, number][]),
    ['points'],
  )
}

/**
 * superpose プリミティブ: `(superpose c1 c2 ...) → Curve`（可変長・時間的連結）。
 * 合成ドキュメントの実体。鉛筆の各ストロークはここに項として追記される。
 */
function makeSuperposePrimitive() {
  return makeTypedFn(
    [],
    CurveType,
    (...curves) => makeSuperposeCurve(curves as CurveValue[]),
    [],
    CurveType, // variadicTail: 任意個の Curve
  )
}

const cur = (x: unknown) => x as CurveValue

/** 変形プリミティブ群（曲線→曲線の非破壊ラッパ）。 */
function makeRotatePrimitive() {
  return makeTypedFn(
    [CurveType, numberType],
    CurveType,
    (c, turns) => rotateCurve(cur(c), num(turns)),
    ['curve', 'turns'],
  )
}
function makeScalePrimitive() {
  return makeTypedFn(
    [CurveType, numberType, numberType],
    CurveType,
    (c, sx, sy) => scaleCurve(cur(c), num(sx), num(sy)),
    ['curve', 'sx', 'sy'],
  )
}
function makeMirrorPrimitive() {
  return makeTypedFn(
    [CurveType, numberType],
    CurveType,
    (c, axis) => mirrorCurve(cur(c), num(axis)),
    ['curve', 'axis'],
  )
}
function makeRepeatPrimitive() {
  return makeTypedFn(
    [CurveType, numberType],
    CurveType,
    (c, n) => repeatCurve(cur(c), num(n)),
    ['curve', 'n'],
  )
}
function makeTwistPrimitive() {
  return makeTypedFn(
    [CurveType, numberType],
    CurveType,
    (c, amount) => twistCurve(cur(c), num(amount)),
    ['curve', 'amount'],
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
    'pen-stroke': host(makePenStrokePrimitive()),
    'bezier-path': host(makeBezierPathPrimitive()),
    superpose: host(makeSuperposePrimitive()),
    rotate: host(makeRotatePrimitive()),
    scale: host(makeScalePrimitive()),
    mirror: host(makeMirrorPrimitive()),
    repeat: host(makeRepeatPrimitive()),
    twist: host(makeTwistPrimitive()),
  })
}
