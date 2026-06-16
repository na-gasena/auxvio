/**
 * lang/glisp — Glisp 言語コアへの auxvio アダプタ層。
 *
 * 役割（ADR-0002 / ADR-0003）:
 * - 上流 lang-2026 の「薄い面」だけに依存し、破壊的変更の影響をここに局所化する。
 * - host-api.md の理想API（g.def / g.extern / g.prelude.with …）はまだ糖衣が未実装なので、
 *   当面は下位API（makeTypedFn / makeType / makeTopLevel / buildPrelude / toAst）を
 *   auxvio 向けに包み直してここから供給する。
 *
 * import の注意:
 * - 大半の名前は 'glisp'（dist/index.js）から取れる。
 * - ただし buildPrelude は index.js が再エクスポートしておらず、'glisp/dist/prelude.js'
 *   から直接取る必要がある（2026-06-17 確認、devlog 参照）。
 */
import { evaluate, parse, host, lit, makeType, makeTypedFn, toAst } from 'glisp'
import type { AST, Env, Frame, BindingTarget } from 'glisp'
// buildPrelude / numberType(TypeValue) は公開 index に出ていない、または build.ts と
// 名前衝突するため dist サブパスから直接取得する（2026-06-17 確認、devlog 参照）。
import { buildPrelude, numberType } from 'glisp/dist/prelude.js'

export type { AST, Env }
// auxvio の curve/audio 層が使う下位ビルダーを、この継ぎ目から一括供給する。
export { host, lit, makeType, makeTypedFn, toAst, numberType }

/** 評価結果（値 + 診断）。Glisp の EvalResult をそのまま返す。 */
export interface EvalResult {
  readonly value: unknown
  readonly diagnostics: ReadonlyArray<{
    readonly level: 'error' | 'warning' | 'info'
    readonly message: string
  }>
}

/** auxvio の標準環境。今は Glisp prelude（+, sin, cos, … ）そのもの。
 *  Phase 2 以降、ここに circle 等の曲線プリミティブを積層する。 */
export function createPreludeEnv(): Env {
  return buildPrelude()
}

/** ソース文字列を parse して評価する。例外は投げない（失敗は () + 診断）。 */
export function evalSource(src: string, env: Env): EvalResult {
  return evaluate(parse(src), env) as EvalResult
}

/** 値だけが欲しいときの薄いヘルパ。 */
export function evalValue(src: string, env: Env): unknown {
  return evalSource(src, env).value
}

/**
 * 親環境に名前束縛を1段重ねた子フレームを作る。
 * host-api.md の `g.prelude.with({...})` 相当（糖衣が未実装のため自前提供）。
 * 値は AST（`host(...)` で包んだホスト値や `lit(...)` 等）で渡す。
 */
export function extendEnv(parent: Env, bindings: Readonly<Record<string, AST>>): Env {
  const map = new Map<string, BindingTarget>()
  const frame: Frame = { ast: lit(0), parent, bindings: map }
  for (const [name, ast] of Object.entries(bindings)) {
    map.set(name, { ast, env: frame })
  }
  return frame
}
