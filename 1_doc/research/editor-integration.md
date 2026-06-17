# リサーチ: コードエディタ統合の選定（CodeMirror / Lezer / Ace / Monaco）

> 調査日: 2026-06-16
> 対象: auxvio のコード軸UIに、どのエディタ／パーサ技術を使うか
> 一次資料: ローカル `8_reference/glisp`（lang-2026ブランチ）, `8_reference/lang-coem`, GitHub `baku89/glisp` main ブランチ
> 関連: [[project-auxvio]] / `research/glisp-lang-2026.md` / `research/coem-poetic-language.md`

---

## 0. 結論（先に要点）

- **Lezer は採らない**: Glispコアが自前パーサ（lex/parse）を持つため二重化・競合になる。
- **Ace は採らない**: 第1世代エディタで古い。Glisp main がAceなのは「mainが2020年頃の古いコードベースだから」であって、現在の最適解ではない。
- **Monaco も採らない**: VS Code級で重く、バンドルが大きい。ライブ演奏の低レイテンシ・Web軽量志向と相性が悪い。
- **採用は CodeMirror 6**（現行世代・TS製・軽量・モバイル対応）。ただし **Lezer文法ではなく Decoration API で「Glisp自前パーサが返すソース範囲」を着色／同期**する使い方。
- **段階**: 最初の縦切り（円1個）は **素の `<textarea>`**（lang-2026 playground方式）で十分。エディタ体験が必要になった段階で CodeMirror 6 へ昇格する**二段構え**。

```
縦切り(MVP):   <textarea> + Glisp自前トークン化         ← lang-2026 playground 実証済み
本実装:        CodeMirror 6 (殻) + Glisp自前パーサのソース範囲をDecorationで駆動
不採用:        Lezer / Ace / Monaco
```

---

## 1. 最重要の概念: 「エディタUI」と「パーサ」は分離できる

コードエディタの構成は2レイヤに分けて考える。

| レイヤ | 役割 | 候補 |
|--------|------|------|
| パーサ | テキスト→構文木。何が文字列/シンボル/関数かを解析 | Lezer / **Glisp自前(lex.ts, parse.ts)** |
| エディタUI | 表示・カーソル・選択・undo・着色の描画 | Ace / CodeMirror / Monaco / 素のtextarea |

CodeMirror 6 は「Lezer文法でハイライト」が一般的だが、**Decoration API** を使えば「外部（=Glisp自前パーサ）が出したソース範囲」に着色やマーカーを当てられる。
→ **CodeMirror を Lezer 無しで使える。** これが auxvio の鍵。

---

## 2. Glisp は両ブランチとも Lezer を使っていない（事実確認）

### main ブランチ（フルアプリ版, https://github.com/baku89/glisp）
| 項目 | 実装 |
|------|------|
| 形態 | Vue 2.6 + Electron 11 デスクトップアプリ（vue-cli/webpack, TS 3.9） |
| コードエディタ | **Ace エディタ**（`brace` パッケージ経由） |
| ハイライト | `src/components/GlispEditor/define-glisp-mode.ts` = **自前のAce言語モード** |
| 言語処理系 | `src/mal/` = **MAL（Make-a-Lisp）系の自前パーサ** |
| 思想 | コード＝ドキュメント（homoiconicity）。プロジェクトファイル自体がSVG的図形ツリーを生むプログラム |

→ 構成はすべて2020年前後で固まっている。Aceはその時代の産物。

### lang-2026 ブランチ（auxvio採用版・ローカル実物を精読）
| 項目 | 実装 |
|------|------|
| 形態 | Vite + Vue 3 のブラウザREPL（playground/） |
| コードエディタ | **エディタライブラリ無し**。素の `<textarea>`（[Repl.vue:295](../../8_reference/glisp/playground/src/components/Repl.vue)） |
| ハイライト | コア自前の `parse`/`print`/`toAst` で値を **Token{kind,text}列**に変換 → CSSクラス `.t-number` `.t-symbol` … で着色（[glisp.ts:318 tokensForAst](../../8_reference/glisp/playground/src/lib/glisp.ts)） |
| 依存 | `vue` のみ。CodeMirror も Lezer も Ace も無し |
| ソース範囲追跡 | 診断表示が `ast.source` の `range.start/end` を使い該当箇所にキャレット表示（[glisp.ts:395-413](../../8_reference/glisp/playground/src/lib/glisp.ts)） ← **AST↔ソース範囲の対応が既にある** |

→ baku89氏自身、新しいlang-2026では Ace を引き継がず textarea に作り替えている。「mainがAceだから auxvio もAce」と考える必要はない。

---

## 3. ブラウザ用コードエディタ 三大巨頭の比較

| | Ace | CodeMirror | Monaco |
|---|---|---|---|
| 正式名 | Ajax.org Cloud9 Editor | CodeMirror | Monaco Editor |
| 出自 | Cloud9 IDE（〜2010） | Marijn Haverbeke | **Microsoft（VS Codeのエディタ部）** |
| 時期 | 2010頃 | CM5:2007 / **CM6:2021全面再設計** | 2016（VS Codeから分離） |
| 世代 | **第1世代（最古）** | CM6=現行 | 現行 |
| 設計 | 古いOOP風API | CM6=関数型・不変state・トランザクション・TS製・モジュール式 | TS製・LSP志向・高機能 |
| 重さ | 軽め | 軽い（必要分のみ） | **重い（バンドル大）** |
| モバイル | 弱い | 強い | 弱い |
| 勢い | 停滞気味 | 活発 | 活発（VS Code文脈中心） |
| auxvio判定 | ✗ 古い・mainの時代背景の産物 | **◯ 採用候補** | ✗ 重い・低レイテンシ志向と不一致 |

Lezer は「エディタ」ではなく CodeMirror のための**増分パーサシステム**（別軸）。Glisp自前パーサと重複するため不採用（§2参照）。

参考: lang-coem（Coem言語）は CodeMirror 6 + **Lezer文法**でハイライトする構成だが、依存が `@codemirror/highlight ^0.19` 等の初期世代で古い。Coemは「自前処理系を持たない」のでLezerに解析を委ねている＝Glispとは前提が逆。詳細は `research/coem-poetic-language.md`。

---

## 4. 採用案の選択肢（3段階）

| 案 | エディタ | ハイライト元 | 評価 |
|----|---------|------------|------|
| **A. textareaのみ** | 素のtextarea | Glisp自前トークン化（lang-2026方式） | MVP・縦切りに最速。編集機能は自作 |
| **B. CodeMirror殻 + 自前解析** | CodeMirror 6 | Glispの`parse`が返すソース範囲をDecorationで着色 | **本命** |
| C. CodeMirror + Lezer | CodeMirror 6 | Lezer文法（coem方式） | ✗ Glispパーサと二重化、非推奨 |

### なぜ案B（CodeMirror + 自前解析）が本命か
1. **三すくみの双方向同期にDecorationが効く**: 「キャンバスで円を選ぶ→対応コードがハイライト」「コード編集→映像/音が更新」（[[project-auxvio]]）には**ASTノード↔ソース範囲の対応**が必須。Glispコアは既にこれを持つ（§2のglisp.ts診断）。このソース範囲をCodeMirrorのDecorationに流せば選択連動ハイライトがそのまま作れる。Lezerは介在しない。
2. **MVPは案Aで十分**: lang-2026 playgroundがtextarea+トークン化で実証済み。エディタ体験（複数カーソル・undo・モバイル入力・ガター）が要る段階で案Bに昇格。
3. **Ace（main流）/Monacoは不採用**: 前者は古い世代、後者は重い。同じ「自前モード」思想をCodeMirror 6のDecorationで再現する方が筋が良い。

---

## 5. 今後確認すること

- [ ] CodeMirror 6 Decoration API で「外部ソース範囲」を着色する最小PoC
- [ ] Glispコアの `ast.source`（ソース範囲）が全ノードで取れるか／編集中も追従するか
- [ ] 縦切り（円1個）でtextarea方式のまま三すくみ同期が成立するか
- [ ] ライブ演奏時のキー入力レイテンシ測定（textarea vs CodeMirror）
