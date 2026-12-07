import { useCallback, useEffect, useMemo, useState } from 'react'
import { t } from './langue'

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

type Onglet = 'aujourdhui' | 'etoiles' | 'toutes' | 'terminees'

function dateAujourdhuiIso(): string {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const j = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${j}`
}

/**
 * Vue transverse de toutes les tâches des tableaux accessibles (`/taches`) :
 * Aujourd'hui, Étoilées, Toutes, Terminées — cocher ici coche en direct sur le tableau.
 */
export function PageTaches({ ouvrirTableau }: { ouvrirTableau: (id: string) => void }) {
  const [taches, setTaches] = useState<TacheTransverse[]>([])
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState<string | null>(null)
  const [onglet, setOnglet] = useState<Onglet>('toutes')
  const [filtre, setFiltre] = useState('')
  const aujourdhui = dateAujourdhuiIso()

  const charger = useCallback(async () => {
    setChargement(true)
    setErreur(null)
    try {
      const r = await fetch('/api/taches', { credentials: 'same-origin' })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      setTaches((await r.json()) as TacheTransverse[])
    } catch {
      setErreur(t('taches.erreurCharger'))
    } finally {
      setChargement(false)
    }
  }, [])

  useEffect(() => {
    void charger()
  }, [charger])

  const cle = (item: TacheTransverse) => `${item.tableauId}:${item.elementId}:${item.indice}`

  const basculerFaite = async (tache: TacheTransverse) => {
    if (!tache.peutEditer) return
    const suivante = !tache.faite
    setTaches((prev) => prev.map((x) => (cle(x) === cle(tache) ? { ...x, faite: suivante } : x)))
    setErreur(null)
    try {
      const r = await fetch('/api/taches', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableauId: tache.tableauId,
          elementId: tache.elementId,
          indice: tache.indice,
          texte: tache.texte,
          faite: suivante,
        }),
      })
      if (r.status === 409) {
        setErreur(t('taches.erreurConflit'))
        await charger()
        return
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
    } catch {
      setTaches((prev) => prev.map((x) => (cle(x) === cle(tache) ? { ...x, faite: tache.faite } : x)))
      setErreur(t('taches.erreurMaj'))
    }
  }

  const basculerEtoile = async (tache: TacheTransverse) => {
    const suivante = !tache.etoile
    setTaches((prev) => prev.map((x) => (cle(x) === cle(tache) ? { ...x, etoile: suivante } : x)))
    try {
      const r = await fetch('/api/taches', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableauId: tache.tableauId,
          elementId: tache.elementId,
          indice: tache.indice,
          etoile: suivante,
        }),
      })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
    } catch {
      setTaches((prev) => prev.map((x) => (cle(x) === cle(tache) ? { ...x, etoile: tache.etoile } : x)))
      setErreur(t('taches.erreurEtoile'))
    }
  }

  const compteurs = useMemo(() => {
    let auj = 0
    let et = 0
    let ouv = 0
    let fin = 0
    for (const item of taches) {
      if (item.faite) {
        fin++
        continue
      }
      ouv++
      if (item.etoile) et++
      if (item.echeance && item.echeance <= aujourdhui) auj++
    }
    return { aujourdhui: auj, etoiles: et, toutes: ouv, terminees: fin }
  }, [taches, aujourdhui])

  const visibles = useMemo(() => {
    const q = filtre.trim().toLocaleLowerCase()
    return taches.filter((item) => {
      if (onglet === 'aujourdhui' && (item.faite || !item.echeance || item.echeance > aujourdhui)) return false
      if (onglet === 'etoiles' && (item.faite || !item.etoile)) return false
      if (onglet === 'toutes' && item.faite) return false
      if (onglet === 'terminees' && !item.faite) return false
      if (!q) return true
      return (
        item.texte.toLocaleLowerCase().includes(q) ||
        item.tableauTitre.toLocaleLowerCase().includes(q) ||
        item.carteTitre.toLocaleLowerCase().includes(q) ||
        (item.assigne?.toLocaleLowerCase().includes(q) ?? false)
      )
    })
  }, [taches, onglet, filtre, aujourdhui])

  return (
    <main className="app-page taches-page">
      <header className="taches-page-tete">
        <h1>{t('taches.titre')}</h1>
        <button type="button" className="bouton" onClick={() => void charger()} disabled={chargement}>
          {t('taches.actualiser')}
        </button>
      </header>

      <div className="taches-page-barre">
        <div className="taches-page-onglets" role="tablist">
          {(
            [
              ['aujourdhui', t('taches.onglet.aujourdhui')],
              ['etoiles', t('taches.onglet.etoiles')],
              ['toutes', t('taches.onglet.toutes')],
              ['terminees', t('taches.onglet.terminees')],
            ] as const
          ).map(([id, libelle]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={onglet === id}
              aria-pressed={onglet === id}
              className="bouton"
              onClick={() => setOnglet(id)}
            >
              {libelle} ({compteurs[id]})
            </button>
          ))}
        </div>
        <input
          className="champ taches-page-recherche"
          type="search"
          placeholder={t('taches.filtrer')}
          value={filtre}
          onChange={(e) => setFiltre(e.target.value)}
        />
      </div>

      {erreur && (
        <p className="connexion-erreur" role="alert">
          {erreur}
        </p>
      )}

      {chargement && taches.length === 0 ? (
        <p className="app-menu-note">{t('taches.chargement')}</p>
      ) : visibles.length === 0 ? (
        <p className="app-menu-note">{t('taches.vide')}</p>
      ) : (
        <ul className="taches-page-liste">
          {visibles.map((tache) => {
            const enRetard = !tache.faite && !!tache.echeance && tache.echeance < aujourdhui
            return (
              <li key={cle(tache)} className={tache.faite ? 'taches-page-item est-faite' : 'taches-page-item'}>
                <input
                  type="checkbox"
                  checked={tache.faite}
                  disabled={!tache.peutEditer}
                  aria-label={tache.texte}
                  onChange={() => void basculerFaite(tache)}
                />
                <div className="taches-page-corps">
                  <span className="taches-page-texte">{tache.texte}</span>
                  <div className="taches-page-meta">
                    <button
                      type="button"
                      className="bouton-lien"
                      onClick={() => ouvrirTableau(tache.tableauId)}
                    >
                      {tache.tableauTitre || t('taches.tableauDefaut')}
                      {tache.carteTitre ? ` · ${tache.carteTitre}` : ''}
                    </button>
                    {tache.echeance && (
                      <span className={enRetard ? 'taches-page-puce est-retard' : 'taches-page-puce'}>
                        {tache.echeance}
                      </span>
                    )}
                    {tache.assigne && <span className="taches-page-puce">@{tache.assigne}</span>}
                  </div>
                </div>
                <button
                  type="button"
                  className={tache.etoile ? 'app-icone-bouton taches-page-etoile est-active' : 'app-icone-bouton taches-page-etoile'}
                  aria-label={tache.etoile ? t('taches.retirerEtoile') : t('taches.ajouterEtoile')}
                  aria-pressed={tache.etoile}
                  onClick={() => void basculerEtoile(tache)}
                >
                  {tache.etoile ? '★' : '☆'}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}
