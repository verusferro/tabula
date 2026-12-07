import { createHash, randomUUID } from 'node:crypto'
import * as Y from 'yjs'
import type { Base } from './base.ts'

/** Intervalle minimal entre deux instantanés automatiques d'un même tableau (15 min). */
export const INTERVALLE_VERSION_AUTO_MS = 15 * 60 * 1000
/** Nombre maximal d'instantanés automatiques conservés par tableau (les versions nommées ne sont jamais purgées). */
export const VERSIONS_AUTO_MAX = 30
/** Longueur maximale du nom d'une version nommée. */
export const NOM_VERSION_MAX = 120

/** Empreinte SHA-256 d'un état Yjs encodé, pour éviter les instantanés automatiques identiques. */
export function empreinteEtat(etat: Uint8Array): string {
  return createHash('sha256').update(etat).digest('hex')
}

/**
 * Enregistre un instantané automatique si l'état a changé depuis le dernier instantané et si l'intervalle minimal
 * s'est écoulé ; purge ensuite les anciens instantanés automatiques au-delà de `maxAuto`.
 */
export function enregistrerVersionAuto(
  base: Base,
  tableau: string,
  etat: Uint8Array,
  auteur: { id: string; nom: string } | undefined,
  maintenant: number,
  options: { intervalleMs?: number; maxAuto?: number } = {},
): boolean {
  const intervalleMs = options.intervalleMs ?? INTERVALLE_VERSION_AUTO_MS
  const maxAuto = options.maxAuto ?? VERSIONS_AUTO_MAX
  const empreinte = empreinteEtat(etat)
  const derniere = base.derniereVersion(tableau)
  if (derniere) {
    if (derniere.empreinte === empreinte) return false
    if (maintenant - derniere.cree < intervalleMs) return false
  }
  base.creerVersion({
    id: randomUUID(),
    tableau,
    nom: null,
    auteur: auteur?.id ?? null,
    auteurNom: auteur?.nom ?? null,
    cree: maintenant,
    empreinte,
    etat,
  })
  base.purgerVersionsAuto(tableau, maxAuto)
  return true
}

/**
 * Clone profondément une valeur venant d'un autre `Y.Doc` (types partagés Yjs ou valeurs JS),
 * pour pouvoir l'insérer dans le document vivant sans erreur d'intégration Yjs.
 */
function clonerValeurYjs(valeur: unknown): unknown {
  if (valeur instanceof Y.Map) {
    const copie = new Y.Map<unknown>()
    valeur.forEach((v, k) => copie.set(k, clonerValeurYjs(v)))
    return copie
  }
  if (valeur instanceof Y.Array) {
    const copie = new Y.Array<unknown>()
    const items: unknown[] = []
    valeur.forEach((v) => items.push(clonerValeurYjs(v)))
    if (items.length > 0) copie.push(items)
    return copie
  }
  if (valeur instanceof Y.XmlText) {
    const copie = new Y.XmlText()
    copie.applyDelta(valeur.toDelta())
    return copie
  }
  if (valeur instanceof Y.XmlElement) {
    const copie = new Y.XmlElement(valeur.nodeName)
    for (const [k, v] of Object.entries(valeur.getAttributes())) {
      if (v !== undefined) copie.setAttribute(k, v)
    }
    const enfants = valeur.toArray().map((e) => clonerValeurYjs(e) as Y.XmlElement | Y.XmlText)
    if (enfants.length > 0) copie.insert(0, enfants)
    return copie
  }
  if (valeur instanceof Y.XmlFragment) {
    const copie = new Y.XmlFragment()
    const enfants = valeur.toArray().map((e) => clonerValeurYjs(e) as Y.XmlElement | Y.XmlText)
    if (enfants.length > 0) copie.insert(0, enfants)
    return copie
  }
  if (valeur instanceof Y.Text) {
    const copie = new Y.Text()
    copie.applyDelta(valeur.toDelta())
    return copie
  }
  if (valeur === null || typeof valeur !== 'object') return valeur
  return structuredClone(valeur)
}

/**
 * Détermine quel type partagé de premier niveau correspond à une entrée de `doc.share`,
 * puis la remplace intégralement depuis `source` dans `cible` (en une seule transaction Yjs).
 *
 * Générique sur `doc.share` : couvre `elements`, `meta`, `textes` (Y.XmlFragment), `lignes` (Y.Text),
 * `traces`, `arbres` (cartes mentales) et tout futur type partagé sans liste en dur.
 */
export function remplacerDocumentYjs(cible: Y.Doc, etatSource: Uint8Array): void {
  const source = new Y.Doc()
  try {
    Y.applyUpdate(source, etatSource)
    const noms = new Set<string>([...cible.share.keys(), ...source.share.keys()])
    cible.transact(() => {
      for (const nom of noms) {
        const s = source.share.get(nom)
        const c = cible.share.get(nom)
        // Dans Yjs, une entrée brute de `doc.share` après `applyUpdate` (avant `getMap`/`getArray`) peut être un
        // `Y.AbstractType` générique : on lit sa forme réelle via `_map` / `_start`.
        const estTableau = s instanceof Y.Array || c instanceof Y.Array || (!!s && s._map.size === 0 && s._start !== null && !(s instanceof Y.Text) && !(s instanceof Y.XmlFragment))
        const estTexte = s instanceof Y.Text || c instanceof Y.Text
        const estFragment = (s instanceof Y.XmlFragment || c instanceof Y.XmlFragment) && !(s instanceof Y.XmlElement)

        if (estTexte) {
          const dst = cible.getText(nom)
          if (dst.length > 0) dst.delete(0, dst.length)
          if (s) dst.applyDelta(source.getText(nom).toDelta())
        } else if (estFragment) {
          const dst = cible.getXmlFragment(nom)
          if (dst.length > 0) dst.delete(0, dst.length)
          if (s) {
            const enfants = source.getXmlFragment(nom).toArray().map((e) => clonerValeurYjs(e) as Y.XmlElement | Y.XmlText)
            if (enfants.length > 0) dst.insert(0, enfants)
          }
        } else if (estTableau) {
          const dst = cible.getArray(nom)
          if (dst.length > 0) dst.delete(0, dst.length)
          if (s) {
            const items: unknown[] = []
            source.getArray(nom).forEach((v) => items.push(clonerValeurYjs(v)))
            if (items.length > 0) dst.push(items)
          }
        } else {
          // Cas normal dans Notak : tous les conteneurs de premier niveau sont des Y.Map.
          const dst = cible.getMap(nom)
          for (const cle of [...dst.keys()]) dst.delete(cle)
          if (s) {
            source.getMap(nom).forEach((v, k) => dst.set(k, clonerValeurYjs(v)))
          }
        }
      }
    })
  } finally {
    source.destroy()
  }
}
