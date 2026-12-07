import { t } from './langue'
import { useEffect, useState } from 'react'
import { definirFavori, listerFavoris, noterVu } from './api'
import { Icone, Infobulle } from '@notak/tableau'

/**
 * Le tableau ouvert est-il en favori (`null` tant qu'on ne sait pas, et toujours pour l'accueil), et de quoi le changer.
 * Le montrer, c'est aussi l'inscrire parmi les récents du compte.
 */
export function useFavori(tableau: string, accueil: string) {
  const [favori, setFavori] = useState<boolean | null>(null)
  useEffect(() => {
    if (tableau === accueil) return
    void noterVu(tableau)
    let vivant = true
    setFavori(null)
    listerFavoris().then(
      (l) => vivant && setFavori(l.some((t) => t.id === tableau)),
      () => vivant && setFavori(null),
    )
    return () => {
      vivant = false
    }
  }, [tableau, accueil])

  const bascule = () => {
    if (favori === null) return
    const voulu = !favori
    setFavori(voulu)
    definirFavori(tableau, voulu).catch(() => setFavori(!voulu))
  }
  return { favori: tableau === accueil ? null : favori, sansObjet: tableau === accueil, bascule }
}

/** L'étoile du tableau ouvert : le mettre en favori ou l'en retirer. */
export function Favori({ tableau, accueil }: { tableau: string; accueil: string }) {
  const { favori, sansObjet, bascule } = useFavori(tableau, accueil)
  if (sansObjet) return null
  return (
    <Infobulle libelle={favori ? t('favori.retirer') : t('favori.mettre')}>
      <button type="button" className="bouton bouton-nu bouton-etoile" disabled={favori === null} aria-pressed={favori === true} onClick={bascule}>
        <Icone nom={favori ? 'favoriPlein' : 'favori'} taille={22} trait={1.5} />
        <svg className="bouton-etoile-eclats" viewBox="0 0 28 28" width="28" height="28" aria-hidden="true">
          <path className="etoile-eclat-1" d="M23 3.2 L23.6 5.2 L25.6 5.8 L23.6 6.4 L23 8.4 L22.4 6.4 L20.4 5.8 L22.4 5.2 Z" />
          <path className="etoile-eclat-2" d="M5.2 19.6 L5.7 21.1 L7.2 21.6 L5.7 22.1 L5.2 23.6 L4.7 22.1 L3.2 21.6 L4.7 21.1 Z" />
          <path className="etoile-eclat-3" d="M5.5 4.8 L5.9 6.0 L7.1 6.4 L5.9 6.8 L5.5 8.0 L5.1 6.8 L3.9 6.4 L5.1 6.0 Z" />
        </svg>
        <span className="sr-seulement">{favori ? t('favori.retirer') : t('favori.mettre')}</span>
      </button>
    </Infobulle>
  )
}
