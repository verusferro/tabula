// SPDX-License-Identifier: MPL-2.0
// Ported from github.com/inkadra/inkadra apps/clipper/src/messages.ts
import { ClipperError, type SerializedError, serializeError } from './errors.ts'
import type { BoardRef } from './storage.ts'

/** A board in the picker; `depth` indents sub-boards under their parent. */
export interface BoardOption extends BoardRef {
  section: 'recent' | 'boards'
  depth: number
}

export interface Status {
  connected: boolean
  /** The server answered 401: the token was revoked or has expired. */
  revoked: boolean
  serverUrl: string | null
  lastBoard: BoardRef | null
}

export interface SavedClip {
  board: BoardRef
  boardUrl: string
  ajoutes: number
}

export interface SavePageInput {
  board: BoardRef
  url: string
  title?: string
  note?: string
}

export interface SaveImagesInput {
  board: BoardRef
  /** The tab the pictures come from: they are read there first, with its cookies. */
  tabId: number
  sourceUrl?: string
  srcUrls: string[]
}

export interface SavedImages {
  board: BoardRef
  boardUrl: string
  saved: string[]
  failed: { srcUrl: string; error: SerializedError }[]
}

/** Requests the popup and the options page send to the background worker. */
export interface MessageMap {
  status: { request: Record<string, never>; response: Status }
  boards: { request: Record<string, never>; response: BoardOption[] }
  'save-page': { request: SavePageInput; response: SavedClip }
  'save-images': { request: SaveImagesInput; response: SavedImages }
}

export type MessageType = keyof MessageMap
export type Message<K extends MessageType = MessageType> = { type: K } & MessageMap[K]['request']
export type Reply<T> = { ok: true; data: T } | { ok: false; error: SerializedError }

export type Handlers = {
  [K in MessageType]: (message: Message<K>) => Promise<MessageMap[K]['response']>
}

export interface RouterOptions {
  /** Our own extension id: messages from anywhere else are ignored. */
  extensionId: string
  /** Optional base URL from chrome.runtime.getURL('') so both chrome-extension:// and moz-extension:// match. */
  extensionOrigin?: string
  /** Called with every failure, e.g. to forget a revoked token. */
  onError?: (err: unknown) => void | Promise<void>
}

function isMessage(value: unknown): value is Message {
  return typeof value === 'object' && value !== null && typeof (value as Message).type === 'string'
}

function isOwnPage(url: string | undefined, options: RouterOptions): boolean {
  if (!url) return false
  if (options.extensionOrigin && url.startsWith(options.extensionOrigin)) return true
  return (
    url.startsWith(`chrome-extension://${options.extensionId}/`) ||
    url.startsWith(`moz-extension://${options.extensionId}/`)
  )
}

/**
 * A chrome.runtime.onMessage listener that dispatches on `type` and always answers with a
 * Reply, so the pages never wait on a message nobody handles.
 */
export function createRouter(handlers: Handlers, options: RouterOptions) {
  return (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (reply: Reply<unknown>) => void,
  ): boolean => {
    if (sender.id !== options.extensionId) return false
    if (!isOwnPage(sender.url, options)) return false
    if (!isMessage(message) || !Object.hasOwn(handlers, message.type)) {
      sendResponse({ ok: false, error: { kind: 'bad_request', message: 'Unknown message.' } })
      return false
    }
    const handler = handlers[message.type] as (m: Message) => Promise<unknown>
    handler(message)
      .then((data) => sendResponse({ ok: true, data }))
      .catch(async (err: unknown) => {
        try {
          await options.onError?.(err)
        } catch {
          // Best effort.
        }
        sendResponse({ ok: false, error: serializeError(err) })
      })
    return true
  }
}

/** Sends a request to the background worker and unwraps the Reply. */
export async function send<K extends MessageType>(
  type: K,
  request: MessageMap[K]['request'],
): Promise<MessageMap[K]['response']> {
  const reply = (await chrome.runtime.sendMessage({ ...request, type })) as
    | Reply<MessageMap[K]['response']>
    | undefined
  if (!reply) throw new ClipperError('server', 'No answer from the extension.')
  if (!reply.ok) throw new ClipperError(reply.error.kind, reply.error.message, reply.error)
  return reply.data
}
