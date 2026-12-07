// SPDX-License-Identifier: MPL-2.0
// Ported from github.com/inkadra/inkadra packages/canvas-core/src/resize.test.ts
import { describe, expect, it } from 'vitest'
import { minCardSize, type ResizeCorner, resizeFromCorner } from './resize'

const rect = { x: 100, y: 200, w: 240, h: 180 }
const corners: ResizeCorner[] = ['nw', 'ne', 'sw', 'se']

function opposite(r: typeof rect, corner: ResizeCorner) {
  return {
    x: corner.endsWith('w') ? r.x + r.w : r.x,
    y: corner.startsWith('n') ? r.y + r.h : r.y,
  }
}

describe('corner resize', () => {
  for (const corner of corners) {
    it(`resizes both axes from ${corner} and keeps the opposite corner fixed`, () => {
      const delta = {
        x: corner.endsWith('w') ? -60 : 60,
        y: corner.startsWith('n') ? -30 : 30,
      }
      const next = resizeFromCorner(rect, corner, delta)
      expect(next.w).toBe(300)
      expect(next.h).toBe(210)
      expect(opposite(next, corner)).toEqual(opposite(rect, corner))
    })

    it(`clamps ${corner} at minimum size without flipping or moving the anchor`, () => {
      const next = resizeFromCorner(rect, corner, {
        x: corner.endsWith('w') ? 1000 : -1000,
        y: corner.startsWith('n') ? 1000 : -1000,
      })
      expect(next.w).toBe(80)
      expect(next.h).toBe(40)
      expect(opposite(next, corner)).toEqual(opposite(rect, corner))
    })

    it(`preserves image ratio and caption height when dragging ${corner}`, () => {
      const image = { ...rect, h: 210 }
      const next = resizeFromCorner(
        image,
        corner,
        {
          x: corner.endsWith('w') ? -80 : 80,
          y: corner.startsWith('n') ? -60 : 60,
        },
        { aspectRatio: 4 / 3, fixedHeight: 30 },
      )
      expect(next.w).toBeCloseTo(320)
      expect(next.h).toBeCloseTo(270)
      expect(next.w / (next.h - 30)).toBeCloseTo(4 / 3)
      expect(opposite(next, corner)).toEqual(opposite(image, corner))
    })
  }

  it('responds to either pointer axis for constrained images (growing and shrinking)', () => {
    const options = { aspectRatio: 4 / 3 }
    expect(resizeFromCorner(rect, 'se', { x: 60, y: 0 }, options).w).toBeGreaterThan(rect.w)
    expect(resizeFromCorner(rect, 'se', { x: 0, y: 60 }, options).h).toBeGreaterThan(rect.h)
    expect(resizeFromCorner(rect, 'se', { x: -60, y: 0 }, options).w).toBeLessThan(rect.w)
    expect(resizeFromCorner(rect, 'se', { x: 0, y: -60 }, options).h).toBeLessThan(rect.h)
  })

  it('preserves ratio and minimum content height even past the anchor', () => {
    const next = resizeFromCorner(rect, 'nw', { x: 1000, y: 1000 }, { aspectRatio: 4, fixedHeight: 20 })
    expect(next.w).toBe(160)
    expect(next.h).toBe(60)
    expect(opposite(next, 'nw')).toEqual(opposite(rect, 'nw'))
  })

  it('does not accumulate drift across repeated pointer moves', () => {
    const options = { aspectRatio: 1.5, fixedHeight: 20 }
    const start = { ...rect, h: 180 }
    const next = resizeFromCorner(start, 'nw', { x: -37.25, y: 18.75 }, options)
    expect(next.x + next.w).toBeCloseTo(start.x + start.w)
    expect(next.y + next.h).toBeCloseTo(start.y + start.h)
    expect(resizeFromCorner(start, 'nw', { x: 0, y: 0 }, options)).toEqual(start)
  })

  it('respects maxWidth and unrounded mode for smooth pointer tracking', () => {
    const next = resizeFromCorner(
      { x: 0, y: 0, w: 20, h: 15 },
      'se',
      { x: 2.3, y: 1.7 },
      { minWidth: 4, minHeight: 4, maxWidth: 21.5, round: false },
    )
    expect(next.w).toBe(21.5)
    expect(next.h).toBeCloseTo(16.7)
  })
})

it.each(['nw', 'ne', 'sw', 'se'] as const)('keeps a width-only card top fixed from %s', (corner) => {
  const card = { x: 20, y: 30, w: 320, h: 180 }
  const next = resizeFromCorner(card, corner, { x: 50, y: -200 }, { widthOnly: true })
  expect(next.y).toBe(30)
  expect(next.h).toBe(180)
  expect(next.w).toBe(corner.endsWith('w') ? 270 : 370)
  expect(next.x + next.w).toBe(corner.endsWith('w') ? 340 : 390)
})

it('keeps a card at the minimum width it asks for', () => {
  const card = { x: 100, y: 0, w: 240, h: 70 }
  const options = { widthOnly: true, minWidth: 160 }
  expect(resizeFromCorner(card, 'se', { x: -200, y: 500 }, options)).toEqual({
    x: 100,
    y: 0,
    w: 160,
    h: 70,
  })
})

describe('minimum size by card type', () => {
  it('keeps names readable: 160 wide except pictures and colours', () => {
    expect(minCardSize('image').w).toBe(80)
    expect(minCardSize('color').w).toBe(80)
    expect(minCardSize('nuancier').w).toBe(80)
    for (const type of ['file', 'note', 'link', 'column', 'board', 'map', 'plan'] as const) expect(minCardSize(type).w).toBe(160)
  })

  it('keeps the header and a row of a table', () => {
    const table = minCardSize('table')
    const options = { minWidth: table.w, minHeight: table.h }
    expect(resizeFromCorner(rect, 'se', { x: -1000, y: -1000 }, options)).toEqual({
      ...rect,
      w: 160,
      h: 64,
    })
  })

  it('holds the minimum width on ratio-locked cards', () => {
    const next = resizeFromCorner(rect, 'se', { x: -1000, y: -1000 }, { aspectRatio: 4 / 3, fixedHeight: 60, minWidth: 160 })
    expect(next.w).toBe(160)
    expect(next.h).toBe(180)
  })
})
