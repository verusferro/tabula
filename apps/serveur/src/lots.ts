import { randomUUID } from 'node:crypto'
import { appendFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/** Taille par défaut d'un morceau : 8 Mo, largement sous le plafond de 100 Mo d'un tunnel Cloudflare. */
export const TAILLE_MORCEAU = 8 * 1024 * 1024
/** Plafond par défaut d'un envoi par morceaux (256 Mo), réglable par `NOTAK_FICHIER_MAX_MO`. */
export const FICHIER_LOT_MAX_DEFAUT_MO = 256
/** Combien d'envois en morceaux un même compte peut laisser ouverts à la fois (protège le disque). */
export const LOTS_OUVERTS_MAX = 3
/** Au-delà de 24 h sans nouvelle, un lot abandonné est effacé au prochain démarrage d'envoi. */
export const DUREE_LOT_MS = 24 * 60 * 60 * 1000

const ID_LOT = /^[0-9a-f-]{36}$/

export interface MetaLot {
  id: string
  auteur: string
  type: string
  taille: number
  creeLe: number
}

export type ValidationFichier =
  | { ok: true; type: string; taille: number }
  | { ok: false; statut: 400 | 413; code: 'fichier_vide' | 'trop_gros'; erreur: string }

/**
 * Validation partagée par `POST /api/fichiers`, `POST /api/fichiers/lots` et `POST /api/fichiers/lots/:id/fin` :
 * taille bornée (non vide, sous le plafond) et type MIME borné à 200 caractères.
 */
export function validerDepotFichier(typeBrut: unknown, taille: number, max: number): ValidationFichier {
  if (!Number.isFinite(taille) || taille <= 0 || !Number.isInteger(taille))
    return { ok: false, statut: 400, code: 'fichier_vide', erreur: 'fichier vide' }
  if (taille > max) return { ok: false, statut: 413, code: 'trop_gros', erreur: 'trop gros' }
  const brut = typeof typeBrut === 'string' ? typeBrut.trim() : ''
  const type = (brut || 'application/octet-stream').replace(/[\r\n]/g, '').slice(0, 200)
  return { ok: true, type, taille }
}

/** Lit `NOTAK_FICHIER_MAX_MO` (en Mo) ; retombe sur 256 Mo si absent ou invalide. */
export function fichierLotMaxDe(env: Record<string, string | undefined> = process.env): number {
  const n = Number(env.NOTAK_FICHIER_MAX_MO)
  const mo = Number.isFinite(n) && n > 0 ? Math.floor(n) : FICHIER_LOT_MAX_DEFAUT_MO
  return mo * 1024 * 1024
}

export interface DepotLots {
  creer(auteur: string, typeBrut: unknown, taille: number): Promise<
    | { ok: true; id: string; tailleMorceau: number }
    | { ok: false; statut: 400 | 413 | 429; code: string; erreur: string }
  >
  etat(auteur: string, id: string): Promise<{ recu: number; taille: number; meta: MetaLot } | null>
  ajouter(
    auteur: string,
    id: string,
    decalage: number,
    morceau: Buffer,
  ): Promise<
    | { ok: true; recu: number }
    | { ok: false; statut: 400 | 404 | 409 | 413; code: string; erreur: string; recu?: number }
  >
  finaliser(
    auteur: string,
    id: string,
  ): Promise<
    | { ok: true; octets: Buffer; type: string }
    | { ok: false; statut: 400 | 404 | 413; code: string; erreur: string }
  >
  supprimer(auteur: string, id: string): Promise<boolean>
}

/**
 * Stockage temporaire des envois en morceaux dans `<dossierFichiers>/.lots/<id>`.
 *
 * Sécurité disque : les fichiers `.part` sont écrits en clair sur le disque pendant l'envoi, avant que `/fin` ne les
 * passe à `ranger()` (qui chiffre le fichier final avec `pourLeDisque`). Ils sont donc supprimés dès `/fin`, sur
 * `DELETE`, et par la purge des lots expirés (> 24 h) au début de chaque nouvel envoi.
 */
export function creerDepotLots(options: {
  dossierFichiers: string
  tailleMax: number
  tailleMorceau?: number
  maxOuvertsParUtilisateur?: number
  dureeMs?: number
  maintenant?: () => number
}): DepotLots {
  const racine = join(options.dossierFichiers, '.lots')
  const tailleMorceau = options.tailleMorceau ?? TAILLE_MORCEAU
  const maxOuverts = options.maxOuvertsParUtilisateur ?? LOTS_OUVERTS_MAX
  const dureeMs = options.dureeMs ?? DUREE_LOT_MS
  const maintenant = options.maintenant ?? (() => Date.now())

  const dossierDe = (id: string) => join(racine, id)
  const cheminMeta = (id: string) => join(dossierDe(id), 'meta.json')
  const cheminPart = (id: string) => join(dossierDe(id), 'donnees.part')

  const lireMeta = async (id: string): Promise<MetaLot | null> => {
    if (!ID_LOT.test(id)) return null
    try {
      return JSON.parse(await readFile(cheminMeta(id), 'utf8')) as MetaLot
    } catch {
      return null
    }
  }

  const taillePart = async (id: string): Promise<number> => {
    try {
      return (await stat(cheminPart(id))).size
    } catch {
      return 0
    }
  }

  const effacerLot = async (id: string) => {
    await rm(dossierDe(id), { recursive: true, force: true })
  }

  /** Efface les lots expirés et compte ceux encore ouverts pour `auteur`. */
  const purgerEtCompter = async (auteur: string): Promise<number> => {
    let entrees: string[]
    try {
      entrees = await readdir(racine)
    } catch {
      return 0
    }
    const limite = maintenant() - dureeMs
    let ouverts = 0
    for (const id of entrees) {
      const meta = await lireMeta(id)
      if (!meta || meta.creeLe < limite) {
        await effacerLot(id)
        continue
      }
      if (meta.auteur === auteur) ouverts++
    }
    return ouverts
  }

  return {
    async creer(auteur, typeBrut, taille) {
      const v = validerDepotFichier(typeBrut, taille, options.tailleMax)
      if (!v.ok) return v
      const ouverts = await purgerEtCompter(auteur)
      if (ouverts >= maxOuverts)
        return { ok: false, statut: 429, code: 'trop_de_lots', erreur: 'trop d’envois en cours' }
      const id = randomUUID()
      const meta: MetaLot = { id, auteur, type: v.type, taille: v.taille, creeLe: maintenant() }
      await mkdir(dossierDe(id), { recursive: true })
      await writeFile(cheminMeta(id), JSON.stringify(meta), 'utf8')
      await writeFile(cheminPart(id), Buffer.alloc(0))
      return { ok: true, id, tailleMorceau }
    },

    async etat(auteur, id) {
      const meta = await lireMeta(id)
      if (!meta || meta.auteur !== auteur) return null
      return { recu: await taillePart(id), taille: meta.taille, meta }
    },

    async ajouter(auteur, id, decalage, morceau) {
      const meta = await lireMeta(id)
      if (!meta || meta.auteur !== auteur) return { ok: false, statut: 404, code: 'introuvable', erreur: 'introuvable' }
      if (morceau.length === 0) return { ok: false, statut: 400, code: 'morceau_vide', erreur: 'morceau vide' }
      if (morceau.length > tailleMorceau) return { ok: false, statut: 413, code: 'trop_gros', erreur: 'morceau trop gros' }
      const recu = await taillePart(id)
      if (!Number.isInteger(decalage) || decalage !== recu)
        return { ok: false, statut: 409, code: 'decalage_invalide', erreur: 'décalage attendu différent', recu }
      if (recu + morceau.length > meta.taille)
        return { ok: false, statut: 413, code: 'trop_gros', erreur: 'dépasse la taille annoncée' }
      await appendFile(cheminPart(id), morceau)
      return { ok: true, recu: recu + morceau.length }
    },

    async finaliser(auteur, id) {
      const meta = await lireMeta(id)
      if (!meta || meta.auteur !== auteur) return { ok: false, statut: 404, code: 'introuvable', erreur: 'introuvable' }
      const recu = await taillePart(id)
      if (recu !== meta.taille) return { ok: false, statut: 400, code: 'incomplet', erreur: 'envoi incomplet' }
      const v = validerDepotFichier(meta.type, recu, options.tailleMax)
      if (!v.ok) {
        await effacerLot(id)
        return v
      }
      const octets = await readFile(cheminPart(id))
      await effacerLot(id)
      return { ok: true, octets, type: v.type }
    },

    async supprimer(auteur, id) {
      const meta = await lireMeta(id)
      if (!meta || meta.auteur !== auteur) return false
      await effacerLot(id)
      return true
    },
  }
}
