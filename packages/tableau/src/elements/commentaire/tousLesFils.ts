import type { Element, Id, Message } from '../../coeur/tableau'

/** Un fil de discussion du tableau, où qu'il soit : une épingle, le fil d'une carte, la marge d'une note ou d'une page. */
export interface FilDuTableau {
  /** L'élément qui le porte, et sa clé dans cet élément (vide pour une épingle ou le fil d'une carte) : `demanderLeFil`. */
  element: Id
  cle: Id
  /** Sa clé du « lu » de ce navigateur (`suivi.ts`), celle qu'emploie la toile qui l'affiche. */
  suivi: string
  messages: readonly Message[]
  resolu: boolean
  /** La date du dernier message (ms). */
  dernier: number
}

/**
 * Tous les fils non vides des éléments de la toile, le plus récemment écrit d'abord ; ce qui est à la corbeille n'en a
 * plus. Mêmes fils que ceux que le serveur suit pour ses notifications (`filsDe`) : ceux des sujets d'une carte mentale
 * arrivent avec son contenu, que le magasin assemble depuis `arbres`.
 */
export function filsDuTableau(elements: readonly Element[]): FilDuTableau[] {
  const fils: FilDuTableau[] = []
  const ajouter = (element: Id, cle: Id, suivi: string, f: { messages: readonly Message[]; resolu?: boolean }) => {
    if (f.messages.length === 0) return
    fils.push({ element, cle, suivi, messages: f.messages, resolu: !!f.resolu, dernier: Math.max(...f.messages.map((m) => m.date)) })
  }
  for (const e of elements) {
    if (e.corbeille !== undefined) continue
    const c = e.contenu
    if (c.type === 'commentaire') ajouter(e.id, '', e.id, c)
    if (e.commentaire) ajouter(e.id, '', `fil:${e.id}`, e.commentaire)
    // Le « lu » d'un fil de PDF ou de sujet porte l'élément (`cleFilPdf`, `cleFil` de la carte) ; celui d'une marge, non.
    const prefixe = c.type === 'fichier' || c.type === 'arbre' ? `fil:${e.id}:` : ''
    if ('fils' in c && c.fils) for (const [cle, f] of Object.entries(c.fils)) ajouter(e.id, cle, prefixe + cle, f)
  }
  return fils.sort((a, b) => b.dernier - a.dernier)
}
