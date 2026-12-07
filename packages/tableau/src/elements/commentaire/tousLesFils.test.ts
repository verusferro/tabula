import { describe, expect, it } from 'vitest'
import type { Element, Message } from '../../coeur/tableau'
import { nouvelleNote } from '../../coeur/tableau'
import { nouveauCommentaire } from './fil'
import { filsDuTableau } from './tousLesFils'

const message = (id: string, date: number): Message => ({ id, date, texte: id, auteur: { id: 'ana', nom: 'Ana' } })

describe('tous les fils du tableau', () => {
  it('rassemble épingles, fils de cartes et marges, le plus récent d’abord, avec la clé du « lu » de chacun', () => {
    const epingle = { ...nouveauCommentaire(0, 0), contenu: { type: 'commentaire' as const, messages: [message('a', 10)], resolu: true } }
    const note = nouvelleNote(0, 0, 'texte')
    const carte: Element = { ...note, commentaire: { type: 'commentaire', messages: [message('b', 30)] } }
    const marge: Element = { ...nouvelleNote(0, 0, 'x'), contenu: { ...note.contenu, fils: { f1: { type: 'commentaire', messages: [message('c', 20)] } } } as Element['contenu'] }
    const fils = filsDuTableau([epingle, carte, marge])
    expect(fils.map((f) => [f.element, f.cle, f.suivi, f.resolu])).toEqual([
      [carte.id, '', `fil:${carte.id}`, false],
      [marge.id, 'f1', 'f1', false],
      [epingle.id, '', epingle.id, true],
    ])
  })

  it('donne aux fils d’une carte mentale et d’un PDF la clé du « lu » qui porte leur élément', () => {
    const fil = { type: 'commentaire' as const, messages: [message('m', 5)] }
    const carte = { ...nouvelleNote(0, 0, ''), contenu: { type: 'arbre', sujets: {}, fils: { s1: fil } } } as unknown as Element
    const pdf = { ...nouvelleNote(0, 0, ''), contenu: { type: 'fichier', fils: { p1: fil } } } as unknown as Element
    expect(filsDuTableau([carte, pdf]).map((f) => [f.cle, f.suivi])).toEqual([
      ['s1', `fil:${carte.id}:s1`],
      ['p1', `fil:${pdf.id}:p1`],
    ])
  })

  it('oublie les fils vides et ce qui est à la corbeille', () => {
    const vide = nouveauCommentaire(0, 0)
    const jete = { ...nouveauCommentaire(0, 0), corbeille: 1, contenu: { type: 'commentaire' as const, messages: [message('a', 1)] } }
    expect(filsDuTableau([vide, jete])).toEqual([])
  })
})
