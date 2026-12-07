import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { lireTableau } from './contenu.ts'
import { basculerTacheDansDoc, extraireTachesDuTableau } from './taches.ts'

function docAvecTaches() {
  const doc = new Y.Doc()
  doc.transact(() => {
    doc.getMap('meta').set('titre', 'Combat')
    doc.getMap('elements').set('el-1', {
      id: 'el-1',
      x: 0,
      y: 0,
      largeur: 34,
      contenu: {
        type: 'taches',
        titre: 'Boss',
        texte: {
          type: 'doc',
          content: [
            {
              type: 'taskList',
              content: [
                {
                  type: 'taskItem',
                  attrs: { checked: false, echeance: '2026-12-07', assigne: 'Kerem' },
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Équilibrer phase 2' }] }],
                },
                {
                  type: 'taskItem',
                  attrs: { checked: true },
                  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Bruitage épée' }] }],
                },
              ],
            },
          ],
        },
      },
    })
    // Une carte dans la corbeille doit être ignorée.
    doc.getMap('elements').set('el-trash', {
      id: 'el-trash',
      x: 0,
      y: 0,
      largeur: 34,
      corbeille: 123,
      contenu: {
        type: 'taches',
        texte: {
          type: 'doc',
          content: [
            {
              type: 'taskList',
              content: [
                { type: 'taskItem', attrs: { checked: false }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Jetée' }] }] },
              ],
            },
          ],
        },
      },
    })
  })
  return doc
}

describe('tâches transverses', () => {
  it('extrait les tâches hors corbeille avec échéance, assigné et étoiles', () => {
    const doc = docAvecTaches()
    const liste = extraireTachesDuTableau('b1', 'Combat', lireTableau(doc), new Set(['b1:el-1:0']), true)
    expect(liste).toEqual([
      {
        tableauId: 'b1',
        tableauTitre: 'Combat',
        elementId: 'el-1',
        carteTitre: 'Boss',
        indice: 0,
        texte: 'Équilibrer phase 2',
        faite: false,
        echeance: '2026-12-07',
        assigne: 'Kerem',
        etoile: true,
        peutEditer: true,
      },
      {
        tableauId: 'b1',
        tableauTitre: 'Combat',
        elementId: 'el-1',
        carteTitre: 'Boss',
        indice: 1,
        texte: 'Bruitage épée',
        faite: true,
        echeance: null,
        assigne: null,
        etoile: false,
        peutEditer: true,
      },
    ])
    doc.destroy()
  })

  it('bascule une tâche en direct et répond 409 si le texte attendu ne correspond plus à l’indice', () => {
    const doc = docAvecTaches()
    // Mauvais texte à l'indice 0 (simule un décalage concurrent) -> 409.
    expect(basculerTacheDansDoc(doc, 'el-1', 0, 'Autre texte', true)).toMatchObject({
      ok: false,
      statut: 409,
      code: 'tache_deplacee',
    })
    // Bon texte -> coché en direct dans le Y.Doc.
    expect(basculerTacheDansDoc(doc, 'el-1', 0, 'Équilibrer phase 2', true)).toEqual({ ok: true })
    const apres = extraireTachesDuTableau('b1', 'Combat', lireTableau(doc), new Set(), true)
    expect(apres[0]?.faite).toBe(true)
    expect(apres[1]?.faite).toBe(true)
    doc.destroy()
  })
})
