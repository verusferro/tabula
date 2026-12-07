// SPDX-License-Identifier: MPL-2.0
// Ported from github.com/inkadra/inkadra apps/clipper/src/clip.ts for Notak's /api/arrivee.
import type { ArriveeResult, NotakApi } from './api.ts'
import { ClipperError } from './errors.ts'
import { type PageImageOption, pickImages } from './page-images.ts'
import { collectImagesInPage, readSelectionInPage } from './page-scripts.ts'
import type { BoardRef } from './storage.ts'

/** What can be saved: a link card, a note (selection) or an image. */
export type ClipContent =
  | { kind: 'link'; url: string; title?: string; sourceUrl?: string }
  | { kind: 'text'; text: string; sourceUrl?: string }
  | { kind: 'image'; srcUrl: string; sourceUrl?: string }

export interface ClipTarget {
  /** Empty string = omit `tableau` so the item lands in Home's unsorted tray. */
  boardId: string
  note?: string
}

/** Ways to get the bytes of an image, tried in order until one answers. */
export type ImageFetcher = (srcUrl: string) => Promise<Blob | null>

export interface ClipDeps {
  api: NotakApi
  imageFetchers: ImageFetcher[]
}

const MAX_TEXT = 20_000
const MAX_NOTE = 2_000

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'image/heic': 'heic',
  'image/bmp': 'bmp',
}

/** The selection in a tab's main frame, for the note. Empty on pages that refuse scripts. */
export async function readTabSelection(tabId: number): Promise<string> {
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId },
      injectImmediately: true,
      func: readSelectionInPage,
      args: [MAX_NOTE],
    })
    return injection?.result ?? ''
  } catch {
    return ''
  }
}

/** The pictures of a tab's main frame worth saving. Empty on pages that refuse scripts. */
export async function readTabImages(tabId: number): Promise<PageImageOption[]> {
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId },
      injectImmediately: true,
      func: collectImagesInPage,
    })
    return injection?.result ? pickImages(injection.result.images, injection.result.baseUrl) : []
  } catch {
    return []
  }
}

/** Only http(s) pages can be saved as links; chrome:// and file:// are dropped. */
export function webUrl(value: string | undefined): string | undefined {
  if (!value) return undefined
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : undefined
  } catch {
    return undefined
  }
}

export function imageFilename(srcUrl: string, type: string): string {
  const ext = EXTENSIONS[type.split(';')[0]?.trim().toLowerCase() ?? ''] ?? 'jpg'
  try {
    const url = new URL(srcUrl)
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      const last = decodeURIComponent(url.pathname.split('/').pop() ?? '')
      const clean = last.replace(/[^\w.\- ]+/g, '').slice(0, 120)
      if (/\.[a-z0-9]{2,5}$/i.test(clean)) return clean
      if (clean) return `${clean}.${ext}`
    }
  } catch {
    // Fall through to the generic name.
  }
  return `image.${ext}`
}

async function fetchImage(fetchers: ImageFetcher[], srcUrl: string): Promise<Blob | null> {
  for (const fetcher of fetchers) {
    try {
      const blob = await fetcher(srcUrl)
      if (blob && blob.size > 0) return blob
    } catch (err) {
      if (err instanceof ClipperError) throw err
    }
  }
  return null
}

export async function saveClip(deps: ClipDeps, target: ClipTarget, content: ClipContent): Promise<ArriveeResult> {
  const tableau = target.boardId || undefined
  const note = target.note?.trim().slice(0, MAX_NOTE)

  if (content.kind === 'link') {
    const url = webUrl(content.url)
    if (!url) throw new ClipperError('bad_request', 'Only web pages can be saved as links.')
    const titre = content.title?.trim().slice(0, 500)
    return deps.api.clip({
      url,
      ...(titre ? { titre } : {}),
      ...(note ? { texte: note } : {}),
      ...(tableau ? { tableau } : {}),
    })
  }

  if (content.kind === 'text') {
    const texte = content.text.trim().slice(0, MAX_TEXT)
    if (!texte) throw new ClipperError('bad_request', 'The selection is empty.')
    const url = webUrl(content.sourceUrl)
    return deps.api.clip({
      texte,
      ...(url ? { url } : {}),
      ...(tableau ? { tableau } : {}),
    })
  }

  // Images: fetch bytes in-browser first (using page cookies/Referer) to avoid hotlink blocks & SSRF.
  const blob = await fetchImage(deps.imageFetchers, content.srcUrl)
  if (blob) {
    const url = webUrl(content.sourceUrl)
    return deps.api.clipFile(
      {
        ...(tableau ? { tableau } : {}),
        ...(url ? { url } : {}),
        ...(note ? { texte: note } : {}),
      },
      blob,
      imageFilename(content.srcUrl, blob.type),
    )
  }
  const url = webUrl(content.srcUrl)
  if (!url) throw new ClipperError('bad_request', 'The image could not be read.')
  return deps.api.clip({
    url,
    ...(tableau ? { tableau } : {}),
  })
}

/** Address of a board in the Notak web app. */
export function boardUrl(serverUrl: string, board: Pick<BoardRef, 'id'>): string {
  const base = serverUrl.replace(/\/+$/, '')
  return board.id ? `${base}/t/${encodeURIComponent(board.id)}` : `${base}/`
}
