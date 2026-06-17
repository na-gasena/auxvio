# 設計: 縦切りスライス「円1個で三すくみ貫通」

> ステータス: Draft（2026-06-16）  
> 関連: [ADR-0001](../adr/0001-shared-representation.md), [ADR-0002](../adr/0002-glisp-embedding.md), [inverse-transform-strategy](inverse-transform-strategy.md)  
> 目的: 最小の機能で「映像↔音↔コード」の全レイヤーを端から端まで通し、設計の穴を早期に発見する。

## ゴール（このスライスの完成条件）

たった一つのプリミティブ **円** について、以下が**すべて双方向**に動く：

1. **コード→映像・音**: `(circle :center [0 0] :r 0.5 :speed 1)` と書くと、画面に円が描かれ、L/R音声でリサージュ円が鳴る
2. **GUI→コード・映像・音**: つまみで `r` を回すと、コードの `:r` が書き換わり、円と音が同時に変わる（構成的双方向 = `setAtPath`）
3. **音→（映像・コード）**: 周波数/振幅の操作が円の大きさ等に反映される（最小でよい）
4. **映像→コード・音（認識トラックの芽）**: 手描きの丸を「円」と認識して `(circle ...)` を生成（別トラック、最後に着手）

> まず 1→2 を通すことを最優先。3,4 は同スライス内の発展。

## データの流れ（1周）

```
        ┌─────────────────────────────────────────────┐
        │  Glisp Session（プロジェクトAST = LetAST）   │
        │  shape = (circle :center [0 0] :r 0.5 ...)  │
        └─────────────────────────────────────────────┘
            │ evaluate                  ▲ setAtPath(["shape","r"], 0.6)
            ▼                           │
   ┌─────────────────┐         ┌─────────────────┐
   │ CurveValue       │         │  GUIつまみ "r"   │
   │ (HostASTで搬送)  │         │  ペン/プリミティブ │
   │ = サンプル点列    │         │  ツール          │
   └─────────────────┘         └─────────────────┘
       │            │
       ▼            ▼
  ┌─────────┐  ┌──────────────────────┐
  │ Canvas  │  │ 曲線→L/Rステレオ波形   │
  │ レンダラ │  │ （弧長等間隔・既存手法）│
  └─────────┘  └──────────────────────┘
                      │
                      ▼
                 Web Audio 発音（XYでリサージュ円）
```

## 必要な実装パーツ（最小）

> 公式ホストAPIの具体的な使い方は [glisp-evaluation-model](../research/glisp-evaluation-model.md) 参照。

### 0. `CurveValue` を Glisp の外部型として宣言
```ts
// auxvio側。CurveValue = パラメトリック関数 t∈[0,1) → (x,y) を内包するクラス
const Curve = g.extern<CurveValue>('Curve', {
  guard: (v): v is CurveValue => v instanceof CurveValue,
  default: EMPTY_CURVE,
  toAst: (c) => c.sourceAst ?? g.call(g.sym('pen-stroke'), /* サンプル点 */),
})
```
`toAst` を持たせることで「Curve値 → コード」の復元（構成的逆変換）が効く。

### 1. 言語側: `circle` プリミティブを prelude に追加
```ts
const env = g.prelude.with({
  circle: g.def(
    g.fn({
      center: g.vector(g.number).meta({ label: 'Center', default: [0, 0] }),
      r:      g.number.meta({ label: 'Radius', default: 0.5, min: 0, max: 1 }),
      speed:  g.number.meta({ label: 'Speed',  default: 1 }),
      phase:  g.number.meta({ label: 'Phase',  default: 0, min: 0, max: 1 }),
    }).returns(Curve),
    (center, r, speed, phase) => makeCircleCurve(center, r, speed, phase)
  ),
})
```
- `.meta({label, default, min, max})` を GUI が読んでノブを自動生成（[要実機確認]）
- 円の定義: `x = cx + r·cos(2π(t·speed + phase))`, `y = cy + r·sin(...)`
- **音響パラメータ(speed/phase)は通常引数に置く**（kwarg）。`MetaAST` はeval透過で値に影響しないため、波形を変える量は引数でなければならない（spec確認済み）

### 2. CurveValue → 波形コンパイラ（auxvio側・TS）
- DLOSy-II の `convertToWaveform` を移植・型付け
- `CurveValue` を N=256（後で可変）でサンプル → `Float32Array waveX/waveY`（-1..1）
- 円はパラメトリック式から直接サンプルできるので、点列ラスタライズ不要（プロトタイプより素直）

### 3. オーディオ: ステレオバッファ発音
- DLOSy-II の `playFreqWithDrawing` を移植
- L=waveX, R=waveY, `loop=true`, `playbackRate`でピッチ
- ライブ用途を見据え、後で AudioWorklet 化を検討（このスライスでは BufferSource で可）

### 4. レンダラ: Canvas2D で円 + XYスコープ表示
- `CurveValue` のサンプル点を線で結ぶ（XY描画）
- まずCanvas2D、後でWebGL/WebGPU（[ADR-0001]の核は不変なので差し替え可能）

### 5. GUI↔Code 同期
- ⚠️ **実装で判明（2026-06-17）**: Glisp の `setAtPath` は `let/record/vec` には降りられるが **`call` の引数には降りられない**（`cannot descend into call`）。よって `setAtPath(["shape","r"], ...)` は不可。
- **採用形**: つまみで動かす値は call 引数に直書きせず**名前付き束縛**にする。
  - プロジェクト: `r = 0.5` / `shape = (circle [0 0] r 1 0)`
  - つまみ `r` の onChange → `session.setBinding("r", lit(value))`
  - 変更後 `session.ast().print()` でコード（canonical AST）を更新（GUI→コード）
  - コードエディタ編集 → 行ごとに `session.evalSrc(src)` → 再評価 → 再描画・再発音
- ⚠️ **発見**: ベクトル等の構造化引数を受ける型は `makeType` の shape を明示する（既定 primitive shape だと静的型チェックで弾かれ既定値に落ちる）。例: `makeType('vec2', isArr, [0,0], {kind:'vector', element: numberType})`

## 設計の穴を炙り出す観点（このスライスで検証したいこと）

- [ ] `HostAST` に `CurveValue` を載せて evaluate → JS値で取り出す往復が成立するか
- [ ] `setAtPath` 後の `print()` が「人が読めるコード」を保つか（ビルダーノードの整形品質）
- [ ] パラメータ変更→再評価→再発音の**レイテンシ**が演奏に耐えるか
- [x] `speed`/`phase` の所在 → **通常引数に確定**（MetaASTはeval透過で値に効かないため。spec確認済み）
- [ ] 円のサンプリング解像度と可聴音質・XY表示の滑らかさのバランス

## スコープ外（このスライスでは作らない）

- 複数プリミティブ、合成（superpose等）
- 認識的逆変換の本実装（芽だけ）
- MIDI/OSC、シーケンサー、エフェクト、プリセット
- WebGL、AudioWorklet（必要が見えたら次スライス）
