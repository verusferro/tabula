import { existsSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DUREE_LOT_MS, creerDepotLots, fichierLotMaxDe, validerDepotFichier } from './lots.ts'

describe('lots de fichiers (envois en morceaux)', () => {
  let dossier: string

  beforeEach(async () => {
    dossier = await mkdtemp(join(tmpdir(), 'notak-lots-'))
  })

  afterEach(async () => {
    await rm(dossier, { recursive: true, force: true })
  })

  it('assemble les morceaux, rend les octets et supprime le .part à la fin', async () => {
    const depot = creerDepotLots({ dossierFichiers: dossier, tailleMax: 1024, tailleMorceau: 4 })
    const c = await depot.creer('u1', 'video/mp4', 10)
    expect(c.ok).toBe(true)
    if (!c.ok) return

    expect(await depot.ajouter('u1', c.id, 0, Buffer.from('abcd'))).toEqual({ ok: true, recu: 4 })
    expect(await depot.ajouter('u1', c.id, 4, Buffer.from('efgh'))).toEqual({ ok: true, recu: 8 })
    expect(await depot.ajouter('u1', c.id, 8, Buffer.from('ij'))).toEqual({ ok: true, recu: 10 })

    const f = await depot.finaliser('u1', c.id)
    expect(f.ok).toBe(true)
    if (!f.ok) return
    expect(f.octets.toString('utf8')).toBe('abcdefghij')
    expect(f.type).toBe('video/mp4')
    expect(existsSync(join(dossier, '.lots', c.id))).toBe(false)
  })

  it('reprend après un 409 (décalage faux) avec le décalage exact reçu', async () => {
    const depot = creerDepotLots({ dossierFichiers: dossier, tailleMax: 1024, tailleMorceau: 4 })
    const c = await depot.creer('u1', 'application/octet-stream', 6)
    if (!c.ok) throw new Error('echec')

    expect(await depot.ajouter('u1', c.id, 0, Buffer.from('abc'))).toEqual({ ok: true, recu: 3 })
    const conflit = await depot.ajouter('u1', c.id, 0, Buffer.from('abc'))
    expect(conflit).toMatchObject({ ok: false, statut: 409, recu: 3 })

    expect(await depot.etat('u1', c.id)).toMatchObject({ recu: 3, taille: 6 })
    expect(await depot.ajouter('u1', c.id, 3, Buffer.from('def'))).toEqual({ ok: true, recu: 6 })
    const f = await depot.finaliser('u1', c.id)
    expect(f.ok && f.octets.toString('utf8')).toBe('abcdef')
  })

  it('refuse un autre propriétaire (404) sur etat, ajouter, finaliser et supprimer', async () => {
    const depot = creerDepotLots({ dossierFichiers: dossier, tailleMax: 1024, tailleMorceau: 4 })
    const c = await depot.creer('u1', 'image/png', 4)
    if (!c.ok) throw new Error('echec')

    expect(await depot.etat('u2', c.id)).toBeNull()
    expect(await depot.ajouter('u2', c.id, 0, Buffer.from('abcd'))).toMatchObject({ ok: false, statut: 404 })
    expect(await depot.finaliser('u2', c.id)).toMatchObject({ ok: false, statut: 404 })
    expect(await depot.supprimer('u2', c.id)).toBe(false)
    expect(existsSync(join(dossier, '.lots', c.id))).toBe(true)

    expect(await depot.supprimer('u1', c.id)).toBe(true)
    expect(existsSync(join(dossier, '.lots', c.id))).toBe(false)
  })

  it('refuse /fin incomplet (400) et les fichiers au-dessus du plafond (413)', async () => {
    const depot = creerDepotLots({ dossierFichiers: dossier, tailleMax: 10, tailleMorceau: 4 })
    expect(await depot.creer('u1', 'video/mp4', 11)).toMatchObject({ ok: false, statut: 413, code: 'trop_gros' })
    expect(await depot.creer('u1', 'video/mp4', 0)).toMatchObject({ ok: false, statut: 400, code: 'fichier_vide' })

    const c = await depot.creer('u1', 'video/mp4', 8)
    if (!c.ok) throw new Error('echec')
    await depot.ajouter('u1', c.id, 0, Buffer.from('abcd'))
    expect(await depot.finaliser('u1', c.id)).toMatchObject({ ok: false, statut: 400, code: 'incomplet' })
    // Un morceau plus grand que tailleMorceau ou dépassant la taille annoncée -> 413.
    expect(await depot.ajouter('u1', c.id, 4, Buffer.from('12345'))).toMatchObject({ ok: false, statut: 413 })
  })

  it('plafonne les lots ouverts par utilisateur (429) et purge les lots expirés (> 24 h)', async () => {
    let horloge = 1_000_000
    const depot = creerDepotLots({
      dossierFichiers: dossier,
      tailleMax: 1024,
      maxOuvertsParUtilisateur: 3,
      maintenant: () => horloge,
    })
    const ids: string[] = []
    for (let i = 0; i < 3; i++) {
      const c = await depot.creer('u1', 'application/octet-stream', 10)
      expect(c.ok).toBe(true)
      if (c.ok) ids.push(c.id)
    }
    expect(await depot.creer('u1', 'application/octet-stream', 10)).toMatchObject({ ok: false, statut: 429, code: 'trop_de_lots' })
    // Un autre compte n'est pas bloqué par u1.
    expect((await depot.creer('u2', 'application/octet-stream', 10)).ok).toBe(true)

    // Après 24 h, les 3 lots de u1 sont purgés et ses .part effacés.
    horloge += DUREE_LOT_MS + 1
    const neuf = await depot.creer('u1', 'application/octet-stream', 10)
    expect(neuf.ok).toBe(true)
    for (const id of ids) expect(existsSync(join(dossier, '.lots', id))).toBe(false)
  })

  it('lit NOTAK_FICHIER_MAX_MO (256 Mo par défaut) et partage la validation', () => {
    expect(fichierLotMaxDe({})).toBe(256 * 1024 * 1024)
    expect(fichierLotMaxDe({ NOTAK_FICHIER_MAX_MO: '512' })).toBe(512 * 1024 * 1024)
    expect(fichierLotMaxDe({ NOTAK_FICHIER_MAX_MO: 'abc' })).toBe(256 * 1024 * 1024)
    expect(validerDepotFichier('  image/png\r\n ', 10, 100)).toEqual({ ok: true, type: 'image/png', taille: 10 })
    expect(validerDepotFichier('', 10, 100)).toEqual({ ok: true, type: 'application/octet-stream', taille: 10 })
  })
})
