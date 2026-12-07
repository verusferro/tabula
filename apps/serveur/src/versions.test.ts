import { describe, expect, it } from 'vitest'
import * as Y from 'yjs'
import { ouvrirBase } from './base.ts'
import { cleDepuisTexte } from './chiffrement.ts'
import { poserUtilisateur } from './essai.ts'
import { NOM_ARBRES } from '../../../packages/tableau/src/coeur/arbresYjs.ts'
import { INTERVALLE_VERSION_AUTO_MS, empreinteEtat, enregistrerVersionAuto, remplacerDocumentYjs } from './versions.ts'

describe('versions d’un tableau', () => {
  it('enregistre un instantané auto seulement si l’état change et après 15 min, sans purger les versions nommées', () => {
    const base = ouvrirBase(':memory:', cleDepuisTexte(Buffer.alloc(32, 7).toString('base64')))
    poserUtilisateur(base, { id: 'u1', email: 'a@b.fr', nom: 'Ana', couleur: '#000', racine: 't1' })
    base.creerTableau({ id: 't1', titre: 'Combat', proprietaire: 'u1', parent: null })

    const s1 = new Uint8Array([1, 2, 3])
    const s2 = new Uint8Array([4, 5, 6])
    const s3 = new Uint8Array([7, 8, 9])
    const s4 = new Uint8Array([10, 11, 12])

    // Premier instantané auto : accepté.
    expect(enregistrerVersionAuto(base, 't1', s1, { id: 'u1', nom: 'Ana' }, 1_000, { maxAuto: 2 })).toBe(true)
    // Même état 20 min plus tard : ignoré (empreinte identique).
    expect(enregistrerVersionAuto(base, 't1', s1, { id: 'u1', nom: 'Ana' }, 1_000 + INTERVALLE_VERSION_AUTO_MS + 1, { maxAuto: 2 })).toBe(false)
    // État changé mais trop tôt (< 15 min) : ignoré.
    expect(enregistrerVersionAuto(base, 't1', s2, { id: 'u1', nom: 'Ana' }, 2_000, { maxAuto: 2 })).toBe(false)
    // Version nommée manuelle : toujours conservée.
    base.creerVersion({
      id: 'v-nommee',
      tableau: 't1',
      nom: 'Milestone 1',
      auteur: 'u1',
      auteurNom: 'Ana',
      cree: 3_000,
      empreinte: empreinteEtat(s2),
      etat: s2,
    })
    // Deux nouveaux instantanés auto après 15 min chacun : le plus ancien auto est purgé, la nommée reste.
    expect(enregistrerVersionAuto(base, 't1', s3, { id: 'u1', nom: 'Ana' }, 3_000 + INTERVALLE_VERSION_AUTO_MS, { maxAuto: 2 })).toBe(true)
    expect(enregistrerVersionAuto(base, 't1', s4, { id: 'u1', nom: 'Ana' }, 3_000 + 2 * INTERVALLE_VERSION_AUTO_MS, { maxAuto: 2 })).toBe(true)

    const liste = base.versions('t1')
    expect(liste.filter((v) => v.nom === null)).toHaveLength(2)
    expect(liste.find((v) => v.id === 'v-nommee')?.nom).toBe('Milestone 1')
    // Déchiffrement de l'état au repos.
    expect(new Uint8Array(base.versionEtat('t1', 'v-nommee')!.etat)).toEqual(s2)
    base.fermer()
  })

  it('restaure génériquement tous les types partagés Yjs, y compris une carte mentale (arbres), textes et traces', () => {
    // Document d'origine (instantané v1) avec éléments, meta, textes (XmlFragment), lignes (Y.Text), traces et arbres (carte mentale).
    const v1 = new Y.Doc()
    v1.transact(() => {
      v1.getMap('meta').set('titre', 'Design v1')
      v1.getMap('elements').set('n1', { id: 'n1', x: 10, y: 20, largeur: 34, contenu: { type: 'note' } })
      const frag = new Y.XmlFragment()
      const p = new Y.XmlElement('paragraph')
      p.insert(0, [new Y.XmlText('Idée initiale')])
      frag.insert(0, [p])
      v1.getMap('textes').set('n1', frag)
      const label = new Y.Text()
      label.insert(0, 'flèche v1')
      v1.getMap('lignes').set('l1', label)
      v1.getMap('traces').set('tr1', { points: [[0, 0], [10, 10]] })
      // Carte mentale dans `arbres` avec ses sujets imbriqués.
      const arbre = new Y.Map<unknown>()
      const sujets = new Y.Map<unknown>()
      sujets.set('racine', { id: 'racine', texte: 'Boss final', enfants: ['phase1', 'phase2'] })
      sujets.set('phase1', { id: 'phase1', texte: 'Attaque feu', enfants: [] })
      sujets.set('phase2', { id: 'phase2', texte: 'Attaque glace', enfants: [] })
      arbre.set('sujets', sujets)
      v1.getMap(NOM_ARBRES).set('a1', arbre)
    })
    const etatV1 = Y.encodeStateAsUpdate(v1)

    // Le document vivant évolue : on supprime des sujets de la carte mentale et on modifie tout.
    const vivant = new Y.Doc()
    Y.applyUpdate(vivant, etatV1)
    vivant.transact(() => {
      vivant.getMap('meta').set('titre', 'Design cassé')
      vivant.getMap('elements').delete('n1')
      vivant.getMap('elements').set('n2', { id: 'n2', x: 0, y: 0, largeur: 34, contenu: { type: 'note' } })
      vivant.getMap('textes').delete('n1')
      vivant.getMap('lignes').delete('l1')
      vivant.getMap('traces').delete('tr1')
      const arbre = vivant.getMap(NOM_ARBRES).get('a1') as Y.Map<unknown>
      const sujets = arbre.get('sujets') as Y.Map<unknown>
      sujets.delete('phase1')
      sujets.delete('phase2')
    })

    // Restauration générique de v1 dans le document vivant.
    remplacerDocumentYjs(vivant, etatV1)

    expect(vivant.getMap('meta').get('titre')).toBe('Design v1')
    expect(vivant.getMap('elements').has('n1')).toBe(true)
    expect(vivant.getMap('elements').has('n2')).toBe(false)
    expect((vivant.getMap('textes').get('n1') as Y.XmlFragment).toString()).toContain('Idée initiale')
    expect((vivant.getMap('lignes').get('l1') as Y.Text).toString()).toBe('flèche v1')
    expect(vivant.getMap('traces').has('tr1')).toBe(true)
    // Les sujets de la carte mentale sont revenus intégralement.
    const arbreRestaure = vivant.getMap(NOM_ARBRES).get('a1') as Y.Map<unknown>
    const sujetsRestaures = arbreRestaure.get('sujets') as Y.Map<unknown>
    expect(sujetsRestaures.get('racine')).toEqual({ id: 'racine', texte: 'Boss final', enfants: ['phase1', 'phase2'] })
    expect(sujetsRestaures.get('phase1')).toEqual({ id: 'phase1', texte: 'Attaque feu', enfants: [] })
    expect(sujetsRestaures.get('phase2')).toEqual({ id: 'phase2', texte: 'Attaque glace', enfants: [] })

    v1.destroy()
    vivant.destroy()
  })
})
