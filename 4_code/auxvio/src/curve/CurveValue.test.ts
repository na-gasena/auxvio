import { describe, it, expect } from 'vitest'

import {
  CurveValue,
  makeCircleCurve,
  makeLineCurve,
  makeNgonCurve,
  makePolygonCurve,
  makeRectCurve,
  makeSuperposeCurve,
  makeTriangleCurve,
} from './CurveValue'

describe('makeCircleCurve — パラメトリック円', () => {
  it('t=0 で (cx+r, cy)（位相0・速度1）', () => {
    const c = makeCircleCurve([0, 0], 0.5, 1, 0)
    const [x, y] = c.sample(0)
    expect(x).toBeCloseTo(0.5)
    expect(y).toBeCloseTo(0)
  })

  it('t=0.25 で上端 (cx, cy+r)', () => {
    const c = makeCircleCurve([0, 0], 0.5, 1, 0)
    const [x, y] = c.sample(0.25)
    expect(x).toBeCloseTo(0)
    expect(y).toBeCloseTo(0.5)
  })

  it('t=0.5 で左端 (cx-r, cy)', () => {
    const c = makeCircleCurve([0, 0], 0.5, 1, 0)
    const [x, y] = c.sample(0.5)
    expect(x).toBeCloseTo(-0.5)
    expect(y).toBeCloseTo(0)
  })

  it('中心オフセットが効く', () => {
    const c = makeCircleCurve([0.2, -0.1], 0.3, 1, 0)
    const [x, y] = c.sample(0)
    expect(x).toBeCloseTo(0.5)
    expect(y).toBeCloseTo(-0.1)
  })

  it('phase は開始角をずらす（phase=0.25 で t=0 が上端）', () => {
    const c = makeCircleCurve([0, 0], 0.5, 1, 0.25)
    const [x, y] = c.sample(0)
    expect(x).toBeCloseTo(0)
    expect(y).toBeCloseTo(0.5)
  })

  it('speed は周回数（speed=2 で t=0.25 が一周の半分=左端）', () => {
    const c = makeCircleCurve([0, 0], 0.5, 2, 0)
    const [x, y] = c.sample(0.25)
    expect(x).toBeCloseTo(-0.5)
    expect(y).toBeCloseTo(0)
  })

  it('閉曲線フラグが立つ', () => {
    expect(makeCircleCurve([0, 0], 0.5, 1, 0).closed).toBe(true)
  })

  it('CurveValue は任意の sample 関数で作れる', () => {
    const line = new CurveValue((t) => [t * 2 - 1, 0], false)
    expect(line.sample(0)).toEqual([-1, 0])
    expect(line.sample(1)).toEqual([1, 0])
    expect(line.closed).toBe(false)
  })
})

describe('makePolygonCurve — 弧長比例トラバース（基盤）', () => {
  it('閉じた正方形を等速で辿る（周長4を t で等分）', () => {
    // 一辺1の正方形（周長4）。右下→右上→左上→左下。
    const sq = makePolygonCurve(
      [
        [0.5, -0.5],
        [0.5, 0.5],
        [-0.5, 0.5],
        [-0.5, -0.5],
      ],
      true,
    )
    expect(sq.sample(0)).toEqual([0.5, -0.5]) // 始点
    // t=0.25 → 距離1 → 2番目の頂点（右上）
    const [x1, y1] = sq.sample(0.25)
    expect(x1).toBeCloseTo(0.5)
    expect(y1).toBeCloseTo(0.5)
    // t=0.5 → 距離2 → 3番目の頂点（左上）
    const [x2, y2] = sq.sample(0.5)
    expect(x2).toBeCloseTo(-0.5)
    expect(y2).toBeCloseTo(0.5)
  })

  it('辺の長さに比例して時間を割り当てる（等速＝輝度ムラなし）', () => {
    // 長辺2・短辺の三角形ではなく、横長の長方形で速度の一様性を確認。
    // 幅2・高さ1の長方形を直接頂点指定（周長6）。
    const rectPts: [number, number][] = [
      [1, -0.5],
      [1, 0.5],
      [-1, 0.5],
      [-1, -0.5],
    ]
    const c = makePolygonCurve(rectPts, true)
    // 右辺（長さ1）は周長6のうち 1/6。t=1/6 で右上頂点に到達。
    const [, y] = c.sample(1 / 6)
    expect(y).toBeCloseTo(0.5)
  })

  it('閉曲線は t を周期的に折り返す（t=1 が始点に戻る）', () => {
    const sq = makePolygonCurve(
      [
        [0.5, -0.5],
        [0.5, 0.5],
        [-0.5, 0.5],
        [-0.5, -0.5],
      ],
      true,
    )
    expect(sq.sample(1)[0]).toBeCloseTo(sq.sample(0)[0])
    expect(sq.sample(1)[1]).toBeCloseTo(sq.sample(0)[1])
  })

  it('開いた折れ線は t=1 が終点（折り返さない）', () => {
    const open = makePolygonCurve(
      [
        [0, 0],
        [1, 0],
      ],
      false,
    )
    expect(open.sample(0)).toEqual([0, 0])
    const [x, y] = open.sample(1)
    expect(x).toBeCloseTo(1)
    expect(y).toBeCloseTo(0)
    expect(open.closed).toBe(false)
  })

  it('退化（全点同一）でも例外を出さず始点を返す', () => {
    const deg = makePolygonCurve(
      [
        [0.3, 0.3],
        [0.3, 0.3],
      ],
      true,
    )
    expect(deg.sample(0.4)).toEqual([0.3, 0.3])
  })
})

describe('makeLineCurve — 線分', () => {
  it('始点・中点・終点', () => {
    const l = makeLineCurve([-1, 0], [1, 0])
    expect(l.sample(0)).toEqual([-1, 0])
    const [mx, my] = l.sample(0.5)
    expect(mx).toBeCloseTo(0)
    expect(my).toBeCloseTo(0)
    const [ex, ey] = l.sample(1)
    expect(ex).toBeCloseTo(1)
    expect(ey).toBeCloseTo(0)
  })

  it('開曲線（closed=false）', () => {
    expect(makeLineCurve([0, 0], [1, 1]).closed).toBe(false)
  })
})

describe('makeRectCurve — 中心＋幅高さの長方形', () => {
  it('始点は右下、t=0.25 で右上（一辺1の正方形）', () => {
    const r = makeRectCurve([0, 0], 1, 1)
    expect(r.sample(0)).toEqual([0.5, -0.5])
    const [x, y] = r.sample(0.25)
    expect(x).toBeCloseTo(0.5)
    expect(y).toBeCloseTo(0.5)
  })

  it('中心オフセット・非正方形が効く', () => {
    const r = makeRectCurve([0.1, 0.2], 2, 1)
    // 右下 = 中心 + (w/2, -h/2) = (0.1+1, 0.2-0.5) = (1.1, -0.3)
    expect(r.sample(0)[0]).toBeCloseTo(1.1)
    expect(r.sample(0)[1]).toBeCloseTo(-0.3)
  })

  it('閉曲線', () => {
    expect(makeRectCurve([0, 0], 1, 1).closed).toBe(true)
  })
})

describe('makeNgonCurve — 正多角形（円と同じ中心＋半径パターン）', () => {
  it('sides=4・phase=0 は円と同じく t=0 が右端、t の最初の頂点が上端', () => {
    const sq = makeNgonCurve([0, 0], 0.5, 4, 0)
    expect(sq.sample(0)[0]).toBeCloseTo(0.5)
    expect(sq.sample(0)[1]).toBeCloseTo(0)
    // 4頂点なので最初の頂点遷移は t=0.25 で上端 [0,0.5]
    const [x, y] = sq.sample(0.25)
    expect(x).toBeCloseTo(0)
    expect(y).toBeCloseTo(0.5)
  })

  it('phase が開始角を回す', () => {
    const sq = makeNgonCurve([0, 0], 0.5, 4, 0.25) // 90度回す
    expect(sq.sample(0)[0]).toBeCloseTo(0)
    expect(sq.sample(0)[1]).toBeCloseTo(0.5)
  })

  it('閉曲線', () => {
    expect(makeNgonCurve([0, 0], 0.5, 3, 0).closed).toBe(true)
  })
})

describe('makeSuperposeCurve — 複数曲線の時間的連結（合成ドキュメント）', () => {
  const c0 = makeCircleCurve([0, 0], 0.3, 1, 0)
  const c1 = makeCircleCurve([0.5, 0], 0.2, 1, 0)

  it('N等分スロットで各曲線を順に辿る（N=2）', () => {
    const s = makeSuperposeCurve([c0, c1])
    // 前半 t∈[0,0.5) は c0、後半 t∈[0.5,1) は c1
    expect(s.sample(0)).toEqual(c0.sample(0))
    expect(s.sample(0.25)[0]).toBeCloseTo(c0.sample(0.5)[0])
    expect(s.sample(0.5)[0]).toBeCloseTo(c1.sample(0)[0])
    expect(s.sample(0.75)[0]).toBeCloseTo(c1.sample(0.5)[0])
  })

  it('図形間にブランキング(breaks)を持つ（N-1個）', () => {
    expect(makeSuperposeCurve([c0, c1]).breaks).toEqual([0.5])
    const three = makeSuperposeCurve([c0, c1, c0])
    expect(three.breaks).toEqual([1 / 3, 2 / 3])
  })

  it('入れ子の合成は子のbreaksをスロットに再マップして保持する', () => {
    const inner = makeSuperposeCurve([c0, c1]) // breaks [0.5]
    const outer = makeSuperposeCurve([inner, c0]) // N=2
    // inner はスロット0[0,0.5]: 内部break 0.5→0.25。スロット境界 0.5。
    expect(outer.breaks).toEqual([0.25, 0.5])
  })

  it('曲線1本なら素通し（breaksなし）', () => {
    const s = makeSuperposeCurve([c0])
    expect(s.breaks).toEqual([])
    expect(s.sample(0.3)).toEqual(c0.sample(0.3))
  })

  it('0本なら空曲線', () => {
    const s = makeSuperposeCurve([])
    expect(s.sample(0.5)).toEqual([0, 0])
  })

  it('t を周期的に折り返す', () => {
    const s = makeSuperposeCurve([c0, c1])
    expect(s.sample(1.25)[0]).toBeCloseTo(s.sample(0.25)[0])
  })
})

describe('CurveValue.breaks — 既定は空（後方互換）', () => {
  it('breaks を渡さなければ空配列', () => {
    expect(new CurveValue(() => [0, 0]).breaks).toEqual([])
  })
})

describe('makeTriangleCurve — 正三角形（ngon sides=3 の別名）', () => {
  it('t=0 が右端の頂点、閉曲線', () => {
    const tri = makeTriangleCurve([0, 0], 0.5, 0)
    expect(tri.sample(0)[0]).toBeCloseTo(0.5)
    expect(tri.sample(0)[1]).toBeCloseTo(0)
    expect(tri.closed).toBe(true)
  })

  it('2番目の頂点は120度（左上）', () => {
    const tri = makeTriangleCurve([0, 0], 0.5, 0)
    const [x, y] = tri.sample(1 / 3)
    expect(x).toBeCloseTo(0.5 * Math.cos((2 * Math.PI) / 3))
    expect(y).toBeCloseTo(0.5 * Math.sin((2 * Math.PI) / 3))
  })
})
