# auxvio TDD 方針

> ステータス: Draft（2026-06-17）  
> 関連: [technical-requirements](../1_doc/requirements/technical-requirements.md), [roadmap](roadmap.md)

## 基本サイクル（Red → Green → Refactor）

1. **Red**: まず失敗するテストを書く（期待する振る舞いを先に固定）
2. **Green**: テストを通す最小実装
3. **Refactor**: 重複除去・整理。テストが緑のまま改善

> 「テストが書けない＝仕様が曖昧」のサイン。設計に戻る。

## ツール

- **Vitest**（Glispと統一、Vite統合）
- 実行: `npm test`（一括） / `npm run test:watch`（監視）
- カバレッジは強制しない。**重要ロジックに厚く**、UIの薄い配線は手動確認で可

## 何をテストするか（層別の方針）

| 層 | テスト対象 | 方針 |
|----|----------|------|
| `curve/` 曲線プリミティブ | パラメトリック式の正しさ（`circle(t=0)` 等） | **純粋関数・厚くテスト**。決定的で書きやすい |
| `audio/` 波形コンパイラ | 弧長等間隔サンプル、正規化、L/R分離 | **数値で厚くテスト**。境界（点1個/閉曲線/空）を網羅 |
| `inverse/` 逆変換 | 認識（円→circle）・量子化スナップの**決定性** | **厚くテスト**。同入力→同出力を保証 |
| `lang/` Glispアダプタ | `setAtPath`往復、`g.toAst`/`print`の往復 | 統合テスト。Glisp公開APIの前提を固定（上流変更の検知器にもなる） |
| `audio` 発音 / `render` 描画 | Web Audio / Canvas | 副作用が重い→**モック**で配線を検証、音質/見た目は手動 |
| `gui/` ツール・ノブ | イベント→AST構築 | ロジック部を抽出してテスト、DOMは最小限 |

## auxvio 特有のテスト原則

- **可逆性をテストにする**: 構成的トラックは「GUI操作→AST→print→再parse」が一致することを往復テストで担保
- **決定性をテストにする**: 認識的トラックは「揺れた入力でも同じコードに収束」を複数サンプルで検証（[inverse-transform-strategy](../1_doc/design/inverse-transform-strategy.md) の量子化スナップ）
- **Glispの前提を固定する**: 組み込みAPI（`Session.setAtPath`, `g.extern`, `.meta` 等）の挙動を統合テストで押さえ、**上流lang-2026の破壊的変更を早期検知**する（ADR-0002のリスク対策を兼ねる）
- **音は数値で、見た目は目で**: オーディオは波形配列の数値検証、描画は手動/スクリーンショット

## ディレクトリ規約（案・Phase 1で確定）

```
4_code/auxvio/
  src/<層>/xxx.ts
  test/<層>/xxx.test.ts        # または src 併置 xxx.test.ts（Vitest慣例）
```
併置（co-located `*.test.ts`）か `test/` 分離かは Phase 1-b で決定し devlog に記録。

## やらないこと

- 100%カバレッジの強制
- UIピクセル単位のスナップショット濫用
- Glisp本体（`8_reference/glisp`）のテスト追加（上流の責務、手を入れない）
