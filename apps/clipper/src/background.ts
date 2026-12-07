// SPDX-License-Identifier: MPL-2.0
// Ported from github.com/inkadra/inkadra apps/clipper/src/background.ts for Notak.
import { NotakApi } from './api.ts'
import { listBoards } from './boards.ts'
import { boardUrl, type ClipContent, type ImageFetcher, saveClip } from './clip.ts'
import { ClipperError, type ErrorKind, serializeError } from './errors.ts'
import { errorText, t } from './i18n.ts'
import { whileClipping } from './keep-alive.ts'
import { menuItems, parseMenuId } from './menus.ts'
import { createRouter, type Handlers, type SavedClip, type SavedImages } from './messages.ts'
import { largestFor } from './page-images.ts'
import {
  collectImagesInPage,
  type PageToast,
  readImageInPage,
  showToastInPage,
} from './page-scripts.ts'
import {
  type BoardRef,
  boardLabel,
  type Connection,
  forgetBoard,
  getConnection,
  getLastBoard,
  getRecentBoards,
  homeBoard,
  markRevoked,
  rememberBoard,
  toBoardRef,
} from './storage.ts'

// Content scripts injected into web pages must never read the personal token.
void chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' })

async function connected(): Promise<{ api: NotakApi; connection: Connection }> {
  const connection = await getConnection()
  if (!connection) throw new ClipperError('not_connected')
  if (!connection.token) throw new ClipperError('unauthorized')
  return {
    api: new NotakApi({ baseUrl: connection.serverUrl, token: connection.token }),
    connection,
  }
}

async function handleFailure(err: unknown, board?: BoardRef): Promise<void> {
  if (!(err instanceof ClipperError)) return
  if (err.kind === 'unauthorized') await markRevoked()
  if ((err.kind === 'not_found' || err.kind === 'forbidden') && board?.id)
    await forgetBoard(board.id).catch(() => {})
}

/**
 * Direct fetch from the extension (data: URLs, CORS-open CDNs, activeTab origin).
 * Pictures behind a login are read in the page first with pageImageFetcher.
 */
function directImageFetcher(): ImageFetcher {
  return async (srcUrl) => {
    const res = await fetch(srcUrl, { credentials: 'omit' })
    if (!res.ok) return null
    const blob = await res.blob()
    return blob.type.startsWith('image/') || srcUrl.startsWith('data:image/') ? blob : null
  }
}

function pageImageFetcher(tabId: number, frameId: number): ImageFetcher {
  return async (srcUrl) => {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      func: readImageInPage,
      args: [srcUrl, 0],
    })
    const result = injection?.result
    if (!result) return null
    if ('tooLarge' in result) throw new ClipperError('too_large')
    if ('failed' in result) return null
    return (await fetch(result.dataUrl)).blob()
  }
}

async function clipTo(
  board: BoardRef,
  content: ClipContent,
  options: { note?: string; tabId?: number; frameId?: number } = {},
): Promise<SavedClip> {
  return whileClipping(async () => {
    const { api, connection } = await connected()
    const imageFetchers: ImageFetcher[] = []
    if (content.kind === 'image') {
      if (options.tabId !== undefined)
        imageFetchers.push(pageImageFetcher(options.tabId, options.frameId ?? 0))
      imageFetchers.push(directImageFetcher())
    }
    try {
      const result = await saveClip(
        { api, imageFetchers },
        { boardId: board.id, note: options.note },
        content,
      )
      await rememberBoard(board)
      return {
        board,
        boardUrl: boardUrl(connection.serverUrl, board),
        ajoutes: result.ajoutes,
      }
    } catch (err) {
      await handleFailure(err, board)
      throw err
    }
  })
}

// Feedback for context menus and the keyboard shortcut ----------------------------------------

async function toast(tab: chrome.tabs.Tab | undefined, message: PageToast): Promise<void> {
  if (tab?.id !== undefined) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: showToastInPage,
        args: [message],
      })
      return
    } catch {
      // chrome://, about:, addons.mozilla.org and PDFs refuse injected scripts: fall back to badge.
    }
  }
  await chrome.action.setBadgeBackgroundColor({
    color: message.tone === 'ok' ? '#46A758' : '#E5484D',
  })
  await chrome.action.setBadgeText({ text: message.tone === 'ok' ? '✓' : '!' })
  setTimeout(() => void chrome.action.setBadgeText({ text: '' }), 4000)
}

/** A right-clicked picture is often a thumbnail: save the largest candidate its element lists. */
async function largestImage(tabId: number, frameId: number, srcUrl: string): Promise<string> {
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      func: collectImagesInPage,
    })
    const page = injection?.result
    return page ? largestFor(page.images, page.baseUrl, srcUrl) : srcUrl
  } catch {
    return srcUrl
  }
}

async function clipFromPage(
  content: ClipContent,
  tab: chrome.tabs.Tab | undefined,
  frameId?: number,
  boardId?: string,
): Promise<void> {
  try {
    await connected()
    const recent = await getRecentBoards()
    const defaultBoard = recent[0] ?? homeBoard(t('board_home'))
    const board =
      boardId === undefined
        ? defaultBoard
        : boardId === ''
          ? homeBoard(t('board_home'))
          : (recent.find((b) => b.id === boardId) ?? { id: boardId, title: boardId, parent: null })
    if (content.kind === 'image' && tab?.id !== undefined)
      content = { ...content, srcUrl: await largestImage(tab.id, frameId ?? 0, content.srcUrl) }
    const saved = await clipTo(board, content, { tabId: tab?.id, frameId })
    await toast(tab, {
      tone: 'ok',
      text: t('toast_saved', boardLabel(saved.board)),
      linkText: t('toast_open_board'),
      linkUrl: saved.boardUrl,
    })
  } catch (err) {
    const { kind } = serializeError(err)
    if (kind === 'not_connected' || kind === 'unauthorized') {
      await chrome.runtime.openOptionsPage()
      return
    }
    await toast(tab, { tone: 'error', text: errorText(err) })
  }
}

function pageContent(tab: chrome.tabs.Tab | undefined): ClipContent | null {
  return tab?.url ? { kind: 'link', url: tab.url, title: tab.title } : null
}

// Wiring ------------------------------------------------------------------------------------

async function rebuildMenus(): Promise<void> {
  const [connection, recent] = await Promise.all([getConnection(), getRecentBoards()])
  await chrome.contextMenus.removeAll()
  await Promise.all(
    menuItems(connection?.token ? recent : []).map(
      (item) =>
        new Promise<void>((resolve) => {
          chrome.contextMenus.create(item, () => {
            if (chrome.runtime.lastError) console.warn(chrome.runtime.lastError.message)
            resolve()
          })
        }),
    ),
  )
}

let menuRebuild = Promise.resolve()

function createMenus(): void {
  menuRebuild = menuRebuild.then(rebuildMenus).catch(console.warn)
}

chrome.runtime.onInstalled.addListener((details) => {
  createMenus()
  if (details.reason === chrome.runtime.OnInstalledReason.INSTALL)
    void chrome.runtime.openOptionsPage()
})

chrome.runtime.onStartup.addListener(createMenus)

chrome.storage.local.onChanged.addListener((changes) => {
  if ('connection' in changes || 'recentBoards' in changes) createMenus()
})

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const target = parseMenuId(info.menuItemId)
  const sourceUrl = info.frameUrl ?? info.pageUrl ?? tab?.url
  let content: ClipContent | null = null
  if (target?.context === 'image' && info.srcUrl)
    content = { kind: 'image', srcUrl: info.srcUrl, sourceUrl }
  else if (target?.context === 'selection' && info.selectionText)
    content = { kind: 'text', text: info.selectionText, sourceUrl }
  else if (target?.context === 'link' && info.linkUrl)
    content = { kind: 'link', url: info.linkUrl, sourceUrl }
  else if (target?.context === 'page') content = pageContent(tab)
  if (content) void clipFromPage(content, tab, info.frameId, target?.boardId)
})

chrome.commands.onCommand.addListener((command, tab) => {
  if (command !== 'save-page') return
  const content = pageContent(tab)
  if (content) void clipFromPage(content, tab)
})

const STOP_ALL = new Set<ErrorKind>([
  'not_connected',
  'unauthorized',
  'forbidden',
  'not_found',
  'offline',
  'rate_limited',
])

const handlers: Handlers = {
  async status() {
    const [connection, lastBoard] = await Promise.all([getConnection(), getLastBoard()])
    return {
      connected: !!connection?.token,
      revoked: !!connection && !connection.token,
      serverUrl: connection?.serverUrl ?? null,
      lastBoard,
    }
  },
  async boards() {
    const { api } = await connected()
    const recent = await getRecentBoards()
    const homeTitle = t('board_home')
    try {
      return await listBoards(api, recent, homeTitle)
    } catch (err) {
      if (!(err instanceof ClipperError) || err.kind !== 'offline') throw err
      const fallback = recent.length ? recent : [homeBoard(homeTitle)]
      return fallback.map((b) => ({ ...b, section: 'recent' as const, depth: 0 }))
    }
  },
  async 'save-page'({ board, url, title, note }) {
    return clipTo(toBoardRef(board), { kind: 'link', url, title }, { note })
  },
  async 'save-images'({ board, tabId, sourceUrl, srcUrls }) {
    const ref = toBoardRef(board)
    const out: SavedImages = { board: ref, boardUrl: '', saved: [], failed: [] }
    for (const [index, srcUrl] of srcUrls.entries()) {
      try {
        const saved = await clipTo(ref, { kind: 'image', srcUrl, sourceUrl }, { tabId })
        out.board = saved.board
        out.boardUrl = saved.boardUrl
        out.saved.push(srcUrl)
      } catch (err) {
        const error = serializeError(err)
        out.failed.push({ srcUrl, error })
        if (STOP_ALL.has(error.kind)) {
          for (const rest of srcUrls.slice(index + 1)) out.failed.push({ srcUrl: rest, error })
          break
        }
      }
    }
    return out
  },
}

chrome.runtime.onMessage.addListener(
  createRouter(handlers, {
    extensionId: chrome.runtime.id,
    extensionOrigin: chrome.runtime.getURL(''),
    onError: (err) => handleFailure(err),
  }),
)
