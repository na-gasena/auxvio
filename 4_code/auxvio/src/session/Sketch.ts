/**
 * Sketch — auxvio のライブ・プロジェクト（三すくみの中心状態）。
 *
 * Glisp の Session（= 1つの let-block AST がプロジェクトの単一の真実）をラップし、
 * auxvio のセマンティクス（曲線の取り出し・パラメータ操作）を被せる。
 *
 * 構成的双方向性の要（ADR-0001 / inverse-transform-strategy トラックA）:
 * - コード編集 → run(src) → AST 更新 → 再評価で曲線が変わる
 * - つまみ操作 → setParam(name, v) → 同じ AST の束縛を書き換え → コードにも反映
 *
 * 設計判断: Glisp の setAtPath は let/record/vec には降りられるが **call の引数には
 * 降りられない**（session.ts で確認）。そこで「つまみで動かす値」は call の引数に直書きせず、
 * `r = 0.5` のような**名前付き束縛**にして `(circle [0 0] r 1 0)` から参照する。
 * これで現行 Session API のまま GUI↔コードが同期し、UX 的にも名前付きで分かりやすい。
 */
import { Session } from 'glisp'

import { CurveValue } from '../curve/CurveValue'
import { createAuxvioEnv } from '../curve/primitives'
import { lit } from '../lang/glisp'

export interface RunResult {
  readonly ok: boolean
  readonly errors: ReadonlyArray<string>
}

export class Sketch {
  private readonly session: Session

  constructor() {
    this.session = new Session(createAuxvioEnv())
  }

  /** ソース（`name = expr` 代入も式も可）を評価。parse 失敗も含め決して throw しない。 */
  run(src: string): RunResult {
    try {
      const r = this.session.evalSrc(src)
      const errors = r.diagnostics
        .filter((d) => d.level === 'error')
        .map((d) => d.message)
      return { ok: errors.length === 0, errors }
    } catch (e) {
      return { ok: false, errors: [e instanceof Error ? e.message : String(e)] }
    }
  }

  /** つまみ操作: 数値パラメータ束縛を書き換える（GUI→コード/映像/音）。 */
  setParam(name: string, value: number): void {
    this.session.setBinding(name, lit(value))
  }

  /** 数値パラメータの現在値（コード→GUI、つまみ位置の同期に使う）。 */
  getParam(name: string): number | null {
    const v = this.session.evalSrc(name).value
    return typeof v === 'number' ? v : null
  }

  /** 名前の付いた曲線を取り出す（映像描画・波形コンパイルの入力）。 */
  getCurve(name = 'shape'): CurveValue | null {
    const v = this.session.evalSrc(name).value
    return v instanceof CurveValue ? v : null
  }

  /** 現在のプロジェクトをコード文字列として（コードエディタ表示）。 */
  code(): string {
    return this.session.ast().print()
  }
}
