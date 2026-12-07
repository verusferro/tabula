// Le catalogue dans la langue de l'interface. Réservé à la toile (bundler) : le serveur importe `accueil` et
// `accueil.en` à part, sans ce fichier.
import { ACCUEIL } from './accueil'
import { ACCUEIL_EN } from './accueil.en'
import { ACCUEIL_TR } from './accueil.tr'
import { MODELES } from './catalogue'
import { MODELES_EN } from './catalogue.en'
import { MODELES_TR } from './catalogue.tr'
import type { ModeleTableau } from './construire'

type Langue = 'fr' | 'en' | 'tr'

export const modelesDe = (l: Langue): readonly ModeleTableau[] => ({ fr: MODELES, en: MODELES_EN, tr: MODELES_TR })[l]
export const accueilDe = (l: Langue): ModeleTableau => ({ fr: ACCUEIL, en: ACCUEIL_EN, tr: ACCUEIL_TR })[l]
