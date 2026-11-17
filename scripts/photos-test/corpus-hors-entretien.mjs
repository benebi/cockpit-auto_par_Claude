// Factures d'atelier hors entretien (carrosserie, pare-brise, dépannage, diagnostic, climatisation, batterie, échappement,
// lavage) : aucune ne doit compter une vidange, des plaquettes ou des pneus qu'elle cite seulement (« plaquettes AV 6 mm »,
// « vidange à prévoir », « balais non remplacés »). Ateliers, personnes et plaques inventés ; totaux recalculés.
import { corpusPneusFreinsOutils } from './corpus-pneus-freins.mjs';
const { page, entete, vehicule, lignes, totaux } = corpusPneusFreinsOutils();

const DOCS = [
  {
    id: 'hx-carrosserie', type: 'facture',
    attendu: { plaque: 'GE-415-PK', date: '2026-10-12', montant: 94550, km: 88214, operations: '' },
    html: page('', `${entete('CARROSSERIE DU MOULIN', '29000 QUIMPER', 'FACTURE', 'CA-2610-118', '12/10/2026')}${vehicule('GE-415-PK', '88 214', 'CITROËN C4 PICASSO')}
      ${lignes([['Pare-choc avant (fourniture)', '1', '318,40', '318,40'],['Peinture pare-choc, vernis', '1', '245,00', '245,00'],['Main d\'œuvre tôlerie 3,5 h', '1', '192,50', '192,50'],['Optique de phare droit', '1', '189,60', '189,60']])}
      ${totaux('787,92', '157,58', '945,50')}<p class="p">Franchise assurance : 300,00 € à la charge du client. Prochain rendez-vous : aucun.</p>`),
  },
  {
    id: 'hx-pare-brise', type: 'facture',
    attendu: { plaque: 'FB-902-ZN', date: '2026-09-03', montant: 60750, km: 54380, operations: '' },
    html: page('', `${entete('VITRAGE EXPRESS 35', '35000 RENNES', 'FACTURE', 'VE-77810', '03/09/2026')}${vehicule('FB-902-ZN', '54 380', 'RENAULT CLIO V')}
      ${lignes([['Pare-brise feuilleté acoustique', '1', '389,00', '389,00'],['Kit de collage', '1', '34,50', '34,50'],['Recalibrage caméra ADAS', '1', '99,00', '99,00'],['Main d\'œuvre pose', '1', '85,00', '85,00']])}
      ${totaux('506,25', '101,25', '607,50')}<p class="p">Bris de glace pris en charge par l'assurance, contrat n° 4482-77. Balais d'essuie-glace non remplacés.</p>`),
  },
  {
    id: 'hx-depannage', type: 'facture',
    attendu: { plaque: 'DP-118-MA', date: '2026-09-27', montant: 26125, km: 131007, operations: '' },
    html: page('', `${entete('DÉPANNAGE DU VAL (fictif)', '45000 ORLÉANS', 'FACTURE', 'DV-2609-031', '27/09/2026')}${vehicule('DP-118-MA', '131 007', 'PEUGEOT PARTNER')}
      ${lignes([['Remorquage autoroute A10 (forfait)', '1', '185,00', '185,00'],['Majoration nuit', '1', '46,25', '46,25'],['Gardiennage 2 jours', '2', '15,00', '30,00']])}
      ${totaux('217,71', '43,54', '261,25')}<p class="p">Véhicule déposé au garage le plus proche. Aucune intervention mécanique réalisée.</p>`),
  },
  {
    id: 'hx-diagnostic', type: 'facture',
    attendu: { plaque: 'EZ-330-HC', date: '2026-10-14', montant: 6900, km: 102650, operations: '' },
    html: page('', `${entete('GARAGE DES TROIS PONTS', '69000 LYON', 'FACTURE', 'GTP-55102', '14/10/2026')}${vehicule('EZ-330-HC', '102 650', 'VOLKSWAGEN GOLF VII TDI')}
      ${lignes([['Diagnostic électronique (valise)', '1', '69,00', '69,00'],['Effacement des défauts', '1', '0,00', '0,00']])}
      ${totaux('57,50', '11,50', '69,00')}<p class="p">Contrôle visuel : plaquettes AV 6 mm, pneus AV 4 mm, niveau d'huile correct. Vidange à prévoir vers 110 000 km. Défaut P0401 (vanne EGR) : devis à suivre.</p>`),
  },
  {
    id: 'hx-climatisation', type: 'facture',
    attendu: { plaque: 'FN-551-TR', date: '2026-07-02', montant: 13870, km: 67120, operations: 'filtre_habitacle' },
    html: page('', `${entete('CLIM AUTO SERVICE', '13000 MARSEILLE', 'FACTURE', 'CAS-9921', '02/07/2026')}${vehicule('FN-551-TR', '67 120', 'TOYOTA YARIS HYBRIDE')}
      ${lignes([['Recharge climatisation R1234yf', '1', '89,90', '89,90'],['Filtre d\'habitacle charbon actif', '1', '28,90', '28,90'],['Désinfection circuit', '1', '19,90', '19,90']])}
      ${totaux('115,58', '23,12', '138,70')}<p class="p">Contrôle d'étanchéité : correct.</p>`),
  },
  {
    id: 'hx-batterie-ampoules', type: 'facture',
    attendu: { plaque: 'CY-207-LB', date: '2026-01-15', montant: 16760, km: 143900, operations: 'balais' },
    html: page('', `${entete('AUTO PIÈCES EXPRESS', '59000 LILLE', 'FACTURE', 'APE-260115', '15/01/2026')}${vehicule('CY-207-LB', '143 900', 'DACIA SANDERO')}
      ${lignes([['Batterie 60 Ah 540 A', '1', '109,90', '109,90'],['Ampoule H7 (x2)', '2', '8,90', '17,80'],['Balais d\'essuie-glace avant', '1', '24,90', '24,90'],['Pose batterie', '1', '15,00', '15,00']])}
      ${totaux('139,67', '27,93', '167,60')}<p class="p">Ancienne batterie reprise pour recyclage.</p>`),
  },
  {
    id: 'hx-echappement', type: 'facture',
    attendu: { plaque: 'DH-760-SE', date: '2026-05-21', montant: 21150, km: 176300, operations: '' },
    html: page('', `${entete('ÉCHAPPEMENT CONTRÔLE (fictif)', '21000 DIJON', 'FACTURE', 'EC-0884', '21/05/2026')}${vehicule('DH-760-SE', '176 300', 'FORD FOCUS 1.6 TDCI')}
      ${lignes([['Silencieux arrière', '1', '139,00', '139,00'],['Collier et joint', '1', '16,50', '16,50'],['Main d\'œuvre 0,8 h', '1', '56,00', '56,00']])}
      ${totaux('176,25', '35,25', '211,50')}<p class="p">Contrôle antipollution avant contrôle technique : opacité 0,45 m-1, conforme.</p>`),
  },
  {
    id: 'hx-lavage', type: 'facture',
    attendu: { plaque: 'EM-913-KA', date: '2026-08-08', montant: 4190, km: 49870, operations: '' },
    html: page('', `${entete('STATION LAVAGE DU PORT (fictif)', '17000 LA ROCHELLE', 'FACTURE', 'SLP-3341', '08/08/2026')}${vehicule('EM-913-KA', '49 870', 'SEAT IBIZA')}
      ${lignes([['Lavage haute pression complet', '1', '19,90', '19,90'],['Aspiration intérieur', '1', '7,00', '7,00'],['Lustrage carrosserie', '1', '15,00', '15,00']])}
      ${totaux('34,92', '6,98', '41,90')}<p class="p">Merci de votre visite.</p>`),
  },
];

export function corpusHorsEntretien() { return DOCS; }
