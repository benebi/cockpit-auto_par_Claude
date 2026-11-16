import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aNotifier, sansPlaque, type EcheanceANotifier } from '../web/src/notifications-regles.js';

const e = (libelle: string, joursRestants: number, date = '2026-11-15'): EcheanceANotifier => ({ vehiculeId: 'v1', vehicule: 'PEUGEOT 308 FN-318-QR', libelle, date, joursRestants });

describe('notifications locales', () => {
  it("signale une échéance à 7 jours, une seule fois, puis une fois quand elle est dépassée", () => {
    let r = aNotifier([e('Prochain contrôle technique', 10)], {});
    expect(r.notifications).toHaveLength(0);
    r = aNotifier([e('Prochain contrôle technique', 7)], r.etat);
    expect(r.notifications).toHaveLength(1);
    expect(r.notifications[0]!.titre).toBe('Échéance proche : Prochain contrôle technique');
    r = aNotifier([e('Prochain contrôle technique', 3)], r.etat);
    expect(r.notifications).toHaveLength(0);
    r = aNotifier([e('Prochain contrôle technique', -1)], r.etat);
    expect(r.notifications[0]!.titre).toMatch(/^Échéance dépassée/);
    r = aNotifier([e('Prochain contrôle technique', -2)], r.etat);
    expect(r.notifications).toHaveLength(0);
  });

  it("n'affiche ni plaque ni retard ancien, et oublie les échéances disparues", () => {
    const r = aNotifier([e('Fin de l’assurance', 2), e('Vieille échéance', -45, '2026-09-28')], {});
    expect(r.notifications).toHaveLength(1);
    expect(r.notifications[0]!.corps).toBe('PEUGEOT 308 · le 15/11/2026, dans 2 jours');
    expect(r.notifications[0]!.corps).not.toContain('FN-318-QR');
    expect(aNotifier([], r.etat).etat).toEqual({});
    expect(sansPlaque('RENAULT ZOE GK-552-ZE')).toBe('RENAULT ZOE');
    expect(sansPlaque('FN-318-QR')).toBe('Votre véhicule');
  });

  it('le service worker ramène sur l’agenda au clic', () => {
    const sw = readFileSync(new URL('../web/public/sw.js', import.meta.url), 'utf8');
    expect(sw).toContain("addEventListener('notificationclick'");
    expect(sw).toContain('/#/agenda');
  });
});
