/** Le jour d'aujourd'hui tel que le téléphone l'affiche (AAAA-MM-JJ), et non celui de l'heure universelle :
 *  entre minuit et une ou deux heures du matin en France, les deux diffèrent d'un jour. */
export function jourLocal(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
