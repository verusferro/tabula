// SPDX-License-Identifier: MPL-2.0
// Ported from github.com/inkadra/inkadra apps/clipper/src/menus.ts
import { t } from './i18n.ts'
import type { BoardRef } from './storage.ts'

const CONTEXTS = ['image', 'selection', 'link', 'page'] as const
const BOARDS_IN_MENU = 5
export const HOME_MENU_KEY = '__home__'

export type MenuContext = (typeof CONTEXTS)[number]

/** Board titles are user data, and Chrome reads two things in a menu title. */
export function menuTitle(title: string): string {
  return title.replaceAll('&', '&&').replaceAll('%s', '%\u200Bs')
}

/**
 * One item per context, so Chrome/Firefox show it directly: a "Save … to…" parent with recent
 * boards (newest first), or a one-click item when no recent boards are cached yet.
 */
export function menuItems(boards: BoardRef[]): chrome.contextMenus.CreateProperties[] {
  const recent = boards.slice(0, BOARDS_IN_MENU)
  return CONTEXTS.flatMap((context): chrome.contextMenus.CreateProperties[] => {
    const contexts: [MenuContext] = [context]
    if (!recent.length) return [{ id: `save-${context}`, title: t(`menu_${context}`), contexts }]
    const parentId = `save-to-${context}`
    return [
      { id: parentId, title: t(`menu_${context}_to`), contexts },
      ...recent.map((board) => ({
        id: `${parentId}:${board.id || HOME_MENU_KEY}`,
        parentId,
        title: menuTitle(board.title),
        contexts,
      })),
    ]
  })
}

/** What a clicked item saves, and where: without a board, the last one (or Home). */
export function parseMenuId(id: string | number): { context: MenuContext; boardId?: string } | null {
  const match = /^save-(?:to-)?(image|selection|link|page)(?::(.+))?$/.exec(String(id))
  if (!match) return null
  const raw = match[2]
  return {
    context: match[1] as MenuContext,
    boardId: raw === undefined ? undefined : raw === HOME_MENU_KEY ? '' : raw,
  }
}
