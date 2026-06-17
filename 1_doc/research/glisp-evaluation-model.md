# リサーチ: Glisp 評価モデル & ホストAPI 深掘り

> 調査日: 2026-06-16  
> 一次資料: lang-2026 の `docs/spec/eval.md`, `docs/spec/host-api.md`, `src/eval.ts`, `src/types.ts`  
> 目的: ADR-0002 の宿題（DAG/メモ化・差分評価の実体）を確定し、auxvio がどの公式機構に乗れるかを洗い出す。

## 1. 評価モデル（eval.md）

### 評価ノードとDAG ★懸念だった点が解決
- 評価の基本単位は **evaluation node = `(AST, env)` のペア**
- `eval: (AST, Env) → Value` は**純粋関数**。同じ `(AST識別子, env識別子)` には同じ値
- **メモ化は `(AST instance, env instance)` の identity ベース**（構造一致でなく参照一致、性能優先）
- > 「評価ノード上のメモ化が、共有された部分計算をDAGとして明示する」  
  → **「DAGベース実行」の正体 = メモキャッシュのグラフ**。専用のDAGデータ構造があるわけではない

### 遅延評価
- let束縛・関数引数は**生成時には評価されない**。名前が使われたとき遅延評価
- forceした結果は `(binding_AST, binding_env)` にメモされ再利用
- 引数式は**呼び出し側のenv**で評価される（字句的に書かれた場所）

### サイクル検出
- メモは3状態: `NotComputed | InProgress | Computed{value, diagnostics}`
- forceで `InProgress` に当たれば循環 → `()` を返し診断。`{a: ./b  b: ./a}` も停止する

### 失敗は `()`（unit）
- 評価器は**決して例外を投げない**。名前解決失敗・パス越境・範囲外・循環 → すべて `()`
- `()` は任意の型スロットで受理され、その型の `default` メタデータ値に強制される
- → **ライブコーディングで途中の式が壊れても全体は落ちない**。auxvioの演奏安定性に直結

### 抽象化のはしご（Abstraction Ladder）★auxvioに効く概念
- Glispの中核思想: すべての式は**同じ最終値を持つ「より評価された形」の連鎖**を持つ
```glisp
(pow (+ 1 1) 3)                  ;; rung 0: ソース
(* (+ 1 1) (+ 1 1) (+ 1 1))      ;; rung 1: 1段展開
8                                ;; rung ∞: 最終値
```
- `expand: (AST, Env) → AST` が1段展開。`eval(ast) == eval(expand(ast))`
- ベクターグラフィックの「アピアランスを展開」の言語版
- **auxvioへの示唆**: コードエディタで「`(circle ...)` 表示」「展開形表示」「サンプル点列表示」を同じ式の別の段として行き来できる。GUI↔Code軸の表現力が一段上がる

### 特殊形式
- `?`（match）/ `|>`（pipe）/ `%`（部分適用プレースホルダ）
- `def`/`undef` は **IO エフェクト**（遅延副作用）。ホストが `run` して初めてscopeが変わる

## 2. ホストAPI（host-api.md）★auxvioはGUIクリエイティブツールとして想定されている

### 値マーシャリング: ランタイム値はただのJS
| Glisp値 | JS表現 |
|--------|-------|
| number/string/boolean | そのまま |
| unit | `Symbol.for('glisp.unit')` |
| vector | Array / record | object |
| Closure | callable function |
| Type | callable function + マーカー |

→ evaluate後はラッパなしの素のJS値。auxvioの波形生成コードがそのまま受け取れる

### ビルダー `g.*`（プログラムからAST/値を構築）
- `g.lit / g.sym / g.call / g.vec / g.record / g.path / g.quote …` でAST構築
- `g.number / g.string / g.enum / g.vector(T) / g.fn({...}).returns(R) …` で型値構築
- `g.parse(src)` / `g.print(ast)` でソース往復

### auxvioが乗るべき公式機構（重要マッピング）

| auxvioの要求 | 公式API | 効果 |
|------------|--------|------|
| **曲線/音を第一級のGlisp型にする** | `g.extern<CurveValue>('Curve', {guard, default, toAst})` | CurveValue/AudioBuffer をGlisp型として流通。`toAst` で値→コード復元も可 |
| **円などのプリミティブを言語に足す** | `g.def(g.fn({...}).returns(Curve), jsFn)` で prelude拡張 | `(circle ...)` がGlispで呼べる。実体はTS関数 |
| **つまみ等GUIを自動生成** | 型メタデータ `.meta({label, default, ...})` | `g.number.meta({label:'Radius', default:0.5})` をGUIが読みノブ描画 |
| **GUIつまみ→AST書換** | `Session.setAtPath(path, expr)`（session.ts） | スロット直接編集 |
| **値→コード（構成的逆変換の土台）** | `g.toAst(value, env)` | `eval(g.toAst(v,env),env) ≡ v`。構造値はコード化できる |
| **スロットの期待型を問う（補完/レンジ）** | `g.expectedTypeAt(parentAst, position, env)` | ノブのレンジ・型ヒント・結線候補 |
| **AST→ソース文字列** | `g.print(ast)` | コードエディタ表示。parse由来はtrivia保持で逐語往復 |
| **環境の組立** | `g.prelude.with({...})`（不変拡張） | auxvio独自preludeを安全に積層 |

### 型システム実体（types.ts/eval.ts で確認）
- `TypeValue = { __glispType, typeName, fits(v), default, shape, apply? }`
- `g.extern` の裏は `makeType(name, fits, default, shape)` + `coerceTo`
- → **CurveValue型 = `makeType('Curve', v=>v instanceof CurveValue, EMPTY_CURVE, ...)` で作れる**

## 3. auxvioの核心に対するGlispの態度（open questions）★最重要

eval.md / host-api.md の "Open questions" が、auxvioの肝そのものを名指ししている：

1. **Incremental / differential evaluation**（差分評価）  
   > 入力ASTノードを置換すると、メモキャッシュは変更点からルートまでのパス上だけ無効化される（途中のAST/envが新インスタンスになるため）。**ホストが未変更部分木の構造共有を保てば、再評価コストは O(変更の深さ)**。ただし「ノード置換してルートを更新する」**ホストAPIは未定義**。  
   → 差分評価は原理的に可能だが**実装はauxvio側の責務**。円スライスでは木が小さく自前再評価で足りる。本格的なリアルタイム性が要る段で構造共有マネージャを作る

2. **Bidirectional evaluation**（双方向評価）  
   > 結果を編集したとき、対応する入力をどう推論するか — **未解決**  
   → **Glispは逆変換を解いていない**。auxvioの逆変換二トラック（構成的/認識的）は完全にauxvio独自実装。ただし `g.toAst`（値→AST）が構成的トラックの土台を提供する

## 4. ADR-0002 への反映事項

- リスク#4「DAG差分更新の有無」→ **解決**: メモ化DAGは実在。差分評価はO(変更深さ)だが構造共有はホスト責務、置換APIは未定義
- リスク#3「逆変換はGlispが与えない」→ **裏取り完了**: 公式に未解決のopen question。ただし `g.toAst` が部分的な助け
- 追加の朗報: host-api全体が**GUIクリエイティブツールの埋め込み**を想定。`g.extern`/`g.def`/`.meta`/`setAtPath`/`expectedTypeAt`/`toAst` が auxvio の各軸に直結

## 5. 残る確認事項
- [ ] 型メタデータが `min`/`max`/`step`/UIヒントまで運べるか（ノブ生成の表現力）。`.meta` は任意フィールドを許す模様だが要実機確認
- [ ] `expand` はマクロ未実装（eval.ts冒頭注記）。抽象化のはしごUIは将来機能扱い
- [ ] prelude境界（どの関数がGlispソース実装でどれがホストbindか）は上流のopen question
