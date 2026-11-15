import { describe, expect, it } from 'vitest';
import { lireOctets, type Lecteur } from '../src/extraction/lecture.js';

const lecteur = (pages: string[]) => ({ pdf: async () => pages }) as unknown as Lecteur;
const lire = (pages: string[]) => lireOctets('document.pdf', new Uint8Array(), lecteur(pages));

describe('PDF : texte ou scan', () => {
  it('un PDF de texte est lu tel quel', async () => {
    const lu = await lire(['FACTURE N° 2025-0412\nGarage du Centre, 12 rue des Lilas\nVidange moteur 89,00 €\nTotal TTC : 106,80 €']);
    expect(lu.methode).toBe('texte_pdf');
  });

  it('un scan qui ne porte que le filigrane de l’appli de scan est lu comme une image', async () => {
    await expect(lire(['Scanné avec CamScanner', '2'])).rejects.toMatchObject({ code: 'pdf_sans_texte' });
  });

  it('un texte fait de signes sans suite (police sans correspondance) est lu comme une image', async () => {
    const signes = '\u0003\u0015\u0018\u0005$\u0012\u0007\u001f\u0002~^`\u0011{}\u0004\u0013[]\u0006\\\u0010'.repeat(12) + ' Page 1 sur 1 du document imprimé le 12 mars';
    await expect(lire([signes])).rejects.toMatchObject({ code: 'pdf_sans_texte' });
  });
});
