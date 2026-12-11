/**
 * Wzorzec nazwy zbioru do grupowania nieuzywanych zbiorow (stale.ts) i "data danych" z kwalifikatora.
 *
 * Kwalifikator z data, czasem albo numerem (DATED z auto-mine.ts: D261211, T010203, JOB12345) oraz D + RRRRMMDD
 * -> cyfry na %, np. D%%%%%%; generacja GDG GnnnnVnn -> G%%%%V%%. Reszta zostaje doslownie (PROD01 != PROD02),
 * chyba ze digits = 'all' (wszystkie cyfry na %).
 * "Data danych" = pierwszy kwalifikator D + RRMMDD albo D + RRRRMMDD, ktory jest poprawna data. Nie musi to byc
 * dzien utworzenia zbioru (np. dane z dnia poprzedniego) - dlatego osobna kolumna.
 */
import { DATED } from './auto-mine';
import { digitMask } from './mask';

export type Digits = 'dated' | 'all';

export interface NamePattern {
    /** maska nazwy, np. ABC.LOG.D%%%%%% */
    pattern: string;
    /** "data danych" (dzien od 1970-01-01) albo null */
    dataDay: number | null;
}

const GDS = /^G[0-9]{4}V[0-9]{2}$/;
const DATE_QUAL = /^D([0-9]{6}|[0-9]{8})$/;

/** D261211 / D20261211 -> dzien od 1970-01-01; null, gdy to nie data. Rok RR: 00-69 -> 20RR, 70-99 -> 19RR. */
export function qualDate(qual: string): number | null {
    const m = DATE_QUAL.exec(qual);
    if (!m) return null;
    const t = m[1];
    const yy = Number(t.slice(0, t.length - 4));
    const year = t.length === 8 ? yy : yy < 70 ? 2000 + yy : 1900 + yy;
    const month = Number(t.slice(-4, -2));
    const day = Number(t.slice(-2));
    const ms = Date.UTC(year, month - 1, day);
    const d = new Date(ms);
    if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
    return ms / 86400000;
}

export function namePattern(dsn: string, digits: Digits = 'dated'): NamePattern {
    const quals = dsn.split('.');
    let dataDay: number | null = null;
    const last = quals.length - 1;
    const out = quals.map((q, i) => {
        if (dataDay === null) dataDay = qualDate(q);
        if (i === last && GDS.test(q)) return 'G%%%%V%%';
        if (digits === 'all' || DATED.test(q) || DATE_QUAL.test(q)) return digitMask(q) ?? q;
        return q;
    });
    return { pattern: out.join('.'), dataDay };
}

/** Dzien od 1970-01-01 -> RRRR-MM-DD. */
export const dayText = (day: number): string => new Date(day * 86400000).toISOString().slice(0, 10);

/** RRRR-MM-DD -> dzien od 1970-01-01; null, gdy niepoprawna data. */
export function parseDay(text: string): number | null {
    const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(text.trim());
    if (!m) return null;
    return qualDate(`D${m[1]}${m[2]}${m[3]}`);
}
