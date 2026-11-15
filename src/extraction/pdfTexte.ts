/** Sous-ensemble de pdf.js utilisé : identique dans la version Node et la version navigateur. */
export type ChargeurPdf = (o: { data: Uint8Array; useSystemFonts?: boolean; isEvalSupported?: boolean }) => {
  promise: Promise<{
    numPages: number;
    getPage(i: number): Promise<{ getTextContent(): Promise<{ items: ({ str: string; hasEOL?: boolean; transform?: number[]; width?: number; height?: number } | object)[] }> }>;
    destroy(): Promise<void>;
  }>;
};

/** Texte d'un PDF page par page, en conservant les retours à la ligne. */
export async function textePdf(getDocument: ChargeurPdf, octets: Uint8Array): Promise<string[]> {
  const pdf = await getDocument({ data: new Uint8Array(octets), useSystemFonts: true, isEvalSupported: false }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const contenu = await (await pdf.getPage(i)).getTextContent();
    let texte = '';
    // pdf.js rend le texte par fragments, parfois lettre par lettre (crénage, changement de police pour un accent), et
    // signale lui-même les espaces par des fragments « " " ». Deux fragments qui se touchent sur la même ligne forment
    // un seul mot : en mettre une espace entre eux donnait « contr ô le », « A T E L IE R ».
    let fin: { x: number; y: number; h: number } | null = null;
    for (const item of contenu.items) {
      if (!('str' in item)) continue;
      const [, , , d = 0, x = 0, y = 0] = item.transform ?? [];
      const h: number = item.height || Math.abs(d) || fin?.h || 10;
      if (fin && item.str && item.transform && !/\s$/.test(texte) && !/^[\s\u0300-\u036f]/.test(item.str)) {
        const memeLigne = Math.abs(y - fin.y) < h * 0.5;
        if (!memeLigne || x - fin.x > h * 0.2 || x < fin.x - h) texte += ' ';
      } else if (!item.transform && texte && !/\s$/.test(texte)) texte += ' ';
      // Caractères à usage privé (police sans table de correspondance) : illisibles, on ne les garde pas.
      texte += item.str.replace(/[\ue000-\uf8ff]/g, ' ') + (item.hasEOL ? '\n' : '');
      // Un accent combinant est posé en arrière, sur sa lettre : il ne fait pas reculer la fin du mot.
      const combinant: boolean = fin !== null && /^[\u0300-\u036f]+$/.test(item.str);
      if (item.transform) fin = item.hasEOL ? null : combinant ? fin : { x: x + (item.width ?? 0), y, h };
    }
    // pdf.js sépare les fragments par des blancs multiples : on les ramène à une espace.
    // Accents décomposés (« o » suivi d'un circonflexe combinant) : recomposés, sinon « contrôle » n'est plus reconnu.
    pages.push(texte.normalize('NFC').replace(/[ \t]{2,}/g, ' ').replace(/ \n/g, '\n'));
  }
  await pdf.destroy();
  return pages;
}
