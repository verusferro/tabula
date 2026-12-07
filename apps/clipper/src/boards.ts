// SPDX-License-Identifier: MPL-2.0
// Ported from github.com/inkadra/inkadra apps/clipper/src/boards.ts for Notak's flat/parented board list.
import type { NotakApi, TableauItem } from './api.ts'
import type { BoardOption } from './messages.ts'
import { type BoardRef, homeBoard } from './storage.ts'

/** Builds a depth-indented list from Notak's `{id, titre, parent}` canvases. */
export function buildBoardTree(items: TableauItem[]): BoardOption[] {
  const byId = new Map(items.map((t) => [t.id, t]))
  const children = new Map<string | null, TableauItem[]>()
  for (const item of items) {
    const parentKey = item.parent && byId.has(item.parent) ? item.parent : null
    const list = children.get(parentKey) ?? []
    list.push(item)
    children.set(parentKey, list)
  }
  for (const list of children.values()) list.sort((a, b) => a.titre.localeCompare(b.titre))

  const out: BoardOption[] = []
  const visited = new Set<string>()
  const visit = (parentId: string | null, depth: number) => {
    for (const child of children.get(parentId) ?? []) {
      if (visited.has(child.id)) continue
      visited.add(child.id)
      out.push({
        id: child.id,
        title: child.titre || child.id,
        parent: child.parent,
        section: 'boards',
        depth,
      })
      visit(child.id, depth + 1)
    }
  }
  visit(null, 0)
  return out
}

/** Recent boards (with Home always reachable), followed by all editable canvases in tree order. */
export async function listBoards(api: NotakApi, recent: BoardRef[], homeTitle: string): Promise<BoardOption[]> {
  const remote = await api.tableaux(AbortSignal.timeout(5000))
  const validIds = new Set(remote.map((t) => t.id))
  const recentOptions: BoardOption[] = recent
    .filter((b) => b.id === '' || validIds.has(b.id))
    .map((b) => ({
      ...b,
      title: b.id === '' ? homeTitle : (remote.find((t) => t.id === b.id)?.titre ?? b.title),
      section: 'recent',
      depth: 0,
    }))
  const home = homeBoard(homeTitle)
  const tree = buildBoardTree(remote)
  return [
    ...recentOptions,
    { ...home, section: 'boards', depth: 0 },
    ...tree,
  ]
}
