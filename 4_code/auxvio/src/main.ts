/**
 * main — Phase 2 縦切りスライス「円1個で三すくみ貫通」のアプリ配線。
 *
 * 三すくみ:
 * - コード（textarea）→ Sketch.run → 曲線 → 描画＆発音
 * - つまみ（r/freq）→ setParam → 曲線 → 描画＆発音、かつ canonical AST に反映
 * - canonical AST 表示が GUI 操作を映す（GUI→コード）
 *
 * DOM/AudioContext 依存のため自動テスト対象外。`npm run dev` で手動確認する。
 * 純粋計算（波形/ピッチ/座標変換）は *.test.ts でカバー済み。
 */
import { AudioEngine } from './audio/AudioEngine'
import { compileToStereo } from './audio/waveform'
import { drawScope } from './render/scope'
import { setAssignmentInCode, setBindingExpr } from './session/codeEdit'
import { Sketch } from './session/Sketch'

const INITIAL_CODE = `r = 0.5
speed = 1
freq = 220
shape = (circle [0 0] r speed 0)`

/**
 * 形状ツールが生成する shape 式テンプレート（構成的双方向＝曖昧性ゼロ）。
 * すべて r 束縛をサイズに使うので、つまみ r が形を超えて意味を保つ。
 */
const SHAPE_TEMPLATES: Record<string, string> = {
  circle: '(circle [0 0] r speed 0)',
  triangle: '(triangle [0 0] r 0)',
  rect: '(rect [0 0] r r)',
  ngon: '(ngon [0 0] r 5 0)',
  line: '(line [(- 0 r) 0] [r 0])',
}

const RESOLUTION = 512

const $ = <T extends HTMLElement>(sel: string): T => {
  const el = document.querySelector<T>(sel)
  if (!el) throw new Error(`missing element: ${sel}`)
  return el
}

const codeEl = $<HTMLTextAreaElement>('#code')
const canonicalEl = $<HTMLPreElement>('#canonical')
const statusEl = $<HTMLDivElement>('#status')
const rKnob = $<HTMLInputElement>('#r')
const rOut = $<HTMLOutputElement>('#rOut')
const freqSlider = $<HTMLInputElement>('#freq')
const freqOut = $<HTMLOutputElement>('#freqOut')
const playBtn = $<HTMLButtonElement>('#play')
const canvas = $<HTMLCanvasElement>('#scope')
const ctx2d = canvas.getContext('2d')!

const sketch = new Sketch()
const engine = new AudioEngine()

/** プログラム全体（複数行）を行ごとに評価する。 */
function runProgram(src: string): void {
  const errors: string[] = []
  for (const line of src.split('\n')) {
    if (line.trim() === '') continue
    const res = sketch.run(line)
    if (!res.ok) errors.push(...res.errors)
  }
  statusEl.textContent = errors.length ? errors.join(' / ') : ''
  refresh()
}

/** 現在の曲線で描画・発音・つまみ位置・canonical を同期する。 */
function refresh(): void {
  const curve = sketch.getCurve('shape')
  drawScope(ctx2d, curve)

  // コード→AudioEngine: freq をコードから読んで反映
  const freq = sketch.getParam('freq')
  if (freq !== null) {
    engine.setFreq(freq)
    if (document.activeElement !== freqSlider) {
      freqSlider.value = String(freq)
      freqOut.textContent = String(freq)
    }
  }
  if (curve) engine.update(compileToStereo(curve, RESOLUTION))

  // コード→GUI: r の現在値をつまみに反映（つまみ操作中は触らない）
  const r = sketch.getParam('r')
  if (r !== null && document.activeElement !== rKnob) {
    rKnob.value = String(r)
    rOut.textContent = r.toFixed(2)
  }
  // GUI/コード→canonical AST 表示
  canonicalEl.textContent = sketch.code()
}

// --- コード編集 → 三すくみ ---
codeEl.addEventListener('input', () => runProgram(codeEl.value))

// --- つまみ r → 三すくみ（GUI→コード/映像/音）---
// つまみは「コード欄の r 行を書き換える」→ 全体を再評価。コードが単一の真実。
rKnob.addEventListener('input', () => {
  const v = Number(rKnob.value)
  rOut.textContent = v.toFixed(2)
  codeEl.value = setAssignmentInCode(codeEl.value, 'r', v)
  runProgram(codeEl.value)
})

// --- freq（ピッチ）→ 三すくみ（GUI→コード/音）---
freqSlider.addEventListener('input', () => {
  const f = Number(freqSlider.value)
  freqOut.textContent = String(f)
  codeEl.value = setAssignmentInCode(codeEl.value, 'freq', f)
  runProgram(codeEl.value)
})

// --- 形状ツール → 三すくみ（GUI→コード/映像/音）---
// ツールを押すと shape 行の式を差し替える。逆変換問題を回避する構成的トラック。
const shapeTools = $<HTMLDivElement>('#shapeTools')
shapeTools.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('button')
  if (!btn) return
  const name = btn.dataset.shape
  if (!name) return
  const expr = SHAPE_TEMPLATES[name]
  if (!expr) return
  codeEl.value = setBindingExpr(codeEl.value, 'shape', expr)
  runProgram(codeEl.value)
})

// --- 再生/停止 ---
playBtn.addEventListener('click', async () => {
  await engine.ensureStarted()
  if (engine.isPlaying) {
    engine.stop()
    playBtn.textContent = '▶ play'
  } else {
    const curve = sketch.getCurve('shape')
    if (curve) engine.play(compileToStereo(curve, RESOLUTION))
    playBtn.textContent = '■ stop'
  }
})

// --- 初期化 ---
codeEl.value = INITIAL_CODE
runProgram(INITIAL_CODE)
