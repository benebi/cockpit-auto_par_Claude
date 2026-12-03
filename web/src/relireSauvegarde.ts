/**
 * Relit une sauvegarde juste après sa création, comme le ferait une restauration (archive, empreintes, journal rejoué),
 * et dit ce qu'elle contient. Rien n'est écrit. Une sauvegarde protégée est d'abord déchiffrée avec son mot de passe.
 */
export interface SauvegardeVerifiee { voitures: number; documents: number }

export async function relireSauvegarde(octets: Uint8Array, motDePasse?: string): Promise<SauvegardeVerifiee> {
  const [{ lireSauvegardeAsync, contenuSauvegarde }, { dechiffrerSauvegarde }] = await Promise.all([
    import('../../src/sauvegarde.js'), import('../../src/chiffrement.js'),
  ]);
  const zip = motDePasse === undefined ? octets : await dechiffrerSauvegarde(octets, motDePasse);
  return contenuSauvegarde(await lireSauvegardeAsync(zip));
}

const pluriel = (n: number, mot: string) => `${n.toLocaleString('fr-FR')} ${mot}${n > 1 ? 's' : ''}`;

export const phraseVerifiee = (v: SauvegardeVerifiee) => `Sauvegarde vérifiée : ${pluriel(v.voitures, 'voiture')}, ${pluriel(v.documents, 'document')}.`;

export const PHRASE_ILLISIBLE = 'La sauvegarde relue ne se restaurerait pas. Refaites-la ; si cela recommence, gardez l’ancienne.';
