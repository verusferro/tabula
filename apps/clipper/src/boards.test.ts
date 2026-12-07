// SPDX-License-Identifier: MPL-2.0
import { describe, expect, it } from 'vitest'
import { buildBoardTree } from './boards.ts'

describe('buildBoardTree', () => {
  it('indents nested boards under their parents and sorts siblings by title', () => {
    const tree = buildBoardTree([
      { id: 'c2', titre: 'Weapons', parent: 'p1' },
      { id: 'p2', titre: 'Audio', parent: null },
      { id: 'p1', titre: 'Combat', parent: null },
      { id: 'c1', titre: 'Bosses', parent: 'p1' },
      { id: 'orphan', titre: 'Shared Sub', parent: 'unlisted' },
    ])
    expect(tree.map((b) => [b.id, b.depth])).toEqual([
      ['p2', 0],
      ['p1', 0],
      ['c1', 1],
      ['c2', 1],
      ['orphan', 0],
    ])
  })
})
