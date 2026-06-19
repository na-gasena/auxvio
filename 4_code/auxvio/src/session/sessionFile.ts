/**
 * session/sessionFile — セッションの保存形式（純粋・テスト可能）。
 *
 * ドキュメントの真実はコード文字列。加えて、鉛筆/ペンで編集中のパス（アンカー列）を
 * 併せて保存すると、読み込み後も「描いた線」をそのまま選択ツールで再編集できる
 * （コードだけだと path0… は評価できても JS 側のアンカー編集状態が失われるため）。
 *
 * DOM（ダウンロード/アップロード/localStorage/フルスクリーン）は main.ts 側。
 */
import type { Anchor } from '../tools/penTool'

export interface SessionData {
  readonly version: 1
  readonly code: string
  readonly paths: Anchor[][]
}

/** 整形済み JSON にする（人間可読・差分しやすい）。 */
export function serializeSession(data: {
  code: string
  paths: Anchor[][]
}): string {
  const out: SessionData = { version: 1, code: data.code, paths: data.paths }
  return JSON.stringify(out, null, 2)
}

/** JSON 文字列を検証して読み込む。壊れていれば例外を投げる（呼び出し側で通知）。 */
export function deserializeSession(json: string): SessionData {
  let parsed: unknown
  try {
    parsed = JSON.parse(json)
  } catch {
    throw new Error('セッションの読み込みに失敗: JSON として不正です')
  }
  if (!isRecord(parsed)) throw new Error('セッションの読み込みに失敗: 形式が不正です')
  if (typeof parsed.code !== 'string') {
    throw new Error('セッションの読み込みに失敗: code がありません')
  }
  const paths = parsed.paths === undefined ? [] : parsePaths(parsed.paths)
  return { version: 1, code: parsed.code, paths }
}

function parsePaths(v: unknown): Anchor[][] {
  if (!Array.isArray(v)) throw new Error('セッションの読み込みに失敗: paths が配列ではありません')
  return v.map((path) => {
    if (!Array.isArray(path)) throw new Error('セッションの読み込みに失敗: path が配列ではありません')
    return path.map(parseAnchor)
  })
}

function parseAnchor(v: unknown): Anchor {
  if (!isRecord(v) || !isVec2(v.p) || !isVec2(v.handleIn) || !isVec2(v.handleOut)) {
    throw new Error('セッションの読み込みに失敗: アンカーの形式が不正です')
  }
  return { p: v.p, handleIn: v.handleIn, handleOut: v.handleOut }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null
}

function isVec2(v: unknown): v is [number, number] {
  return (
    Array.isArray(v) &&
    v.length === 2 &&
    typeof v[0] === 'number' &&
    typeof v[1] === 'number'
  )
}
