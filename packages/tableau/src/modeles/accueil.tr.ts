// Rehberin Türkçe sürümü: `accueil.ts` ile aynı yapı, çevrilmiş metinler.
import type { ModeleTableau } from './construire'

export const ACCUEIL_TR: ModeleTableau = {
  id: 'accueil',
  titre: 'Ana pano',
  resume: 'Tabula’nın hareketleri, doğrudan tuval üzerinde anlatılır.',
  couleur: 'bleu',
  elements: [
    { genre: 'titre', texte: 'Tabula’ya hoş geldiniz', x: 44, y: 0 },
    {
      genre: 'note',
      texte:
        '# Sınırları olmayan bir tuval\nFikirlerinizi istediğiniz yere, istediğiniz sırayla yerleştirin. Bu pano temel hareketleri gösterir: düzenleyin, taşıyın, silin — hepsi sizin.',
      couleur: 'jaune',
      x: 0,
      y: 8,
      largeur: 72,
    },
    {
      genre: 'colonne',
      titre: 'Yerleştirin',
      couleur: 'bleu',
      x: 0,
      y: 24,
      contenu: [
        { genre: 'note', texte: '# Bir not\nBoş alana çift tıklayın ve yazmaya başlayın.' },
        { genre: 'note', texte: '# Bir araç\nSol çubuktan bir aracı tuvale sürükleyin: sütun, görevler, bağlantı, görsel, pano.' },
        { genre: 'note', texte: '# Sürükleyip bırakın\nMasaüstünüzden görsel veya dosya bırakın ya da bir adres yapıştırın: hemen karta dönüşür.' },
      ],
    },
    {
      genre: 'colonne',
      titre: 'Düzenleyin',
      couleur: 'vert',
      x: 38,
      y: 24,
      contenu: [
        { genre: 'note', texte: '# Sütun içinde\nBir notu sütuna sürükleyin: alt alta dizilir ve birlikte taşınırlar.' },
        { genre: 'taches', titre: 'Deneyin', taches: ['Bu görevi işaretleyin', 'Bir notun başına [] yazarak listeye dönüştürün', 'Bu listeyi bir sütuna sürükleyin'] },
        { genre: 'note', texte: '# Sıralanmamış\nCmd+\\ yerini bekleyen öğelerin tepsisini açar.' },
      ],
    },
    {
      genre: 'colonne',
      titre: 'Gezinin',
      couleur: 'orange',
      x: 76,
      y: 24,
      contenu: [
        { genre: 'note', texte: '# Yakınlaştırma ve görünüm\nYakınlaştırmak için Cmd ve + ya da −, tümünü görmek için Z, tuvali kaydırmak için Boşluk tuşuna basıp sürükleyin.' },
        { genre: 'note', texte: '# Pano içinde panolar\nPano aracı bir kart yerleştirir: içine girmek için çift tıklayın, yukarı çıkmak için Cmd+U kullanın.' },
        { genre: 'note', texte: '# Arama\nCmd+F önce bu panoda, sonra tüm panolarınızda arar.' },
      ],
    },
    {
      genre: 'colonne',
      titre: 'Daha fazlası',
      couleur: 'violet',
      x: 114,
      y: 24,
      contenu: [
        { genre: 'note', texte: '# Kısayollar\nHepsini görmek için / yazın. Hesap menünüzdeki Yardım seçeneği de kısayolları açar.' },
        { genre: 'note', texte: '# Şablonlar\nPano şablonu aracı hazır düzenlenmiş bir pano oluşturur: toplantı, seyahat, storyboard…' },
        { genre: 'note', texte: '# Paylaşım\nPaylaş düğmesi e-posta ile davet etmenizi veya salt okunur bağlantı yayınlamanızı sağlar.' },
        { genre: 'note', texte: '# Ayarlar\nCmd+, tema, boyut, fotoğraf ve renk ayarlarınızı açar.' },
      ],
    },
  ],
}
