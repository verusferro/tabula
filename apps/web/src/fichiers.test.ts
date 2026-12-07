import { describe, expect, it } from 'vitest'
import { envoyerEnLots } from './fichiers'

describe('envoyerEnLots', () => {
  it('envoie en morceaux et reprend après un 409 puis une coupure réseau', async () => {
    const contenu = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    const blob = new Blob([contenu], { type: 'video/mp4' })
    let recu = 0
    const assemble: number[] = []
    let deja409 = false
    let dejaCoupure = false
    const progres: [number, number][] = []

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (url === '/api/fichiers/lots' && method === 'POST') {
        return new Response(JSON.stringify({ id: 'lot-1', tailleMorceau: 4 }), { status: 201 })
      }
      if (url === '/api/fichiers/lots/lot-1' && method === 'GET') {
        return new Response(JSON.stringify({ recu, taille: contenu.length }), { status: 200 })
      }
      if (url === '/api/fichiers/lots/lot-1' && method === 'PUT') {
        const decalage = Number((init?.headers as Record<string, string>)['x-decalage'])
        const morceau = new Uint8Array(await (init?.body as Blob).arrayBuffer())
        if (!deja409 && decalage === 4) {
          deja409 = true
          // Simule un serveur qui avait déjà 4 octets mais répond 409 pour tester la resynchro.
          return new Response(JSON.stringify({ recu: 4 }), { status: 409 })
        }
        if (!dejaCoupure && decalage === 8) {
          dejaCoupure = true
          // Simule une coupure réseau après écriture partielle ou avant réception de réponse.
          throw new TypeError('network down')
        }
        expect(decalage).toBe(recu)
        assemble.push(...morceau)
        recu += morceau.length
        return new Response(JSON.stringify({ recu }), { status: 200 })
      }
      if (url === '/api/fichiers/lots/lot-1/fin' && method === 'POST') {
        return new Response(JSON.stringify({ id: 'fichier-final' }), { status: 201 })
      }
      return new Response(null, { status: 404 })
    }

    const id = await envoyerEnLots(blob, (e, t) => progres.push([e, t]), {
      fetchImpl,
      delaiMs: () => 0,
    })

    expect(id).toBe('fichier-final')
    expect(assemble).toEqual([...contenu])
    expect(progres.at(-1)).toEqual([10, 10])
  })
})
