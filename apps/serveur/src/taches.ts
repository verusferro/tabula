import * as Y from 'yjs'
import type { NoeudTexte, TableauLu } from './contenu.ts'

export interface TacheTransverse {
  tableauId: string
  tableauTitre: string
  elementId: string
  carteTitre: string
  indice: number
  texte: string
  faite: boolean
  echeance: string | null
  assigne: string | null
  etoile: boolean
  peutEditer: boolean
}

/** Texte propre d'un `taskItem` (sans le texte de ses sous-tâches imbriquées). */
function texteDeTaskItem(noeud: NoeudTexte): string {
  const morceaux: string[] = []
  const marcher = (n: NoeudTexte) => {
    if (n.type === 'taskList' || n.type === 'taskItem') return
    if (typeof n.text === 'string') morceaux.push(n.text)
    if (n.type === 'hardBreak') morceaux.push(' ')
    for (const enfant of n.content ?? []) marcher(enfant)
  }
  for (const enfant of noeud.content ?? []) marcher(enfant)
  return morceaux.join('').replace(/\s+/g, ' ').trim()
}

function collecterTaskItems(racine: NoeudTexte | undefined, sortie: NoeudTexte[] = []): NoeudTexte[] {
  if (!racine || typeof racine !== 'object') return sortie
  if (racine.type === 'taskItem') sortie.push(racine)
  for (const enfant of racine.content ?? []) collecterTaskItems(enfant, sortie)
  return sortie
}

/** Extrait toutes les tâches non jetées d'un tableau lu. */
export function extraireTachesDuTableau(
  tableauId: string,
  tableauTitre: string,
  tableauLu: TableauLu,
  etoiles: ReadonlySet<string>,
  peutEditer: boolean,
): TacheTransverse[] {
  const resultat: TacheTransverse[] = []
  for (const el of tableauLu.elements) {
    if (el.corbeille !== undefined) continue
    if (el.contenu.type !== 'taches') continue
    const carteTitre = typeof el.contenu.titre === 'string' ? el.contenu.titre.trim() : ''
    const items = collecterTaskItems(el.contenu.texte as NoeudTexte | undefined)
    for (let indice = 0; indice < items.length; indice++) {
      const item = items[indice]!
      const texte = texteDeTaskItem(item)
      if (!texte) continue
      const attrs = item.attrs ?? {}
      resultat.push({
        tableauId,
        tableauTitre,
        elementId: el.id,
        carteTitre,
        indice,
        texte,
        faite: attrs.checked === true,
        echeance: typeof attrs.echeance === 'string' && attrs.echeance ? attrs.echeance : null,
        assigne: typeof attrs.assigne === 'string' && attrs.assigne ? attrs.assigne : null,
        etoile: etoiles.has(`${tableauId}:${el.id}:${indice}`),
        peutEditer,
      })
    }
  }
  return resultat
}

function collecterXmlTaskItems(noeud: Y.XmlFragment | Y.XmlElement, sortie: Y.XmlElement[] = []): Y.XmlElement[] {
  for (const enfant of noeud.toArray()) {
    if (enfant instanceof Y.XmlElement) {
      if (enfant.nodeName === 'taskItem') sortie.push(enfant)
      collecterXmlTaskItems(enfant, sortie)
    }
  }
  return sortie
}

/**
 * Coche ou décoche la tâche `indice` de l'élément `elementId` dans le `Y.Doc`.
 * Vérifie que le texte à `indice` correspond encore à `texteAttendu` (sinon 409 `tache_deplacee`).
 * Met aussi à jour `textes.get(elementId)` (`Y.XmlFragment`) s'il est présent pour les éditeurs ouverts.
 */
export function basculerTacheDansDoc(
  doc: Y.Doc,
  elementId: string,
  indice: number,
  texteAttendu: string,
  faite: boolean,
): { ok: true } | { ok: false; statut: 404 | 409; code: 'introuvable' | 'tache_deplacee'; erreur: string } {
  const elements = doc.getMap<Record<string, unknown>>('elements')
  const brut = elements.get(elementId)
  if (!brut || typeof brut !== 'object' || Array.isArray(brut))
    return { ok: false, statut: 404, code: 'introuvable', erreur: 'carte introuvable' }
  const contenu = brut.contenu as Record<string, unknown> | undefined
  if (!contenu || contenu.type !== 'taches' || !contenu.texte)
    return { ok: false, statut: 404, code: 'introuvable', erreur: 'carte de tâches introuvable' }

  const cloneTexte = structuredClone(contenu.texte) as NoeudTexte
  const items = collecterTaskItems(cloneTexte)
  const cible = items[indice]
  if (!cible || texteDeTaskItem(cible) !== texteAttendu.replace(/\s+/g, ' ').trim()) {
    return { ok: false, statut: 409, code: 'tache_deplacee', erreur: 'la tâche a changé ou bougé' }
  }

  cible.attrs = { ...(cible.attrs ?? {}), checked: faite }
  doc.transact(() => {
    elements.set(elementId, { ...brut, contenu: { ...contenu, texte: cloneTexte } })
    const textes = doc.getMap<unknown>('textes')
    const frag = textes.get(elementId)
    if (frag instanceof Y.XmlFragment) {
      const xmlItems = collecterXmlTaskItems(frag)
      const xmlCible = xmlItems[indice]
      if (xmlCible) xmlCible.setAttribute('checked', faite ? 'true' : 'false')
    }
  })
  return { ok: true }
}
