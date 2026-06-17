# auxvio 技術要件

> ステータス: Draft（2026-06-17）  
> 関連: [concept-overview](concept-overview.md), [ADR-0001](../adr/0001-shared-representation.md), [ADR-0002](../adr/0002-glisp-embedding.md), [ADR-0003](../adr/0003-glisp-consumption-monorepo.md)

## 1. プロダクト要件（何を満たすべきか）

| ID | 要件 | 優先度 |
|----|------|-------|
| P-1 | 映像・音・コードの三すくみ双方向編集 | 必須（コア） |
| P-2 | コード→映像・音（順変換、クリエイティブコーディング） | 必須 |
| P-3 | GUI操作→コード・映像・音（構成的双方向、`setAtPath`） | 必須 |
| P-4 | 手描き→コード（認識的逆変換） | 重要（段階導入） |
| P-5 | 低レイテンシのリアルタイム反映（演奏に耐える） | 必須 |
| P-6 | Playable: MIDI/OSC/キーボード入力、フルスクリーン出力 | 重要 |
| P-7 | セッション保存・ロード | 重要 |
| P-8 | SVG / OsciRender 資産（SVG・3Dオブジェクト）との互換 | あれば良い |

## 2. 技術スタック（確定）

| 領域 | 採用 | 根拠 |
|------|------|------|
| 形態 | Web アプリ | concept-overview |
| 言語 | TypeScript | Glisp が TS、型で安全に |
| 言語コア | **Glisp lang-2026**（処理系ごと組み込み） | ADR-0002 |
| Glisp取り込み | **npm workspace（モノレポ）** | ADR-0003 |
| 共有表現の核 | パラメトリック曲線の AST/DAG（S式） | ADR-0001 |
| ビルド/開発サーバ | **Vite** | 高速・TS/ESM ネイティブ・Glisp も Vite 系 |
| テスト | **Vitest** | Glisp と統一、Vite 統合、モック容易 |
| 描画 | Canvas2D（初期）→ WebGL/WebGPU（後） | 段階導入、核は不変で差替可 |
| 音声 | Web Audio API（初期）→ AudioWorklet（演奏段） | 低レイテンシ、プロトタイプ実績 |
| ランタイム | Node v24.16 / npm 11.13（開発時） | 確認済み |

## 3. アーキテクチャ層（役割分担）

```
┌── Glisp lang-2026（8_reference/glisp, 不変・上流追従）──────┐
│  lex / parse / eval / types / session / build(g.*) / print │
└────────────────────────────────────────────────────────────┘
        ▲ prelude注入 / HostAST          │ evaluate → JS値
        │ (g.extern, g.def, .meta)        ▼
┌── auxvio（4_code/auxvio）──────────────────────────────────┐
│  lang/      … Glispアダプタ層（上流変更を吸収する継ぎ目）     │
│  curve/     … 曲線プリミティブ(circle/rect/…) + CurveValue型 │
│  audio/     … 曲線→L/Rステレオ波形コンパイラ + Web Audio発音  │
│  render/    … Canvas/WebGL レンダラ（XYスコープ）            │
│  gui/       … ツール(ペン/プリミティブ)・つまみ(meta→ノブ)    │
│  inverse/   … 逆変換（構成的=setAtPath / 認識的=フィッティング）│
│  session/   … プロジェクト保存・ロード                      │
│  io/        … SVG/MIDI/OSC アダプタ                        │
└────────────────────────────────────────────────────────────┘
```

## 4. 非機能要件

- **レイテンシ**: パラメータ変更→発音/再描画の反映が体感即時（目標 < 16ms/フレーム、音は割れない範囲）
- **堅牢性**: ライブ中にコードが壊れても落ちない（Glispの「失敗は`()`・例外を投げない」を活用）
- **可逆性**: GUI↔コードは情報を失わない（構成的トラック）。認識的トラックは決定的（量子化スナップ）
- **上流追従性**: `8_reference/glisp` に手を入れず、auxvio拡張は prelude/アダプタで行う

## 5. 既知の技術リスク（ADR-0002 より）

- Glisp lang-2026 は未リリース・仕様流動的 → 特定コミットpin、アダプタ層で局所化
- マクロ/`expand`・ジェネリック解決が未実装 → 初期プリミティブは依存しない
- 差分評価（O変更深さ）は**ホスト責務**・置換APIは未定義 → 円スライスは自前再評価、本格リアルタイム時に構造共有マネージャ実装
- 逆変換（双方向評価）はGlispの未解決問題 → auxvio独自実装（`g.toAst`が土台）

## 6. ディレクトリ規約（番号付きスキャフォールド）

| dir | 用途 |
|-----|------|
| `1_doc/` | ドキュメント（requirements/adr/design/research/note） |
| `2_prj/` | プロジェクト管理（roadmap, devlog, tdd-policy） |
| `3_src/` | ソース素材（audio, tex 等の創作アセット） |
| `4_code/` | アプリケーションコード（auxvio 本体） |
| `8_reference/` | 外部参照（glisp, lang-coem, osci-render） |
| `9_out/` | 出力（日付別 mmdd） |
| `10_final/` `11_archive/` | 最終成果・アーカイブ |

## 7. 開発プロセス

- **TDD**（[tdd-policy](../../2_prj/tdd-policy.md)）: テスト先行で安定性を担保
- **開発ログ**（[devlog](../../2_prj/devlog/)）: 日付別 md に決定・試行・詰まりを記録
- **段階リリース**: ロードマップ（[roadmap](../../2_prj/roadmap.md)）の縦切りスライス単位で進める
