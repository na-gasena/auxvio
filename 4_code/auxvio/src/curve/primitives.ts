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
import { CurveValue, EMPTY_CURVE, makeCircleCurve } from './CurveValue'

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

/** circle プリミティブ: `(circle [cx cy] r speed phase) → Curve` */
function makeCirclePrimitive() {
  return makeTypedFn(
    [Vec2Type, numberType, numberType, numberType],
    CurveType,
    (center, r, speed, phase) =>
      makeCircleCurve(
        center as [number, number],
        r as number,
        speed as number,
        phase as number,
      ),
    ['center', 'r', 'speed', 'phase'],
  )
}

/**
 * auxvio の標準環境 = Glisp prelude（+, sin, cos …）に曲線プリミティブを重ねたもの。
 */
export function createAuxvioEnv(): Env {
  return extendEnv(createPreludeEnv(), {
    circle: host(makeCirclePrimitive()),
  })
}
