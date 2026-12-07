// SPDX-License-Identifier: MPL-2.0
import { describe, expect, it } from 'vitest'
import { HOME_MENU_KEY, menuTitle, parseMenuId } from './menus.ts'

describe('menus', () => {
  it('escapes & and %s in board titles', () => {
    expect(menuTitle('Art & %s Refs')).toBe('Art && %\u200Bs Refs')
  })

  it('parses menu ids for specific boards and Home', () => {
    expect(parseMenuId('save-image')).toEqual({ context: 'image', boardId: undefined })
    expect(parseMenuId('save-to-image:b1')).toEqual({ context: 'image', boardId: 'b1' })
    expect(parseMenuId(`save-to-page:${HOME_MENU_KEY}`)).toEqual({ context: 'page', boardId: '' })
  })
})
