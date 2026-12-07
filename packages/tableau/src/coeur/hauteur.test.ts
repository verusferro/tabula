import { describe, expect, it } from 'vitest'
import { type Hauteur, hauteurSuivie, hauteurTiree, hauteurVers } from './hauteur'

describe('hauteur tirée', () => {
  it('borne le haut quand le contenu dépasse', () => {
    expect(hauteurTiree(120, 300)).toEqual({ max: 12 })
  })

  it('garde de la place sous un contenu court', () => {
    expect(hauteurTiree(200, 60)).toEqual({ min: 20 })
  })

  it('rend la hauteur au contenu quand on s’en approche', () => {
    expect(hauteurTiree(110, 125)).toBeUndefined()
    expect(hauteurTiree(100, 100)).toBeUndefined()
  })

  it('ne descend jamais sous une ligne, ni sous deux quand il y en a plusieurs', () => {
    expect(hauteurTiree(10, 300)).toEqual({ max: 9 })
    expect(hauteurTiree(10, 58)).toBeUndefined()
  })
})

describe('hauteur suivie pendant le geste', () => {
  it('suit le pointeur sans arrondi à la grille', () => {
    expect(hauteurSuivie(123, 300)).toEqual({ max: 12.3 })
    expect(hauteurSuivie(207, 60)).toEqual({ min: 20.7 })
  })

  it('ne saute pas vers le contenu quand on s’en approche, et garde le plancher', () => {
    expect(hauteurSuivie(112, 125)).toEqual({ max: 11.2 })
    expect(hauteurSuivie(10, 300)).toEqual({ max: 9 })
  })

  it('rejoint la hauteur lâchée en douceur, sans la dépasser', () => {
    const cible = hauteurTiree(123, 300)
    let h: Hauteur | undefined = hauteurSuivie(123, 300)
    const vues: number[] = []
    for (let i = 0; i < 60 && h !== cible; i++) {
      h = hauteurVers(h, cible, 300, false)
      if (h && 'max' in h) vues.push(h.max)
    }
    expect(h).toBe(cible)
    expect(vues.length).toBeGreaterThan(2)
    expect(vues.every((v, i) => v <= (vues[i - 1] ?? 12.3) && v >= 12)).toBe(true)
  })

  it('va au contenu quand la hauteur lâchée y revient, et d’un coup à la dernière image', () => {
    expect(hauteurVers({ max: 11.2 }, hauteurTiree(112, 125), 125, true)).toBeUndefined()
  })
})
