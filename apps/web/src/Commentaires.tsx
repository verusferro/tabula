import { useMemo, useState, useSyncExternalStore } from 'react'
import {
  type EspaceNavigable,
  type FilDuTableau,
  type Id,
  Icone,
  Infobulle,
  PastillePersonne,
  Segments,
  demanderLeFil,
  filsDuTableau,
  marquerLu,
  nonLus,
  useLus,
} from '@notak/tableau'
import { quand } from './Activite'
import { t, tn } from './langue'
import { usePanneau } from './panneaux'

type Filtre = 'nonLus' | 'ouverts' | 'resolus'

/** Les fils de discussion du tableau ouvert, le plus récemment écrit d'abord, et ceux que je n'ai pas lus. */
export interface CommentairesDuTableau {
  fils: FilDuTableau[]
  aLire: FilDuTableau[]
  moi: string
}

/** Le « lu » est celui des épingles de la toile (`suivi.ts`) : ouvrir un fil ici ou sur la toile l'éteint des deux côtés. */
export function useCommentaires(espace: EspaceNavigable, tableau: Id, moi: string): CommentairesDuTableau {
  const magasin = espace.magasin(tableau)
  const etat = useSyncExternalStore(magasin.ecouter, magasin.lire)
  useLus()
  const fils = useMemo(() => filsDuTableau(etat.elements), [etat.elements])
  const aLire = fils.filter((f) => nonLus(f.suivi, f.messages, moi).length > 0)
  return { fils, aLire, moi }
}

/**
 * La liste, filtrée en non lus, ouverts ou résolus. Une rangée mène au fil (la toile s'y pose et l'ouvre) ; on y répond
 * là, pas ici.
 */
export function ListeCommentaires({ commentaires: { fils, aLire, moi }, aller }: { commentaires: CommentairesDuTableau; aller(): void }) {
  const [filtre, setFiltre] = useState<Filtre>('nonLus')
  const montres = filtre === 'nonLus' ? aLire : fils.filter((f) => f.resolu === (filtre === 'resolus'))
  const ouvrir = (f: FilDuTableau) => {
    aller()
    demanderLeFil(f.element, f.cle)
  }
  return (
    <>
      <div className="app-panneau-tete">
        <span>{t('commentaire.titre')}</span>
        <button type="button" className="bouton-lien" disabled={aLire.length === 0} onClick={() => aLire.forEach((f) => marquerLu(f.suivi, f.dernier))}>
          {t('cloche.toutLu')}
        </button>
      </div>
      <Segments<Filtre>
        libelle={t('commentaire.titre')}
        valeur={filtre}
        onChange={setFiltre}
        options={[
          { valeur: 'nonLus', libelle: t('commentaires.filtreNonLus') },
          { valeur: 'ouverts', libelle: t('commentaires.filtreOuverts') },
          { valeur: 'resolus', libelle: t('commentaires.filtreResolus') },
        ]}
      />
      {montres.length === 0 && (
        <p className="app-panneau-vide">
          <Icone nom="commentaire" taille={22} trait={1.5} />
          {fils.length === 0 ? t('commentaires.aucun') : t('commentaires.rienIci')}
        </p>
      )}
      <ul className="cloche-liste">
        {montres.map((f) => {
          const premier = f.messages[0]!
          const dernier = f.messages[f.messages.length - 1]!
          const nouveau = nonLus(f.suivi, f.messages, moi).length > 0
          return (
            <li key={`${f.element}:${f.cle}`} data-lu={nouveau ? undefined : ''}>
              <button type="button" onClick={() => ouvrir(f)}>
                <PastillePersonne nom={dernier.auteur.nom} couleur={dernier.auteur.couleur} titre="" />
                <span className="cloche-texte">
                  <span className="commentaires-extrait">{premier.texte}</span>
                  {f.messages.length > 1 && <small className="activite-elements">{t('commentaires.dernier', { nom: dernier.auteur.nom, texte: dernier.texte })}</small>}
                  <small>
                    {tn('commentaires.messages', f.messages.length)} · {quand(f.dernier)}
                  </small>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}

/** Le bouton de l'en-tête du bureau, avec le nombre de fils non lus, et son panneau. */
export function Commentaires({ espace, tableau, moi }: { espace: EspaceNavigable; tableau: Id; moi: string }) {
  const { ouvert, regler, basculer, ancre, bouton, panneau } = usePanneau<HTMLDivElement, HTMLButtonElement>()
  const commentaires = useCommentaires(espace, tableau, moi)
  const n = commentaires.aLire.length
  return (
    <div className="commentaires" ref={ancre}>
      <Infobulle libelle={n > 0 ? tn('commentaires.nonLus', n) : t('commentaire.titre')} desactivee={ouvert}>
        <button type="button" ref={bouton} className="bouton bouton-nu bouton-cloche" aria-expanded={ouvert} onClick={basculer}>
          <Icone nom="commentaire" taille={22} trait={1.5} />
          <span className="sr-seulement">{t('commentaire.titre')}</span>
          {n > 0 && <span className="cloche-compte">{n > 99 ? '99+' : n}</span>}
        </button>
      </Infobulle>
      {ouvert && (
        <div className="app-panneau cloche-panneau commentaires-panneau" ref={panneau} role="dialog" aria-label={t('commentaire.titre')}>
          <ListeCommentaires commentaires={commentaires} aller={() => regler(false)} />
        </div>
      )}
    </div>
  )
}
