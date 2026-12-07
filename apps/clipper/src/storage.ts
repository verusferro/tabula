// SPDX-License-Identifier: MPL-2.0
// Ported from github.com/inkadra/inkadra apps/clipper/src/storage.ts

/** The server the clipper is connected to, kept in chrome.storage.local (never synced). */
export interface Connection {
  serverUrl: string
  /** Null once the server answered 401: the address stays so reconnecting is one paste. */
  token: string | null
}

/** A target canvas. `id === ''` means the Home board's unsorted tray (omitting `tableau`). */
export interface BoardRef {
  id: string
  title: string
  parent: string | null
}

export const RECENT_LIMIT = 8

export function homeBoard(title = 'Home (Unsorted)'): BoardRef {
  return { id: '', title, parent: null }
}

/** Keeps only the fields worth storing, whatever object the board came from. */
export function toBoardRef(board: BoardRef): BoardRef {
  return {
    id: board.id,
    title: board.title,
    parent: board.parent ?? null,
  }
}

export function boardLabel(board: BoardRef): string {
  return board.title
}

interface Stored {
  connection?: Connection
  recentBoards?: BoardRef[]
}

async function read<K extends keyof Stored>(key: K): Promise<Stored[K]> {
  const items = (await chrome.storage.local.get(key)) as Stored
  return items[key]
}

export async function getConnection(): Promise<Connection | null> {
  return (await read('connection')) ?? null
}

export async function setConnection(connection: Connection): Promise<void> {
  await chrome.storage.local.set({ connection })
}

/** Forgets the server and the boards picked on it. */
export async function clearConnection(): Promise<void> {
  await chrome.storage.local.remove(['connection', 'recentBoards'])
}

export async function markRevoked(): Promise<void> {
  const connection = await getConnection()
  if (connection?.token) await setConnection({ ...connection, token: null })
}

export async function getRecentBoards(): Promise<BoardRef[]> {
  return (await read('recentBoards')) ?? []
}

export async function getLastBoard(): Promise<BoardRef | null> {
  return (await getRecentBoards())[0] ?? null
}

/** The board becomes the default for the menus and the shortcut, and moves to the top. */
export async function rememberBoard(board: BoardRef): Promise<void> {
  board = toBoardRef(board)
  const recent = await getRecentBoards()
  const recentBoards = [board, ...recent.filter((b) => b.id !== board.id)].slice(0, RECENT_LIMIT)
  await chrome.storage.local.set({ recentBoards })
}

export async function forgetBoard(boardId: string): Promise<void> {
  const recent = await getRecentBoards()
  await chrome.storage.local.set({ recentBoards: recent.filter((b) => b.id !== boardId) })
}
