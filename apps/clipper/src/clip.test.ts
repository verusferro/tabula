// SPDX-License-Identifier: MPL-2.0
import { describe, expect, it, vi } from 'vitest'
import type { NotakApi } from './api.ts'
import { boardUrl, saveClip } from './clip.ts'

describe('saveClip', () => {
  it('omits tableau when boardId is empty (Home unsorted)', async () => {
    const clip = vi.fn(async () => ({ ajoutes: 1 }))
    const api = { clip, clipFile: vi.fn() } as unknown as NotakApi
    await saveClip({ api, imageFetchers: [] }, { boardId: '' }, { kind: 'link', url: 'https://example.com', title: 'Ex' })
    expect(clip).toHaveBeenCalledWith({ url: 'https://example.com/', titre: 'Ex' })
  })

  it('uploads image bytes via clipFile when fetcher returns a blob', async () => {
    const clipFile = vi.fn(async () => ({ ajoutes: 1 }))
    const api = { clip: vi.fn(), clipFile } as unknown as NotakApi
    const blob = new Blob([new Uint8Array([9, 8, 7])], { type: 'image/webp' })
    await saveClip(
      { api, imageFetchers: [async () => blob] },
      { boardId: 'b42' },
      { kind: 'image', srcUrl: 'https://cdn.example.com/boss.webp', sourceUrl: 'https://art.example.com/p/1' },
    )
    expect(clipFile).toHaveBeenCalledWith(
      { tableau: 'b42', url: 'https://art.example.com/p/1' },
      blob,
      'boss.webp',
    )
  })

  it('builds Notak board URLs for Home and specific boards', () => {
    expect(boardUrl('https://note.example.com/', { id: '' })).toBe('https://note.example.com/')
    expect(boardUrl('https://note.example.com', { id: 'abc123' })).toBe('https://note.example.com/t/abc123')
  })
})
