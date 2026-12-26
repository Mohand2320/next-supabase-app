/**
 * Fuseau horaire du cabinet. À utiliser côté serveur : Vercel tourne en UTC,
 * donc `new Date().getMonth()` ou `toLocaleTimeString()` y sont décalés.
 * L'Algérie est à UTC+1 toute l'année (pas d'heure d'été).
 */
export const CABINET_TIMEZONE = 'Africa/Algiers';
const CABINET_UTC_OFFSET = '+01:00';

/** Année et mois (1-12) d'un instant, vus depuis le cabinet. */
export function cabinetYearMonth(date: Date): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CABINET_TIMEZONE, year: 'numeric', month: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get('year'), month: get('month') };
}

/** Clé « AAAA-MM », avec un décalage éventuel en mois (ex. -5). */
export function monthKey({ year, month }: { year: number; month: number }, offset = 0): string {
  const d = new Date(Date.UTC(year, month - 1 + offset, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Instant ISO du 1er du mois à minuit, heure du cabinet. */
export function monthStartIso(key: string): string {
  return new Date(`${key}-01T00:00:00${CABINET_UTC_OFFSET}`).toISOString();
}
