/**
 * Fils de calcul du moteur : plusieurs seulement si la page est isolée (en-têtes COOP/COEP de _headers), sans quoi le
 * WebAssembly partagé n'existe pas. Mesuré (banc Node) : deux fils lisent une page 1,6 fois plus vite, quatre 1,9 fois.
 * Pas sur Safari (iPhone) tant que la mémoire partagée n'y a pas été essayée sur un vrai téléphone : un seul fil, comme avant.
 */
export function filsDeCalcul(contexte: { isole: boolean; coeurs: number; agent: string } = {
  isole: globalThis.crossOriginIsolated === true, coeurs: globalThis.navigator?.hardwareConcurrency ?? 1, agent: globalThis.navigator?.userAgent ?? '',
}): number {
  const safari = /AppleWebKit/.test(contexte.agent) && !/Chrome|Chromium|Android/.test(contexte.agent);
  if (!contexte.isole || safari) return 1;
  return Math.max(1, Math.min(4, Math.floor(contexte.coeurs / 2)));
}

/**
 * Côté de la détection OCR : 1 600 px (petits caractères des procès-verbaux) sauf là où la mémoire WebAssembly est comptée.
 * À 1 600, la détection traite 1,56 fois plus de pixels qu'à 1 280. Sur Safari (iPhone ancien, mémoire plafonnée) ou sur un
 * appareil qui annonce moins de 4 Go (Chrome arrondit : 6 Go annoncés 4), on garde 1 280, comme avant.
 */
export function coteDetection(contexte: { memoire: number | undefined; agent: string } = {
  memoire: (globalThis.navigator as { deviceMemory?: number } | undefined)?.deviceMemory, agent: globalThis.navigator?.userAgent ?? '',
}): number {
  const safari = /AppleWebKit/.test(contexte.agent) && !/Chrome|Chromium|Android/.test(contexte.agent);
  return safari || (contexte.memoire !== undefined && contexte.memoire < 4) ? 1280 : 1600;
}
