// La langue de la page avant le premier rendu (la même règle que `langue()`, @notak/tableau) : sans elle, le
// `lang="fr"` d'index.html fait proposer à Chrome de traduire une page déjà en anglais.
try {
  const choix = JSON.parse(localStorage.getItem('notak:reglages') || '{}').langue
  const nav = (navigator.languages && navigator.languages[0]) || navigator.language || ''
  document.documentElement.lang = ['fr', 'en', 'tr'].includes(choix) ? choix : !nav || /^fr/i.test(nav) ? 'fr' : /^tr/i.test(nav) ? 'tr' : 'en'
} catch {}

// L'écran d'attente de index.html prend le thème choisi dans les réglages (lireReglages, @notak/tableau), avant que l'app
// n'ait chargé. Un fichier et non un script dans la page : la politique de sécurité de l'app de bureau les refuse.
try {
  const reglages = JSON.parse(localStorage.getItem('notak:reglages') || '{}')
  const choix = reglages.theme || (localStorage.getItem('notak:theme') === 'sombre' ? 'sombre' : 'clair')
  const sombre = choix === 'sombre' || (choix === 'systeme' && matchMedia('(prefers-color-scheme: dark)').matches)
  if (sombre) document.querySelector('.ecran-attente')?.setAttribute('data-theme', 'sombre')
} catch {}
