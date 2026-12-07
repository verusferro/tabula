import type { ChercheurBanque, DepotFichiers } from '@notak/tableau'
import { t } from './langue'

/** Les fichiers vivent sur le serveur : l'adresse d'un fichier est une route, le cookie de session suffit. */
export const adresseFichier = (id: string) => `/api/fichiers/${encodeURIComponent(id)}`

/** Au-dessus de 25 Mo, le fichier part en morceaux (`/api/fichiers/lots`) pour passer le plafond d'un tunnel. */
export const SEUIL_LOT = 25 * 1024 * 1024
/** Plafond annoncé côté client pour les fichiers déposés (aligné sur `FICHIER_LOT_MAX_DEFAUT_MO`). */
export const FICHIER_LOT_MAX_CLIENT = 256 * 1024 * 1024

export async function envoyerFichier(blob: Blob, progression?: (envoyes: number, total: number) => void): Promise<string> {
  if (blob.size > SEUIL_LOT) return envoyerEnLots(blob, progression)
  // Pour dire où en est l'envoi, il faut XMLHttpRequest : `fetch` ne montre pas la progression d'un envoi.
  if (progression) return envoyerAvecProgression(blob, progression)
  const r = await fetch('/api/fichiers', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': blob.type || 'application/octet-stream' },
    body: blob,
  })
  if (!r.ok) throw new Error(r.status === 413 ? t('fichiers.tropGros') : t('fichiers.envoiImpossible'))
  return ((await r.json()) as { id: string }).id
}

/**
 * Envoi par morceaux avec reprise sur coupure ou 409 (décalage resynchronisé via `GET /api/fichiers/lots/:id`).
 */
export async function envoyerEnLots(
  blob: Blob,
  progression?: (envoyes: number, total: number) => void,
  options: { fetchImpl?: typeof fetch; delaiMs?: (essai: number) => number } = {},
): Promise<string> {
  const f = options.fetchImpl ?? fetch
  const delaiMs = options.delaiMs ?? ((essai) => 300 * 2 ** essai)
  const type = blob.type || 'application/octet-stream'

  const init = await f('/api/fichiers/lots', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, taille: blob.size }),
  })
  if (!init.ok) throw new Error(init.status === 413 ? t('fichiers.tropGros') : t('fichiers.envoiImpossible'))
  const { id, tailleMorceau } = (await init.json()) as { id: string; tailleMorceau: number }
  const route = `/api/fichiers/lots/${encodeURIComponent(id)}`

  let decalage = 0
  let echecs = 0
  const ESSAIS_MAX = 3
  try {
    while (decalage < blob.size) {
      const fin = Math.min(blob.size, decalage + tailleMorceau)
      const morceau = blob.slice(decalage, fin)
      let res: Response | null = null
      try {
        res = await f(route, {
          method: 'PUT',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/octet-stream', 'x-decalage': String(decalage) },
          body: morceau,
        })
      } catch {
        res = null
      }

      if (res?.ok) {
        const { recu } = (await res.json()) as { recu: number }
        decalage = recu
        echecs = 0
        progression?.(decalage, blob.size)
        continue
      }

      if (res?.status === 409) {
        const corps = (await res.json().catch(() => null)) as { recu?: number } | null
        if (typeof corps?.recu === 'number' && corps.recu >= 0 && corps.recu <= blob.size && ++echecs <= ESSAIS_MAX) {
          decalage = corps.recu
          progression?.(decalage, blob.size)
          continue
        }
        throw new Error(t('fichiers.envoiImpossible'))
      }

      if (res && res.status < 500) {
        throw new Error(res.status === 413 ? t('fichiers.tropGros') : t('fichiers.envoiImpossible'))
      }

      if (++echecs > ESSAIS_MAX) throw new Error(t('fichiers.envoiImpossible'))
      const pause = delaiMs(echecs - 1)
      if (pause > 0) await new Promise((r) => setTimeout(r, pause))
      try {
        const etat = await f(route, { credentials: 'same-origin' })
        if (etat.ok) {
          const { recu } = (await etat.json()) as { recu: number }
          if (typeof recu === 'number' && recu >= 0 && recu <= blob.size) decalage = recu
        }
      } catch {
        // Nouvelle tentative au tour suivant depuis le même décalage.
      }
    }

    const fini = await f(`${route}/fin`, { method: 'POST', credentials: 'same-origin' })
    if (!fini.ok) throw new Error(fini.status === 413 ? t('fichiers.tropGros') : t('fichiers.envoiImpossible'))
    return ((await fini.json()) as { id: string }).id
  } catch (e) {
    void f(route, { method: 'DELETE', credentials: 'same-origin' }).catch(() => {})
    throw e
  }
}

function envoyerAvecProgression(blob: Blob, progression: (envoyes: number, total: number) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest()
    x.open('POST', '/api/fichiers')
    x.withCredentials = true
    x.setRequestHeader('Content-Type', blob.type || 'application/octet-stream')
    x.upload.onprogress = (e) => e.lengthComputable && progression(e.loaded, e.total)
    x.onerror = () => reject(new Error(t('fichiers.envoiImpossible')))
    x.onload = () => {
      if (x.status < 200 || x.status >= 300) return reject(new Error(x.status === 413 ? t('fichiers.tropGros') : t('fichiers.envoiImpossible')))
      try {
        resolve((JSON.parse(x.responseText) as { id: string }).id)
      } catch {
        reject(new Error(t('fichiers.envoiImpossible')))
      }
    }
    x.send(blob)
  })
}

/** Une photo de compte n'a besoin que d'une petite copie : la plus étroite que le serveur sait servir. */
export const adressePhoto = (id: string) => `${adresseFichier(id)}?l=400`

export const fichiers: DepotFichiers = {
  enregistrer: envoyerFichier,
  adresse: async (id) => adresseFichier(id),
  tailleMax: FICHIER_LOT_MAX_CLIENT,
}

/** Un aperçu manqué porte sa cause (`introuvable`, `refuse`…) : la carte la dit. */
export async function apercu(url: string) {
  const r = await fetch('/api/apercu?url=' + encodeURIComponent(url), { credentials: 'same-origin' })
  if (r.ok) return r.json()
  const { cause } = (await r.json().catch(() => ({}))) as { cause?: unknown }
  throw new Error(t('fichiers.apercuIndispo'), { cause })
}

/** L'image d'une adresse, rangée avec les fichiers du tableau. La cause d'un refus voyage dans l'erreur. */
export async function rapatrier(url: string): Promise<{ id: string; type: string }> {
  const r = await fetch('/api/fichiers/rapatrier', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  })
  if (r.ok) return r.json()
  const { cause } = (await r.json().catch(() => ({}))) as { cause?: unknown }
  throw new Error(t('fichiers.imageIndispo'), { cause })
}

/** La banque d'images : le serveur interroge le fournisseur avec sa clé. Sans clé (503), l'échec le dit en `cause`. */
export const banqueImages: ChercheurBanque = async (requete, page) => {
  const r = await fetch(`/api/images/recherche?q=${encodeURIComponent(requete)}&page=${page}`, { credentials: 'same-origin' })
  if (r.ok) return r.json()
  const { code } = (await r.json().catch(() => ({}))) as { code?: unknown }
  throw new Error(t('fichiers.imagesIndispo'), { cause: code === 'images_non_configurees' ? 'non_configuree' : 'indisponible' })
}
