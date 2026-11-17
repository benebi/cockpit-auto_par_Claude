// Papiers de frontaliers : factures d'atelier allemande, suisse (CHF), italienne, luxembourgeoise, belge en néerlandais,
// anglaise (miles, livres), devis allemand et rapport de contrôle allemand (TÜV, à laisser « inconnu » : ce n'est pas un
// contrôle technique français). Une somme en francs suisses ou en livres n'est jamais un montant en euros ; des miles ne
// sont pas des kilomètres. Ateliers, personnes et plaques inventés ; totaux recalculés.

const css = `
  body { font-family: Arial, Helvetica, sans-serif; margin: 0; background: #fff; color: #111; }
  .page { width: 1240px; min-height: 1754px; padding: 90px 100px; box-sizing: border-box; font-size: 25px; line-height: 1.45; }
  .tete { display: flex; justify-content: space-between; margin-bottom: 50px; } .tete b { font-size: 34px; }
  h1 { font-size: 40px; margin: 10px 0 20px; } table { width: 100%; border-collapse: collapse; margin: 30px 0; }
  th { text-align: left; border-bottom: 3px solid #333; padding: 8px 6px; } td { border-bottom: 1px solid #bbb; padding: 9px 6px; }
  .d { text-align: right; } .tot { width: 520px; margin-left: auto; } .tot div { display: flex; justify-content: space-between; padding: 5px 0; }
  .g { font-weight: bold; font-size: 29px; border-top: 3px solid #333; padding-top: 10px !important; } .p { margin-top: 40px; font-size: 22px; color: #333; }
`;
const facture = ({ atelier, adresse, titre, numero, date, vehicule, colonnes, lignes, totaux, pied = '' }) => `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body><div class="page">
  <div class="tete"><div><b>${atelier}</b><br>${adresse}</div><div style="text-align:right">${date}</div></div>
  <h1>${titre}</h1><div>${numero}</div><div style="margin-top:14px">${vehicule}</div>
  <table><tr>${colonnes.map((c, i) => `<th${i ? ' class="d"' : ''}>${c}</th>`).join('')}</tr>
  ${lignes.map((l) => `<tr>${l.map((c, i) => `<td${i ? ' class="d"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</table>
  <div class="tot">${totaux.map(([a, b], i) => `<div${i === totaux.length - 1 ? ' class="g"' : ''}><span>${a}</span><span>${b}</span></div>`).join('')}</div>
  <p class="p">${pied}</p></div></body></html>`;

const DOCS = [
  {
    // Allemagne, en euros : « Rechnung », « MwSt », kilométrage à point des milliers.
    id: 'fr-de-oelwechsel', type: 'facture',
    attendu: { plaque: 'FG-318-LK', date: '2026-10-05', montant: 21182, km: 84215, operations: 'filtre_huile+vidange' },
    html: facture({ atelier: 'Autohaus Saarblick GmbH (fiktiv)', adresse: 'Mainzer Str. 14 · 66111 Saarbrücken', titre: 'RECHNUNG', numero: 'Rechnungs-Nr. 2026-10418', date: 'Datum: 05.10.2026',
      vehicule: 'Kennzeichen: FG-318-LK · Fahrzeug: Renault Mégane · Kilometerstand: 84.215 km',
      colonnes: ['Bezeichnung', 'Menge', 'Betrag'], lignes: [['Ölwechsel inkl. Motoröl 5W-30 (4,8 l)', '1', '96,00'], ['Ölfilter', '1', '18,50'], ['Arbeitslohn', '1', '63,50']],
      totaux: [['Nettobetrag', '178,00 €'], ['MwSt. 19 %', '33,82 €'], ['Gesamtbetrag', '211,82 €']], pied: 'Zahlbar sofort ohne Abzug. Vielen Dank für Ihren Auftrag.' }),
  },
  {
    // Allemagne : freins avant.
    id: 'fr-de-bremsen', type: 'facture',
    attendu: { plaque: 'EB-772-HT', date: '2026-09-22', montant: 38675, km: 132410, operations: 'disques+plaquettes' },
    html: facture({ atelier: 'Kfz-Meisterbetrieb Weber (fiktiv)', adresse: 'Hauptstraße 3 · 77694 Kehl', titre: 'Rechnung', numero: 'Nr. R-55021', date: 'Datum: 22.09.2026',
      vehicule: 'Amtl. Kennzeichen FR EB-772-HT · VW Golf VII · km-Stand 132.410',
      colonnes: ['Position', 'Anz.', 'Gesamt'], lignes: [['Bremsbeläge vorne', '1', '89,00'], ['Bremsscheiben vorne (Satz)', '1', '146,00'], ['Montage Bremsen VA', '1', '90,00']],
      totaux: [['Summe netto', '325,00 €'], ['zzgl. 19 % MwSt.', '61,75 €'], ['Rechnungsbetrag', '386,75 €']], pied: 'Bremsflüssigkeit geprüft, in Ordnung.' }),
  },
  {
    // Suisse, en francs : la somme n'est pas en euros, elle ne doit pas être prise comme telle.
    id: 'fr-ch-chf', type: 'facture',
    attendu: { plaque: 'GD-045-PV', date: '2026-08-14', km: 61980, operations: 'filtre_huile+vidange' },
    html: facture({ atelier: 'Garage Rheinblick AG (fiktiv)', adresse: 'Elsässerstrasse 88 · 4056 Basel', titre: 'RECHNUNG', numero: 'Rechnung Nr. 88-3310', date: 'Basel, 14.08.2026',
      vehicule: 'Kontrollschild: F GD-045-PV · Peugeot 3008 · Kilometerstand 61 980',
      colonnes: ['Beschreibung', 'Menge', 'CHF'], lignes: [['Ölwechsel', '1', '119.00'], ['Ölfilter', '1', '24.50'], ['Arbeit', '1', '85.00']],
      totaux: [['Total exkl. MWST', 'CHF 228.50'], ['MWST 8,1 %', 'CHF 18.51'], ['Total CHF', '247.01']], pied: 'Zahlbar innert 30 Tagen. IBAN CH00 0000 0000 0000 0000 0.' }),
  },
  {
    // Italie, en euros : « Fattura », « IVA », « cambio olio ».
    id: 'fr-it-tagliando', type: 'facture',
    attendu: { plaque: 'FM-603-RA', date: '2026-07-18', montant: 25010, km: 112430, operations: 'filtre_air+filtre_huile+vidange' },
    html: facture({ atelier: 'Officina Riviera di Ponente (fittizia)', adresse: 'Via Aurelia 210 · 18039 Ventimiglia (IM)', titre: 'FATTURA', numero: 'Fattura n. 412/2026', date: 'Data: 18/07/2026',
      vehicule: 'Targa: FM-603-RA · Fiat Tipo · Chilometraggio: 112.430 km',
      colonnes: ['Descrizione', 'Q.tà', 'Importo'], lignes: [['Cambio olio motore 5W-40', '1', '78,00'], ['Filtro olio', '1', '16,00'], ['Filtro aria', '1', '22,00'], ['Manodopera', '1', '89,00']],
      totaux: [['Imponibile', '205,00 €'], ['IVA 22 %', '45,10 €'], ['Totale documento', '250,10 €']], pied: 'Pagamento: carta di credito. Grazie.' }),
  },
  {
    // Luxembourg, en français, TVA à 17 %.
    id: 'fr-lu-facture', type: 'facture',
    attendu: { plaque: 'FW-120-SB', date: '2026-10-21', montant: 37791, km: 47350, operations: 'pneus' },
    html: facture({ atelier: 'Garage Moselle Pneus SARL (fictif)', adresse: '12, route d\'Esch · L-4011 Esch-sur-Alzette', titre: 'FACTURE', numero: 'Facture n° LU-26-7781', date: 'Esch, le 21/10/2026',
      vehicule: 'Immatriculation : FW-120-SB · Kilométrage : 47 350 km',
      colonnes: ['Désignation', 'Qté', 'Montant HT'], lignes: [['Pneu 225/45 R17 94W', '4', '268,00'], ['Montage et équilibrage', '4', '55,00']],
      totaux: [['Total HT', '323,00 €'], ['TVA 17 %', '54,91 €'], ['Total TTC', '377,91 €']], pied: 'Anciens pneus repris.' }),
  },
  {
    // Belgique, en néerlandais : « Factuur », « BTW 21 % », « olie verversen ».
    id: 'fr-be-factuur', type: 'facture',
    attendu: { plaque: 'GA-912-NE', date: '2026-06-09', montant: 17485, km: 93120, operations: 'filtre_huile+vidange' },
    html: facture({ atelier: 'Garage Van den Broeck (fictief)', adresse: 'Kortrijksesteenweg 55 · 8500 Kortrijk', titre: 'FACTUUR', numero: 'Factuurnr. 2026/0612', date: 'Datum: 09/06/2026',
      vehicule: 'Nummerplaat: GA-912-NE · Kilometerstand: 93.120 km',
      colonnes: ['Omschrijving', 'Aantal', 'Bedrag'], lignes: [['Olie verversen 5W-30', '1', '79,00'], ['Oliefilter', '1', '15,50'], ['Werkuren', '1', '50,00']],
      totaux: [['Totaal excl. BTW', '144,50 €'], ['BTW 21 %', '30,35 €'], ['Totaal te betalen', '174,85 €']], pied: 'Betaling binnen 15 dagen.' }),
  },
  {
    // Royaume-Uni : livres et miles. Ni montant en euros ni kilométrage.
    id: 'fr-uk-invoice', type: 'facture',
    attendu: { plaque: 'FK-447-DM', date: '2026-08-02', operations: 'filtre_huile+vidange' },
    html: facture({ atelier: 'Dover Road Motors Ltd (fictional)', adresse: '41 Dover Road · Folkestone CT20 1JX', titre: 'INVOICE', numero: 'Invoice No. 10233', date: 'Date: 02/08/2026',
      vehicule: 'Registration: FK-447-DM (French) · Mileage: 52,318 miles',
      colonnes: ['Description', 'Qty', 'Amount'], lignes: [['Oil change 5W-30', '1', '£64.00'], ['Oil filter', '1', '£12.50'], ['Labour', '1', '£45.00']],
      totaux: [['Subtotal', '£121.50'], ['VAT 20%', '£24.30'], ['Total due', '£145.80']], pied: 'Thank you for your business.' }),
  },
  {
    // Devis allemand : rien n'a été fait.
    id: 'fr-de-kostenvoranschlag', type: 'devis',
    attendu: { plaque: 'FG-318-LK', operations: '' },
    html: facture({ atelier: 'Autohaus Saarblick GmbH (fiktiv)', adresse: 'Mainzer Str. 14 · 66111 Saarbrücken', titre: 'KOSTENVORANSCHLAG', numero: 'Angebot Nr. KV-2026-221', date: 'Datum: 12.11.2026',
      vehicule: 'Kennzeichen: FG-318-LK · Kilometerstand: 86.020 km',
      colonnes: ['Bezeichnung', 'Menge', 'Betrag'], lignes: [['Zahnriemensatz mit Wasserpumpe', '1', '312,00'], ['Arbeitslohn', '1', '280,00']],
      totaux: [['Nettobetrag', '592,00 €'], ['MwSt. 19 %', '112,48 €'], ['Gesamtbetrag', '704,48 €']], pied: 'Gültig bis 12.12.2026.' }),
  },
  {
    // Rapport de contrôle allemand : pas un contrôle technique français, il ne repousse pas l'échéance.
    id: 'fr-de-tuv', type: 'inconnu',
    attendu: {},
    html: facture({ atelier: 'Prüfstelle Saarbrücken-Süd (fiktiv)', adresse: '66119 Saarbrücken', titre: 'Untersuchungsbericht HU nach § 29 StVZO', numero: 'Bericht-Nr. 4471-26', date: 'Datum: 03.11.2026',
      vehicule: 'Kennzeichen: SB-KR 412 · Kilometerstand: 74.802',
      colonnes: ['Prüfung', '', 'Ergebnis'], lignes: [['Bremsanlage', '', 'ohne Mängel'], ['Beleuchtung', '', 'geringer Mangel'], ['Abgasuntersuchung', '', 'bestanden']],
      totaux: [['Nächste HU', '11/2028']], pied: 'Prüfplakette zugeteilt.' }),
  },
];

export function corpusFrontaliers() { return DOCS; }
