// SPDX-License-Identifier: MPL-2.0
import { describe, expect, it, vi } from 'vitest'
import { createRouter, type Handlers } from './messages.ts'

describe('createRouter', () => {
  it('accepts both chrome-extension:// and moz-extension:// senders for our extension', async () => {
    const handlers = {
      status: vi.fn(async () => ({ connected: true, revoked: false, serverUrl: 'https://x', lastBoard: null })),
      boards: vi.fn(async () => []),
      'save-page': vi.fn(),
      'save-images': vi.fn(),
    } as unknown as Handlers

    for (const url of ['chrome-extension://ext-1/popup.html', 'moz-extension://ext-1/popup.html']) {
      const reply = vi.fn()
      const route = createRouter(handlers, { extensionId: 'ext-1' })
      expect(route({ type: 'status' }, { id: 'ext-1', url }, reply)).toBe(true)
      await Promise.resolve()
      expect(reply).toHaveBeenCalledWith({
        ok: true,
        data: { connected: true, revoked: false, serverUrl: 'https://x', lastBoard: null },
      })
    }
  })

  it('rejects messages from web pages or other extensions', () => {
    const handlers = { status: vi.fn(), boards: vi.fn(), 'save-page': vi.fn(), 'save-images': vi.fn() } as unknown as Handlers
    const route = createRouter(handlers, { extensionId: 'ext-1' })
    expect(route({ type: 'status' }, { id: 'ext-1', url: 'https://evil.test/' }, vi.fn())).toBe(false)
    expect(route({ type: 'status' }, { id: 'other', url: 'chrome-extension://other/popup.html' }, vi.fn())).toBe(false)
  })
})
