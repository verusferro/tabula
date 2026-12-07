import { Infobulle, themeEffectif, useReglages, useSystemeSombre } from '@notak/tableau'
import { useId, useState } from 'react'
import { t } from './langue'

/**
 * Bouton de bascule clair / sombre, posé à côté du bouton de signalement :
 * un soleil doré dont les rayons se rétractent pour laisser glisser un croissant
 * de lune et deux étoiles scintillantes avec une courbe à ressort.
 */
export function BoutonTheme() {
  const [reglages, changerReglages] = useReglages()
  const systemeSombre = useSystemeSombre()
  const sombre = themeEffectif(reglages.theme, systemeSombre) === 'sombre'
  const maskId = useId()
  const [onde, setOnde] = useState(0)

  const basculer = () => {
    setOnde((n) => n + 1)
    changerReglages({ theme: sombre ? 'clair' : 'sombre' })
  }

  const libelle = sombre ? t('reglages.theme.clair') : t('reglages.theme.sombre')
  return (
    <Infobulle libelle={libelle} raccourci="⇧⌘D">
      <button
        type="button"
        className="bouton bouton-nu bouton-theme"
        data-sombre={sombre ? 'true' : 'false'}
        aria-label={libelle}
        aria-pressed={sombre}
        onClick={basculer}
      >
        {onde > 0 && <span key={onde} className="bouton-theme-onde" aria-hidden="true" />}
        <svg className="bouton-theme-svg" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <mask id={maskId}>
            <rect x="0" y="0" width="24" height="24" fill="#fff" />
            <circle className="bouton-theme-decoupe" cx="17" cy="7" r="7" fill="#000" />
          </mask>
          <circle className="bouton-theme-disque" cx="12" cy="12" r="5" fill="currentColor" mask={`url(#${maskId})`} />
          <g className="bouton-theme-rayons" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="12" y1="2.2" x2="12" y2="4.2" />
            <line x1="12" y1="19.8" x2="12" y2="21.8" />
            <line x1="2.2" y1="12" x2="4.2" y2="12" />
            <line x1="19.8" y1="12" x2="21.8" y2="12" />
            <line x1="5.07" y1="5.07" x2="6.49" y2="6.49" />
            <line x1="17.51" y1="17.51" x2="18.93" y2="18.93" />
            <line x1="5.07" y1="18.93" x2="6.49" y2="17.51" />
            <line x1="17.51" y1="6.49" x2="18.93" y2="5.07" />
          </g>
          <g className="bouton-theme-etoiles" fill="currentColor">
            <path className="bouton-theme-etoile-1" d="M18.5 3.2 L19.1 5.1 L21 5.7 L19.1 6.3 L18.5 8.2 L17.9 6.3 L16 5.7 L17.9 5.1 Z" />
            <path className="bouton-theme-etoile-2" d="M21 9.4 L21.4 10.6 L22.6 11 L21.4 11.4 L21 12.6 L20.6 11.4 L19.4 11 L20.6 10.6 Z" />
          </g>
        </svg>
      </button>
    </Infobulle>
  )
}
