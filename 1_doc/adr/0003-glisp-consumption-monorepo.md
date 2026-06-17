# ADR-0003: Glisp の取り込みは npm workspace（モノレポ）

> ステータス: **Accepted**  
> 日付: 2026-06-17  
> 関連: [ADR-0002](0002-glisp-embedding.md)

## 背景

[ADR-0002](0002-glisp-embedding.md) で Glisp lang-2026 を処理系ごと組み込む方針を決定。Glisp は既に `8_reference/glisp/`（MITライセンス、`name: "glisp"`）に vendoring 済み。auxvio 本体から Glisp をどう参照するかを決める。

候補: ① npm workspace（モノレポ） / ② file: 依存 / ③ ソースコピー / ④ git submodule。

## 決定

**npm workspace（モノレポ）** を採用する。リポジトリ root に `package.json`（`workspaces`）を置き、`8_reference/glisp`（パッケージ名 `glisp`）と `4_code/auxvio`（アプリ）を1つの依存グラフに統合する。

```
auxvio/
  package.json                 ← { "workspaces": ["4_code/auxvio", "8_reference/glisp"] }
  4_code/
    auxvio/
      package.json             ← dependencies: { "glisp": "*" }（workspace解決）
      src/  test/
  8_reference/
    glisp/                     ← name: "glisp"（baku89のlang-2026, MIT）
```

auxvio 側は `import { Session, ... } from 'glisp'` で参照する。

## 理由

- **更新追従が容易**: `8_reference/glisp` は baku89 のリポジトリとして git で `pull` でき、workspace 解決なのでバージョン番号を上げ下げせず最新を使える。ADR-0002 の「上流更新を追従する」利点を最大化
- **型がそのまま効く**: TS の型情報が workspace 越しに伝わる（`glisp` の `types: ./dist/index.d.ts`）
- **単一の依存グラフ / 単一 install**: root で `npm install` 一回。Vitest/Vite の設定も共有しやすい
- file:依存（②）より結合が明示的、ソースコピー（③）より更新が楽、submodule（④）より npm ネイティブで CI も単純

## 帰結 / 運用

- Glisp はビルド成果物 `dist/` を公開（`main: ./dist/index.js`）。**auxvio が import する前に Glisp を `npm run build`（tsc）する**必要がある（または依存ビルドを postinstall/スクリプトで連結）
- `8_reference/glisp` には**原則手を入れない**（上流追従のため）。auxvio の拡張は `4_code/auxvio` 側の prelude 注入・アダプタ層 `auxvio/lang` で行う（[ADR-0002](0002-glisp-embedding.md)）
- もし Glisp に修正が必要になったら、fork 判断を別ADRで記録する

## 未決定

- [ ] Glisp の `dist` ビルドを auxvio のビルド/テスト前に自動実行する連結方法（root スクリプト or 依存グラフ順）
- [ ] auxvio が `glisp` の `dist`（ビルド済み）を使うか `src`（TS直接）を使うか。当面は dist で安定運用
