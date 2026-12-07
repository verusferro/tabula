// SPDX-License-Identifier: MPL-2.0
// Ported from github.com/inkadra/inkadra packages/canvas-core/src/resize.ts

export interface ResizePoint {
  x: number
  y: number
}

export interface ResizeRect {
  x: number
  y: number
  w: number
  h: number
}

export type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se'

export interface ResizeOptions {
  /** Width / height of the scalable content (images); omitted for free resizing. */
  aspectRatio?: number
  widthOnly?: boolean
  /** Caption/border height outside the aspect-constrained content. */
  fixedHeight?: number
  /** Narrowest width where the card's content still reads; default MIN_WIDTH. */
  minWidth?: number
  /** Lowest height of a freely resized card (and content floor for ratio-locked cards); default MIN_HEIGHT. */
  minHeight?: number
  /** Optional upper width bound. */
  maxWidth?: number
  /** Round non-aspect-locked dimensions to integers (default true; pass false for smooth drag before release snap). */
  round?: boolean
}

export const MIN_WIDTH = 80
export const TEXT_MIN_WIDTH = 160
export const MIN_HEIGHT = 40

/**
 * The smallest a resize leaves a card (in Inkadra px units): wide enough for its name to break
 * between words (pictures and colours keep 80), and a table tall enough for its header and a row.
 */
export function minCardSize(type: string): { w: number; h: number } {
  return {
    w: type === 'image' || type === 'color' || type === 'nuancier' ? MIN_WIDTH : TEXT_MIN_WIDTH,
    h: type === 'table' ? 64 : MIN_HEIGHT,
  }
}

/** Resize in world coordinates, keeping the opposite corner stationary even at minimum size. */
export function resizeFromCorner(
  rect: ResizeRect,
  corner: ResizeCorner,
  delta: ResizePoint,
  {
    aspectRatio,
    fixedHeight = 0,
    widthOnly = false,
    minWidth = MIN_WIDTH,
    minHeight = MIN_HEIGHT,
    maxWidth = Infinity,
    round = true,
  }: ResizeOptions = {},
): ResizeRect {
  const west = corner.endsWith('w')
  const north = corner.startsWith('n')
  const desiredW = rect.w + (west ? -delta.x : delta.x)
  const desiredH = rect.h + (north ? -delta.y : delta.y)
  let w: number
  let h: number
  if (aspectRatio && Number.isFinite(aspectRatio) && aspectRatio > 0) {
    // Project the pointer onto the constrained diagonal: either pointer axis can resize.
    const projected = (desiredW * aspectRatio ** 2 + (desiredH - fixedHeight) * aspectRatio) / (aspectRatio ** 2 + 1)
    w = Math.min(maxWidth, Math.max(minWidth, minHeight * aspectRatio, projected))
    h = w / aspectRatio + fixedHeight
  } else {
    const rawW = round ? Math.round(desiredW) : desiredW
    const rawH = round ? Math.round(desiredH) : desiredH
    w = Math.min(maxWidth, Math.max(minWidth, rawW))
    h = widthOnly ? rect.h : Math.max(minHeight, rawH)
  }
  return {
    x: west ? rect.x + rect.w - w : rect.x,
    y: north && !widthOnly ? rect.y + rect.h - h : rect.y,
    w,
    h,
  }
}
