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
import {
  ccToValue,
  keyToNote,
  midiNoteToFreq,
  parseMidiMessage,
} from './input/midi'
import {
  CurveValue,
  makePenStrokeCurve,
  makeSuperposeCurve,
} from './curve/CurveValue'
import { BEZIER_FIT_TOLERANCE } from './recognize/recognize'
import { fitBezier } from './recognize/bezierFit'
import { canvasToNorm, normToCanvas } from './render/projection'
import { drawScope } from './render/scope'
import {
  ensureSuperposeTerm,
  setAssignmentInCode,
  setBindingExpr,
  upsertBindingBefore,
  wrapBinding,
} from './session/codeEdit'
import {
  deserializeSession,
  serializeSession,
} from './session/sessionFile'
import { Sketch } from './session/Sketch'
import {
  type Anchor,
  corner,
  penPathCode,
  polybezierToAnchors,
  smooth,
} from './tools/penTool'

// ドキュメント構造（3層）:
//  - `shape`  : 先頭プリミティブ（形状ツール/つまみが編集）
//  - `sketch` : 編集可能パス path0… を集めるフラットな合成（鉛筆/ペンが追記）
//  - `out`    : 描画・発音の対象。変形ツールは out を非破壊ラッパで包む（sketch を壊さない）
const INITIAL_CODE = `r = 0.5
speed = 1
freq = 220
shape = (circle [0 0] r speed 0)
sketch = (superpose shape)
out = sketch`

/** 描画・発音の対象（変形ラッパの最終出力）。 */
const DOC = 'out'
/** 鉛筆/ペンが編集するフラットな合成束縛。 */
const COMPOSITE = 'sketch'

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
  autosave() // 変更のたびブラウザに自動保存（クラッシュ復帰用）
}

/** 現在の合成曲線で描画・発音・つまみ位置・canonical を同期する。 */
function refresh(): void {
  const curve = sketch.getCurve(DOC)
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

  // ペン/選択ツール時はアンカー/ハンドルを重ねて表示（描画後に上書き）
  overlayAnchors()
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

// --- 変形ツール → out を非破壊ラッパで包む（変形ツリー）---
// 元の式（shape/sketch/つまみ）は中に残り、変形だけが合成される。reset で out=sketch に戻す。
const TRANSFORM_WRAP: Record<string, [string, string]> = {
  mirror: ['(mirror ', ' 0)'],
  rotate: ['(rotate ', ' 0.08)'],
  repeat: ['(repeat ', ' 6)'],
  twist: ['(twist ', ' 1.5)'],
  scale: ['(scale ', ' 0.8 0.8)'],
}
const transformTools = $<HTMLDivElement>('#transformTools')
transformTools.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('button')
  if (!btn?.dataset.transform) return
  const name = btn.dataset.transform
  if (name === 'reset') {
    codeEl.value = setBindingExpr(codeEl.value, DOC, COMPOSITE)
  } else {
    const wrap = TRANSFORM_WRAP[name]
    if (!wrap) return
    codeEl.value = wrapBinding(codeEl.value, DOC, wrap[0], wrap[1])
  }
  runProgram(codeEl.value)
})

// ===== ツール（鉛筆＝フリーハンド / ペン＝手動ベジェ / 選択＝点を編集）=====
type Tool = 'pencil' | 'pen' | 'select'
const drawTools = $<HTMLDivElement>('#drawTools')
const recogEl = $<HTMLDivElement>('#recog')
let tool: Tool | null = null

// 鉛筆（フリーハンド）状態
let drawing = false
let stroke: [number, number][] = []
// 描画開始時点の合成曲線（既にコミット済みの全図形）。描画中もこれと合成＝「既存＋いま描く線」。
let baseCurve: CurveValue | null = null
let liveAudioAt = 0
const LIVE_AUDIO_INTERVAL_MS = 50

// 編集可能なパス群。鉛筆もペンも同じアンカー列モデルに収束し、コードの path0,path1,… 束縛になる。
// JS 側のアンカー列が幾何の真実で、選択ツールはどのパスのアンカーでも編集できる。
let paths: Anchor[][] = []
let activePath: number | null = null // ペンが今構築中のパス（ツール切替で新規）
let penDownAt: [number, number] | null = null // ペン: クリック地点（ドラッグ＝ハンドル生成）
let dragTarget: { path: number; index: number; kind: 'anchor' | 'in' | 'out' } | null =
  null
const HIT_RADIUS_PX = 9

const TOOL_LABEL: Record<Tool, string> = {
  pencil: '鉛筆（フリーハンド→ベジェ。後で選択ツールで編集可）',
  pen: 'ペン（クリック=角 / ドラッグ=なめらか）',
  select: '選択（どのパスのアンカー/ハンドルもドラッグ編集）',
}

/** 既存の合成 ＋ 描画中ストローク を合成したライブ曲線。 */
function liveComposite(): CurveValue {
  const s = makePenStrokeCurve(stroke)
  return baseCurve ? makeSuperposeCurve([baseCurve, s]) : s
}

function pointFromEvent(e: PointerEvent): [number, number] {
  const rect = canvas.getBoundingClientRect()
  // 表示サイズ→内部解像度へスケールしてから正規化
  const px = ((e.clientX - rect.left) / rect.width) * canvas.width
  const py = ((e.clientY - rect.top) / rect.height) * canvas.height
  return canvasToNorm(px, py, canvas.width, canvas.height)
}

/** 描画中のライブ発音（粘土をこねる感覚＝描いた瞬間に音が追従）。スロットル付き。 */
function updateLiveAudio(curve: CurveValue): void {
  const now = performance.now()
  if (now - liveAudioAt < LIVE_AUDIO_INTERVAL_MS) return
  liveAudioAt = now
  engine.update(compileToStereo(curve, RESOLUTION))
}

/** 全パスをコードの path0,path1,… 束縛に書き出し（sketch の前に積む）、sketch に載せて再評価。 */
function commitPaths(): void {
  let code = codeEl.value
  paths.forEach((anchors, i) => {
    code = upsertBindingBefore(code, `path${i}`, penPathCode(anchors), COMPOSITE)
    code = ensureSuperposeTerm(code, COMPOSITE, `path${i}`)
  })
  codeEl.value = code
  runProgram(code)
}

/** ペン/選択ツール時、全パスのアンカーとハンドルを描画の上に重ねる。 */
function overlayAnchors(): void {
  if (tool !== 'pen' && tool !== 'select') return
  const { width, height } = canvas
  for (const anchors of paths) {
    for (const a of anchors) {
      const [ax, ay] = normToCanvas(a.p[0], a.p[1], width, height)
      for (const h of [a.handleOut, a.handleIn]) {
        if (h[0] === 0 && h[1] === 0) continue
        const [hx, hy] = normToCanvas(a.p[0] + h[0], a.p[1] + h[1], width, height)
        ctx2d.strokeStyle = 'rgba(255,255,255,0.45)'
        ctx2d.lineWidth = 1
        ctx2d.beginPath()
        ctx2d.moveTo(ax, ay)
        ctx2d.lineTo(hx, hy)
        ctx2d.stroke()
        ctx2d.fillStyle = '#ffcc00'
        ctx2d.beginPath()
        ctx2d.arc(hx, hy, 4, 0, Math.PI * 2)
        ctx2d.fill()
      }
      ctx2d.fillStyle = '#ffffff'
      ctx2d.fillRect(ax - 3, ay - 3, 6, 6)
    }
  }
}

/** 選択ツールの当たり判定（全パス横断・ハンドル優先、次にアンカー）。 */
function hitTest(p: [number, number]): typeof dragTarget {
  const { width, height } = canvas
  const [ex, ey] = normToCanvas(p[0], p[1], width, height)
  for (let pi = 0; pi < paths.length; pi++) {
    const anchors = paths[pi]
    for (let i = 0; i < anchors.length; i++) {
      const a = anchors[i]
      for (const kind of ['out', 'in'] as const) {
        const h = kind === 'out' ? a.handleOut : a.handleIn
        if (h[0] === 0 && h[1] === 0) continue
        const [hx, hy] = normToCanvas(a.p[0] + h[0], a.p[1] + h[1], width, height)
        if (Math.hypot(ex - hx, ey - hy) <= HIT_RADIUS_PX) {
          return { path: pi, index: i, kind }
        }
      }
      const [ax, ay] = normToCanvas(a.p[0], a.p[1], width, height)
      if (Math.hypot(ex - ax, ey - ay) <= HIT_RADIUS_PX) {
        return { path: pi, index: i, kind: 'anchor' }
      }
    }
  }
  return null
}

/** 選択ドラッグを該当パスに反映（アンカー移動／対称ハンドル編集）。 */
function applyDrag(t: NonNullable<typeof dragTarget>, p: [number, number]): void {
  const anchors = paths[t.path]
  const a = anchors[t.index]
  if (t.kind === 'anchor') {
    anchors[t.index] = { ...a, p } // ハンドルは相対なので一緒に動く
    return
  }
  const h: [number, number] = [p[0] - a.p[0], p[1] - a.p[1]]
  const mirror: [number, number] = [0 - h[0], 0 - h[1]]
  anchors[t.index] =
    t.kind === 'out'
      ? { ...a, handleOut: h, handleIn: mirror }
      : { ...a, handleIn: h, handleOut: mirror }
}

// ツール選択
drawTools.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest('button')
  if (!btn?.dataset.tool) return
  const t = btn.dataset.tool as Tool
  tool = tool === t ? null : t
  for (const b of drawTools.querySelectorAll('button')) {
    b.style.background = b.dataset.tool === tool ? '#004a52' : ''
  }
  canvas.style.cursor = tool ? 'crosshair' : 'default'
  drawing = false
  penDownAt = null
  dragTarget = null
  activePath = null // ペンを選び直すたびに新しいパスを始める
  recogEl.textContent = tool ? TOOL_LABEL[tool] : 'ツール未選択'
  refresh()
})

canvas.addEventListener('pointerdown', async (e) => {
  if (!tool) return
  const p = pointFromEvent(e)
  canvas.setPointerCapture(e.pointerId)
  if (tool === 'pencil') {
    drawing = true
    stroke = [p]
    baseCurve = sketch.getCurve(DOC) // コミット済み全図形を土台に
    await engine.ensureStarted()
    engine.play(compileToStereo(liveComposite(), RESOLUTION))
    playBtn.textContent = '■ stop'
    liveAudioAt = performance.now()
  } else if (tool === 'pen') {
    if (activePath === null) {
      paths.push([])
      activePath = paths.length - 1
    }
    paths[activePath].push(corner(p)) // まず角として置く（ドラッグでなめらかに）
    penDownAt = p
    commitPaths()
  } else if (tool === 'select') {
    dragTarget = hitTest(p)
  }
})

canvas.addEventListener('pointermove', (e) => {
  if (!tool) return
  const p = pointFromEvent(e)
  if (tool === 'pencil') {
    if (!drawing) return
    stroke.push(p)
    const live = liveComposite()
    drawScope(ctx2d, live) // 軽い直接描画（鉛筆はアンカー無し）
    updateLiveAudio(live)
  } else if (tool === 'pen') {
    if (penDownAt === null || activePath === null) return
    const d: [number, number] = [p[0] - penDownAt[0], p[1] - penDownAt[1]]
    const anchors = paths[activePath]
    anchors[anchors.length - 1] = smooth(penDownAt, d)
    commitPaths()
  } else if (tool === 'select') {
    if (!dragTarget) return
    applyDrag(dragTarget, p)
    commitPaths()
  }
})

canvas.addEventListener('pointerup', () => {
  if (!tool) return
  if (tool === 'pencil') {
    if (!drawing) return
    drawing = false
    if (stroke.length < 3) {
      recogEl.textContent = '点が少なすぎます'
      return
    }
    // 鉛筆の既定: ストロークをベジェにフィット→ 編集可能なパスとして登録（後で選択編集可）。
    const cps = fitBezier(stroke, BEZIER_FIT_TOLERANCE)
    if (cps.length < 4) {
      recogEl.textContent = '短すぎてフィットできません'
      return
    }
    paths.push(polybezierToAnchors(cps))
    commitPaths()
    recogEl.textContent = `path${paths.length - 1} を追加（選択ツールで編集可）`
  } else if (tool === 'pen') {
    penDownAt = null
    const count = activePath === null ? 0 : paths[activePath].length
    recogEl.textContent = `ペン: ${count} アンカー`
  } else if (tool === 'select') {
    dragTarget = null
  }
})

// ===== セッション（保存・読込・復元・全画面）=====
// ドキュメントの真実はコード。加えて編集中パス(paths)も保存して、読込後も描いた線を再編集可能に。
const sessionTools = $<HTMLDivElement>('#sessionTools')
const fileInput = $<HTMLInputElement>('#fileInput')
const sessionMsg = $<HTMLDivElement>('#sessionMsg')
const LOCAL_KEY = 'auxvio-session'

function currentSessionJson(): string {
  return serializeSession({ code: codeEl.value, paths })
}

/** 変更のたびブラウザに自動保存（クラッシュ復帰用・容量超過は無視）。 */
function autosave(): void {
  try {
    localStorage.setItem(LOCAL_KEY, currentSessionJson())
  } catch {
    /* localStorage 不可は無視 */
  }
}

/** JSON からセッションを読み込む（コード＋パス復元→再評価）。不正なら throw。 */
function loadSessionJson(json: string): void {
  const data = deserializeSession(json)
  codeEl.value = data.code
  paths = data.paths
  runProgram(codeEl.value)
}

function downloadSession(): void {
  const blob = new Blob([currentSessionJson()], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  a.download = `auxvio-${stamp}.json`
  a.click()
  URL.revokeObjectURL(url)
  sessionMsg.textContent = '保存しました（ダウンロード）'
}

sessionTools.addEventListener('click', async (e) => {
  const action = (e.target as HTMLElement).closest('button')?.dataset.session
  if (!action) return
  if (action === 'save') {
    downloadSession()
  } else if (action === 'open') {
    fileInput.click()
  } else if (action === 'restore') {
    const json = localStorage.getItem(LOCAL_KEY)
    if (!json) {
      sessionMsg.textContent = 'ブラウザに保存がありません'
      return
    }
    try {
      loadSessionJson(json)
      sessionMsg.textContent = 'ブラウザから復元しました'
    } catch (err) {
      sessionMsg.textContent = err instanceof Error ? err.message : String(err)
    }
  } else if (action === 'fullscreen') {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await canvas.requestFullscreen()
  }
})

fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => {
    try {
      loadSessionJson(String(reader.result))
      sessionMsg.textContent = `開きました: ${file.name}`
    } catch (err) {
      sessionMsg.textContent = err instanceof Error ? err.message : String(err)
    }
  }
  reader.readAsText(file)
  fileInput.value = '' // 同じファイルを連続で開けるように
})

// --- 再生/停止 ---
playBtn.addEventListener('click', async () => {
  await engine.ensureStarted()
  if (engine.isPlaying) {
    engine.stop()
    playBtn.textContent = '▶ play'
  } else {
    const curve = sketch.getCurve(DOC)
    if (curve) engine.play(compileToStereo(curve, RESOLUTION))
    playBtn.textContent = '■ stop'
  }
})

// ===== 演奏入力（MIDI ＋ PCキーボード）=====
// モノフォニック: 押されているノートのうち最も高い音で発音。離して全部離れたら停止。
const midiBtn = $<HTMLButtonElement>('#midiBtn')
const inputMsg = $<HTMLDivElement>('#inputMsg')
const heldNotes = new Set<number>()

/** ノートの周波数をコード(freq)に書き戻し、発音を確保（演奏＝三すくみに合流）。 */
async function setFreqFromNote(note: number): Promise<void> {
  codeEl.value = setAssignmentInCode(codeEl.value, 'freq', midiNoteToFreq(note))
  runProgram(codeEl.value)
  await engine.ensureStarted()
  if (!engine.isPlaying) {
    const curve = sketch.getCurve(DOC)
    if (curve) engine.play(compileToStereo(curve, RESOLUTION))
    playBtn.textContent = '■ stop'
  }
}

async function noteOn(note: number): Promise<void> {
  heldNotes.add(note)
  await setFreqFromNote(Math.max(...heldNotes))
}

function noteOff(note: number): void {
  heldNotes.delete(note)
  if (heldNotes.size === 0) {
    engine.stop()
    playBtn.textContent = '▶ play'
  } else {
    void setFreqFromNote(Math.max(...heldNotes))
  }
}

/** CC1(モジュレーション)→ r つまみ。 */
function controlChange(controller: number, value: number): void {
  if (controller !== 1) return
  const r = ccToValue(value, 0, 1)
  codeEl.value = setAssignmentInCode(codeEl.value, 'r', r)
  runProgram(codeEl.value)
}

// --- PCキーボード演奏（コード欄編集中は無効）---
window.addEventListener('keydown', (e) => {
  if (e.repeat || document.activeElement === codeEl) return
  const note = keyToNote(e.key)
  if (note === null) return
  e.preventDefault()
  void noteOn(note)
})
window.addEventListener('keyup', (e) => {
  const note = keyToNote(e.key)
  if (note !== null) noteOff(note)
})

// --- Web MIDI ---
interface MidiMessageLike {
  readonly data: Uint8Array | number[]
}
interface MidiInputLike {
  onmidimessage: ((e: MidiMessageLike) => void) | null
}
interface MidiAccessLike {
  inputs: { values(): IterableIterator<MidiInputLike> }
  onstatechange: (() => void) | null
}

function onMidi(e: MidiMessageLike): void {
  const ev = parseMidiMessage(e.data)
  if (!ev) return
  if (ev.type === 'noteOn') void noteOn(ev.note)
  else if (ev.type === 'noteOff') noteOff(ev.note)
  else controlChange(ev.controller, ev.value)
}

midiBtn.addEventListener('click', async () => {
  const req = (
    navigator as unknown as {
      requestMIDIAccess?: () => Promise<MidiAccessLike>
    }
  ).requestMIDIAccess
  if (!req) {
    inputMsg.textContent = 'このブラウザは Web MIDI 非対応（キーボードは使えます）'
    return
  }
  try {
    await engine.ensureStarted() // ボタン押下＝ユーザー操作で AudioContext 起動
    const access = await req.call(navigator)
    const attach = (): void => {
      for (const input of access.inputs.values()) input.onmidimessage = onMidi
    }
    attach()
    access.onstatechange = attach
    inputMsg.textContent = 'MIDI 接続済み（ノート→音程／CC1→r）'
  } catch {
    inputMsg.textContent = 'MIDI 利用不可（権限拒否など）'
  }
})

// --- 初期化 ---
codeEl.value = INITIAL_CODE
runProgram(INITIAL_CODE)
