/** Date ISO (aaaa-mm-jj) écrite en toutes lettres, en français, quelle que soit la langue du téléphone : « mardi 4 mars 2027 ». */
export function dateLongue(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
