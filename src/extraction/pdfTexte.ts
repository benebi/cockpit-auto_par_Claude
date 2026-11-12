/** Sous-ensemble de pdf.js utilisé : identique dans la version Node et la version navigateur. */
export type ChargeurPdf = (o: { data: Uint8Array; useSystemFonts?: boolean; isEvalSupported?: boolean }) => {
  promise: Promise<{
    numPages: number;
    getPage(i: number): Promise<{ getTextContent(): Promise<{ items: ({ str: string; hasEOL?: boolean } | object)[] }> }>;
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
    for (const item of contenu.items) {
      if (!('str' in item)) continue;
      texte += item.str + (item.hasEOL ? '\n' : ' ');
    }
    // pdf.js sépare les fragments par des blancs multiples : on les ramène à une espace.
    pages.push(texte.replace(/[ \t]{2,}/g, ' ').replace(/ \n/g, '\n'));
  }
  await pdf.destroy();
  return pages;
}
