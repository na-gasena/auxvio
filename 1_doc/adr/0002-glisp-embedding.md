# ADR-0002: Glisp lang-2026 を言語コアとして組み込む

> ステータス: **Accepted（方針決定。組み込み前提で進める）**  
> 日付: 2026-06-16  
> 関連: [ADR-0001](0001-shared-representation.md), [glisp-lang-2026](../research/glisp-lang-2026.md)  
> 判断材料: lang-2026 ブランチの実コード精査（`src/session.ts`, `src/types.ts`, `src/eval.ts`）＋ 公式spec精読（`docs/spec/eval.md`, `docs/spec/host-api.md`）。詳細は [glisp-evaluation-model](../research/glisp-evaluation-model.md)。

## 決定

auxvio の言語コア（[ADR-0001](0001-shared-representation.md) の「曲線AST/DAG」）を **Glisp lang-2026 の処理系をそのまま組み込んで実現する**。auxvio はこれを「ホストアプリケーション」として扱い、ドメインプリミティブ（曲線・音）を `HostAST` / prelude 拡張で注入する。

## なぜ組み込めると判断したか（実コード根拠）

lang-2026 は README の印象と違い、**クリエイティブソフトへの組み込みを明示的な設計目標にしている**。`src/session.ts` 冒頭コメント（原文要約）:

> ホストはプロジェクトASTを保持し、ユーザはREPLでそれを編集（mutate）する。REPL出力と構造ツリーの両ビューは同じソースを読むので同期する。これが creative-software embedding の基本形である。

これは auxvio の「GUI↔Code 軸」そのもの。具体的に使える機構：

| auxvioの要求 | Glispが既に提供 | 出典 |
|------------|---------------|------|
| GUIのつまみ→AST内パラメータを書換 | `Session.setAtPath(path, expr)` | session.ts:91 |
| 構造ツリー表示・プロジェクト保存 | `Session.ast()` が `LetAST` を返す | session.ts:60 |
| GUIで組んだノード→読めるコード | `ASTNode.print()`（source範囲は逐語往復、ビルダーノードは `printStructural()`） | types.ts:92 |
| ドメイン値（曲線/音）を言語に持込む | `HostAST`（ホスト値を逐語搬送） | types.ts:162 |
| 曲線に音響メタ（speed/phase等）を付与 | `MetaAST` / `.meta({...})` | types.ts:78,512 |
| AST内のパス参照（`circle/r` 等） | `PathAST`（`./` `../` セグメント） | types.ts:426 |
| ライブコーディングのエラー耐性 | evaluate は**例外を投げず** `()`+診断を返す | eval.ts:38 |
| JSからGlisp関数を呼ぶ（音声生成等） | クロージャは JS callable（`GlispClosure`） | eval.ts:57 |

→ 「GUI↔Code の双方向同期」は、自前で作れば数ヶ月かかる部分。**lang-2026 はそれを設計目標として既に持っている。** ここが組み込みの最大の動機。

## 引き受けるリスク（目を開けて受容する）

1. **未リリース・仕様流動的**: lang-2026 は実装進行中。破壊的変更があり得る  
   → 対策: 特定コミットに pin。`index.ts` のエクスポート面だけに依存する薄いアダプタ層 `auxvio/lang` を噛ませ、上流変更の影響範囲を局所化
2. **未実装機能**: `expand`/マクロ、ジェネリック解決が未完（eval.ts 冒頭の注記）  
   → 対策: auxvio の初期プリミティブはマクロ/ジェネリックに依存しない素朴な関数で設計
3. **リアルタイム音声と評価モデル**: 純粋関数型・遅延評価。サンプルレートのストリームは言語評価で回さない  
   → 対策: 「AST評価 = 曲線/パラメータの確定」までを Glisp、そこから先の波形生成・発音は auxvio 側（Web Audio / AudioWorklet）。プロトタイプ同様 **AST→1周期バッファにコンパイル**して発音する
4. **DAG差分更新**: ~~未確認~~ → **解決＋実機確証**（2026-06-17, [devlog](../../2_prj/devlog/2026-06-17.md)）。`eval` は `(AST instance, env instance)` の identity でメモ化され、**そのメモグラフが「DAG」の実体**。実験で `{a=(tick 5) (+ a a)}` の `tick` が1回のみ呼ばれること（共有評価）、未使用束縛が評価されないこと（遅延）を観測。ノード置換時はメモが「変更点→ルートのパス上だけ」無効化され、**ホストが未変更部分木の構造共有を保てば再評価コストは O(変更の深さ)**。ただし「ノードを置換してルートを更新する」**ホストAPIは未定義（上流のopen question）**  
   → 対策: 円スライスでは木が小さく自前再評価で足りる。本格的リアルタイム性が要る段で auxvio 側に構造共有マネージャを実装する
5. **逆変換は Glisp が解いていない**: 「Bidirectional evaluation（結果編集→入力推論）」は spec 明記の**未解決open question**  
   → 想定通り。auxvioの逆変換二トラックは完全に独自実装。ただし `g.toAst(value, env)`（値→AST、`eval(g.toAst(v,env),env)≡v`）が**構成的トラックの土台**を公式提供
6. **上流との関係**: baku89 作。fork/依存方針・ライセンス確認。連携余地あり（DLOSy-IIで既にUnim API利用済み）

## 帰結 / 役割分担

```
┌── Glisp lang-2026（言語コア・そのまま組み込み）──────────┐
│  lex/parse/eval/types/session                          │
│  Session: setAtPath / ast() / evalSrc → GUI↔Code同期    │
└────────────────────────────────────────────────────────┘
        ▲ HostAST/prelude拡張で注入        │ evaluate→JS値
        │                                  ▼
┌── auxvio 側で実装 ──────────────────────────────────────┐
│  ・曲線プリミティブ (circle/rect/triangle/bezier/pen)    │
│  ・曲線値→L/Rステレオ波形 コンパイラ（弧長等間隔）        │
│  ・Web Audio / AudioWorklet 発音                         │
│  ・Canvas/WebGL レンダラ                                 │
│  ・GUIツール（つまみ→setAtPath、ペン→AST構築）           │
│  ・逆変換（認識トラック）                                 │
│  ・SVG/MIDI/OSC アダプタ                                 │
└────────────────────────────────────────────────────────┘
```

## 採用する公式機構（host-api.md の理想 → 実在する下位API）

> ⚠️ host-api.md の `g.def`/`g.extern`/`g.prelude.with`/`g.expectedTypeAt` は**糖衣がまだ未実装**（2026-06-17 実コード確認）。ただし**下位の素材は揃っている**。auxvio の `lang/` アダプタ層でこの糖衣と安定import面を自前提供する。

| auxvioの軸 | host-api.md の理想 | 実在する下位API |
|-----------|------------------|---------------|
| 曲線/音を第一級の型に | `g.extern(...)` | `makeType(name, fits, default, shape?)` |
| プリミティブ追加 | `g.def(fnType, jsFn)` | `makeTypedFn(paramTypes, returnType, fn, names?)` |
| 環境の組立 | `g.prelude.with({...})` | `buildPrelude()`（**非公開**）/ `makeTopLevel({...})` / 手動Frame |
| GUIノブ自動生成 | `.meta({label, default, min, max})` | `meta(content, expr)` / `MetaAST`（要実機確認） |
| つまみ→コード | `Session.setAtPath(path, expr)` | 同左（session.ts に実在） |
| 値→コード | `g.toAst(value, env)` | `toAst(value, env)`（eval.js に実在） |
| AST→ソース | `g.print(ast)` | `print(ast)` / `ASTNode.print()` |

注意点（import）: `index.js` は `prelude.js` を再エクスポートせず、`numberType` 等に名前衝突あり。auxvioは**特定モジュールから明示import**する。

## 次アクション

- [x] `eval.ts` / spec を精読 → 評価モデル確定（[glisp-evaluation-model](../research/glisp-evaluation-model.md)）
- [ ] lang-2026 を実際に `npm install`（またはvendoring）してビルド・REPL起動を確認
- [ ] `.meta` が `min`/`max`/`step` 等のUIヒントを運べるか実機確認（ノブ生成の表現力）
- [ ] prelude に `circle` を1つ足す最小実験（[縦切り設計](../design/vertical-slice-circle.md)）
- [ ] baku89 への連絡可否・ライセンス確認
