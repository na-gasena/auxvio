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

/**
 * `name = (superpose ...)` 行の末尾（閉じ括弧の手前）に式を追記する。
 * 鉛筆ツールの連続描画で、1ストロークごとに合成へ項を足す（上書きせず伸ばす）。
 * 該当行が無ければ `name = (superpose <expr>)` を新規に追記する。
 */
export function appendToSuperpose(
  src: string,
  name: string,
  expr: string,
): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // 行頭 name = (superpose …) の最後の ) の手前に挿入。…が空でも可。
  const re = new RegExp(
    `^(\\s*${escaped}\\s*=\\s*\\(superpose\\b)( *)([\\s\\S]*?)(\\)\\s*)$`,
    'm',
  )
  const m = re.exec(src)
  if (m) {
    const head = m[1]
    const body = m[3].replace(/\s+$/, '')
    const tail = m[4]
    const inner = body === '' ? ` ${expr}` : ` ${body} ${expr}`
    return src.replace(re, `${head}${inner}${tail}`)
  }
  const base = src.replace(/\s+$/, '')
  return (base === '' ? '' : base + '\n') + `${name} = (superpose ${expr})`
}

/**
 * `name = RHS` の右辺を `${before}${RHS}${after}` で包む（非破壊変形ツリー）。
 * 元の式は中に残るので、変形を重ねても内側の primitive とつまみは生きたまま。
 * 該当行が無ければ不変。
 */
export function wrapBinding(
  src: string,
  name: string,
  before: string,
  after: string,
): string {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`^(\\s*${esc}\\s*=\\s*)(.*)$`, 'm')
  return src.replace(re, (_m, head: string, rhs: string) => {
    return `${head}${before}${rhs.replace(/\s+$/, '')}${after}`
  })
}

/**
 * `name = expr` を upsert する。既存ならその行の右辺を置換、無ければ `beforeName` 行の
 * 直前に新しい行として挿入（定義を参照より前に置く＝前方参照を避ける）。`beforeName` が
 * 無ければ末尾に追記。鉛筆/ペンの編集可能パス束縛（path0…）を sketch の前に積むのに使う。
 */
export function upsertBindingBefore(
  src: string,
  name: string,
  expr: string,
  beforeName: string,
): string {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`^(\\s*${esc}\\s*=\\s*).*$`, 'm')
  if (re.test(src)) return src.replace(re, `$1${expr}`)
  const beforeEsc = beforeName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const beforeRe = new RegExp(`^[ \\t]*${beforeEsc}\\s*=`, 'm')
  const m = beforeRe.exec(src)
  if (m) {
    return src.slice(0, m.index) + `${name} = ${expr}\n` + src.slice(m.index)
  }
  const base = src.replace(/\s+$/, '')
  return (base === '' ? '' : base + '\n') + `${name} = ${expr}`
}

/**
 * `name = (superpose …)` に `term`（束縛名など単純トークン）を**重複なく**含める。
 * 既に項として在れば何もしない（冪等）。ペンツールが pen 束縛を sketch に一度だけ載せる等に使う。
 */
export function ensureSuperposeTerm(
  src: string,
  name: string,
  term: string,
): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const lineRe = new RegExp(`^\\s*${escaped}\\s*=\\s*\\(superpose\\b([\\s\\S]*?)\\)\\s*$`, 'm')
  const m = lineRe.exec(src)
  if (m) {
    // 単語境界で既存項を判定（pen と pen2 を取り違えない）
    const termRe = new RegExp(`(^|[\\s(])${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([\\s)]|$)`)
    if (termRe.test(m[1])) return src
  }
  return appendToSuperpose(src, name, term)
}
