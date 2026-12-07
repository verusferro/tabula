// SPDX-License-Identifier: MPL-2.0
import { describe, expect, it, vi } from 'vitest'
import { NotakApi } from './api.ts'
import { ClipperError } from './errors.ts'

function jsonRes(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

describe('NotakApi', () => {
  it('lists editable canvases via GET /api/arrivee/tableaux with Bearer auth', async () => {
    const fetchMock = vi.fn(async () => jsonRes([{ id: 'b1', titre: 'Combat', parent: null }]))
    const api = new NotakApi({ baseUrl: 'https://note.example.com/', token: 'nk_abc', fetch: fetchMock })
    const list = await api.tableaux()
    expect(list).toEqual([{ id: 'b1', titre: 'Combat', parent: null }])
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://note.example.com/api/arrivee/tableaux')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer nk_abc')
    expect(init.credentials).toBe('omit')
  })

  it('posts JSON clips and multipart image clips with field name "image"', async () => {
    const fetchMock = vi.fn(async () => jsonRes({ ajoutes: 1 }, 201))
    const api = new NotakApi({ baseUrl: 'https://note.example.com', token: 'nk_abc', fetch: fetchMock })
    expect(await api.clip({ url: 'https://a.test', titre: 'Ref', tableau: 'b1' })).toEqual({ ajoutes: 1 })
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' })
    expect(await api.clipFile({ tableau: 'b1', url: 'https://a.test' }, blob, 'art.png')).toEqual({ ajoutes: 1 })
    const [, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit]
    const form = init.body as FormData
    expect(form.get('tableau')).toBe('b1')
    expect(form.get('url')).toBe('https://a.test')
    expect((form.get('image') as File).name).toBe('art.png')
  })

  it('maps 401, 403 tableau_interdit, 413, 415, 429 retry-after, and 500 clip_unconfirmed', async () => {
    const cases: [Response, string][] = [
      [jsonRes({ code: 'jeton_invalide' }, 401), 'unauthorized'],
      [jsonRes({ code: 'tableau_interdit' }, 403), 'forbidden'],
      [jsonRes({}, 413), 'too_large'],
      [jsonRes({}, 415), 'unsupported_media'],
      [jsonRes({}, 429, { 'retry-after': '42' }), 'rate_limited'],
      [jsonRes({}, 500), 'clip_unconfirmed'],
    ]
    for (const [res, kind] of cases) {
      const api = new NotakApi({ baseUrl: 'https://note.example.com', token: 'nk_abc', fetch: async () => res })
      try {
        await api.clip({ texte: 'hi' })
        expect.unreachable()
      } catch (err) {
        expect(err).toBeInstanceOf(ClipperError)
        expect((err as ClipperError).kind).toBe(kind)
        if (kind === 'rate_limited') expect((err as ClipperError).retryAfter).toBe(42)
      }
    }
  })
})
