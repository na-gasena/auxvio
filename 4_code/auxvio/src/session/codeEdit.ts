/**
 * session/codeEdit — コード文字列に対する束縛値の書き換え（純粋・テスト可能）。
 *
 * GUI 操作（つまみ）を編集中のコード欄に反映するために使う。
 * `name = <value>` 形式の行を探して右辺を数値に差し替える。無ければ末尾に追記する。
 * ユーザーの記述レイアウト（複数行・空白）を保つのが狙い。
 */

/** 数値を簡潔な文字列に（末尾の余分な 0 を出さない）。 */
export function formatNumber(value: number): string {
  return String(Number(value.toFixed(6)))
}

/**
 * コード中の `name = ...` 行の右辺を任意の式文字列に書き換える。該当行が無ければ末尾に追記。
 * 行頭（任意の空白の後）が `name =` で始まる最初の行のみが対象。
 * 数値・形状式の両方をこの一本で扱う（つまみ／形状ツール共通の継ぎ目）。
 */
export function setBindingExpr(
  src: string,
  name: string,
  expr: string,
): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`^(\\s*${escaped}\\s*=\\s*).*$`, 'm')
  if (re.test(src)) {
    return src.replace(re, `$1${expr}`)
  }
  const base = src.replace(/\s+$/, '')
  return (base === '' ? '' : base + '\n') + `${name} = ${expr}`
}

/**
 * `name = <number>` 行の右辺を数値に書き換える（つまみ→コード）。
 * 実体は setBindingExpr（数値整形のみ担当）。
 */
export function setAssignmentInCode(
  src: string,
  name: string,
  value: number,
): string {
  return setBindingExpr(src, name, formatNumber(value))
}
