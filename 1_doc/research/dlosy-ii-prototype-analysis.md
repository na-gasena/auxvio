# リサーチ: DLOSy-II（過去プロトタイプ）分析

> 調査日: 2026-06-16  
> URL: https://github.com/na-gasena/DrawingLissajousOscilloscopicSynthesizer-II-DLOSy-II  
> 構成: Vanilla JS (82%) / CSS (13%) / HTML(4%)、ビルドツールなし、グローバル `window.*` で各モジュールを連携

## 全体アーキテクチャ

ビルドレスな素のJS。各機能が1ファイル1クラスで、`window.moduleName` のシングルトンとして相互参照。`app.js` がDOMContentLoadedで全モジュールを初期化。オーディオは `audioEngine`（Web Audio API）に集約。

```
app.js（起動・グローバルキーバインド・パネル切替）
 ├─ audioEngine      … Web Audio APIのコア（ノード生成・発音・ドラム・FX接続点）
 ├─ drawingMode      ★お絵描き → LR波形変換（XYscope原理）
 ├─ vco-loop         … 連続発振ループ（描画波形をリアルタイム発音）
 ├─ step-sequencer   … ステップシーケンサー
 ├─ arpeggiator      … アルペジエーター
 ├─ drum-machine     … ドラムマシン
 ├─ adsr-editor      … ADSRエンベロープのカーブエディタ
 ├─ effects-engine   … エフェクト
 ├─ midi-in / midi-out … MIDI入出力
 ├─ cv-clock         … CV/クロック同期
 ├─ unim-search      … 文字（Unicodeグリフ）検索 → SVGパス取り込み
 ├─ preset-manager   … プリセット保存/ロード
 ├─ audio-settings   … オーディオ設定
 └─ ui-components     … ノブ・キーボード等UI部品
```

## 機能インベントリ

| モジュール | 機能 | auxvioでの扱い |
|-----------|------|--------------|
| **drawingMode** | お絵描き→波形変換 | ★中核として継承・拡張 |
| audioEngine | 発音・ADSR・フィルタ・ディレイ・ドラム | 設計を参考、TS再実装 |
| vco-loop | 描画波形の連続発振 | 中核（リアルタイム性）|
| step-sequencer | 16ステップ等のシーケンサー | Playable要件で再検討 |
| arpeggiator | アルペジオ | 後回し |
| drum-machine | 合成ドラム音源 | 後回し |
| adsr-editor | エンベロープ曲線GUI編集 | 「曲線GUI編集」の先例として参考 |
| effects-engine | エフェクトチェーン | 後回し |
| midi-in/out | MIDI I/O | Playable要件で継承 |
| cv-clock | CV/クロック同期 | Playable要件で継承 |
| unim-search | 文字グリフ検索→SVG取込 | baku89エコシステムとの接点 |
| preset-manager | 保存/ロード | セッション管理として継承 |

## ★お絵描き機能の詳細（最重要）

[drawing-mode.js](https://github.com/na-gasena/DrawingLissajousOscilloscopicSynthesizer-II-DLOSy-II/blob/main/js/drawing-mode.js) の構造。**これが auxvio の「映像→音」逆変換の前身**。

### データモデル

```js
slot = {
  name: "Draw 1",
  points: [ {x, y, newStroke}, ... ],  // キャンバス座標(0..256)、複数ストローク対応
  waveX: [...],  // -1..1 に正規化したL波形（256サンプル）
  waveY: [...],  // -1..1 に正規化したR波形（256サンプル）
}
```

- **16スロット** × **8パターンバンク** の二層構造（演奏中の切替前提）
- ツール: `draw` / `erase`（消しゴムは半径内の点を削除しストロークを分割）
- 入力: マウス + タッチ対応

### 映像→音の変換アルゴリズム（`convertToWaveform`）

これが核心。**「点列を弧長で等間隔リサンプリング」** している：

1. 描いた `points` の各セグメント長を計算し、総path長 `totalLen` を求める
2. 出力解像度 `res=256` で、`i/res * totalLen` の距離にあたる点を線形補間でサンプル
3. キャンバス座標 → `-1..1` に正規化（YはCanvas座標が下向きなので反転）
4. → `waveX`（L=X）, `waveY`（R=Y）を得る

```
描いた線（点列） ──弧長等間隔リサンプル──> 256点の(X,Y) ──正規化──> L/Rステレオ波形
```

### 音への接続（`audio-engine.js` の `playFreqWithDrawing`）

- `waveX`→Lチャンネル、`waveY`→Rチャンネルの **ステレオAudioBuffer** を生成
- `BufferSource` を `loop=true` で再生、`playbackRate` で周波数制御
- **L/R分離を保持** → オシロスコープXY表示でリサージュ図形が再現される

> 重要な設計判断: 「波形 = 1周期分の閉じた点列」。周波数 = sampleRate / bufferLength を基準に playbackRate でピッチを変える。

### SVGパス取り込み（`importSVGPath`）

`unim-search` から来たSVGパス文字列を:
1. オフスクリーンCanvasに `Path2D` でストローク描画
2. ピクセルを走査して不透明点を抽出
3. **最近傍ソート**で連続パスに並べ替え（貪欲法）
4. `points` に流し込み → 既存の波形変換へ

> これは「SVG → 点列」の素朴な実装。**ベクター情報を一度ラスタライズして点を拾い直している**ため、パスの構造（ベジェ等）は失われる。auxvioではここを作り直す価値が大きい。

## auxvio に向けた学び

### 継承すべきもの
- **弧長等間隔リサンプリング**: 描画→波形の変換として実績がある。そのまま使える
- **L=X / R=Y のステレオバッファ + playbackRateでピッチ制御**: シンプルで低レイテンシ
- **スロット/パターンバンクの二層**: ライブ演奏での即時切替に有効
- **リアルタイム反映**: `onMouseMove` ごとに波形再計算 → 即発音、の即応性

### 作り直すべきもの（auxvioの新規性に直結）
- **「点列」しか持っていない**: 円を描いても「点の集まり」で、円という構造情報がない  
  → **逆変換（点列→コード）の足がかりがゼロ**。ここが今回の主戦場
- **SVGをラスタライズして点を拾う**実装: ベクター構造を捨てている  
  → ベジェ/プリミティブを保持するデータモデルが必要
- **コードという軸が存在しない**: 完全に映像↔音の一方向ツール
- ビルドレスなグローバル結合 → TS + モジュール構成へ

## baku89エコシステムとの既存接点

`unim-search` が既に baku89 の Unim API（`s.baku89.com/unim`）を使用している。Glisp も baku89 作。**auxvio は当初から baku89 のツール群と縁がある**。連携・参照の相談余地あり。
