// Phase 0-d 実験: Glisp の ①メモ化(DAG) / 遅延評価 を実機観測する
// 実行: node verify-memoization.mjs  （ビルド済み dist を import、vendoring元は汚さない）
// 注: index.js は prelude.js を再エクスポートしていない（buildPreludeは非公開面）。
// 各distモジュールから直接import。
const G = '../../8_reference/glisp/dist'
const { buildPrelude } = await import(`${G}/prelude.js`)
const { evaluate, makeTypedFn, makeType } = await import(`${G}/eval.js`)
const { parse } = await import(`${G}/parse.js`)
const { host, lit } = await import(`${G}/build.js`)

// 観測用: 呼ばれるたびにカウントするホスト関数 tick(n) = n
let tickCount = 0
const numT = makeType('number', v => typeof v === 'number', 0) // 自前のnumber型（名前衝突回避）
const tickFn = makeTypedFn([numT], numT, (n) => { tickCount++; return n })

// prelude を親に持つフレームに tick を注入
const prelude = buildPrelude()
const bindings = new Map()
const frame = { ast: lit(0), parent: prelude, bindings }
bindings.set('tick', { ast: host(tickFn), env: frame })

function run(label, src, expectCount, expectValue) {
  tickCount = 0
  const { value, diagnostics } = evaluate(parse(src), frame)
  const errs = diagnostics.filter(d => d.level === 'error')
  const ok = tickCount === expectCount && value === expectValue && errs.length === 0
  console.log(`[${ok ? 'PASS' : 'FAIL'}] ${label}`)
  console.log(`        src=${src}`)
  console.log(`        value=${String(value)} (期待 ${expectValue}) / tick呼び出し=${tickCount} (期待 ${expectCount}) / errors=${errs.length}`)
  if (errs.length) errs.forEach(e => console.log(`        ! ${e.message}`))
  return ok
}

console.log('=== ① メモ化(DAG): 同じ束縛を2回参照 → 1回だけ評価されるか ===')
// a を2回使う。メモ化されていれば tick は1回、されてなければ2回
const r1 = run('memoization', '{a = (tick 5) (+ a a)}', 1, 10)

console.log('\n=== ① 遅延評価: 使われない束縛は評価されないか ===')
// a は未使用、b だけ body で使う。遅延なら tick は1回（b の分）だけ
const r2 = run('laziness', '{a = (tick 99) b = (tick 7) b}', 1, 7)

console.log('\n=== 参考: 三角関数が prelude にある（円生成の素地） ===')
{
  const { value, diagnostics } = evaluate(parse('(cos 0)'), prelude)
  const errs = diagnostics.filter(d => d.level === 'error')
  console.log(`        (cos 0) = ${value} / errors=${errs.length}  ${value === 1 && !errs.length ? 'PASS' : 'FAIL'}`)
}

console.log(`\n=== 結果: ${r1 && r2 ? 'ALL PASS — メモ化＆遅延評価を実機確認' : 'FAIL あり'} ===`)
process.exit(r1 && r2 ? 0 : 1)
