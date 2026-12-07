import { PX_PAR_UG } from './camera'

/**
 * La hauteur qu'on a donnée à un élément, en UG. `max` : le contenu qui dépasse est caché sous un voile ;
 * `min` : l'élément garde de la place sous son contenu. Sans hauteur, l'élément suit son contenu.
 */
export type Hauteur = { min: number } | { max: number }

/** En dessous de cet écart (px) entre la hauteur tirée et le contenu, l'élément reprend la hauteur de son contenu. */
export const ECART_AUTO = 20
/** Hauteur la plus basse d'un élément d'une ligne, et de plusieurs lignes (px). */
export const PLANCHER_UNE_LIGNE = 58
export const PLANCHER_PLUSIEURS = 86

/** Le plancher (px, calé sur la grille) d'un élément dont le contenu demande `naturelle` px. */
const plancherPx = (naturelle: number) =>
  Math.ceil((naturelle > PLANCHER_UNE_LIGNE + 4 ? PLANCHER_PLUSIEURS : PLANCHER_UNE_LIGNE) / PX_PAR_UG) * PX_PAR_UG

/** La borne qui donne `px` (sans arrondi) à un élément dont le contenu demande `naturelle` px. */
const bornePx = (px: number, naturelle: number): Hauteur => (px < naturelle ? { max: px / PX_PAR_UG } : { min: px / PX_PAR_UG })

/**
 * Ce que devient la hauteur d'un élément lâché à `tiree` px, quand son contenu en demande `naturelle` : calée sur
 * la grille, jamais sous le plancher, et rendue au contenu quand elle en est assez proche.
 */
export function hauteurTiree(tiree: number, naturelle: number): Hauteur | undefined {
  const h = Math.max(Math.round(tiree / PX_PAR_UG), Math.round(plancherPx(naturelle) / PX_PAR_UG))
  const depasse = naturelle - h * PX_PAR_UG
  // Moins d'une UG de vide vient de l'arrondi à la grille, pas d'une intention.
  if (depasse >= -PX_PAR_UG && depasse <= ECART_AUTO) return undefined
  return depasse > 0 ? { max: h } : { min: h }
}

/**
 * La hauteur pendant qu'on tire : elle suit le pointeur sans arrondi, jamais sous le plancher. La grille et le retour
 * au contenu (`hauteurTiree`) n'arrivent qu'au relâchement, en douceur (`hauteurVers`), comme pour la largeur.
 */
export function hauteurSuivie(tiree: number, naturelle: number): Hauteur {
  return bornePx(Math.max(tiree, plancherPx(naturelle)), naturelle)
}

/** La hauteur affichée (px) d'un élément borné par `h`, quand son contenu demande `naturelle` px. */
export function hauteurPx(h: Hauteur | undefined, naturelle: number): number {
  if (!h) return naturelle
  return 'min' in h ? Math.max(h.min * PX_PAR_UG, naturelle) : Math.min(h.max * PX_PAR_UG, naturelle)
}

/**
 * Une image du retour en douceur de `actuelle` vers `cible` (le ressort de la largeur) ; `cible` elle-même une fois
 * atteinte, ou à la `derniere` image.
 */
export function hauteurVers(actuelle: Hauteur | undefined, cible: Hauteur | undefined, naturelle: number, derniere: boolean): Hauteur | undefined {
  const [de, but] = [hauteurPx(actuelle, naturelle), hauteurPx(cible, naturelle)]
  if (derniere || Math.abs(but - de) < 0.5) return cible
  return bornePx(de + (but - de) * 0.3, naturelle)
}

export const memeHauteur = (a: Hauteur | undefined, b: Hauteur | undefined) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
