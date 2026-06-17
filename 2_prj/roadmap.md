# auxvio ロードマップ

> ステータス: Draft（2026-06-17）  
> 方針: 「縦切りスライス」で各段が全レイヤーを薄く貫通する。横に広げる前に縦に通す。  
> 関連: [technical-requirements](../1_doc/requirements/technical-requirements.md), [vertical-slice-circle](../1_doc/design/vertical-slice-circle.md)

## Phase 0: 検証スパイク（Glispを実機確認）★今ここ

目的: 組み込み判断（ADR-0002）を実機で裏取りする。コードは捨ててよい。

- [ ] 0-a. Glisp を build（`npm install` / `tsc` / `typecheck`）→ **②ビルド可否**
- [ ] 0-b. Glisp 同梱テストスイート（vitest）を実行 → 健全性確認
- [ ] 0-c. REPL（`tsx src/repl.ts`）で式を評価 → **②対話評価**
- [ ] 0-d. 小実験で **①メモ化/遅延評価/共有(DAG)** を観測
- [ ] 0-e. 結果を devlog と research に記録、ADR-0002の宿題を閉じる

完了条件: 「Glispはビルド・評価でき、メモ化と遅延評価が観測できる」を実機で確認。

## Phase 1: モノレポ基盤（TDDの土台）

目的: 開発・テストの地盤を作る。

- [ ] 1-a. root `package.json`（workspaces）+ `4_code/auxvio` スキャフォールド（ADR-0003）
- [ ] 1-b. Vite + Vitest 設定、最初の通るテスト（CI相当をローカルで）
- [ ] 1-c. `glisp` を workspace 依存として import できることをテストで確認
- [ ] 1-d. `auxvio/lang` アダプタ層の骨組み（Glisp公開APIの薄いラッパ）

完了条件: `npm test` が緑。auxvioから `import { Session } from 'glisp'` が型付きで動く。

## Phase 2: 縦切り「円1個で三すくみ貫通」

目的: [vertical-slice-circle](../1_doc/design/vertical-slice-circle.md) を完遂。設計の穴出し。

- [ ] 2-a. `CurveValue` 型（`g.extern`）+ `circle` プリミティブ（`g.def`）。**テスト先行**
- [ ] 2-b. CurveValue→L/Rステレオ波形コンパイラ（弧長等間隔、DLOSy-II移植）。**テスト先行**
- [ ] 2-c. Web Audio 発音（ステレオバッファ + playbackRate）
- [ ] 2-d. Canvas2D で XY スコープ描画
- [ ] 2-e. コード→映像・音（順方向）が通る
- [ ] 2-f. GUIつまみ `r` → `setAtPath` → コード・映像・音が同期（構成的双方向）
- [ ] 2-g. `.meta` から最小ノブUIを生成できるか実機確認

完了条件: `(circle ...)` を書く/つまみを回すと、円が描かれ鳴り、コードと相互同期する。

## Phase 3: プリミティブ拡張と認識的逆変換の芽

- [x] 3-a. line / rect / triangle / ngon を追加（弧長比例トラバース基盤 + 形状ツールUI）。bezier-path / pen-stroke は点列型と合わせ 3-b へ
- [ ] 3-b. 認識的逆変換トラックB: 手描き丸→円認識（Kåsaフィット+量子化スナップ）。pen-stroke（点列型）もここで
- [ ] 3-c. 合成（superpose 等）の最小

## Phase 4: Playable 化

- [ ] 4-a. AudioWorklet へ移行（低レイテンシ）
- [ ] 4-b. MIDI/OSC/キーボード入力
- [ ] 4-c. セッション保存・ロード、フルスクリーン出力
- [ ] 4-d. 差分評価の構造共有マネージャ（必要が見えたら）

## Phase 5+（将来）

- WebGL/WebGPU レンダラ、SVG/3D import（OsciRender互換）、抽象化のはしごUI、コラボレーション

---

### 進め方の原則
- 各 Phase は前 Phase の完了条件を満たしてから進む
- 各タスクは TDD（[tdd-policy](tdd-policy.md)）：失敗するテスト→実装→緑→整理
- 区切りごとに [devlog](devlog/) へ記録
