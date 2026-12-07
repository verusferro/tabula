import { useCallback, useEffect, useState } from 'react'
import { Icone } from '@notak/tableau'
import { quand } from './Activite'
import { t } from './langue'
import { usePanneau } from './panneaux'

export interface EntreeVersion {
  id: string
  nom: string | null
  auteurNom: string | null
  cree: number
}

function libelleVersion(nom: string | null): string {
  if (nom === null) return t('versions.auto')
  if (nom === 'Avant restauration') return t('versions.avantRestauration')
  return nom
}

/**
 * Panneau d'historique des versions d'un tableau (instantanés nommés + automatiques).
 * S'ouvre dans `PlusEntete` à côté de l'activité.
 */
export function Versions({ tableau }: { tableau: string }) {
  const { ouvert, basculer, ancre, bouton, panneau } = usePanneau<HTMLDivElement, HTMLButtonElement>()
  const [liste, setListe] = useState<EntreeVersion[]>([])
  const [chargement, setChargement] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)
  const [nom, setNom] = useState('')
  const [enCours, setEnCours] = useState(false)
  const [seulementNommees, setSeulementNommees] = useState(false)
  const [confirmerId, setConfirmerId] = useState<string | null>(null)

  const charger = useCallback(async () => {
    setChargement(true)
    setErreur(null)
    try {
      const r = await fetch(`/api/tableaux/${encodeURIComponent(tableau)}/versions`, { credentials: 'same-origin' })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      setListe((await r.json()) as EntreeVersion[])
    } catch {
      setErreur(t('versions.erreurCharger'))
    } finally {
      setChargement(false)
    }
  }, [tableau])

  useEffect(() => {
    if (ouvert) void charger()
    else setConfirmerId(null)
  }, [ouvert, charger])

  const creer = async (e: React.FormEvent) => {
    e.preventDefault()
    const propre = nom.trim()
    if (!propre || enCours) return
    setEnCours(true)
    setErreur(null)
    try {
      const r = await fetch(`/api/tableaux/${encodeURIComponent(tableau)}/versions`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nom: propre }),
      })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      setNom('')
      await charger()
    } catch {
      setErreur(t('versions.erreurCreer'))
    } finally {
      setEnCours(false)
    }
  }

  const restaurer = async (vid: string) => {
    if (enCours) return
    setEnCours(true)
    setErreur(null)
    try {
      const r = await fetch(`/api/tableaux/${encodeURIComponent(tableau)}/versions/${encodeURIComponent(vid)}/restaurer`, {
        method: 'POST',
        credentials: 'same-origin',
      })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      setConfirmerId(null)
      await charger()
    } catch {
      setErreur(t('versions.erreurRestaurer'))
    } finally {
      setEnCours(false)
    }
  }

  const supprimer = async (vid: string) => {
    if (enCours) return
    setEnCours(true)
    setErreur(null)
    try {
      const r = await fetch(`/api/tableaux/${encodeURIComponent(tableau)}/versions/${encodeURIComponent(vid)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      setListe((prev) => prev.filter((v) => v.id !== vid))
    } catch {
      setErreur(t('versions.erreurSupprimer'))
    } finally {
      setEnCours(false)
    }
  }

  const visibles = seulementNommees ? liste.filter((v) => v.nom !== null) : liste

  return (
    <div className="activite" ref={ancre}>
      <button type="button" ref={bouton} className="app-menu-ligne" aria-expanded={ouvert} onClick={basculer}>
        <Icone nom="horloge" taille={18} trait={1.5} />
        <span className="app-menu-texte">
          <span>{t('versions.titre')}</span>
        </span>
      </button>
      <div className="app-panneau versions-panneau" ref={panneau} hidden={!ouvert}>
        <div className="app-panneau-tete">
          <span>{t('versions.titre')}</span>
          <button
            type="button"
            className="bouton"
            aria-pressed={seulementNommees}
            onClick={() => setSeulementNommees((v) => !v)}
          >
            {seulementNommees ? t('versions.toutes') : t('versions.nommees')}
          </button>
        </div>

        <form className="versions-form" onSubmit={creer}>
          <input
            className="champ"
            type="text"
            maxLength={120}
            placeholder={t('versions.placeholder')}
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            disabled={enCours}
          />
          <button type="submit" className="bouton bouton-plein" disabled={enCours || !nom.trim()}>
            {t('versions.enregistrer')}
          </button>
        </form>

        {erreur && (
          <p className="connexion-erreur" role="alert">
            {erreur}
          </p>
        )}

        {chargement && liste.length === 0 ? (
          <p className="app-menu-note">{t('versions.chargement')}</p>
        ) : visibles.length === 0 ? (
          <p className="app-menu-note">{t('versions.vide')}</p>
        ) : (
          <ul className="versions-liste">
            {visibles.map((v) => (
              <li key={v.id} className="versions-item">
                <div className="versions-info">
                  <strong>{libelleVersion(v.nom)}</strong>
                  <small>
                    {quand(v.cree)}
                    {v.auteurNom ? ` · ${v.auteurNom}` : ''}
                  </small>
                </div>
                <div className="versions-actions">
                  {confirmerId === v.id ? (
                    <>
                      <button type="button" className="bouton bouton-plein" disabled={enCours} onClick={() => void restaurer(v.id)}>
                        {t('versions.confirmer')}
                      </button>
                      <button type="button" className="bouton" disabled={enCours} onClick={() => setConfirmerId(null)}>
                        {t('versions.annuler')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="bouton" disabled={enCours} onClick={() => setConfirmerId(v.id)}>
                        {t('versions.restaurer')}
                      </button>
                      <button
                        type="button"
                        className="app-icone-bouton"
                        aria-label={t('versions.supprimerAria')}
                        title={t('versions.supprimer')}
                        disabled={enCours}
                        onClick={() => void supprimer(v.id)}
                      >
                        ×
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
