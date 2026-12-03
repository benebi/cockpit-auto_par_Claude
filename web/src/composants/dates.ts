import { formatDate } from '../formatsFr';

/** Date ISO (aaaa-mm-jj) écrite en toutes lettres, en français, quelle que soit la langue du téléphone : « mardi 4 mars 2027 ». */
export function dateLongue(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  // « jeudi 1er mai 2025 », pas « jeudi 1 mai 2025 ».
  return formatDate({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d).replace(/ 1 /, ' 1er ');
}

/** Texte du moteur rendu lisible : sans préfixe ni chiffre technique, dates ISO en français. */
export const lisible = (t: string) => t
  .replace(/^Mis en attente\s*:\s*/u, '')
  .replace(/\s*\(confiance [\d.,]+\)/g, '')
  .replace(/\bni VIN\b/g, 'ni numéro de série')
  .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_, a: string, m: string, j: string) => formatDate({ day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${a}-${m}-${j}T12:00:00Z`)).replace(/^1 /, '1er '));
