/**
 * Grupy dawno nieuzywanych zbiorow z CSV DCOLLECT (job ACMCSV): raport i lista kandydatow do usuniecia.
 * Wersja jednoplikowa: stale-groups.cjs (bez npm). Skrypt NICZEGO nie usuwa - job usuwajacy pisze uzytkownik.
 *
 *   node stale-groups.cjs DCOLLECT.CSV [opcje]
 *
 *   --unused N         zbior nieuzywany: LSTRF co najmniej N dni temu; nigdy nieotwierany (LSTRF = 0):
 *                      utworzony co najmniej N dni temu                         (domyslnie 365)
 *   --today RRRR-MM-DD dzien odniesienia = data DCOLLECT                         (domyslnie dzis na PC)
 *   --scope "WARUNKI"  tylko te zbiory, np. "sg=SGA*" (warunki jak w acs-masks-auto)  (domyslnie wszystkie)
 *   --exclude PLIK     maski zbiorow pominietych (po jednej w linii, po przecinku albo FILTLIST)
 *   --digits all       wszystkie cyfry w nazwie na % (domyslnie tylko kwalifikatory z data / numerem i GnnnnVnn)
 *   --expdt TRYB       pomijanie wg EXPDT: any - przyszla data i "nigdy" (domyslnie), date - tylko przyszla data
 *                      ("nigdy" jak brak EXPDT), off - EXPDT nie pomija (usuniecie zbioru z EXPDT wymaga PURGE)
 *   --top N            ile wzorcow w raporcie                                     (domyslnie 20)
 *   --out KATALOG      katalog wynikow (domyslnie out/stale/RRRR-MM-DD_GGMMSS)
 *   --dry-run          sam raport na stdout, bez plikow
 *
 *   --recheck LISTA    kontrola przed usunieciem na nowym CSV: czy zbiory z listy (kandydaci.txt albo
 *                      kandydaci.csv) nadal sa i sa nieuzywane; wynik: kandydaci-ok.txt
 *   --since RRRR-MM-DD z --recheck i lista .txt: data poprzedniego DCOLLECT (otwarte od tego dnia = OTWIERANY)
 *
 * Grupa = wzorzec nazwy (stale-pattern.ts) + dzien utworzenia (CREDT). Stan grupy: STARA - kazdy zbior nieuzywany,
 * MIESZANA - czesc nieuzywana, UZYWANA - zaden. Zawsze pominiete (z powodem w raporcie): SYS1.**, katalogi ICF,
 * VVDS, zbiory tymczasowe, maski z --exclude; wg --expdt: EXPDT w przyszlosci albo "nigdy" (1999365 / 1999366).
 * Generacje GDG z pelna nazwa (GnnnnVnn), VSAM pod nazwa klastra, zbior wielowolumenowy raz.
 * Wyniki (separator ;): raport.txt, wzorce.csv, grupy.csv, kandydaci.csv, kandydaci.txt, wywolanie.txt.
 * Kod wyjscia: 0 - OK, 1 - blad.
 */
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { ArgError, Conds, parseConds } from './auto-conds';
import { MaskListError, parseMaskList } from './auto-check';
import { Field, readStore, Store } from './auto-read';
import { Progress, thousands } from './auto-util';
import { CsvError } from './dataset';
import { Mask, MaskError, matches, parseMask } from './mask';
import { runDir, runInfo } from './outdir';
import { dayText, Digits, namePattern, parseDay } from './stale-pattern';

export interface Io {
    out: (t: string) => void;
    err: (t: string) => void;
    /** pasek postepu rysowany w miejscu (terminal); domyslnie: linia na etap */
    tty?: boolean;
}

const STDIO: Io = { out: t => process.stdout.write(t), err: t => process.stderr.write(t), tty: process.stderr.isTTY };

export type State = 'STARA' | 'MIESZANA' | 'UZYWANA';

export interface StaleOptions {
    /** zbior nieuzywany od co najmniej tylu dni */
    unused: number;
    digits: Digits;
    scope: Conds | null;
    excludes: Mask[];
    /** dzien odniesienia (dzien od 1970-01-01) */
    today: number;
    /** pomijanie wg EXPDT (domyslnie any) */
    expdt?: Expdt;
}

/** any - przyszla data i "nigdy"; date - tylko przyszla data; off - EXPDT nie pomija */
export type Expdt = 'any' | 'date' | 'off';
export const EXPDT_MODES: readonly Expdt[] = ['any', 'date', 'off'];

export interface Group {
    pattern: string;
    /** dzien utworzenia; null - brak CREDT */
    day: number | null;
    state: State;
    rows: number[];
    count: number;
    stale: number;
    kb: number;
    /** zbiorow nigdy nieotwieranych (LSTRF = 0) */
    never: number;
    /** najnowsze uzycie w grupie; null - zaden zbior nie byl otwierany */
    lastUse: number | null;
    dataMin: number | null;
    dataMax: number | null;
    /** dzien utworzenia - data danych (dni) */
    lagMin: number | null;
    lagMax: number | null;
    sgs: string[];
    mcs: string[];
    /** najczestsze joby tworzace: JOB(liczba) */
    jobs: string[];
    sample: string;
}

export interface PatternRow {
    pattern: string;
    days: number;
    staleDays: number;
    /** dni STARA utworzone po granicy */
    staleAfter: number;
    count: number;
    staleCount: number;
    kb: number;
    staleKb: number;
    lastUse: number | null;
    /** najwczesniejszy dzien utworzenia grupy, ktora nie jest STARA; null - wszystkie stare */
    boundary: number | null;
}

export interface Skip {
    reason: string;
    count: number;
    kb: number;
    examples: string[];
}

export interface SgSum {
    sg: string;
    count: number;
    kb: number;
    staleCount: number;
    staleKb: number;
}

export interface Candidate {
    dsn: string;
    sg: string;
    vol: string;
    mc: string;
    created: number | null;
    lastRef: number | null;
    /** dni do wygasniecia jak expDays (null - brak EXPDT) */
    exp: number | null;
    kb: number;
    pattern: string;
    day: number | null;
}

export interface StaleResult {
    sets: number;
    outOfScope: number;
    grouped: number;
    groups: Group[];
    patterns: PatternRow[];
    skipped: Skip[];
    sgs: SgSum[];
    candidates: Candidate[];
    warnings: string[];
}

const FIELDS: Field[] = ['ageDays', 'unrefDays', 'expDays', 'sg', 'mc', 'vol', 'createJob', 'temp', 'catalog'];
const MAX_EXAMPLES = 3;
const MAX_LIST = 5;

const dayDate = (day: number) => new Date(day * 86400000);

function store(file: string, today: number, extra: Field[], bar: Progress): Store {
    const st = readStore(file, new Set([...FIELDS, ...extra]), bar.stage('Czytanie CSV'), dayDate(today), undefined,
        { keepGds: true });
    bar.done(`${thousands(st.records)} rekordow, ${thousands(st.sets)} zbiorow`);
    return st;
}

/** Powod pominiecia zbioru albo null. */
function skipReason(dsn: string, catalog: boolean, temp: boolean, exp: number | null, excludes: Mask[], expdt: Expdt): string | null {
    if (catalog) return 'katalog ICF';
    if (dsn.startsWith('SYS1.VVDS.')) return 'VVDS';
    if (dsn.startsWith('SYS1.')) return 'SYS1.**';
    if (temp) return 'zbior tymczasowy';
    if (exp === Infinity) {
        if (expdt === 'any') return 'EXPDT nigdy (1999365)';
    } else if (exp !== null && exp > 0 && expdt !== 'off') return 'EXPDT w przyszlosci';
    for (const m of excludes) if (matches(m, dsn)) return `--exclude ${m.text}`;
    return null;
}

const minOf = (a: number | null, b: number) => (a === null || b < a ? b : a);
const maxOf = (a: number | null, b: number) => (a === null || b > a ? b : a);

/** Lista wartosci: najwyzej MAX_LIST, reszta jako +N. */
function listOf(values: Iterable<string>): string[] {
    const all = [...new Set(values)].map(v => v || '(brak)').sort();
    return all.length > MAX_LIST ? [...all.slice(0, MAX_LIST), `+${all.length - MAX_LIST}`] : all;
}

export function findStale(file: string, o: StaleOptions, bar: Progress): StaleResult {
    const st = store(file, o.today, o.scope?.fields ?? [], bar);
    const tick = bar.stage('Grupowanie');
    const inScope = o.scope ? o.scope.compile(st) : () => true;
    const age = st.num('ageDays');
    const unref = st.num('unrefDays');
    const exp = st.num('expDays');
    const sg = st.str('sg');
    const mc = st.str('mc');
    const job = st.str('createJob');
    const temp = st.bool('temp');
    const catalog = st.bool('catalog');

    const groups = new Map<string, Group & { jobCount: Map<string, number>; sgSet: Set<string>; mcSet: Set<string> }>();
    const skips = new Map<string, Skip>();
    const sgs = new Map<string, SgSum>();
    let outOfScope = 0;
    let grouped = 0;
    let future = 0;
    for (let r = 0; r < st.rows; r++) {
        if ((r & 0xffff) === 0) tick(r / st.rows);
        if (st.dead[r]) continue;
        if (!inScope(r)) {
            outOfScope++;
            continue;
        }
        const dsn = st.names.text(r);
        const kb = st.allocKb[r];
        const reason = skipReason(dsn, catalog(r), temp(r), exp(r), o.excludes, o.expdt ?? 'any');
        if (reason) {
            let s = skips.get(reason);
            if (!s) skips.set(reason, s = { reason, count: 0, kb: 0, examples: [] });
            s.count++;
            s.kb += kb;
            if (s.examples.length < MAX_EXAMPLES) s.examples.push(dsn);
            continue;
        }
        grouped++;
        const a = age(r);
        const u = unref(r);
        const day = a === null ? null : o.today - a;
        const isStale = u !== null ? u >= o.unused : a !== null && a >= o.unused;
        if ((u !== null && u < 0) || (a !== null && a < 0)) future++;
        const { pattern, dataDay } = namePattern(dsn, o.digits);
        const key = `${pattern}\t${day ?? ''}`;
        let g = groups.get(key);
        if (!g) {
            groups.set(key, g = {
                pattern, day, state: 'UZYWANA', rows: [], count: 0, stale: 0, kb: 0, never: 0, lastUse: null,
                dataMin: null, dataMax: null, lagMin: null, lagMax: null, sgs: [], mcs: [], jobs: [], sample: dsn,
                jobCount: new Map(), sgSet: new Set(), mcSet: new Set(),
            });
        }
        g.rows.push(r);
        g.count++;
        g.kb += kb;
        if (isStale) g.stale++;
        if (u === null) g.never++;
        else g.lastUse = maxOf(g.lastUse, o.today - u);
        if (dataDay !== null) {
            g.dataMin = minOf(g.dataMin, dataDay);
            g.dataMax = maxOf(g.dataMax, dataDay);
            if (day !== null) {
                g.lagMin = minOf(g.lagMin, day - dataDay);
                g.lagMax = maxOf(g.lagMax, day - dataDay);
            }
        }
        g.sgSet.add(sg(r));
        g.mcSet.add(mc(r));
        const j = job(r);
        g.jobCount.set(j, (g.jobCount.get(j) ?? 0) + 1);
    }

    const list: Group[] = [];
    for (const g of groups.values()) {
        const { jobCount, sgSet, mcSet, ...rest } = g;
        rest.state = g.stale === g.count ? 'STARA' : g.stale ? 'MIESZANA' : 'UZYWANA';
        rest.sgs = listOf(sgSet);
        rest.mcs = listOf(mcSet);
        rest.jobs = [...jobCount].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).slice(0, 3)
            .map(([n, c]) => `${n || '(brak)'}(${c})`);
        list.push(rest);
    }
    list.sort((x, y) => (x.pattern < y.pattern ? -1 : x.pattern > y.pattern ? 1 : (x.day ?? -1) - (y.day ?? -1)));

    const patterns = new Map<string, PatternRow>();
    const candidates: Candidate[] = [];
    const vol = st.str('vol');
    for (const g of list) {
        let p = patterns.get(g.pattern);
        if (!p) {
            patterns.set(g.pattern, p = {
                pattern: g.pattern, days: 0, staleDays: 0, staleAfter: 0, count: 0, staleCount: 0, kb: 0, staleKb: 0,
                lastUse: null, boundary: null,
            });
        }
        p.days++;
        p.count += g.count;
        p.kb += g.kb;
        if (g.lastUse !== null) p.lastUse = maxOf(p.lastUse, g.lastUse);
        // grupy sa posortowane wg dnia: pierwsza nie-STARA wyznacza granice
        if (g.state !== 'STARA' && g.day !== null && p.boundary === null) p.boundary = g.day;
        for (const r of g.rows) {
            const s = sg(r) || '(brak)';
            let sum = sgs.get(s);
            if (!sum) sgs.set(s, sum = { sg: s, count: 0, kb: 0, staleCount: 0, staleKb: 0 });
            sum.count++;
            sum.kb += st.allocKb[r];
            if (g.state === 'STARA') {
                sum.staleCount++;
                sum.staleKb += st.allocKb[r];
            }
        }
        if (g.state !== 'STARA') continue;
        p.staleDays++;
        if (p.boundary !== null) p.staleAfter++;
        p.staleCount += g.count;
        p.staleKb += g.kb;
        for (const r of g.rows) {
            const u = unref(r);
            const a = age(r);
            candidates.push({
                dsn: st.names.text(r), sg: sg(r), vol: vol(r), mc: mc(r), created: a === null ? null : o.today - a,
                lastRef: u === null ? null : o.today - u, exp: exp(r), kb: st.allocKb[r], pattern: g.pattern, day: g.day,
            });
        }
    }
    candidates.sort((x, y) => (x.dsn < y.dsn ? -1 : x.dsn > y.dsn ? 1 : 0));
    bar.done(`${thousands(list.length)} grup, ${thousands(patterns.size)} wzorcow`);
    return {
        sets: st.sets, outOfScope, grouped, groups: list,
        patterns: [...patterns.values()].sort((x, y) => y.staleKb - x.staleKb || y.staleCount - x.staleCount
            || (x.pattern < y.pattern ? -1 : 1)),
        skipped: [...skips.values()].sort((x, y) => y.count - x.count || (x.reason < y.reason ? -1 : 1)),
        sgs: [...sgs.values()].sort((x, y) => (x.sg < y.sg ? -1 : 1)),
        candidates,
        warnings: [...st.warnings, ...(future ? [`${thousands(future)} zbiorow z CREDT albo LSTRF po dniu odniesienia `
            + `${dayText(o.today)} - czy --today to dzien DCOLLECT?`] : [])],
    };
}

// ---------------------------------------------------------------- wyniki

const gb = (kb: number, digits = 2) => (kb / 1048576).toFixed(digits).replace('.', ',');
const dateOr = (day: number | null, none = '') => (day === null ? none : dayText(day));
const range = (a: number | null, b: number | null) => (a === null || b === null ? '' : a === b ? String(a) : `${a}..${b}`);
const dateRange = (a: number | null, b: number | null) => (a === null || b === null ? '' : a === b ? dayText(a) : `${dayText(a)}..${dayText(b)}`);
const expText = (e: number | null, today: number) => (e === null ? '' : e === Infinity ? 'nigdy' : dayText(today + e));

export interface ReportInfo {
    file: string;
    unused: number;
    today: number;
    todayGiven: boolean;
    scope?: string;
    exclude?: string;
    digits: Digits;
    top: number;
    expdt?: Expdt;
}

const EXPDT_TEXT: Record<Expdt, string> = {
    any: 'data w przyszlosci i "nigdy" (1999365 / 1999366)',
    date: 'tylko data w przyszlosci; "nigdy" nie chroni (--expdt date) - usuniecie wymaga PURGE',
    off: 'nic (--expdt off) - kandydaci moga miec EXPDT, usuniecie wymaga PURGE',
};

function head(i: ReportInfo): string[] {
    return [
        `Grupy nieuzywanych zbiorow: ${i.file}`,
        `Dzien odniesienia: ${dayText(i.today)}${i.todayGiven ? '' : ' (dzis na PC - podaj --today z data DCOLLECT)'}`,
        `Nieuzywany: LSTRF co najmniej ${i.unused} dni temu; nigdy nieotwierany - utworzony co najmniej ${i.unused} dni temu`,
        `Zakres: ${i.scope ?? 'wszystkie zbiory'}${i.exclude ? `   pominiete maski: ${i.exclude}` : ''}`
        + `   wzorzec: ${i.digits === 'all' ? 'wszystkie cyfry na %' : 'cyfry na % w kwalifikatorach z data / numerem'}`,
        `Pomijane wg EXPDT: ${EXPDT_TEXT[i.expdt ?? 'any']}`,
    ];
}

export function staleReport(r: StaleResult, i: ReportInfo): string {
    const lines = head(i);
    const skipped = r.skipped.reduce((n, s) => n + s.count, 0);
    const by = (s: State) => r.groups.filter(g => g.state === s);
    const sum = (gs: Group[]) => `${thousands(gs.length)} grup, ${thousands(gs.reduce((n, g) => n + g.count, 0))} zbiorow, `
        + `${gb(gs.reduce((n, g) => n + g.kb, 0))} GB`;
    lines.push(`Zbiory: ${thousands(r.sets)} w pliku, ${thousands(r.outOfScope)} poza zakresem, ${thousands(skipped)} pominietych, `
        + `${thousands(r.grouped)} w grupach (${thousands(r.groups.length)} grup, ${thousands(r.patterns.length)} wzorcow)`);
    lines.push(`  STARA     ${sum(by('STARA'))}  -> kandydaci do usuniecia`);
    lines.push(`  MIESZANA  ${sum(by('MIESZANA'))}`);
    lines.push(`  UZYWANA   ${sum(by('UZYWANA'))}`);
    lines.push('', 'Storage group'.padEnd(12) + 'Zbiorow'.padStart(12) + 'GB'.padStart(12) + 'W STARA'.padStart(12)
        + 'STARA GB'.padStart(12));
    const sg = (name: string, s: Omit<SgSum, 'sg'>) => name.padEnd(12) + thousands(s.count).padStart(12)
        + gb(s.kb).padStart(12) + thousands(s.staleCount).padStart(12) + gb(s.staleKb).padStart(12);
    for (const s of r.sgs) lines.push(sg(s.sg, s));
    lines.push(sg('RAZEM', r.sgs.reduce((t, s) => ({
        count: t.count + s.count, kb: t.kb + s.kb, staleCount: t.staleCount + s.staleCount, staleKb: t.staleKb + s.staleKb,
    }), { count: 0, kb: 0, staleCount: 0, staleKb: 0 })));

    const withStale = r.patterns.filter(p => p.staleCount);
    const shown = withStale.slice(0, i.top);
    lines.push('', `Wzorce z najwieksza liczba GB do odzyskania (${shown.length} z ${withStale.length} wzorcow z grupami STARA; `
        + 'wszystkie: wzorce.csv):');
    if (shown.length) {
        lines.push('Wzorzec'.padEnd(44) + 'Dni'.padStart(6) + 'STARA'.padStart(7) + 'Zbiorow'.padStart(9) + 'GB'.padStart(10)
            + '  Ostatnie uzycie  Granica');
    }
    for (const p of shown) {
        lines.push(p.pattern.padEnd(44) + String(p.days).padStart(6) + String(p.staleDays).padStart(7)
            + thousands(p.staleCount).padStart(9) + gb(p.staleKb).padStart(10) + `  ${dateOr(p.lastUse, 'nigdy').padEnd(15)}`
            + `  ${p.boundary === null ? 'wszystkie dni STARA' : `przed ${dayText(p.boundary)}${p.staleAfter ? ` (+${p.staleAfter} dni STARA po)` : ''}`}`);
    }
    if (shown.length) {
        lines.push('Granica: utworzone przed ta data (z tym wzorcem) sa nieuzywane; "+N dni STARA po" - dalsze stare dni po niej.');
    }
    lines.push('', 'Pominiete (poza grupami):');
    if (!r.skipped.length) lines.push('  (brak)');
    for (const s of r.skipped) {
        lines.push(`  ${s.reason.padEnd(30)} ${thousands(s.count).padStart(9)} zbiorow ${gb(s.kb).padStart(10)} GB   np. ${s.examples.join(', ')}`);
    }
    for (const w of r.warnings) lines.push('', `Uwaga: ${w}`);
    return lines.join('\n') + '\n';
}

export function patternsCsv(r: StaleResult): string {
    return ['wzorzec;dni;dni_stara;dni_stara_po_granicy;zbiorow;zbiorow_stara;gb;gb_stara;ostatnie_uzycie;granica',
        ...r.patterns.map(p => [p.pattern, p.days, p.staleDays, p.staleAfter, p.count, p.staleCount, gb(p.kb, 3),
            gb(p.staleKb, 3), dateOr(p.lastUse), dateOr(p.boundary)].join(';'))].join('\n') + '\n';
}

export function groupsCsv(r: StaleResult): string {
    return ['wzorzec;dzien_utworzenia;stan;zbiorow;nieuzywanych;nigdy_otwieranych;gb;data_danych_od;data_danych_do;'
        + 'utworzenie_minus_data_danych;ostatnie_uzycie;sg;mc;joby;przyklad',
    ...r.groups.map(g => [g.pattern, dateOr(g.day), g.state, g.count, g.stale, g.never, gb(g.kb, 3), dateOr(g.dataMin),
        dateOr(g.dataMax), range(g.lagMin, g.lagMax), dateOr(g.lastUse), g.sgs.join(' '), g.mcs.join(' '), g.jobs.join(' '),
        g.sample].join(';'))].join('\n') + '\n';
}

export function candidatesCsv(r: StaleResult, today: number): string {
    return ['dsn;sg;vol;mc;credt;lstrf;expdt;gb;wzorzec;dzien_grupy',
        ...r.candidates.map(c => [c.dsn, c.sg, c.vol, c.mc, dateOr(c.created), dateOr(c.lastRef), expText(c.exp, today),
            gb(c.kb, 3), c.pattern, dateOr(c.day)].join(';'))].join('\n') + '\n';
}

export const candidatesTxt = (r: StaleResult) => r.candidates.map(c => `${c.dsn}\n`).join('');

// ---------------------------------------------------------------- --recheck

export type CheckState = 'OK' | 'BRAK' | 'OTWIERANY' | 'UZYWANY';

export interface CheckRow {
    dsn: string;
    state: CheckState;
    lastRef: number | null;
    kb: number;
}

export interface ListEntry {
    dsn: string;
    /** LSTRF z poprzedniego przebiegu (kandydaci.csv); undefined - lista bez LSTRF */
    lastRef?: number | null;
}

/** Lista DSN: kandydaci.txt (nazwa w linii) albo kandydaci.csv (kolumny dsn i lstrf). */
export function parseList(text: string, file: string): ListEntry[] {
    const lines = text.replace(/^﻿/, '').split(/\r?\n/).map(l => l.trim());
    const header = lines.findIndex(l => l !== '');
    const cols = header >= 0 && /^dsn;/i.test(lines[header]) ? lines[header].toLowerCase().split(';') : null;
    const lst = cols ? cols.indexOf('lstrf') : -1;
    const out: ListEntry[] = [];
    const seen = new Set<string>();
    lines.forEach((l, i) => {
        if (l === '' || l.startsWith('*') || l.startsWith('#') || (cols && i === header)) return;
        const f = l.split(';');
        const dsn = f[0].trim().replace(/^'(.*)'$/, '$1').toUpperCase();
        if (!/^[A-Z#@$][A-Z0-9#@$-]{0,7}(\.[A-Z#@$][A-Z0-9#@$-]{0,7})*$/.test(dsn) || dsn.length > 44) {
            throw new ArgError(`--recheck: ${file}, wiersz ${i + 1}: "${f[0].trim()}" to nie nazwa zbioru`);
        }
        if (seen.has(dsn)) return;
        seen.add(dsn);
        if (lst < 0) out.push({ dsn });
        else {
            const v = (f[lst] ?? '').trim();
            const d = v === '' ? null : parseDay(v);
            if (v !== '' && d === null) throw new ArgError(`--recheck: ${file}, wiersz ${i + 1}: lstrf "${v}" - oczekiwano RRRR-MM-DD`);
            out.push({ dsn, lastRef: d });
        }
    });
    return out;
}

export interface RecheckOptions {
    unused: number;
    today: number;
    /** data poprzedniego DCOLLECT (lista bez LSTRF) */
    since: number | null;
}

export function recheck(file: string, list: ListEntry[], o: RecheckOptions, bar: Progress): { rows: CheckRow[]; warnings: string[] } {
    const st = store(file, o.today, [], bar);
    const want = new Map(list.map((e, i) => [e.dsn, i]));
    const found = new Int32Array(list.length).fill(-1);
    for (let r = 0; r < st.rows; r++) {
        if (st.dead[r]) continue;
        const i = want.get(st.names.text(r));
        if (i !== undefined) found[i] = r;
    }
    const age = st.num('ageDays');
    const unref = st.num('unrefDays');
    const rows = list.map((e, i): CheckRow => {
        const r = found[i];
        if (r < 0) return { dsn: e.dsn, state: 'BRAK', lastRef: null, kb: 0 };
        const u = unref(r);
        const a = age(r);
        const last = u === null ? null : o.today - u;
        const opened = last !== null && (e.lastRef !== undefined ? e.lastRef === null || last > e.lastRef
            : o.since !== null && last >= o.since);
        const isStale = u !== null ? u >= o.unused : a !== null && a >= o.unused;
        return { dsn: e.dsn, state: opened ? 'OTWIERANY' : isStale ? 'OK' : 'UZYWANY', lastRef: last, kb: st.allocKb[r] };
    });
    return { rows, warnings: st.warnings };
}

const CHECK_TEXT: Record<CheckState, string> = {
    OK: 'nadal nieuzywane - zostaja na liscie (kandydaci-ok.txt)',
    BRAK: 'nie ma ich juz w CSV (usuniete, zmigrowane albo poza zakresem DCOLLECT)',
    OTWIERANY: 'otwierane po poprzednim DCOLLECT - wypadaja z listy',
    UZYWANY: `uzywane w ostatnich --unused dniach - wypadaja z listy`,
};

export function recheckReport(rows: CheckRow[], info: { file: string; list: string; unused: number; today: number; todayGiven: boolean; since: number | null; withLst: boolean }): string {
    const lines = [
        `Kontrola listy przed usunieciem: ${info.list} na ${info.file}`,
        `Dzien odniesienia: ${dayText(info.today)}${info.todayGiven ? '' : ' (dzis na PC - podaj --today z data DCOLLECT)'}`
        + `   nieuzywany: co najmniej ${info.unused} dni`,
        info.withLst ? 'Otwarcie po poprzednim DCOLLECT: LSTRF nowszy niz w liscie (kandydaci.csv)'
            : info.since !== null ? `Otwarcie po poprzednim DCOLLECT: LSTRF od ${dayText(info.since)} (--since)`
                : 'Bez --since (lista .txt): otwarcie po poprzednim DCOLLECT widac tylko przez --unused',
        '',
    ];
    for (const s of ['OK', 'OTWIERANY', 'UZYWANY', 'BRAK'] as CheckState[]) {
        const of = rows.filter(r => r.state === s);
        lines.push(`  ${s.padEnd(10)} ${thousands(of.length).padStart(9)} zbiorow ${gb(of.reduce((n, r) => n + r.kb, 0)).padStart(10)} GB  ${CHECK_TEXT[s]}`);
    }
    const out = rows.filter(r => r.state !== 'OK');
    if (out.length) {
        lines.push('', 'Wypadaja z listy:');
        for (const r of out) lines.push(`  ${r.dsn.padEnd(44)} ${r.state.padEnd(10)} ${r.state === 'BRAK' ? '' : `LSTRF ${dateOr(r.lastRef, 'nigdy')}`}`.trimEnd());
    }
    return lines.join('\n') + '\n';
}

export const recheckCsv = (rows: CheckRow[]) => ['dsn;stan;lstrf;gb',
    ...rows.map(r => [r.dsn, r.state, dateOr(r.lastRef), gb(r.kb, 3)].join(';'))].join('\n') + '\n';

// ---------------------------------------------------------------- wywolanie

const USAGE = 'Uzycie: node stale-groups.cjs DCOLLECT.CSV [--unused 365] [--today RRRR-MM-DD] [--scope "sg=SGA*"]\n'
    + '        [--exclude maski.txt] [--digits all] [--expdt any|date|off] [--top 20]\n'
    + '        [--out KATALOG] [--dry-run]\n'
    + '   albo: node stale-groups.cjs NOWY.CSV --recheck kandydaci.txt [--since RRRR-MM-DD] [--unused 365] [--today RRRR-MM-DD]\n'
    + '         (kontrola listy tuz przed usunieciem: wynik kandydaci-ok.txt)\n';

const HELP = USAGE + `
Grupa = wzorzec nazwy + dzien utworzenia (CREDT). Wzorzec: kwalifikatory z data, czasem, numerem (D261211, T010203,
JOB12345, D20261211) i GnnnnVnn -> cyfry na % (D%%%%%%, G%%%%V%%); reszta doslownie (PROD01 != PROD02).
"Data danych" = data z kwalifikatora D + RRMMDD / RRRRMMDD (nie musi byc dniem utworzenia).
Stan grupy: STARA - kazdy zbior nieuzywany od --unused dni (nigdy nieotwierany: utworzony --unused dni temu);
MIESZANA - czesc; UZYWANA - zaden. Kandydaci do usuniecia = zbiory z grup STARA.
Zawsze pominiete: SYS1.**, katalogi ICF, VVDS, zbiory tymczasowe, --exclude.
Wg EXPDT (--expdt): any - data w przyszlosci i "nigdy" (domyslnie); date - tylko data w przyszlosci ("nigdy" jak
brak EXPDT); off - EXPDT nie pomija. Kandydat z EXPDT (kolumna w kandydaci.csv) wymaga przy usuwaniu PURGE.
Skrypt NICZEGO nie usuwa: job usuwajacy (np. z kandydaci.txt) pisze uzytkownik.

Wyniki (out/stale/RRRR-MM-DD_GGMMSS albo --out; separator ;):
  raport.txt      to samo co na ekranie
  wzorce.csv      po wzorcu: dni, w tym STARA, zbiory i GB, ostatnie uzycie, granica (utworzone przed nia = nieuzywane)
  grupy.csv       po grupie (wzorzec + dzien): stan, zbiory, GB, data danych, ostatnie uzycie, SG, MC, joby, przyklad
  kandydaci.csv   zbiory z grup STARA: DSN, SG, VOL, MC, CREDT, LSTRF, EXPDT, GB, wzorzec, dzien grupy
  kandydaci.txt   same DSN (po jednym w linii, do uploadu jako FB 80)
  --recheck:      raport.txt, sprawdzenie.csv, kandydaci-ok.txt

Pola --scope: jak w acs-masks-auto (np. sg=SGA* mc=MCTMP hlq=PROD dsorg=PS unrefDays>700); kilka warunkow = AND.

Przyklady (DC = DCOLLECT.CSV; w pliku .bat kazdy % podwojnie, w PowerShell apostrofy zamiast cudzyslowow):
  node stale-groups.cjs DC --today 2026-12-11                                   wszystkie zbiory, nieuzywane od roku
  node stale-groups.cjs DC --today 2026-12-11 --scope "sg=SGA*" --unused 730    wybrane SG, nieuzywane od 2 lat
  node stale-groups.cjs DC --exclude nie-ruszac.txt --digits all                 bez masek z pliku, cyfry na %
  node stale-groups.cjs DC --today 2026-12-11 --expdt date                      EXPDT "nigdy" nie chroni zbioru
  node stale-groups.cjs NOWY.CSV --today 2027-01-15 --recheck out/stale/.../kandydaci.csv
  node stale-groups.cjs NOWY.CSV --recheck kandydaci.txt --since 2026-12-11      lista .txt: data poprzedniego DCOLLECT
`;

const text = { type: 'string' } as const;
export const OPTIONS = {
    unused: text, today: text, scope: text, exclude: text, digits: text, expdt: text, top: text, out: { type: 'string', short: 'o' },
    recheck: text, since: text, 'dry-run': { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
} as const;

function int(v: string, name: string, min: number, max: number): number {
    const x = Number(v);
    if (v.trim() === '' || !Number.isInteger(x) || x < min || x > max) {
        throw new ArgError(`--${name}: niepoprawna wartosc "${v}" (liczba ${min}-${max})`);
    }
    return x;
}

function day(v: string, name: string): number {
    const d = parseDay(v);
    if (d === null) throw new ArgError(`--${name}: "${v}" - podaj date RRRR-MM-DD`);
    return d;
}

export function main(argv: string[], io: Io = STDIO): number {
    let bar: Progress | null = null;
    try {
        const { values: o, positionals } = parseArgs({ args: argv, allowPositionals: true, options: OPTIONS });
        if (o.help) {
            io.out(HELP);
            return 0;
        }
        if (positionals.length !== 1) {
            io.err(USAGE);
            return 1;
        }
        const file = positionals[0];
        const unused = int(o.unused ?? '365', 'unused', 1, 36500);
        const todayGiven = o.today !== undefined;
        const now = new Date();
        const today = todayGiven ? day(o.today!, 'today') : Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
        if (o.since !== undefined && o.recheck === undefined) throw new ArgError('--since: tylko z --recheck');
        let outDir: string | null = null;
        const save = (files: Record<string, string>) => {
            if (o['dry-run']) return;
            outDir = o.out ? path.resolve(o.out) : runDir('stale');
            fs.mkdirSync(outDir, { recursive: true });
            fs.writeFileSync(path.join(outDir, 'wywolanie.txt'), runInfo('', argv, 'node stale-groups.cjs'));
            for (const [name, t] of Object.entries(files)) fs.writeFileSync(path.join(outDir, name), t);
            io.err(`Zapisano: ${outDir}${path.sep} (${Object.keys(files).join(', ')}, wywolanie.txt)\n`);
        };
        bar = new Progress(o.recheck === undefined ? 2 : 1, io.err, io.tty ?? false, () => process.stderr.columns || 80);

        if (o.recheck !== undefined) {
            const other = (['scope', 'exclude', 'digits', 'expdt', 'top'] as const).find(k => o[k] !== undefined);
            if (other) throw new ArgError(`--${other}: nie z --recheck`);
            const list = parseList(fs.readFileSync(o.recheck, 'latin1'), o.recheck);
            if (!list.length) throw new ArgError(`--recheck: ${o.recheck} - pusta lista`);
            const withLst = list[0].lastRef !== undefined;
            if (withLst && o.since !== undefined) throw new ArgError('--since: lista kandydaci.csv ma juz LSTRF - bez --since');
            const since = o.since === undefined ? null : day(o.since, 'since');
            const r = recheck(file, list, { unused, today, since }, bar);
            const report = recheckReport(r.rows, { file, list: o.recheck, unused, today, todayGiven, since, withLst })
                + r.warnings.map(w => `\nUwaga: ${w}\n`).join('');
            io.out(report);
            save({
                'raport.txt': report, 'sprawdzenie.csv': recheckCsv(r.rows),
                'kandydaci-ok.txt': r.rows.filter(x => x.state === 'OK').map(x => `${x.dsn}\n`).join(''),
            });
            return 0;
        }

        if (o.digits !== undefined && o.digits !== 'all' && o.digits !== 'dated') throw new ArgError(`--digits: "${o.digits}" - dozwolone: all, dated`);
        const digits: Digits = o.digits === 'all' ? 'all' : 'dated';
        const expdt = (o.expdt ?? 'any') as Expdt;
        if (!EXPDT_MODES.includes(expdt)) throw new ArgError(`--expdt: "${o.expdt}" - dozwolone: ${EXPDT_MODES.join(', ')}`);
        const excludes = o.exclude === undefined ? []
            : parseMaskList(fs.readFileSync(o.exclude, 'latin1'), o.exclude).masks.map(m => parseMask(m));
        const scope = o.scope === undefined ? null : parseConds(o.scope, 'scope');
        const top = int(o.top ?? '20', 'top', 1, 1e6);
        const r = findStale(file, { unused, digits, scope, excludes, today, expdt }, bar);
        const report = staleReport(r, { file, unused, today, todayGiven, scope: o.scope, exclude: o.exclude, digits, top, expdt });
        io.out(report);
        save({
            'raport.txt': report, 'wzorce.csv': patternsCsv(r), 'grupy.csv': groupsCsv(r),
            'kandydaci.csv': candidatesCsv(r, today), 'kandydaci.txt': candidatesTxt(r),
        });
        return 0;
    } catch (err) {
        (bar as Progress | null)?.abort();
        const e = err as NodeJS.ErrnoException;
        if (e instanceof ArgError || e instanceof CsvError || e instanceof MaskError || e instanceof MaskListError) {
            io.err(`Blad: ${e.message}\n`);
        } else if (e.code?.startsWith('ERR_PARSE_ARGS')) {
            io.err(`${e.message}\n${USAGE}`);
        } else if (e.code && e.path) {
            io.err(`Blad: ${e.path}: ${e.code === 'ENOENT' ? 'brak pliku albo katalogu' : e.code}\n`);
        } else {
            throw err;
        }
        return 1;
    }
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
