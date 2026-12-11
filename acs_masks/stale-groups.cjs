#!/usr/bin/env node
// Grupy dawno nieuzywanych zbiorow z CSV DCOLLECT (job ACMCSV): raport i lista do usuniecia. Jeden plik, bez npm; Node.js >= 18.3.
// WYGENEROWANE z src/ przez tools/standalone.mjs stale - nie edytowac recznie.
//   node stale-groups.cjs DCOLLECT.CSV [opcje] - opis opcji: --help
const MODULES = {};
const LOADED = {};
function load(name) {
    if (!MODULES[name]) return require(name);
    if (!LOADED[name]) {
        LOADED[name] = {};
        MODULES[name](LOADED[name], load, module);
    }
    return LOADED[name];
}
load.main = require.main;

// ==================== src/auto-util.ts
MODULES["./auto-util"] = function (exports, require, module) {
"use strict";
/** Struktury na tablicach typowanych i pasek postepu dla szukania masek (src/auto*.ts): miliony pozycji bez obiektow. */
Object.defineProperty(exports, "__esModule", { value: true });
exports.Progress = exports.thousands = exports.PairMap = exports.IntList = exports.latin1 = exports.Interner = void 0;
exports.grow = grow;
/** Kopia tablicy, co najmniej dwa razy dluzsza. */
function grow(a, min) {
    const b = new a.constructor(Math.max(a.length * 2, min));
    b.set(a);
    return b;
}
/** Zbior ciagow bajtow (do 255): ciag -> numer (0, 1, 2...). */
class Interner {
    size = 0;
    pool = new Uint8Array(1 << 16);
    start = new Int32Array(1 << 10);
    len = new Uint8Array(1 << 10);
    hash = new Int32Array(1 << 10);
    table = new Int32Array(1 << 11).fill(-1);
    used = 0;
    static hashOf(buf, s, e) {
        let h = 0x811c9dc5;
        for (let i = s; i < e; i++)
            h = Math.imul(h ^ buf[i], 16777619);
        return h ^ (h >>> 15);
    }
    slot(buf, s, e, h) {
        const mask = this.table.length - 1;
        const n = e - s;
        for (let p = h & mask;; p = (p + 1) & mask) {
            const id = this.table[p];
            if (id < 0)
                return p;
            if (this.hash[id] !== h || this.len[id] !== n)
                continue;
            const at = this.start[id];
            let i = 0;
            while (i < n && this.pool[at + i] === buf[s + i])
                i++;
            if (i === n)
                return p;
        }
    }
    /** Numer ciagu buf[s..e) albo -1. */
    find(buf, s, e) {
        return this.table[this.slot(buf, s, e, Interner.hashOf(buf, s, e))];
    }
    /** Numer ciagu buf[s..e); nowy ciag dostaje numer = size. */
    add(buf, s, e) {
        const h = Interner.hashOf(buf, s, e);
        const p = this.slot(buf, s, e, h);
        if (this.table[p] >= 0)
            return this.table[p];
        const id = this.size++;
        const n = e - s;
        if (id >= this.start.length) {
            this.start = grow(this.start, id + 1);
            this.len = grow(this.len, id + 1);
            this.hash = grow(this.hash, id + 1);
        }
        if (this.used + n > this.pool.length)
            this.pool = grow(this.pool, this.used + n);
        for (let i = 0; i < n; i++)
            this.pool[this.used + i] = buf[s + i];
        this.start[id] = this.used;
        this.len[id] = n;
        this.hash[id] = h;
        this.used += n;
        this.table[p] = id;
        if (this.size * 2 > this.table.length)
            this.rehash();
        return id;
    }
    rehash() {
        const t = new Int32Array(this.table.length * 2).fill(-1);
        const mask = t.length - 1;
        for (let id = 0; id < this.size; id++) {
            let p = this.hash[id] & mask;
            while (t[p] >= 0)
                p = (p + 1) & mask;
            t[p] = id;
        }
        this.table = t;
    }
    /** Zwalnia indeks; potem dziala tylko text / pool / start / len. */
    freeze() {
        this.table = new Int32Array(0);
        this.hash = new Int32Array(0);
    }
    text(id) {
        return (0, exports.latin1)(this.pool, this.start[id], this.start[id] + this.len[id]);
    }
}
exports.Interner = Interner;
const latin1 = (b, s, e) => Buffer.from(b.buffer, b.byteOffset + s, e - s).toString('latin1');
exports.latin1 = latin1;
/** Rosnaca lista liczb 32-bitowych. */
class IntList {
    a = new Int32Array(1024);
    n = 0;
    push(v) {
        if (this.n === this.a.length)
            this.a = grow(this.a, this.n + 1);
        this.a[this.n++] = v;
    }
}
exports.IntList = IntList;
/** Slownik (a, b) -> liczba; a, b >= 0. */
class PairMap {
    size = 0;
    a = new Int32Array(1 << 10).fill(-1);
    b = new Int32Array(1 << 10);
    v = new Int32Array(1 << 10);
    slot(a, b) {
        const mask = this.a.length - 1;
        let h = Math.imul(a, 0x9e3779b1) ^ Math.imul(b, 0x85ebca6b);
        h = Math.imul(h ^ (h >>> 15), 0xc2b2ae35);
        let p = (h ^ (h >>> 13)) & mask;
        while (this.a[p] >= 0 && (this.a[p] !== a || this.b[p] !== b))
            p = (p + 1) & mask;
        return p;
    }
    get(a, b) {
        const p = this.slot(a, b);
        return this.a[p] < 0 ? -1 : this.v[p];
    }
    set(a, b, v) {
        const p = this.slot(a, b);
        const isNew = this.a[p] < 0;
        this.a[p] = a;
        this.b[p] = b;
        this.v[p] = v;
        if (isNew && ++this.size * 2 > this.a.length)
            this.rehash();
    }
    /** Istniejaca wartosc, a dla nowej pary kolejny numer (size). */
    index(a, b) {
        const p = this.slot(a, b);
        if (this.a[p] >= 0)
            return this.v[p];
        const id = this.size;
        this.set(a, b, id);
        return id;
    }
    each(f) {
        for (let p = 0; p < this.a.length; p++)
            if (this.a[p] >= 0)
                f(this.a[p], this.b[p], this.v[p]);
    }
    rehash() {
        const { a, b, v } = this;
        this.a = new Int32Array(a.length * 2).fill(-1);
        this.b = new Int32Array(a.length * 2);
        this.v = new Int32Array(a.length * 2);
        for (let i = 0; i < a.length; i++) {
            if (a[i] < 0)
                continue;
            const p = this.slot(a[i], b[i]);
            this.a[p] = a[i];
            this.b[p] = b[i];
            this.v[p] = v[i];
        }
    }
}
exports.PairMap = PairMap;
const thousands = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ');
exports.thousands = thousands;
const WIDTH = 30;
const EVERY_MS = 100;
/**
 * Pasek postepu: [2/4] Kandydaci   [#########.....]  45%  12,0 s
 * Poza terminalem (przekierowanie do pliku) tylko jedna linia na zakonczony etap.
 */
class Progress {
    stages;
    write;
    tty;
    columns;
    no = 0;
    label = '';
    t0 = 0;
    last = 0;
    lastLen = 0;
    info = '';
    constructor(stages, write, tty, columns = () => 80) {
        this.stages = stages;
        this.write = write;
        this.tty = tty;
        this.columns = columns;
    }
    stage(label) {
        this.no++;
        this.label = label;
        this.t0 = Date.now();
        this.last = this.t0;
        this.info = '';
        this.draw(0);
        return (part, info) => {
            const now = Date.now();
            if (now - this.last < EVERY_MS)
                return;
            this.last = now;
            if (info !== undefined)
                this.info = info;
            this.draw(part);
        };
    }
    done(info = '') {
        this.info = info;
        if (this.tty)
            this.draw(1, true);
        else
            this.write(`${this.head()} ${this.time()}${info ? `  ${info}` : ''}\n`);
    }
    /** Przerwany etap (blad): komunikat zaczyna sie od nowej linii. */
    abort() {
        if (this.lastLen)
            this.write('\n');
        this.lastLen = 0;
    }
    head() {
        return `[${this.no}/${this.stages}] ${this.label.padEnd(18)}`;
    }
    time() {
        return `${((Date.now() - this.t0) / 1000).toFixed(1).replace('.', ',')} s`;
    }
    draw(part, end = false) {
        if (!this.tty)
            return;
        const p = Math.max(0, Math.min(1, part));
        const full = Math.floor(p * WIDTH);
        const line = `${this.head()} [${'#'.repeat(full)}${'.'.repeat(WIDTH - full)}] `
            + `${String(Math.floor(p * 100)).padStart(3)}%  ${this.time()}${this.info ? `  ${this.info}` : ''}`;
        // linia dluzsza niz terminal zawinelaby sie i \r nie wrocilby na jej poczatek (ostatnia w etapie moze)
        const cut = end ? line : line.slice(0, Math.max(20, this.columns() - 1));
        this.write(`\r${cut.padEnd(this.lastLen)}${end ? '\n' : ''}`);
        this.lastLen = end ? 0 : cut.length;
    }
}
exports.Progress = Progress;
};

// ==================== src/dataset.ts
MODULES["./dataset"] = function (exports, require, module) {
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CsvReader = exports.CsvError = exports.DCOL_COLUMNS = void 0;
exports.pdDate = pdDate;
exports.julianToEpochDay = julianToEpochDay;
exports.dsorgName = dsorgName;
exports.recfmName = recfmName;
exports.parseCsv = parseCsv;
exports.buildDataSets = buildDataSets;
exports.stripGds = stripGds;
exports.readDataSets = readDataSets;
/**
 * CSV z joba ACMCSV (z/OS): rekordy 'D' (zbior na wolumenie) i 'A' (komponent VSAM -> klaster).
 * Separator ';', pierwszy wiersz naglowka zaczyna sie od 'T;'. Kolumny rekordu D - DCOL_COLUMNS.
 *
 * Zbior wielowolumenowy (kilka rekordow D) -> jeden zbior: przestrzen zsumowana, atrybuty z pierwszego
 * rekordu (najnizszy numer wolumenu). Sciezki 3390 jak w raports/jcl/DCRPTOVR:
 *   alokacja = ROUND(KB * 1024 / 56664), uzycie = W GORE(KB * 1024 / 56664).
 * Komponenty VSAM (.DATA/.INDEX) -> klaster z rekordu A (ACS widzi nazwe klastra), przestrzen zsumowana.
 */
const node_fs_1 = __importDefault(require("node:fs"));
const node_readline_1 = __importDefault(require("node:readline"));
exports.DCOL_COLUMNS = [
    'T', 'DSN', 'VOLSER', 'VOLSQ', 'DSORG', 'RECFM', 'LRECL', 'BLKSZ', 'NEXT', 'FLAG1', 'FLAG2', 'FLAG3', 'FLAG5',
    'ALLKB', 'USEKB', 'ALLKBX', 'USEKBX', 'CREDT', 'LSTRF', 'EXPDT', 'SC', 'MC', 'DC', 'SG', 'CJOB',
];
const TRACK_BYTES = 56664;
class CsvError extends Error {
}
exports.CsvError = CsvError;
const clean = (s) => (s ?? '').replace(/[\x00-\x1f]/g, '').trim();
function int(s, what, line) {
    const t = clean(s);
    if (t === '')
        return 0;
    if (!/^-?[0-9]+$/.test(t))
        throw new CsvError(`wiersz ${line}: ${what} "${t}" nie jest liczba`);
    return Number(t);
}
function hexByte(s, what, line) {
    const t = clean(s);
    if (t === '')
        return 0;
    if (!/^[0-9A-Fa-f]+$/.test(t))
        throw new CsvError(`wiersz ${line}: ${what} "${t}" nie jest HEX`);
    return parseInt(t, 16);
}
/** Data PD jako HEX (RRRRDDDF) -> RRRRDDD; 0 / niepoprawna -> null. */
function pdDate(hex) {
    const t = clean(hex).toUpperCase();
    const m = /^([0-9]{4})([0-9]{3})[0-9A-F]$/.exec(t);
    if (!m)
        return null;
    const year = Number(m[1]);
    const day = Number(m[2]);
    if (year === 0 || day < 1 || day > 366)
        return null;
    return m[1] + m[2];
}
/** RRRRDDD -> liczba dni od 1970-01-01 (UTC). */
function julianToEpochDay(j) {
    const year = Number(j.slice(0, 4));
    const day = Number(j.slice(4));
    return Math.floor(Date.UTC(year, 0, 1) / 86400000) + day - 1;
}
function dsorgName(hex) {
    const v = parseInt(hex.padEnd(4, '0').slice(0, 4), 16) || 0;
    const b0 = v >> 8;
    const b1 = v & 0xff;
    if (b1 & 0x08)
        return 'VS';
    if (b0 & 0x02)
        return 'PO';
    if (b0 & 0x40)
        return 'PS';
    if (b0 & 0x20)
        return 'DA';
    if (b0 & 0x80)
        return 'IS';
    return '';
}
function recfmName(b) {
    const kind = b >> 6;
    if (kind === 0)
        return '';
    let r = kind === 2 ? 'F' : kind === 1 ? 'V' : 'U';
    if (b & 0x10)
        r += 'B';
    if (b & 0x08)
        r += 'S';
    if (b & 0x04)
        r += 'A';
    if (b & 0x02)
        r += 'M';
    return r;
}
/** Znaki sterujace / nieprzeliczalne po transferze (bajty binarne w CSV). */
const BINARY = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\ufffd]/;
const OLD_JOB_HINT = 'CSV zawiera bajty binarne (np. NUL SOH) - pochodzi ze starej wersji joba ACMCSV,'
    + ' ktora zapisywala VOLSQ binarnie; uruchom ACMCSV ponownie (wersja z E_VOLSQ)';
/**
 * Parser CSV linia po linii (strumien): rekordy D i A zbierane w pamieci, tekst pliku nie.
 * Wartosci o malej liczbie roznych wartosci (klasy, wolumen, job) sa wspoldzielone, a nazwa zbioru kopiowana,
 * zeby obiekty nie trzymaly calej linii zrodlowej.
 */
class CsvReader {
    d = [];
    assoc = new Map();
    assocFlag = new Map();
    seenHeader = false;
    binVolsq = 0;
    /** bajty binarne w dotychczas wczytanych liniach (podpowiedz przy bledzie) */
    binarySeen = false;
    pool = new Map();
    lines = 0;
    intern(v) {
        const hit = this.pool.get(v);
        if (hit !== undefined)
            return hit;
        const copy = fresh(v);
        this.pool.set(copy, copy);
        return copy;
    }
    /** Jedna linia pliku (bez znaku konca linii); line - numer od 1. */
    line(raw, line) {
        this.lines = line;
        if (!this.binarySeen && BINARY.test(raw))
            this.binarySeen = true;
        const l = raw.replace(/\s+$/, '');
        if (l === '')
            return;
        const hint = this.binarySeen ? `\n  (${OLD_JOB_HINT})` : '';
        const f = l.split(';');
        const t = clean(f[0]);
        if (t === 'T') {
            const got = f.map(clean).join(';');
            if (got !== exports.DCOL_COLUMNS.join(';')) {
                throw new CsvError(`wiersz ${line}: inny naglowek niz oczekiwany (wersja joba ACMCSV?)\n`
                    + `  jest:    ${got}\n  oczek.:  ${exports.DCOL_COLUMNS.join(';')}`);
            }
            this.seenHeader = true;
            return;
        }
        if (t === 'A') {
            const comp = clean(f[1]);
            const cl = clean(f[2]);
            if (comp && cl)
                this.assoc.set(fresh(comp), fresh(cl));
            const fl = clean(f[3]);
            if (comp && /^[0-9A-Fa-f]{2}$/.test(fl))
                this.assocFlag.set(fresh(comp), parseInt(fl, 16));
            return;
        }
        if (t !== 'D')
            throw new CsvError(`wiersz ${line}: nieznany typ rekordu "${t}" (oczekiwano T, D, A)${hint}`);
        if (f.length < exports.DCOL_COLUMNS.length) {
            throw new CsvError(`wiersz ${line}: ${f.length} kolumn, oczekiwano ${exports.DCOL_COLUMNS.length}${hint}`);
        }
        const col = (name) => f[COL_INDEX[name]];
        const flag2 = hexByte(col('FLAG2'), 'FLAG2', line);
        const flag5 = hexByte(col('FLAG5'), 'FLAG5', line);
        // przestrzen: 63-bit, gdy wazna, inaczej 31-bit, gdy zwrocona, inaczej 0 (jak DCRPTOVR)
        const allocKb = flag5 & 0x80 ? int(col('ALLKBX'), 'ALLKBX', line)
            : flag2 & 0x08 ? int(col('ALLKB'), 'ALLKB', line) : 0;
        const usedKb = flag5 & 0x40 ? int(col('USEKBX'), 'USEKBX', line)
            : flag2 & 0x04 ? int(col('USEKB'), 'USEKB', line) : 0;
        // VOLSQ binarny (stara wersja ACMCSV): nieznany -> 0, kolejnosc wolumenow jak w DCOLLECT
        const vq = col('VOLSQ') ?? '';
        const volsq = BINARY.test(vq) ? (this.binVolsq++, 0) : int(vq, 'VOLSQ', line);
        const dsn = clean(col('DSN')).toUpperCase();
        if (!dsn)
            throw new CsvError(`wiersz ${line}: pusta nazwa zbioru`);
        const created = pdDate(col('CREDT'));
        const lastRef = pdDate(col('LSTRF'));
        const expdt = pdDate(col('EXPDT'));
        this.d.push({
            dsn: fresh(dsn),
            vol: this.intern(clean(col('VOLSER'))),
            volsq,
            dsorg: dsorgName(clean(col('DSORG'))),
            recfm: recfmName(hexByte(col('RECFM'), 'RECFM', line)),
            lrecl: int(col('LRECL'), 'LRECL', line),
            blksize: int(col('BLKSZ'), 'BLKSZ', line),
            extents: int(col('NEXT'), 'NEXT', line),
            allocKb,
            usedKb,
            created: created && this.intern(created),
            lastRef: lastRef && this.intern(lastRef),
            expdt: expdt && this.intern(expdt),
            sc: this.intern(clean(col('SC'))),
            mc: this.intern(clean(col('MC'))),
            dc: this.intern(clean(col('DC'))),
            sg: this.intern(clean(col('SG'))),
            flag1: hexByte(col('FLAG1'), 'FLAG1', line),
            flag3: hexByte(col('FLAG3'), 'FLAG3', line),
            createJob: this.intern(clean(col('CJOB'))),
        });
    }
    finish() {
        if (!this.seenHeader && this.d.length > 0) {
            throw new CsvError('brak wiersza naglowka (T;DSN;...) - plik nie pochodzi z joba ACMCSV?');
        }
        const warnings = this.binVolsq > 0
            ? [`${this.binVolsq} rekordow D z binarnym VOLSQ - pominiety (kolejnosc wolumenow jak w pliku). ${OLD_JOB_HINT}`]
            : [];
        this.pool.clear();
        return { d: this.d, assoc: this.assoc, assocFlag: this.assocFlag, warnings };
    }
}
exports.CsvReader = CsvReader;
const COL_INDEX = Object.fromEntries(exports.DCOL_COLUMNS.map((c, i) => [c, i]));
/** Kopia napisu niezalezna od linii, z ktorej pochodzi (V8 trzyma wycinki jako odwolania do calosci). */
function fresh(s) {
    return s.length === 0 ? '' : Buffer.from(s, 'utf8').toString('utf8');
}
/** CSV z napisu (testy, male pliki). */
function parseCsv(text) {
    const r = new CsvReader();
    let i = 0;
    let no = 0;
    while (i <= text.length) {
        let j = text.indexOf('\n', i);
        if (j < 0)
            j = text.length;
        const raw = text.slice(i, j);
        r.line(raw.endsWith('\r') ? raw.slice(0, -1) : raw, ++no);
        i = j + 1;
    }
    return r.finish();
}
const trkRound = (kb) => Math.floor((kb * 1024 + TRACK_BYTES / 2) / TRACK_BYTES);
const trkUp = (kb) => Math.floor((kb * 1024 + TRACK_BYTES - 1) / TRACK_BYTES);
/** Wspolna pusta lista komponentow (zbiory bez komponentow VSAM - wiekszosc). Nie modyfikowac. */
const NO_COMPONENTS = [];
/** Rekordy D -> zbiory (jeden na nazwe). Oproznia p.d (rekordy przechodza do zbiorow). */
function buildDataSets(p, opt) {
    const todayDay = Math.floor(Date.UTC(opt.today.getUTCFullYear(), opt.today.getUTCMonth(), opt.today.getUTCDate()) / 86400000);
    // nazwa -> rekord D (zbior na jednym wolumenie) albo lista rekordow; komponenty tylko dla klastrow VSAM
    // (duze CSV: bez obiektu i Set na kazdy zbior)
    const byName = new Map();
    const comps = new Map();
    for (const r of p.d) {
        const cluster = opt.vsamCluster ? p.assoc.get(r.dsn) : undefined;
        const name = cluster ?? r.dsn;
        const e = byName.get(name);
        if (e === undefined)
            byName.set(name, r);
        else if (Array.isArray(e))
            e.push(r);
        else
            byName.set(name, [e, r]);
        if (cluster) {
            let c = comps.get(name);
            if (!c)
                comps.set(name, c = new Set());
            c.add(r.dsn);
        }
    }
    // rekordy D sa juz w byName - lista nie jest dalej potrzebna
    p.d.length = 0;
    const out = [];
    for (const [dsn, e] of byName) {
        // zwalnianie rekordow D w trakcie budowania (duze CSV: nie trzymac rekordow i zbiorow naraz)
        byName.delete(dsn);
        const recs = Array.isArray(e) ? e.sort((a, b) => a.volsq - b.volsq) : [e];
        const components = comps.get(dsn);
        const f = recs[0];
        const allocKb = recs.reduce((s, r) => s + r.allocKb, 0);
        const usedKb = recs.reduce((s, r) => s + r.usedKb, 0);
        const allocTrk = trkRound(allocKb);
        const usedTrk = trkUp(usedKb);
        const quals = dsn.split('.');
        const volsers = recs.length === 1 ? [f.vol] : [...new Set(recs.map(r => r.vol))];
        const vsam = f.dsorg === 'VS' || components !== undefined;
        let aflag = 0;
        for (const r of recs)
            aflag |= p.assocFlag.get(r.dsn) ?? 0;
        const recorg = aflag & 0x80 ? 'KS' : aflag & 0x40 ? 'ES' : aflag & 0x20 ? 'RR' : aflag & 0x10 ? 'LS' : '';
        out.push({
            dsn,
            quals,
            hlq: quals[0],
            llq: quals[quals.length - 1],
            nqual: quals.length,
            vol: f.vol,
            vols: volsers.length,
            dsorg: vsam ? 'VS' : f.dsorg,
            recfm: f.recfm,
            lrecl: f.lrecl,
            blksize: f.blksize,
            extents: recs.reduce((s, r) => s + r.extents, 0),
            allocKb,
            usedKb,
            allocTrk,
            usedTrk,
            freeTrk: Math.max(0, allocTrk - usedTrk),
            created: f.created,
            lastRef: f.lastRef,
            expdt: f.expdt,
            ageDays: f.created ? todayDay - julianToEpochDay(f.created) : null,
            unrefDays: f.lastRef ? todayDay - julianToEpochDay(f.lastRef) : null,
            sc: f.sc,
            mc: f.mc,
            dc: f.dc,
            sg: f.sg,
            sms: (f.flag1 & 0x40) !== 0,
            temp: (f.flag1 & 0x20) !== 0,
            pdse: (f.flag1 & 0x10) !== 0,
            gds: (f.flag1 & 0x08) !== 0,
            ef: (f.flag3 & 0x40) !== 0,
            vsam,
            createJob: f.createJob,
            components: components ? [...components].sort() : NO_COMPONENTS,
            volsers,
            recDsn: f.dsn,
            recorg,
            large: (f.flag3 & 0x08) !== 0,
            hfs: (f.flag3 & 0x80) !== 0,
        });
    }
    out.sort((a, b) => (a.dsn < b.dsn ? -1 : a.dsn > b.dsn ? 1 : 0));
    return out;
}
const GDS_LLQ = /^G\d{4}V\d{2}$/;
/**
 * Nazwy generacji GDG takie, jakie widzi ACS w &DSN: bez ostatniego kwalifikatora GnnnnVnn (zmienia elementy listy;
 * nazwa z DCOLLECT zostaje w recDsn). Generacje jednej bazy maja potem te sama nazwe. Zwraca liczbe zmienionych.
 */
function stripGds(list) {
    let changed = 0;
    for (const ds of list) {
        if (!ds.gds || ds.nqual < 2 || !GDS_LLQ.test(ds.llq))
            continue;
        ds.quals = ds.quals.slice(0, -1);
        ds.dsn = ds.quals.join('.');
        ds.llq = ds.quals[ds.quals.length - 1];
        ds.nqual = ds.quals.length;
        changed++;
    }
    return changed;
}
/**
 * Wczytanie CSV strumieniowo: plik jest czytany porcjami (chunkSize) i przetwarzany linia po linii, wiec nie musi
 * sie zmiescic w pamieci jako tekst (limit napisu V8 to ok. 512 MB). W pamieci zostaja tylko rekordy D i A.
 */
async function readDataSets(file, opt = {}) {
    const size = node_fs_1.default.statSync(file).size;
    const stream = node_fs_1.default.createReadStream(file, { encoding: opt.encoding ?? 'utf-8', highWaterMark: opt.chunkSize ?? 1 << 20 });
    const rl = node_readline_1.default.createInterface({ input: stream, crlfDelay: Infinity });
    const reader = new CsvReader();
    const every = opt.progressEvery ?? 1_000_000;
    let no = 0;
    try {
        for await (const raw of rl) {
            reader.line(raw, ++no);
            if (opt.onProgress && no % every === 0)
                opt.onProgress(no, size ? stream.bytesRead / size : 1);
        }
    }
    finally {
        rl.close();
        stream.destroy();
    }
    const p = reader.finish();
    const dRecords = p.d.length; // przed buildDataSets (oproznia p.d)
    const dataSets = buildDataSets(p, {
        vsamCluster: opt.vsamCluster ?? p.assoc.size > 0,
        today: opt.today ?? new Date(),
    });
    return { dataSets, dRecords, assoc: p.assoc.size, lines: no, warnings: p.warnings };
}
};

// ==================== src/auto-read.ts
MODULES["./auto-read"] = function (exports, require, module) {
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BOOL_MORE = exports.NUM_MORE = exports.BOOL = exports.STR = exports.NUM = void 0;
exports.readStore = readStore;
/**
 * CSV z joba ACMCSV -> kolumny liczb (bez obiektu na zbior). Znaczenie pol i laczenie rekordow jak w dataset.ts:
 * zbior wielowolumenowy = jeden wiersz (przestrzen zsumowana, atrybuty z najnizszego numeru wolumenu), komponenty
 * VSAM pod nazwa klastra (rekordy A), generacje GDG pod nazwa bez GnnnnVnn (z keepGds: pelna nazwa generacji).
 * Zapamietywane sa tylko kolumny potrzebne do kryteriow.
 */
const node_fs_1 = __importDefault(require("node:fs"));
const auto_util_1 = require("./auto-util");
const dataset_1 = require("./dataset");
exports.NUM = ['allocTrk', 'usedTrk', 'freeTrk', 'allocKb', 'usedKb', 'extents', 'vols', 'nqual', 'lrecl',
    'blksize', 'ageDays', 'unrefDays'];
exports.STR = ['dsn', 'hlq', 'llq', 'vol', 'dsorg', 'recfm', 'sc', 'mc', 'dc', 'sg', 'createJob'];
exports.BOOL = ['sms', 'temp', 'pdse', 'gds', 'ef', 'vsam'];
/** pola tylko dla stale-groups (stale.ts); nie ma ich w warunkach --scope / --when acs-masks-auto */
exports.NUM_MORE = ['expDays'];
exports.BOOL_MORE = ['catalog'];
const COL = Object.fromEntries(dataset_1.DCOL_COLUMNS.map((c, i) => [c, i]));
const NCOL = dataset_1.DCOL_COLUMNS.length;
const TRACK_BYTES = 56664;
const CHUNK = 1 << 23;
const HINT = '\n  (bajty binarne w CSV, np. NUL SOH: stara wersja joba ACMCSV - uruchom ACMCSV ponownie)';
/** Atrybuty zbioru (z rekordu o najnizszym numerze wolumenu) -> kolumna CSV. */
const ATTR_COLS = {
    flag1: COL.FLAG1, flag2: COL.FLAG2, flag3: COL.FLAG3, dsorg: COL.DSORG, recfm: COL.RECFM, lrecl: COL.LRECL, blksize: COL.BLKSZ,
    created: COL.CREDT, lastRef: COL.LSTRF, expires: COL.EXPDT, vol: COL.VOLSER, sc: COL.SC, mc: COL.MC, dc: COL.DC, sg: COL.SG,
    createJob: COL.CJOB,
};
const HEX_ATTR = new Set(['flag1', 'flag2', 'flag3', 'recfm']);
const INT_ATTR = new Set(['lrecl', 'blksize']);
const DATE_ATTR = new Set(['created', 'lastRef', 'expires']);
/** pole kryterium -> potrzebny atrybut (flag1 jest zawsze) */
const NEEDS = {
    lrecl: 'lrecl', blksize: 'blksize', ageDays: 'created', unrefDays: 'lastRef', vol: 'vol', vols: 'vol',
    dsorg: 'dsorg', vsam: 'dsorg', recfm: 'recfm', sc: 'sc', mc: 'mc', dc: 'dc', sg: 'sg', createJob: 'createJob',
    ef: 'flag3', expDays: 'expires', catalog: 'flag2',
};
/** EXPDT 1999365 i 1999366 = bez daty wygasniecia ("nigdy") */
const NEVER = new Set([(0, dataset_1.julianToEpochDay)('1999365'), (0, dataset_1.julianToEpochDay)('1999366')]);
function readStore(file, fields, tick = () => { }, today = new Date(), chunk = CHUNK, opt = {}) {
    const has = (...f) => f.some(x => fields.has(x));
    const wantUsed = has('usedKb', 'usedTrk', 'freeTrk');
    const wantExt = has('extents');
    const wantVols = has('vols');
    const attrs = [...new Set(['flag1', ...[...fields].flatMap(f => NEEDS[f] ?? [])])];
    const attrCol = attrs.map(a => ATTR_COLS[a]);
    const kind = attrs.map(a => (HEX_ATTR.has(a) ? 0 : INT_ATTR.has(a) ? 1 : DATE_ATTR.has(a) ? 2 : 3));
    const volAt = attrs.indexOf('vol');
    const names = new auto_util_1.Interner();
    const values = new auto_util_1.Interner();
    let cap = 1 << 16;
    let allocKb = new Float64Array(cap);
    let usedKb = new Float64Array(wantUsed ? cap : 0);
    let extents = new Float64Array(wantExt ? cap : 0);
    let volsq = new Int32Array(cap);
    let ord = new Int32Array(cap);
    const attr = attrs.map(() => new Int32Array(cap));
    const at = (a) => attr[attrs.indexOf(a)];
    const ensure = (n) => {
        if (n <= cap)
            return;
        cap = Math.max(cap * 2, n);
        allocKb = (0, auto_util_1.grow)(allocKb, cap);
        volsq = (0, auto_util_1.grow)(volsq, cap);
        ord = (0, auto_util_1.grow)(ord, cap);
        if (wantUsed)
            usedKb = (0, auto_util_1.grow)(usedKb, cap);
        if (wantExt)
            extents = (0, auto_util_1.grow)(extents, cap);
        for (let i = 0; i < attr.length; i++)
            attr[i] = (0, auto_util_1.grow)(attr[i], cap);
    };
    /** wolumeny zbiorow z wiecej niz jednym rekordem (tylko dla pola vols) */
    const multi = new Map();
    const addVol = (row, v) => {
        let s = multi.get(row);
        if (!s)
            multi.set(row, s = new Set([attr[volAt][row]]));
        s.add(v);
    };
    // rekordy A: komponent -> klaster (przetwarzane po wczytaniu wszystkich D)
    const aNames = new auto_util_1.Interner();
    const aComp = new auto_util_1.IntList();
    const aClus = new auto_util_1.IntList();
    let buf = Buffer.allocUnsafe(chunk * 2);
    const fs0 = new Int32Array(NCOL);
    const fe0 = new Int32Array(NCOL);
    const scratch = new Int32Array(attrs.length);
    let lineNo = 0;
    let records = 0;
    let seenHeader = false;
    let binary = false;
    let binVolsq = 0;
    const isCtl = (b) => b < 32 || (b >= 0x7f && b <= 0x9f);
    const fail = (msg) => {
        throw new dataset_1.CsvError(`wiersz ${lineNo}: ${msg}${binary ? HINT : ''}`);
    };
    const raw = (c) => buf.toString('latin1', fs0[c], fe0[c]);
    const clean = (c) => raw(c).replace(/[\x00-\x1f]/g, '').trim();
    const int = (c) => {
        let v = 0;
        for (let i = fs0[c]; i < fe0[c]; i++) {
            const d = buf[i] - 48;
            if (d < 0 || d > 9)
                return slowInt(c);
            v = v * 10 + d;
        }
        return v;
    };
    const slowInt = (c) => {
        const t = clean(c);
        if (t === '')
            return 0;
        if (!/^-?[0-9]+$/.test(t))
            fail(`${dataset_1.DCOL_COLUMNS[c]} "${t}" nie jest liczba`);
        return Number(t);
    };
    const hex = (c) => {
        let v = 0;
        for (let i = fs0[c]; i < fe0[c]; i++) {
            const b = buf[i];
            const d = b >= 48 && b <= 57 ? b - 48 : b >= 65 && b <= 70 ? b - 55 : b >= 97 && b <= 102 ? b - 87 : -1;
            if (d < 0) {
                const t = clean(c);
                if (t === '')
                    return 0;
                if (!/^[0-9A-Fa-f]+$/.test(t))
                    fail(`${dataset_1.DCOL_COLUMNS[c]} "${t}" nie jest HEX`);
                return parseInt(t, 16);
            }
            v = v * 16 + d;
        }
        return v;
    };
    const dates = new Map();
    const date = (c) => {
        const t = raw(c);
        let d = dates.get(t);
        if (d === undefined) {
            const j = (0, dataset_1.pdDate)(t);
            dates.set(t, d = j ? (0, dataset_1.julianToEpochDay)(j) : -1);
        }
        return d;
    };
    /** pole w buforze bez spacji i znakow sterujacych; nazwa zbioru: wielkie litery */
    const squeeze = (c, upper) => {
        let w = fs0[c];
        for (let i = fs0[c]; i < fe0[c]; i++) {
            const b = buf[i];
            if (b > 32)
                buf[w++] = upper && b >= 97 && b <= 122 ? b - 32 : b;
        }
        fe0[c] = w;
    };
    const line = (s, e) => {
        while (e > s && buf[e - 1] <= 32)
            e--;
        if (e === s)
            return;
        let n = 0;
        let p = s;
        while (n < NCOL) {
            let i = p;
            while (i < e && buf[i] !== 59) {
                if (isCtl(buf[i]))
                    binary = true;
                i++;
            }
            fs0[n] = p;
            fe0[n] = i;
            n++;
            if (i >= e)
                break;
            p = i + 1;
        }
        const type = fe0[0] - fs0[0] === 1 ? buf[fs0[0]] : 0;
        if (type === 68)
            record(n, s, e);
        else if (type === 65) {
            if (n < 3)
                return;
            squeeze(1, true);
            squeeze(2, true);
            if (fe0[1] > fs0[1] && fe0[2] > fs0[2]) {
                aComp.push(aNames.add(buf, fs0[1], fe0[1]));
                aClus.push(aNames.add(buf, fs0[2], fe0[2]));
            }
        }
        else {
            const t = clean(0);
            if (t !== 'T')
                fail(`nieznany typ rekordu "${t.slice(0, 20)}" (oczekiwano T, D, A)`);
            const got = buf.toString('latin1', s, e).split(';').map(x => x.trim()).join(';');
            if (got !== dataset_1.DCOL_COLUMNS.join(';')) {
                fail(`inny naglowek niz oczekiwany (wersja joba ACMCSV?)\n  jest:    ${got}\n`
                    + `  oczek.:  ${dataset_1.DCOL_COLUMNS.join(';')}`);
            }
            seenHeader = true;
        }
    };
    const record = (n, s, e) => {
        // puste ostatnie pola: koniec linii moze byc obciety razem ze spacjami, ale nie ze srednikami
        if (n < NCOL)
            fail(`${buf.toString('latin1', s, e).split(';').length} kolumn, oczekiwano ${NCOL}`);
        const flag2 = hex(COL.FLAG2);
        const flag5 = hex(COL.FLAG5);
        const alloc = flag5 & 0x80 ? int(COL.ALLKBX) : flag2 & 0x08 ? int(COL.ALLKB) : 0;
        const used = !wantUsed ? 0 : flag5 & 0x40 ? int(COL.USEKBX) : flag2 & 0x04 ? int(COL.USEKB) : 0;
        let vq = 0;
        let vbin = false;
        for (let i = fs0[COL.VOLSQ]; i < fe0[COL.VOLSQ]; i++)
            if (isCtl(buf[i]))
                vbin = true;
        if (vbin)
            binVolsq++;
        else
            vq = int(COL.VOLSQ);
        squeeze(COL.DSN, true);
        const nameLen = fe0[COL.DSN] - fs0[COL.DSN];
        if (nameLen === 0)
            fail('pusta nazwa zbioru');
        if (nameLen > 255)
            fail(`nazwa zbioru dluzsza niz 255 znakow: ${raw(COL.DSN)}`);
        for (let k = 0; k < attrs.length; k++) {
            const c = attrCol[k];
            if (kind[k] === 0)
                scratch[k] = hex(c);
            else if (kind[k] === 1)
                scratch[k] = int(c);
            else if (kind[k] === 2)
                scratch[k] = date(c);
            else {
                squeeze(c, false);
                scratch[k] = values.add(buf, fs0[c], Math.min(fe0[c], fs0[c] + 255));
            }
        }
        const before = names.size;
        const row = names.add(buf, fs0[COL.DSN], fe0[COL.DSN]);
        const isNew = row === before;
        if (isNew)
            ensure(row + 1);
        else if (wantVols)
            addVol(row, scratch[volAt]);
        allocKb[row] += alloc;
        if (wantUsed)
            usedKb[row] += used;
        if (wantExt)
            extents[row] += int(COL.NEXT);
        if (isNew || vq < volsq[row]) {
            volsq[row] = vq;
            ord[row] = records;
            for (let k = 0; k < attrs.length; k++)
                attr[k][row] = scratch[k];
        }
        records++;
    };
    const fd = node_fs_1.default.openSync(file, 'r');
    try {
        const size = node_fs_1.default.fstatSync(fd).size;
        let keep = 0;
        let read = 0;
        let first = true;
        for (;;) {
            if (keep + chunk > buf.length) {
                const b = Buffer.allocUnsafe((keep + chunk) * 2);
                buf.copy(b, 0, 0, keep);
                buf = b;
            }
            const got = node_fs_1.default.readSync(fd, buf, keep, chunk, null);
            const end = keep + got;
            let s = 0;
            if (first && (end >= 3 || got === 0)) {
                if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf && end >= 3)
                    s = 3;
                first = false;
            }
            else if (first) {
                keep = end;
                continue;
            }
            for (;;) {
                const nl = buf.subarray(0, end).indexOf(10, s);
                if (nl < 0)
                    break;
                lineNo++;
                line(s, nl);
                s = nl + 1;
                if ((lineNo & 0x3fff) === 0)
                    tick(size ? (read - keep + s) / size : 1, `${(0, auto_util_1.thousands)(records)} rekordow`);
            }
            if (got === 0) {
                if (s < end) {
                    lineNo++;
                    line(s, end);
                }
                break;
            }
            read += got;
            buf.copyWithin(0, s, end);
            keep = end - s;
        }
    }
    finally {
        node_fs_1.default.closeSync(fd);
    }
    if (!seenHeader && records > 0) {
        throw new dataset_1.CsvError('brak wiersza naglowka (T;DSN;...) - plik nie pochodzi z joba ACMCSV?');
    }
    const warnings = binVolsq
        ? [`${binVolsq} rekordow D z binarnym VOLSQ - pominiety (kolejnosc wolumenow jak w pliku).${HINT}`] : [];
    // komponenty VSAM -> klaster (dla komponentu z kilkoma rekordami A liczy sie ostatni)
    const clusterOf = new Int32Array(aNames.size).fill(-1);
    for (let i = 0; i < aComp.n; i++)
        clusterOf[aComp.a[i]] = aClus.a[i];
    const recRows = names.size;
    let dead = new Uint8Array(recRows);
    const clusterRows = new Set();
    for (let comp = 0; comp < aNames.size; comp++) {
        const cl = clusterOf[comp];
        if (cl < 0 || cl === comp)
            continue;
        const src = names.find(aNames.pool, aNames.start[comp], aNames.start[comp] + aNames.len[comp]);
        if (src < 0 || src >= recRows)
            continue;
        const before = names.size;
        const dst = names.add(aNames.pool, aNames.start[cl], aNames.start[cl] + aNames.len[cl]);
        const isNew = dst === before;
        clusterRows.add(dst);
        ensure(dst + 1);
        if (dst >= dead.length)
            dead = (0, auto_util_1.grow)(dead, dst + 1);
        if (wantVols) {
            if (isNew)
                attr[volAt][dst] = attr[volAt][src];
            for (const v of multi.get(src) ?? [attr[volAt][src]])
                addVol(dst, v);
        }
        allocKb[dst] += allocKb[src];
        if (wantUsed)
            usedKb[dst] += usedKb[src];
        if (wantExt)
            extents[dst] += extents[src];
        if (isNew || volsq[src] < volsq[dst] || (volsq[src] === volsq[dst] && ord[src] < ord[dst])) {
            volsq[dst] = volsq[src];
            ord[dst] = ord[src];
            for (let k = 0; k < attrs.length; k++)
                attr[k][dst] = attr[k][src];
        }
        dead[src] = 1;
    }
    const rows = names.size;
    let sets = 0;
    for (let i = 0; i < rows; i++)
        if (!dead[i])
            sets++;
    names.freeze();
    // generacje GDG: nazwa bez GnnnnVnn (jak &DSN w ACS)
    const f1 = at('flag1');
    const { pool, start, len } = names;
    const digit = (p) => pool[p] >= 48 && pool[p] <= 57;
    for (let i = 0; i < rows && !opt.keepGds; i++) {
        if (!(f1[i] & 0x08) || len[i] < 10)
            continue;
        const p = start[i] + len[i] - 9;
        if (pool[p] === 46 && pool[p + 1] === 71 && digit(p + 2) && digit(p + 3) && digit(p + 4) && digit(p + 5)
            && pool[p + 6] === 86 && digit(p + 7) && digit(p + 8))
            len[i] -= 9;
    }
    const todayDay = Math.floor(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) / 86400000);
    const allocTrk = (r) => Math.floor((allocKb[r] * 1024 + TRACK_BYTES / 2) / TRACK_BYTES);
    const usedTrk = (r) => Math.floor((usedKb[r] * 1024 + TRACK_BYTES - 1) / TRACK_BYTES);
    const of = (a) => {
        const col = at(a);
        return (r) => col[r];
    };
    const flag = (a, bit) => {
        const col = at(a);
        return (r) => (col[r] & bit) !== 0;
    };
    const days = (a) => {
        const col = at(a);
        return (r) => (col[r] < 0 ? null : todayDay - col[r]);
    };
    const dsorg = () => {
        const col = at('dsorg');
        const text = [];
        return (r) => (clusterRows.size && clusterRows.has(r) ? 'VS' : text[col[r]] ??= (0, dataset_1.dsorgName)(values.text(col[r])));
    };
    return {
        rows, sets, dead, names, allocKb, records, warnings,
        num(f) {
            switch (f) {
                case 'allocTrk': return allocTrk;
                case 'usedTrk': return usedTrk;
                case 'freeTrk': return r => Math.max(0, allocTrk(r) - usedTrk(r));
                case 'allocKb': return r => allocKb[r];
                case 'usedKb': return r => usedKb[r];
                case 'extents': return r => extents[r];
                case 'vols': return r => multi.get(r)?.size ?? 1;
                case 'nqual': return r => {
                    let n = 1;
                    for (let p = start[r]; p < start[r] + len[r]; p++)
                        if (pool[p] === 46)
                            n++;
                    return n;
                };
                case 'lrecl': return of('lrecl');
                case 'blksize': return of('blksize');
                case 'ageDays': return days('created');
                case 'unrefDays': return days('lastRef');
                case 'expDays': {
                    // dni do wygasniecia (ujemne: juz wygasl); null - brak EXPDT; Infinity - "nigdy"
                    const col = at('expires');
                    return r => (col[r] < 0 ? null : NEVER.has(col[r]) ? Infinity : col[r] - todayDay);
                }
            }
        },
        str(f) {
            switch (f) {
                case 'dsn': return r => names.text(r);
                case 'hlq': return r => {
                    let e = start[r];
                    while (e < start[r] + len[r] && pool[e] !== 46)
                        e++;
                    return (0, auto_util_1.latin1)(pool, start[r], e);
                };
                case 'llq': return r => {
                    const e = start[r] + len[r];
                    let p = e;
                    while (p > start[r] && pool[p - 1] !== 46)
                        p--;
                    return (0, auto_util_1.latin1)(pool, p, e);
                };
                case 'dsorg': return dsorg();
                case 'recfm': {
                    const col = at('recfm');
                    return r => (0, dataset_1.recfmName)(col[r]);
                }
                default: {
                    const col = at(f);
                    return r => values.text(col[r]);
                }
            }
        },
        bool(f) {
            switch (f) {
                case 'sms': return flag('flag1', 0x40);
                case 'temp': return flag('flag1', 0x20);
                case 'pdse': return flag('flag1', 0x10);
                case 'gds': return flag('flag1', 0x08);
                case 'catalog': return flag('flag2', 0x40);
                case 'ef': return flag('flag3', 0x40);
                case 'vsam': {
                    const d = dsorg();
                    return r => d(r) === 'VS';
                }
            }
        },
        code(f) {
            return f === 'vol' || f === 'sc' || f === 'mc' || f === 'dc' || f === 'sg' || f === 'createJob' ? of(f) : null;
        },
    };
}
};

// ==================== src/mask.ts
MODULES["./mask"] = function (exports, require, module) {
"use strict";
/**
 * Maski nazw zbiorow jak w FILTLIST rutyn ACS:
 *   %   - dokladnie jeden znak w kwalifikatorze
 *   *   - zero lub wiecej znakow w kwalifikatorze; samo "*" = dokladnie jeden kwalifikator
 *   **  - zero lub wiecej kwalifikatorow (tylko jako caly kwalifikator)
 * Np. PROD.TMP.**, *.**.LOAD, PROD.D%%%%%%.LIST, SYS1.LINKLIB (literal).
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.MaskError = void 0;
exports.parseMask = parseMask;
exports.qualMatches = qualMatches;
exports.matchQuals = matchQuals;
exports.matches = matches;
exports.digitMask = digitMask;
const QUAL_CHARS = /^[A-Z0-9#@$*%{-]{1,8}$/;
class MaskError extends Error {
}
exports.MaskError = MaskError;
/** Sprawdza i rozbija maske; rzuca MaskError z opisem bledu. */
function parseMask(text) {
    const t = text.trim().toUpperCase();
    if (t.length === 0 || t.length > 44)
        throw new MaskError(`maska "${text}": dlugosc 1-44 znaki`);
    const quals = t.split('.');
    for (const q of quals) {
        if (q === '**')
            continue;
        if (!QUAL_CHARS.test(q))
            throw new MaskError(`maska "${text}": niepoprawny kwalifikator "${q}"`);
        if (q.includes('**'))
            throw new MaskError(`maska "${text}": "**" tylko jako caly kwalifikator`);
    }
    return { text: t, quals, generic: /[*%]/.test(t) };
}
const qualRegexCache = new Map();
function qualRegex(q) {
    let re = qualRegexCache.get(q);
    if (!re) {
        const body = q === '*' ? '.+' : q.replace(/[$#@{-]/g, c => '\\' + c).replace(/\*/g, '.*').replace(/%/g, '.');
        re = new RegExp('^' + body + '$');
        qualRegexCache.set(q, re);
    }
    return re;
}
/** Czy kwalifikator nazwy pasuje do kwalifikatora maski (bez '**'). */
function qualMatches(maskQual, qual) {
    if (!/[*%]/.test(maskQual))
        return maskQual === qual;
    return qualRegex(maskQual).test(qual);
}
/** Czy nazwa (rozbita na kwalifikatory) pasuje do maski. */
function matchQuals(mask, dsn, mi = 0, di = 0) {
    while (mi < mask.length) {
        const m = mask[mi];
        if (m === '**') {
            // '**' = zero lub wiecej kwalifikatorow
            for (let k = di; k <= dsn.length; k++) {
                if (matchQuals(mask, dsn, mi + 1, k))
                    return true;
            }
            return false;
        }
        if (di >= dsn.length || !qualMatches(m, dsn[di]))
            return false;
        mi++;
        di++;
    }
    return di === dsn.length;
}
function matches(mask, dsn) {
    return matchQuals(mask.quals, dsn.split('.'));
}
/** Cyfry kwalifikatora -> '%' (np. D241113 -> D%%%%%%); null, gdy brak cyfr. */
function digitMask(qual) {
    return /[0-9]/.test(qual) ? qual.replace(/[0-9]/g, '%') : null;
}
};

// ==================== src/auto-conds.ts
MODULES["./auto-conds"] = function (exports, require, module) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ArgError = void 0;
exports.parseConds = parseConds;
/**
 * Warunki na zbiorach (--scope, --when): "allocTrk=315 usedTrk<=3 sg=SGEAV*". Wspolne dla acs-masks-auto (auto.ts)
 * i stale-groups (stale.ts) - osobny modul, zeby stale.ts nie ciagnal calego auto.ts.
 */
const auto_read_1 = require("./auto-read");
const mask_1 = require("./mask");
/** Blad argumentu wywolania (komunikat bez stosu). */
class ArgError extends Error {
}
exports.ArgError = ArgError;
const isNum = (f) => auto_read_1.NUM.includes(f);
const isBool = (f) => auto_read_1.BOOL.includes(f);
/** "allocTrk=315 usedTrk<=3"; pole bez wartosci (brak daty) nie spelnia warunku. */
function parseConds(text, opt) {
    const list = text.trim().split(/\s+/).filter(Boolean).map((c) => {
        const m = /^([A-Za-z]+)(<=|>=|!=|=|<|>)(.+)$/.exec(c);
        if (!m)
            throw new ArgError(`--${opt}: niepoprawny warunek "${c}" (np. allocTrk=315, bez spacji w srodku)`);
        const [, name, op, value] = m;
        const field = [...auto_read_1.NUM, ...auto_read_1.STR, ...auto_read_1.BOOL].find(f => f.toLowerCase() === name.toLowerCase());
        if (!field)
            throw new ArgError(`--${opt}: nieznane pole "${name}"`);
        if (isNum(field)) {
            const want = Number(value.replace(',', '.'));
            if (!Number.isFinite(want))
                throw new ArgError(`--${opt}: "${c}" - wartosc nie jest liczba`);
            return { field, make: st => numTest(st.num(field), op, want) };
        }
        if (op !== '=' && op !== '!=')
            throw new ArgError(`--${opt}: "${c}" - dla pola ${field} tylko = albo !=`);
        const eq = op === '=';
        if (isBool(field)) {
            if (!/^(true|false)$/i.test(value))
                throw new ArgError(`--${opt}: "${c}" - wartosc true albo false`);
            const want = value.toLowerCase() === 'true';
            return {
                field,
                make: st => {
                    const get = st.bool(field);
                    return r => (get(r) === want) === eq;
                },
            };
        }
        const mask = /[*%]/.test(value) ? (0, mask_1.parseMask)(value) : null;
        const want = value.toUpperCase();
        const ok = (v) => (mask ? (0, mask_1.matches)(mask, v.toUpperCase()) : v.toUpperCase() === want) === eq;
        return { field, make: st => strTest(st, field, ok) };
    });
    return {
        fields: list.map(c => c.field),
        compile: st => {
            const tests = list.map(c => c.make(st));
            return r => {
                for (let i = 0; i < tests.length; i++)
                    if (!tests[i](r))
                        return false;
                return true;
            };
        },
    };
}
function numTest(get, op, want) {
    const cmp = {
        '=': v => v === want, '!=': v => v !== want, '<': v => v < want, '<=': v => v <= want,
        '>': v => v > want, '>=': v => v >= want,
    };
    const f = cmp[op];
    return r => {
        const v = get(r);
        return v !== null && f(v);
    };
}
function strTest(st, field, ok) {
    const get = st.str(field);
    const code = st.code(field);
    if (!code)
        return r => ok(get(r));
    // pole o powtarzajacych sie wartosciach: kazda wartosc porownywana raz
    const memo = [];
    return r => memo[code(r)] ??= ok(get(r));
}
};

// ==================== src/auto-tree.ts
MODULES["./auto-tree"] = function (exports, require, module) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MaskTree = void 0;
exports.within = within;
/** Dopasowanie nazw do wielu masek naraz (drzewo) i zawieranie masek (automaty); znaczenie masek jak w mask.ts. */
const auto_util_1 = require("./auto-util");
const DOT = 46;
const PCT = 37;
const STAR = 42;
/** krawedz '**' w drzewie masek (wzorce kwalifikatorow maja numery od 1) */
const ANY_QUALS = 0;
/** odwiedzone (wezel, kwalifikator nazwy): nazwa ma najwyzej 22 kwalifikatory */
const STRIDE = 24;
/** Lista masek jako drzewo kwalifikatorow; kwalifikatory z * i % - drzewo znakow. */
class MaskTree {
    /** (wezel znakow, bajt) -> wezel; na koncu wzorca jego numer */
    chars = new auto_util_1.PairMap();
    charLeaf = new auto_util_1.IntList();
    /** (wezel masek, wzorzec) -> wezel; na koncu maski ich numery */
    child = new auto_util_1.PairMap();
    ends = [[]];
    stamp;
    round = 0;
    pats = new auto_util_1.IntList();
    qs = new Int32Array(256);
    qe = new Int32Array(256);
    from = new Int32Array(256);
    to = new Int32Array(256);
    out = [];
    /** runda, w ktorej (wezel masek, pozycja) byl juz sprawdzony; bez tego kilka ** daje wykladniczo wiele drog */
    seen = new Int32Array(0);
    constructor(masks) {
        this.charLeaf.push(0);
        this.stamp = new Int32Array(masks.length);
        // runda 0 = nic nie odwiedzone
        const ids = new Map([['**', ANY_QUALS]]);
        masks.forEach((quals, m) => {
            let node = 0;
            quals.forEach((q, i) => {
                // ** po ** nic nie zmienia
                if (q === '**' && quals[i - 1] === '**')
                    return;
                let id = ids.get(q);
                if (id === undefined) {
                    ids.set(q, id = ids.size);
                    this.addPattern(q, id);
                }
                let x = this.child.get(node, id);
                if (x < 0) {
                    x = this.ends.length;
                    this.ends.push([]);
                    this.child.set(node, id, x);
                }
                node = x;
            });
            this.ends[node].push(m);
        });
    }
    addPattern(q, id) {
        let node = 0;
        for (let i = 0; i < q.length; i++) {
            let x = this.chars.get(node, q.charCodeAt(i));
            if (x < 0) {
                x = this.charLeaf.n;
                this.charLeaf.push(0);
                this.chars.set(node, q.charCodeAt(i), x);
            }
            node = x;
        }
        this.charLeaf.a[node] = id;
    }
    /** Wzorce pasujace do kwalifikatora buf[p..e). */
    patterns(buf, p, e, node) {
        const star = this.chars.get(node, STAR);
        if (star >= 0)
            for (let k = p; k <= e; k++)
                this.patterns(buf, k, e, star);
        if (p === e) {
            if (this.charLeaf.a[node])
                this.pats.push(this.charLeaf.a[node]);
            return;
        }
        const any = this.chars.get(node, PCT);
        if (any >= 0)
            this.patterns(buf, p + 1, e, any);
        const same = this.chars.get(node, buf[p]);
        if (same >= 0)
            this.patterns(buf, p + 1, e, same);
    }
    walk(buf, node, i, n) {
        if (n < STRIDE) {
            const at = node * STRIDE + i;
            if (this.seen[at] === this.round)
                return;
            this.seen[at] = this.round;
        }
        const more = this.child.get(node, ANY_QUALS);
        if (more >= 0)
            for (let k = i; k <= n; k++)
                this.walk(buf, more, k, n);
        if (i === n) {
            for (const m of this.ends[node]) {
                if (this.stamp[m] === this.round)
                    continue;
                this.stamp[m] = this.round;
                this.out.push(m);
            }
            return;
        }
        if (this.from[i] < 0) {
            this.from[i] = this.pats.n;
            if (this.qs[i] < this.qe[i])
                this.patterns(buf, this.qs[i], this.qe[i], 0);
            this.to[i] = this.pats.n;
        }
        for (let y = this.from[i]; y < this.to[i]; y++) {
            const x = this.child.get(node, this.pats.a[y]);
            if (x >= 0)
                this.walk(buf, x, i + 1, n);
        }
    }
    /** Numery masek pasujacych do nazwy buf[s..e), rosnaco; tablica wazna do nastepnego wywolania. */
    match(buf, s, e) {
        this.round++;
        if (this.seen.length < this.ends.length * STRIDE)
            this.seen = new Int32Array(this.ends.length * STRIDE);
        this.pats.n = 0;
        this.out = [];
        let n = 0;
        let b = s;
        for (let p = s; p <= e; p++) {
            if (p < e && buf[p] !== DOT)
                continue;
            this.qs[n] = b;
            this.qe[n] = p;
            this.from[n++] = -1;
            b = p + 1;
        }
        this.walk(buf, 0, 0, n);
        return this.out.length > 1 ? this.out.sort((x, y) => x - y) : this.out;
    }
}
exports.MaskTree = MaskTree;
/** Maska jako automat na nazwie z kropka po kazdym kwalifikatorze (A.B -> "A.B."). */
function nfa(quals) {
    const edges = [];
    const eps = [];
    const add = () => {
        edges.push([]);
        eps.push([]);
        return edges.length - 1;
    };
    let s = add();
    const next = (on) => {
        const t = add();
        edges[s].push({ on, to: t });
        s = t;
    };
    const loop = () => {
        const t = add();
        eps[s].push(t);
        s = t;
    };
    for (const q of quals) {
        if (q === '**') {
            loop();
            const u = add();
            edges[s].push({ on: null, to: u });
            edges[u].push({ on: null, to: u }, { on: '.', to: s });
            loop();
            continue;
        }
        if (q === '*')
            next(null);
        for (const c of q) {
            if (c === '*') {
                loop();
                edges[s].push({ on: null, to: s });
                loop();
            }
            else {
                next(c === '%' ? null : c);
            }
        }
        next('.');
    }
    return { edges, eps, end: s };
}
function closure(a, states) {
    const seen = new Set(states);
    for (const s of seen)
        for (const t of a.eps[s])
            seen.add(t);
    return [...seen].sort((x, y) => x - y);
}
/** Czy kazda nazwa pasujaca do maski a pasuje tez do b (bez danych: porownanie samych masek). */
function within(a, b) {
    const na = nfa(a);
    const nb = nfa(b);
    // znaki, ktore rozroznia b; '\0' = kazdy inny
    const letters = new Set(['\0']);
    for (const l of nb.edges)
        for (const x of l)
            if (x.on !== null && x.on !== '.')
                letters.add(x.on);
    const start = closure(nb, [0]);
    // stany poczatkowe poza seen: pusta nazwa (** bez kwalifikatorow) sie nie liczy
    const todo = closure(na, [0]).map(s => ({ s, set: start, empty: true }));
    const seen = new Set();
    while (todo.length) {
        const { s, set, empty } = todo.pop();
        if (!empty && s === na.end && !set.includes(nb.end))
            return false;
        for (const x of na.edges[s]) {
            for (const c of x.on === null ? letters : [x.on]) {
                const to = new Set();
                for (const t of set) {
                    for (const y of nb.edges[t])
                        if (y.on === c || (y.on === null && c !== '.'))
                            to.add(y.to);
                }
                const after = closure(nb, to);
                for (const t of closure(na, [x.to])) {
                    const key = `${t}|${after}`;
                    if (seen.has(key))
                        continue;
                    seen.add(key);
                    todo.push({ s: t, set: after, empty: false });
                }
            }
        }
    }
    return true;
}
};

// ==================== src/auto-check.ts
MODULES["./auto-check"] = function (exports, require, module) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MaskListError = void 0;
exports.parseMaskList = parseMaskList;
exports.checkMasks = checkMasks;
const auto_tree_1 = require("./auto-tree");
const auto_util_1 = require("./auto-util");
const mask_1 = require("./mask");
/** ile masek wymienia powod zbednosci */
const MAX_NOTE = 4;
class MaskListError extends Error {
}
exports.MaskListError = MaskListError;
/**
 * Lista masek z pliku: po jednej w linii albo po przecinku (wnetrze INCLUDE), FILTLIST z INCLUDE i EXCLUDE (plik
 * z --filtlist), w CSV pierwsza kolumna (plik z --out). Pelna nazwa moze byc w apostrofach; komentarze jak w ACS.
 * Powtorzone maski sa pomijane z ostrzezeniem.
 */
function parseMaskList(text, file) {
    const masks = [];
    const excludes = [];
    const warnings = [];
    // komentarz zamieniony na same konce linii, zeby zgadzaly sie numery wierszy
    const clean = text.replace(/^\ufeff/, '').replace(/\/\*[\s\S]*?\*\//g, c => c.replace(/[^\n]/g, ' '));
    const fail = (i, msg) => new MaskListError(`${file}, wiersz ${i + 1}: ${msg}`);
    const parse = (item, i) => {
        const quoted = /^'(.*)'$/.exec(item);
        if (quoted && /[*%]/.test(quoted[1]))
            throw fail(i, `${item} - w apostrofach to pelna nazwa; maske podaj bez apostrofow`);
        let mask;
        try {
            mask = (0, mask_1.parseMask)(quoted ? quoted[1] : item).text;
        }
        catch (e) {
            throw fail(i, e.message);
        }
        if (/^[0-9]/.test(mask))
            throw fail(i, `"${mask}" - nazwa zbioru nie zaczyna sie cyfra`);
        return mask;
    };
    const add = (into, mask, i) => {
        if (into.includes(mask))
            warnings.push(`${file}, wiersz ${i + 1}: maska ${mask} powtorzona`);
        else
            into.push(mask);
    };
    const lines = clean.split(/\r?\n/);
    if (/(^|\s)(INCLUDE|EXCLUDE)\s*\(/i.test(clean)) {
        parseFiltlists(lines, fail).forEach((list, k) => {
            list.include.forEach(x => add(masks, parse(x.item, x.line), x.line));
            // EXCLUDE dziala tylko w swojej liscie; wspolne dla calego pliku jest tylko takie samo w kazdej
            const own = [];
            list.exclude.forEach(x => add(own, parse(x.item, x.line), x.line));
            if (k === 0)
                excludes.push(...own);
            else if (own.length !== excludes.length || own.some(x => !excludes.includes(x)))
                throw fail(list.line, 'FILTLIST maja rozne EXCLUDE - sprawdz kazda osobno');
        });
    }
    else {
        let state = -1;
        lines.forEach((line, i) => {
            if (/^T;DSN;/i.test(line))
                throw fail(i, 'to CSV z DCOLLECT, a nie lista masek');
            if (!line.includes(';')) {
                line.split(/[\s,]+/).filter(Boolean).forEach(item => add(masks, parse(item, i), i));
                return;
            }
            const cols = line.split(';').map(x => x.trim());
            if (cols[0].toLowerCase() === 'maska')
                state = cols.indexOf('stan');
            else if (cols[0])
                add(state >= 0 && cols[state] === 'exclude' ? excludes : masks, parse(cols[0], i), i);
        });
    }
    if (masks.length === 0)
        throw new MaskListError(`${file}: brak masek`);
    return { masks, excludes, warnings };
}
/** FILTLIST nazwa INCLUDE(...) EXCLUDE(...), dowolnie wiele; bez innych instrukcji rutyny. */
function parseFiltlists(lines, fail) {
    const lists = [];
    let section = null;
    let expect = null;
    lines.forEach((text, line) => {
        // + i - na koncu linii: kontynuacja
        for (const tok of text.replace(/\s[+-]\s*$/, '').match(/[(),]|'[^']*'|[^\s(),]+/g) ?? []) {
            const word = tok.toUpperCase();
            if (expect === 'name') {
                expect = null;
            }
            else if (expect === '(') {
                if (tok !== '(')
                    throw fail(line, `oczekiwano "(", jest "${tok}"`);
                expect = null;
            }
            else if (section) {
                if (tok === ')')
                    section = null;
                else if (tok === '(')
                    throw fail(line, 'brak ")" przed "("');
                else if (tok !== ',')
                    section.push({ item: tok, line });
            }
            else if (word === 'FILTLIST') {
                lists.push({ line, include: [], exclude: [] });
                expect = 'name';
            }
            else if (word === 'INCLUDE' || word === 'EXCLUDE') {
                // sam INCLUDE(...) bez FILTLIST
                if (lists.length === 0)
                    lists.push({ line, include: [], exclude: [] });
                section = lists[lists.length - 1][word === 'INCLUDE' ? 'include' : 'exclude'];
                expect = '(';
            }
            else {
                throw fail(line, `"${tok}" - plik moze zawierac tylko FILTLIST`);
            }
        }
    });
    if (section)
        throw fail(lines.length - 1, 'brak ")"');
    return lists;
}
const purityOf = (small, large) => (small ? small / (small + large) : 0);
function sumUp(text, groups) {
    const r = { text, small: 0, large: 0, purity: 0, smallKb: 0, largeKb: 0 };
    for (const g of groups) {
        r.small += g.small;
        r.large += g.large;
        r.smallKb += g.smallKb;
        r.largeKb += g.largeKb;
    }
    r.purity = purityOf(r.small, r.large);
    return r;
}
function checkMasks(input, masks, excludes, tick) {
    const { names, allocKb, pos, neg } = input;
    const quals = masks.map(m => (0, mask_1.parseMask)(m).quals);
    const tree = new auto_tree_1.MaskTree(quals);
    const exTree = excludes.length ? new auto_tree_1.MaskTree(excludes.map(m => m.split('.'))) : null;
    const exRows = excludes.map((text) => ({ text, small: 0, large: 0, purity: 0, smallKb: 0, largeKb: 0 }));
    // ---- grupy zbiorow o tym samym zestawie masek
    const single = [];
    const multi = new Map();
    const empty = (ids) => ({ ids, small: 0, large: 0, smallKb: 0, largeKb: 0 });
    const groupOf = (row, isSmall) => {
        const s = names.start[row];
        const ids = tree.match(names.pool, s, s + names.len[row]);
        const out = exTree?.match(names.pool, s, s + names.len[row]) ?? [];
        if (out.length) {
            for (const x of ids.length ? out : []) {
                exRows[x][isSmall ? 'small' : 'large']++;
                exRows[x][isSmall ? 'smallKb' : 'largeKb'] += allocKb[row];
            }
            return 'excluded';
        }
        if (ids.length === 0)
            return null;
        if (ids.length === 1)
            return single[ids[0]] ??= empty(ids);
        const key = ids.join();
        let g = multi.get(key);
        if (!g)
            multi.set(key, g = empty(ids));
        return g;
    };
    const count = pos.length + neg.length;
    let smallKb = 0;
    const restPos = new auto_util_1.IntList();
    const restNeg = new auto_util_1.IntList();
    for (let x = 0; x < pos.length; x++) {
        if ((x & 0x3fff) === 0)
            tick(x / count);
        smallKb += allocKb[pos[x]];
        const g = groupOf(pos[x], true);
        if (g === 'excluded')
            continue;
        if (!g) {
            restPos.push(pos[x]);
            continue;
        }
        g.small++;
        g.smallKb += allocKb[pos[x]];
    }
    for (let x = 0; x < neg.length; x++) {
        if ((x & 0x3fff) === 0)
            tick((pos.length + x) / count);
        const g = groupOf(neg[x], false);
        if (g === 'excluded')
            continue;
        if (!g) {
            restNeg.push(neg[x]);
            continue;
        }
        g.large++;
        g.largeKb += allocKb[neg[x]];
    }
    const groups = [...single.filter(g => g !== undefined), ...multi.values()];
    const of = masks.map(() => []);
    for (const g of groups)
        for (const m of g.ids)
            of[m].push(g);
    const rows = masks.map((text, m) => ({ ...sumUp(text, of[m]), only: single[m]?.small ?? 0, note: '', state: '' }));
    // ---- zawieranie: w danych kazdy zbior maski m obejmuje tez b, a potem porownanie samych masek
    const inside = masks.map((_, m) => {
        const cand = of[m].length ? of[m].reduce((s, g) => s.filter(b => g.ids.includes(b)), of[m][0].ids) : masks.map((_x, b) => b);
        return cand.filter(b => b !== m && (0, auto_tree_1.within)(quals[m], quals[b]));
    });
    // ---- zbedne: od najnizszej czystosci, przy rownej najpierw zawarte w innej, potem mniej malych, potem dalsze na liscie
    const left = masks.map(() => true);
    const cover = new Map(groups.map(g => [g, g.ids.length]));
    const needed = (m) => of[m].some(g => g.small > 0 && cover.get(g) < 2);
    const spare = masks.map((_, m) => m).filter(m => !needed(m));
    spare.sort((a, b) => rows[a].purity - rows[b].purity || Number(inside[b].length > 0) - Number(inside[a].length > 0)
        || rows[a].small - rows[b].small || b - a);
    for (const m of spare) {
        if (needed(m)) {
            rows[m].state = 'zamiast';
            continue;
        }
        rows[m].state = 'usun';
        left[m] = false;
        for (const g of of[m])
            cover.set(g, cover.get(g) - 1);
    }
    for (const m of spare) {
        // powod usuniecia odwoluje sie do masek, ktore zostaja; "zamiast" - do wszystkich
        const refers = (b) => left[b] || left[m];
        const wider = inside[m].filter(refers).sort((a, b) => rows[b].small - rows[a].small || a - b);
        if (wider.length)
            rows[m].note = `zawiera sie w ${masks[wider[0]]}`;
        else if (of[m].length === 0)
            rows[m].note = 'nie pasuje do zadnego zbioru';
        else if (rows[m].small === 0)
            rows[m].note = `nie obejmuje malych zbiorow (duzych: ${rows[m].large})`;
        else {
            const by = coveredBy(m, of[m], refers).map(b => masks[b]);
            const more = by.length > MAX_NOTE ? ` i ${by.length - MAX_NOTE} innych` : '';
            rows[m].note = `w danych jej male zbiory obejmuja: ${by.slice(0, MAX_NOTE).join(', ')}${more}`;
        }
    }
    // ---- pary ze wspolnymi zbiorami
    const pairs = new Map();
    for (const g of groups) {
        for (let i = 0; i < g.ids.length; i++) {
            for (let j = i + 1; j < g.ids.length; j++) {
                const key = g.ids[i] * masks.length + g.ids[j];
                let o = pairs.get(key);
                if (!o)
                    pairs.set(key, o = { a: masks[g.ids[i]], b: masks[g.ids[j]], small: 0, large: 0, partA: 0, partB: 0 });
                o.small += g.small;
                o.large += g.large;
            }
        }
    }
    for (const [key, o] of pairs) {
        o.partA = o.small / Math.max(1, rows[Math.floor(key / masks.length)].small);
        o.partB = o.small / Math.max(1, rows[key % masks.length].small);
    }
    const overlaps = [...pairs].sort(([ka, a], [kb, b]) => b.small - a.small || b.large - a.large || ka - kb).map(([, o]) => o);
    return {
        small: pos.length,
        large: neg.length,
        smallKb,
        rows,
        total: sumUp('RAZEM', groups),
        after: sumUp('RAZEM PO USUNIECIU', groups.filter(g => g.ids.some(m => left[m]))),
        overlaps,
        rest: { pos: restPos.a.slice(0, restPos.n), neg: restNeg.a.slice(0, restNeg.n) },
        excludes: exRows,
    };
}
/** Maski (poza m), ktore razem obejmuja male zbiory maski m - zachlannie, od obejmujacej najwiecej. */
function coveredBy(m, groups, allowed) {
    let open = groups.filter(g => g.small > 0);
    const out = [];
    while (open.length) {
        const sum = new Map();
        for (const g of open)
            for (const b of g.ids)
                if (b !== m && allowed(b))
                    sum.set(b, (sum.get(b) ?? 0) + g.small);
        const best = [...sum].sort((x, y) => y[1] - x[1] || x[0] - y[0])[0][0];
        out.push(best);
        open = open.filter(g => !g.ids.includes(best));
    }
    return out;
}
};

// ==================== src/outdir.ts
MODULES["./outdir"] = function (exports, require, module) {
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_OUT = void 0;
exports.projectDir = projectDir;
exports.runStamp = runStamp;
exports.runDir = runDir;
exports.runInfo = runInfo;
/**
 * Katalogi wynikow. Domyslnie kazdy przebieg ma osobny podkatalog:
 *   <projekt>/out/<rodzaj>/<RRRR-MM-DD_GGMMSS>[-n]
 * rodzaj: maski (dobor masek), repr (reprezentanci i testy), sim (emulacja), stale (grupy nieuzywanych zbiorow).
 * Katalog bazowy zamiast <projekt>/out: zmienna srodowiska ACS_MASKS_OUT. Opcja --out wskazuje katalog wprost
 * (bez podkatalogu przebiegu).
 */
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
/** Katalog projektu: pierwszy w gore od pliku z package.json (src/, dist/src/ albo rozpakowany bundle). */
function projectDir(start = __dirname) {
    for (let d = start;; d = node_path_1.default.dirname(d)) {
        if (node_fs_1.default.existsSync(node_path_1.default.join(d, 'package.json')))
            return d;
        if (node_path_1.default.dirname(d) === d)
            return process.cwd();
    }
}
exports.DEFAULT_OUT = node_path_1.default.join(projectDir(), 'out');
const two = (n) => String(n).padStart(2, '0');
function runStamp(d = new Date()) {
    return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`;
}
/** Nowy (nieistniejacy) katalog przebiegu; nie jest jeszcze tworzony. */
function runDir(kind, base = process.env.ACS_MASKS_OUT || exports.DEFAULT_OUT, now = new Date()) {
    const stem = node_path_1.default.join(base, kind, runStamp(now));
    let dir = stem;
    for (let i = 2; node_fs_1.default.existsSync(dir); i++)
        dir = `${stem}-${i}`;
    return node_path_1.default.resolve(dir);
}
/** Plik wywolanie.txt w katalogu przebiegu: data, katalog biezacy, argumenty. */
function runInfo(cmd, argv, prog = 'acs-masks') {
    const q = (a) => (/^[A-Za-z0-9_./:=,@%+-]+$/.test(a) ? a : `'${a.replace(/'/g, `'\\''`)}'`);
    return [`data: ${new Date().toISOString()}`, `katalog: ${process.cwd()}`, `wywolanie: ${prog} ${[cmd, ...argv].filter(Boolean).map(q).join(' ')}`, ''].join('\n');
}
};

// ==================== src/auto-mine.ts
MODULES["./auto-mine"] = function (exports, require, module) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Search = exports.STAR = exports.starChars = exports.literalChars = exports.purityOf = exports.isDigit = exports.DATED = exports.MAX_LEN = void 0;
exports.prepare = prepare;
exports.maskOrder = maskOrder;
exports.specialise = specialise;
exports.mine = mine;
exports.buildPatterns = buildPatterns;
/**
 * Szukanie masek dla milionow zbiorow. Maska = ciag elementow, po jednym na kwalifikator:
 *   literal            ABC
 *   cyfry -> %         D%%%%%%   (wzorzec z kwalifikatora malego zbioru)
 *   poczatek*          LOG*      (wspolny poczatek co najmniej dwoch kwalifikatorow malych zbiorow)
 *   *                  dowolny jeden kwalifikator
 * przed literalem, wzorcem i poczatkiem* moze stac ** (dowolnie wiele kwalifikatorow), na koncu maski tez (.**).
 * maxWild ogranicza liczbe *, poczatek* i ** w jednej masce (koncowe ** sie nie liczy). Pomijane: maska bez zadnego
 * znaku stalego, dluzsza niz 44 znaki; literal z data, czasem, numerem JES (D241113, T010203, JOB12345) poza pierwszym kwalifikatorem.
 *
 * Im wiecej znakow wieloznacznych, tym latwiej o maske czysta przypadkiem, wiec z dwoma i wiecej (maxWild) wymagane jest
 * odpowiednio wiecej malych: minCount * 2, * 3...
 *
 * Przeszukanie jest pelne: maski sa rozwijane od lewej, razem z lista nazw, ktore do nich pasuja (male i duze), wiec
 * liczby sa dokladne. Galaz konczy sie, gdy maska z .** ma mniej niz minCount malych (dluzsza nie bedzie miec wiecej)
 * albo spelnia prog czystosci (dluzsza nie obejmie wiecej). Nazwy o tych samych elementach sa jedna pozycja z waga.
 *
 * Wybor zachlanny: maska o najwiekszej liczbie nowo objetych malych (>= minCount, czystosc >= minPurity). Potem
 * kazda wybrana maska jest uscislana: najbardziej szczegolowa z obejmujacych te same male zbiory (najmniej duzych,
 * potem najwiecej znakow stalych, najmniej *, najkrotsza).
 */
const auto_tree_1 = require("./auto-tree");
const auto_util_1 = require("./auto-util");
const DOT = 46;
const PCT = 37;
exports.MAX_LEN = 44;
/** pozycje w nazwie sa bitami liczby 32-bitowej (nazwa z/OS ma najwyzej 22 kwalifikatory) */
const MAX_QUALS = 30;
exports.DATED = /^[A-Z#@$]{1,3}[0-9]{5,7}$/;
const isDigit = (b) => b >= 48 && b <= 57;
exports.isDigit = isDigit;
const bitPos = (m) => 31 - Math.clz32(m & -m);
const purityOf = (small, large) => (small ? small / (small + large) : 0);
exports.purityOf = purityOf;
const literalChars = (t) => t.replace(/[*%.]/g, '').length;
exports.literalChars = literalChars;
const starChars = (t) => t.replace(/[^*]/g, '').length;
exports.starChars = starChars;
exports.STAR = -1;
function prepare(input, opt, tick) {
    const { names, pos, neg } = input;
    const { pool } = names;
    const min = opt.minCount;
    const np = pos.length;
    const skip = opt.head?.length ?? 0;
    /** poczatek kwalifikatorow za head; nazwa bez dalszych kwalifikatorow: koniec nazwy + 1 */
    const rest = (row) => {
        let p = names.start[row];
        const e = p + names.len[row];
        for (let k = 0; k < skip; k++) {
            while (p < e && pool[p] !== DOT)
                p++;
            p++;
        }
        return p;
    };
    // ---- kwalifikatory malych zbiorow
    const quals = new auto_util_1.Interner();
    let occ = new Int32Array(1 << 10);
    for (let i = 0; i < np; i++) {
        if ((i & 0xffff) === 0)
            tick(0.15 * (i / np));
        const e = names.start[pos[i]] + names.len[pos[i]];
        let b = rest(pos[i]);
        for (let p = b; p <= e; p++) {
            if (p < e && pool[p] !== DOT)
                continue;
            const id = quals.add(pool, b, p);
            if (id >= occ.length)
                occ = (0, auto_util_1.grow)(occ, id + 1);
            occ[id]++;
            b = p + 1;
        }
    }
    occ = occ.slice(0, quals.size);
    // ---- elementy: czeste literaly, wzorce z %, poczatek*
    const pat = buildPatterns(quals, occ, min, part => tick(0.15 + 0.15 * part));
    const heads = buildHeads(quals, occ, min);
    const litTok = new Int32Array(quals.size).fill(-1);
    const text = [];
    for (let id = 0; id < quals.size; id++) {
        if (occ[id] < min)
            continue;
        litTok[id] = text.length;
        text.push(quals.text(id));
    }
    const patBase = text.length;
    text.push(...pat.texts);
    const headBase = text.length;
    text.push(...heads.texts.map(t => `${t}*`));
    const tokens = {
        text,
        lit: Int32Array.from(text, exports.literalChars),
        stars: Int32Array.from(text, exports.starChars),
        len: Int32Array.from(text, t => t.length),
        cost: Uint8Array.from(text, (_, t) => Number(t >= headBase)),
        isLiteral: Uint8Array.from(text, (_, t) => Number(t < patBase)),
        dated: Uint8Array.from(text, (t, i) => Number(i < patBase && exports.DATED.test(t))),
    };
    // ---- klasy kwalifikatorow: drzewo list elementow
    const tree = new auto_util_1.PairMap();
    const clsParent = new auto_util_1.IntList();
    const clsLast = new auto_util_1.IntList();
    clsParent.push(-1);
    clsLast.push(-1);
    const list = new auto_util_1.IntList();
    const classOf = (literal, b, e, buf) => {
        list.n = 0;
        if (literal >= 0)
            list.push(literal);
        const from = list.n;
        pat.match(buf, b, e, list);
        for (let x = from; x < list.n; x++)
            list.a[x] += patBase;
        const from2 = list.n;
        heads.match(buf, b, e, list);
        for (let x = from2; x < list.n; x++)
            list.a[x] += headBase;
        const l = list.a.subarray(0, list.n);
        l.sort();
        let c = 0;
        for (let x = 0; x < l.length; x++) {
            let t = tree.get(c, l[x]);
            if (t < 0) {
                t = clsParent.n;
                tree.set(c, l[x], t);
                clsParent.push(c);
                clsLast.push(l[x]);
            }
            c = t;
        }
        return c;
    };
    const qualClass = new Int32Array(quals.size);
    for (let id = 0; id < quals.size; id++)
        qualClass[id] = classOf(litTok[id], quals.start[id], quals.start[id] + quals.len[id], quals.pool);
    // ---- ciagi klas: nazwy o tym samym ciagu to jedna pozycja
    const seqs = new auto_util_1.Interner();
    let wp = new Int32Array(1 << 10);
    let wn = new Int32Array(1 << 10);
    const buf = new Uint8Array(3 * 256);
    const sequence = (row) => {
        const e = names.start[row] + names.len[row];
        let b = rest(row);
        let n = 0;
        for (let p = b; p <= e; p++) {
            if (p < e && pool[p] !== DOT)
                continue;
            const id = quals.find(pool, b, p);
            const c = id >= 0 ? qualClass[id] : classOf(-1, b, p, pool);
            buf[3 * n] = c >>> 16;
            buf[3 * n + 1] = c >>> 8;
            buf[3 * n + 2] = c;
            n++;
            b = p + 1;
        }
        if (n > MAX_QUALS)
            return -1;
        const s = seqs.add(buf, 0, 3 * n);
        if (s >= wp.length) {
            wp = (0, auto_util_1.grow)(wp, s + 1);
            wn = (0, auto_util_1.grow)(wn, s + 1);
        }
        return s;
    };
    const posSeq = new Int32Array(np);
    for (let i = 0; i < np; i++) {
        if ((i & 0x3fff) === 0)
            tick(0.3 + 0.3 * (i / np));
        const s = sequence(pos[i]);
        posSeq[i] = s;
        if (s >= 0)
            wp[s]++;
    }
    const negSeq = new Int32Array(neg.length);
    for (let i = 0; i < neg.length; i++) {
        if ((i & 0x3fff) === 0)
            tick(0.6 + 0.4 * (i / neg.length));
        const s = sequence(neg[i]);
        negSeq[i] = s;
        if (s >= 0)
            wn[s]++;
    }
    const count = seqs.size;
    const off = new Int32Array(count + 1);
    for (let s = 0; s < count; s++)
        off[s + 1] = off[s] + seqs.len[s] / 3;
    const cls = new Int32Array(off[count]);
    for (let s = 0; s < count; s++) {
        for (let k = off[s], p = seqs.start[s]; k < off[s + 1]; k++, p += 3) {
            cls[k] = (seqs.pool[p] << 16) | (seqs.pool[p + 1] << 8) | seqs.pool[p + 2];
        }
    }
    const nc = clsParent.n;
    const clsOff = new Int32Array(nc + 1);
    for (let c = 0; c < nc; c++) {
        let n = 0;
        for (let x = c; x > 0; x = clsParent.a[x])
            n++;
        clsOff[c + 1] = clsOff[c] + n;
    }
    const clsTok = new Int32Array(clsOff[nc]);
    for (let c = 0; c < nc; c++) {
        let k = clsOff[c + 1];
        for (let x = c; x > 0; x = clsParent.a[x])
            clsTok[--k] = clsLast.a[x];
    }
    return { count, off, cls, clsOff, clsTok, wp, wn, posSeq, negSeq, tokens };
}
/** Przeszukanie masek od lewej; wpis = ciag i pozycje (bity), na ktorych moze sie skonczyc poczatek maski. */
class Search {
    q;
    headText;
    maxWild;
    anchored;
    nodes = 0;
    eSeq = new Int32Array(1 << 12);
    eMask = new Int32Array(1 << 12);
    top = 0;
    stamp;
    nEnt;
    wPos;
    wNeg;
    sig;
    slot;
    last;
    round = 0;
    path = [];
    rnd1;
    rnd2;
    odd;
    constructor(q, headText, maxWild, anchored = false) {
        this.q = q;
        this.headText = headText;
        this.maxWild = maxWild;
        this.anchored = anchored;
        const t = 2 * q.tokens.text.length;
        this.stamp = new Int32Array(t);
        this.nEnt = new Int32Array(t);
        this.wPos = new Int32Array(t);
        this.wNeg = new Int32Array(t);
        this.sig = new Int32Array(t);
        this.slot = new Int32Array(t).fill(-1);
        this.last = new Int32Array(t);
        let x = 0x9e3779b9;
        const next = () => {
            x = (x + 0x6d2b79f5) | 0;
            let h = Math.imul(x ^ (x >>> 15), 1 | x);
            h = (h + Math.imul(h ^ (h >>> 7), 61 | h)) ^ h;
            return h ^ (h >>> 14);
        };
        this.rnd1 = Int32Array.from({ length: q.count }, next);
        this.rnd2 = Int32Array.from({ length: q.count }, next);
        this.odd = Int32Array.from({ length: 32 }, () => next() | 1);
    }
    /**
     * @param min najmniej malych zbiorow; maska z w znakami wieloznacznymi: min * max(1, w)
     * @param weigh czy podnosic min
     * @param stop czy dobra maska (wynik emit) konczy galaz
     * @param emit maska (open: z koncowym .**) i wpisy, ktore obejmuje: [lo, hi); true = dobra
     *   cover(f, true): takze ciagi bez malych
     */
    run(ids, min, weigh, stop, emit, tick) {
        const { q } = this;
        this.top = 0;
        this.reserve(ids.length);
        let sp = 0;
        let sn = 0;
        for (let i = 0; i < ids.length; i++) {
            this.eSeq[i] = ids[i];
            this.eMask[i] = 1;
            sp += q.wp[ids[i]];
            sn += q.wn[ids[i]];
        }
        this.top = ids.length;
        const { tokens, off, cls, clsOff, clsTok, wp, wn } = q;
        const { stamp, nEnt, wPos, wNeg, sig, slot, last, path, rnd1, rnd2, odd, maxWild } = this;
        const isHead = this.headText !== '';
        const needOf = (wild) => (weigh ? min * Math.max(1, wild) : min);
        const headLit = (0, exports.literalChars)(this.headText);
        const headStars = (0, exports.starChars)(this.headText);
        const node = (lo, hi, wild, lit, stars, len, small, large, from, to) => {
            if ((this.nodes++ & 0xff) === 0)
                tick(from);
            const depth = path.length;
            const named = depth > 0 || isHead;
            const allowed = named && (lit > 0 || isHead);
            const need = needOf(wild);
            if (allowed) {
                let h1 = 0;
                let h2 = 0;
                let x1 = 0;
                let x2 = 0;
                let xs = 0;
                let xl = 0;
                for (let i = lo; i < hi; i++) {
                    const s = this.eSeq[i];
                    const exact = (this.eMask[i] >>> (off[s + 1] - off[s])) & 1;
                    if (exact) {
                        xs += wp[s];
                        xl += wn[s];
                    }
                    if (wp[s] === 0)
                        continue;
                    h1 = (h1 + rnd1[s]) | 0;
                    h2 = (h2 + rnd2[s]) | 0;
                    if (exact) {
                        x1 = (x1 + rnd1[s]) | 0;
                        x2 = (x2 + rnd2[s]) | 0;
                    }
                }
                const make = (open) => () => ({
                    path: Int32Array.from(path), open, small: open ? small : xs, large: open ? large : xl, lit,
                    stars: stars + (open ? 2 : 0), len: len + (open ? 3 : 0),
                });
                if (xs >= need && len <= exports.MAX_LEN) {
                    emit(make(false), xs, xl, x1, x2, (f, every) => {
                        for (let i = lo; i < hi; i++) {
                            const s = this.eSeq[i];
                            if ((every || wp[s]) && (this.eMask[i] >>> (off[s + 1] - off[s])) & 1)
                                f(s);
                        }
                    });
                }
                if (len + 3 <= exports.MAX_LEN) {
                    const good = emit(make(true), small, large, h1, h2, (f, every) => {
                        for (let i = lo; i < hi; i++)
                            if (every || wp[this.eSeq[i]])
                                f(this.eSeq[i]);
                    });
                    if (good && stop)
                        return;
                }
            }
            // ---- zliczenie rozwiniec: x = element * 2 + (1: przed nim **)
            // anchored: maska nie zaczyna sie od ** ani *
            const first = this.anchored && !named;
            const canGap = wild < maxWild && !first;
            const touched = [];
            let starEnt = 0;
            let starPos = 0;
            let starNeg = 0;
            let starSig = 0;
            for (let i = lo; i < hi; i++) {
                const s = this.eSeq[i];
                const n = off[s + 1] - off[s];
                const m = this.eMask[i] & ((1 << n) - 1);
                if (m === 0)
                    continue;
                const base = off[s];
                const p0 = bitPos(m);
                const round = ++this.round;
                const r = wp[s] ? rnd1[s] : 0;
                starEnt++;
                starPos += wp[s];
                starNeg += wn[s];
                for (let p = p0; p < n; p++) {
                    const adj = (m >>> p) & 1;
                    const h = Math.imul(r, odd[p]);
                    if (adj)
                        starSig = (starSig + h) | 0;
                    else if (!canGap)
                        continue;
                    for (let y = clsOff[cls[base + p]]; y < clsOff[cls[base + p] + 1]; y++) {
                        const t = clsTok[y];
                        if (wild + tokens.cost[t] > maxWild || (tokens.dated[t] && (p > 0 || isHead)))
                            continue;
                        for (let gap = adj ? 0 : 1; gap <= 1; gap++) {
                            if (gap && (!canGap || wild + 1 + tokens.cost[t] > maxWild))
                                break;
                            const x = 2 * t + gap;
                            if (nEnt[x] === 0)
                                touched.push(x);
                            if (stamp[x] !== round) {
                                stamp[x] = round;
                                nEnt[x]++;
                                wPos[x] += wp[s];
                                wNeg[x] += wn[s];
                            }
                            sig[x] = (sig[x] + h) | 0;
                        }
                    }
                }
            }
            // ---- zostaja czeste; ogolniejsze obejmujace te same male na tych samych pozycjach co szczegolowsze - nie
            const key = (sg, w) => (sg >>> 0) * 2097152 + (w & 2097151);
            const literals = [new Set(), new Set()];
            const adjacent = new Set();
            for (const x of touched) {
                if (wPos[x] < need)
                    continue;
                const k = key(sig[x], wPos[x]);
                if (tokens.isLiteral[x >> 1])
                    literals[x & 1].add(k);
                if (!(x & 1))
                    adjacent.add(k);
            }
            const keep = [];
            const start = this.top;
            for (const x of touched) {
                if (wPos[x] < needOf(wild + (x & 1) + tokens.cost[x >> 1]))
                    continue;
                const k = key(sig[x], wPos[x]);
                if (!tokens.isLiteral[x >> 1] && literals[x & 1].has(k))
                    continue;
                if (x & 1 && nEnt[x - 1] > 0 && wPos[x - 1] === wPos[x] && sig[x - 1] === sig[x])
                    continue;
                slot[x] = this.top;
                keep.push({ x, n: nEnt[x], small: wPos[x], large: wNeg[x], off: this.top });
                this.top += nEnt[x];
            }
            const star = wild < maxWild && !first && starPos >= needOf(wild + 1) && !adjacent.has(key(starSig, starPos));
            if (star) {
                keep.push({ x: exports.STAR, n: starEnt, small: starPos, large: starNeg, off: this.top });
                this.top += starEnt;
            }
            for (const x of touched)
                nEnt[x] = wPos[x] = wNeg[x] = sig[x] = 0;
            if (keep.length === 0)
                return;
            this.reserve(this.top);
            // ---- listy rozwiniec
            const { eSeq, eMask } = this;
            let starAt = star ? keep[keep.length - 1].off : 0;
            for (let i = lo; i < hi; i++) {
                const s = eSeq[i];
                const n = off[s + 1] - off[s];
                const m = eMask[i] & ((1 << n) - 1);
                if (m === 0)
                    continue;
                const base = off[s];
                const round = ++this.round;
                if (star) {
                    eSeq[starAt] = s;
                    eMask[starAt++] = m << 1;
                }
                for (let p = bitPos(m); p < n; p++) {
                    const adj = (m >>> p) & 1;
                    if (!adj && !canGap)
                        continue;
                    for (let y = clsOff[cls[base + p]]; y < clsOff[cls[base + p] + 1]; y++) {
                        const t = clsTok[y];
                        if (tokens.dated[t] && (p > 0 || isHead))
                            continue;
                        for (let x = 2 * t + (adj ? 0 : 1); x <= 2 * t + 1; x++) {
                            if (slot[x] < 0)
                                continue;
                            if (stamp[x] !== round) {
                                stamp[x] = round;
                                last[x] = slot[x]++;
                                eSeq[last[x]] = s;
                                eMask[last[x]] = 0;
                            }
                            eMask[last[x]] |= 1 << (p + 1);
                        }
                    }
                }
            }
            let all = 0;
            for (const c of keep) {
                if (c.x !== exports.STAR)
                    slot[c.x] = -1;
                all += c.n;
            }
            let at = from;
            for (const c of keep) {
                const till = at + (to - from) * (c.n / all);
                const dot = named ? 1 : 0;
                path.push(c.x);
                if (c.x === exports.STAR) {
                    node(c.off, c.off + c.n, wild + 1, lit, stars + 1, len + dot + 1, c.small, c.large, at, till);
                }
                else {
                    const t = c.x >> 1;
                    const gap = c.x & 1;
                    node(c.off, c.off + c.n, wild + gap + tokens.cost[t], lit + tokens.lit[t], stars + 2 * gap + tokens.stars[t], len + dot + 3 * gap + tokens.len[t], c.small, c.large, at, till);
                }
                path.pop();
                at = till;
            }
            this.top = start;
        };
        node(0, ids.length, 0, headLit, headStars, this.headText.length, sp, sn, 0, 1);
    }
    reserve(n) {
        if (n <= this.eSeq.length)
            return;
        this.eSeq = (0, auto_util_1.grow)(this.eSeq, n);
        this.eMask = (0, auto_util_1.grow)(this.eMask, n);
    }
}
exports.Search = Search;
/** Tekst maski i kolejnosc masek o tym samym zysku: czystosc, mniej duzych, wiecej znakow stalych, mniej *, krotsza. */
function maskOrder(tokens, head) {
    const textOf = (f) => {
        const parts = head.slice();
        for (const x of f.path) {
            if (x !== exports.STAR && x & 1)
                parts.push('**');
            parts.push(x === exports.STAR ? '*' : tokens[x >> 1]);
        }
        if (f.open)
            parts.push('**');
        return parts.join('.');
    };
    const rank = (a, b) => (0, exports.purityOf)(b.small, b.large) - (0, exports.purityOf)(a.small, a.large) || a.large - b.large
        || b.lit - a.lit || a.stars - b.stars || a.len - b.len || (textOf(a) < textOf(b) ? -1 : 1);
    return { textOf, rank };
}
/** Najbardziej szczegolowa maska zawarta w own i obejmujaca te same male; ids = ciagi, ktore own obejmuje. */
function specialise(search, ids, small, own, order) {
    const all = [];
    search.run(ids, small, false, false, make => {
        all.push(make());
        return false;
    }, () => { });
    all.sort(order.rank);
    const quals = own.split('.');
    const best = all.find(f => {
        const t = order.textOf(f);
        return t === own || (0, auto_tree_1.within)(t.split('.'), quals);
    });
    return best ? order.textOf(best) : own;
}
function mine(input, opt, stages) {
    const { names, allocKb, pos, neg } = input;
    const min = opt.minCount;
    const headText = (opt.head ?? []).join('.');
    const q = prepare(input, opt, stages.prepare);
    const { wp, wn, tokens } = q;
    // ---- przeszukanie: dobre maski, z masek o tych samych malych zbiorach jedna
    const tickSearch = stages.search(q.count);
    const search = new Search(q, headText, opt.maxWild);
    const { textOf, rank } = maskOrder(tokens.text, opt.head ?? []);
    const good = [];
    const byCover = new auto_util_1.PairMap();
    const list = new auto_util_1.IntList();
    const lo = new auto_util_1.IntList();
    lo.push(0);
    if (pos.length >= min && q.count > 0) {
        const ids = new Int32Array(q.count);
        for (let s = 0; s < q.count; s++)
            ids[s] = s;
        search.run(ids, min, true, true, (make, small, large, h1, h2, cover) => {
            if ((0, exports.purityOf)(small, large) < opt.minPurity)
                return false;
            const k = byCover.get(h1 >>> 1, h2 >>> 1);
            if (k >= 0) {
                const f = make();
                if (rank(f, good[k]) < 0)
                    good[k] = f;
                return true;
            }
            byCover.set(h1 >>> 1, h2 >>> 1, good.length);
            good.push(make());
            cover(s => list.push(s));
            lo.push(list.n);
            return true;
        }, p => tickSearch(p, `sprawdzonych: ${search.nodes}`));
    }
    const candidates = search.nodes;
    // ---- wybor zachlanny, leniwie: zysk na kopcu jest gornym ograniczeniem
    const tickSel = stages.select(candidates);
    const gain = new Int32Array(good.length);
    const better = (x, y) => (gain[x] !== gain[y] ? gain[x] > gain[y] : rank(good[x], good[y]) < 0);
    const heap = new Int32Array(good.length);
    let hn = 0;
    const up = (i) => {
        const v = heap[i];
        while (i > 0) {
            const p = (i - 1) >> 1;
            if (!better(v, heap[p]))
                break;
            heap[i] = heap[p];
            i = p;
        }
        heap[i] = v;
    };
    const down = (i) => {
        const v = heap[i];
        for (;;) {
            let m = 2 * i + 1;
            if (m >= hn)
                break;
            if (m + 1 < hn && better(heap[m + 1], heap[m]))
                m++;
            if (!better(heap[m], v))
                break;
            heap[i] = heap[m];
            i = m;
        }
        heap[i] = v;
    };
    for (let g = 0; g < good.length; g++) {
        gain[g] = good[g].small;
        heap[hn] = g;
        up(hn++);
    }
    const coveredSeq = new Uint8Array(q.count);
    const chosen = [];
    const steps = [];
    let pops = 0;
    while (hn > 0 && chosen.length < opt.maxMasks) {
        if ((pops++ & 0xff) === 0) {
            tickSel(0.6 * Math.max(chosen.length / opt.maxMasks, 1 - hn / good.length), `masek: ${chosen.length}`);
        }
        const g = heap[0];
        let now = 0;
        for (let x = lo.a[g]; x < lo.a[g + 1]; x++)
            if (!coveredSeq[list.a[x]])
                now += wp[list.a[x]];
        if (now === gain[g] && now >= min) {
            for (let x = lo.a[g]; x < lo.a[g + 1]; x++)
                coveredSeq[list.a[x]] = 1;
            chosen.push(g);
            steps.push({ text: textOf(good[g]), gain: gain[g] });
            now = 0;
        }
        if (now < min)
            heap[0] = heap[--hn];
        else
            gain[g] = now;
        if (hn > 0)
            down(0);
    }
    // maski zbedne: wszystkie ich zbiory obejmuja inne wybrane (od ostatnio wybranych)
    const cover = new Int32Array(q.count);
    for (const g of chosen)
        for (let x = lo.a[g]; x < lo.a[g + 1]; x++)
            cover[list.a[x]]++;
    const keep = chosen.map(() => true);
    for (let j = chosen.length - 1; j >= 0; j--) {
        const g = chosen[j];
        let redundant = true;
        for (let x = lo.a[g]; x < lo.a[g + 1] && redundant; x++)
            if (cover[list.a[x]] < 2)
                redundant = false;
        if (!redundant)
            continue;
        keep[j] = false;
        for (let x = lo.a[g]; x < lo.a[g + 1]; x++)
            cover[list.a[x]]--;
    }
    const final = chosen.filter((_, j) => keep[j]);
    // ---- uscislenie: duze zbiory kazdej maski, potem szukanie wsrod masek obejmujacych wszystkie jej male
    const texts = final.map(g => textOf(good[g]));
    const negOf = final.map(() => new Set());
    if (final.length) {
        const tree = new auto_tree_1.MaskTree(texts.map(t => t.split('.')));
        for (let i = 0; i < neg.length; i++) {
            if ((i & 0x3fff) === 0)
                tickSel(0.6 + 0.1 * (i / neg.length));
            if (q.negSeq[i] < 0)
                continue;
            const s = names.start[neg[i]];
            for (const m of tree.match(names.pool, s, s + names.len[neg[i]]))
                negOf[m].add(q.negSeq[i]);
        }
    }
    final.forEach((g, j) => {
        tickSel(0.7 + 0.2 * (j / final.length), 'uscislanie masek');
        const ids = new Set(negOf[j]);
        for (let x = lo.a[g]; x < lo.a[g + 1]; x++)
            ids.add(list.a[x]);
        // male zbiory spoza maski nie moga tu trafic: ciag z duzych ma wage malych tylko, gdy pasuje do maski
        texts[j] = specialise(search, [...ids], good[g].small, texts[j], { textOf, rank });
    });
    // ---- liczby wprost z porownania wynikowych masek z nazwami
    const masks = texts.map((text) => ({ text, small: 0, large: 0, purity: 0, smallKb: 0, largeKb: 0 }));
    const total = { text: 'RAZEM', small: 0, large: 0, purity: 0, smallKb: 0, largeKb: 0 };
    if (masks.length) {
        const tree = new auto_tree_1.MaskTree(texts.map(t => t.split('.')));
        const add = (rows, n, kb) => {
            for (let i = 0; i < rows.length; i++) {
                if ((i & 0x3fff) === 0)
                    tickSel(0.9 + 0.1 * (i / rows.length), `masek: ${masks.length}`);
                const s = names.start[rows[i]];
                const ids = tree.match(names.pool, s, s + names.len[rows[i]]);
                if (ids.length === 0)
                    continue;
                total[n]++;
                total[kb] += allocKb[rows[i]];
                for (const m of ids) {
                    masks[m][n]++;
                    masks[m][kb] += allocKb[rows[i]];
                }
            }
        };
        add(pos, 'small', 'smallKb');
        add(neg, 'large', 'largeKb');
        for (const m of [...masks, total])
            m.purity = (0, exports.purityOf)(m.small, m.large);
    }
    return { masks, total, candidates, steps };
}
/**
 * poczatek*: wspolne poczatki (najdluzsze) par kwalifikatorow malych zbiorow, bez cyfr na koncu; co najmniej 3 znaki
 * albo 2, gdy dalej wspolne sa jeszcze cyfry; tylko pasujace do co najmniej min wystapien.
 */
function buildHeads(quals, occ, min) {
    const { pool, start, len } = quals;
    const order = Int32Array.from({ length: quals.size }, (_, i) => i).sort((a, b) => {
        const n = Math.min(len[a], len[b]);
        for (let i = 0; i < n; i++) {
            const d = pool[start[a] + i] - pool[start[b] + i];
            if (d)
                return d;
        }
        return len[a] - len[b];
    });
    const set = new Set();
    // wspolny poczatek dowolnej pary = wspolny poczatek pewnej pary sasiadow w porzadku alfabetycznym
    for (let i = 1; i < order.length; i++) {
        const a = order[i - 1];
        const b = order[i];
        let n = 0;
        while (n < len[a] && n < len[b] && pool[start[a] + n] === pool[start[b] + n])
            n++;
        const common = n;
        while (n > 0 && (0, exports.isDigit)(pool[start[a] + n - 1]))
            n--;
        if (n >= 8 || n < (common > n ? 2 : 3))
            continue;
        set.add(quals.text(a).slice(0, n));
    }
    const next = new auto_util_1.PairMap();
    const leaf = new auto_util_1.IntList();
    const build = (texts) => {
        leaf.n = 0;
        leaf.push(-1);
        texts.forEach((t, id) => {
            let node = 0;
            for (let i = 0; i < t.length; i++) {
                let x = next.get(node, t.charCodeAt(i));
                if (x < 0) {
                    x = leaf.n;
                    leaf.push(-1);
                    next.set(node, t.charCodeAt(i), x);
                }
                node = x;
            }
            leaf.a[node] = id;
        });
    };
    const texts = [...set];
    build(texts);
    const sum = new Int32Array(texts.length);
    const walk = (buf, s, e, f) => {
        let node = 0;
        for (let p = s; p < e; p++) {
            node = next.get(node, buf[p]);
            if (node < 0)
                return;
            if (leaf.a[node] >= 0)
                f(leaf.a[node]);
        }
    };
    for (let id = 0; id < quals.size; id++)
        walk(pool, start[id], start[id] + len[id], t => { sum[t] += occ[id]; });
    // rzadkie odpadaja; numery po kolei
    const renum = new Int32Array(texts.length).fill(-1);
    const kept = [];
    texts.forEach((t, id) => {
        if (sum[id] < min)
            return;
        renum[id] = kept.length;
        kept.push(t);
    });
    for (let x = 0; x < leaf.n; x++)
        if (leaf.a[x] >= 0)
            leaf.a[x] = renum[leaf.a[x]];
    return { texts: kept, match: (buf, s, e, into) => walk(buf, s, e, t => into.push(t)) };
}
/**
 * Wzorce (cyfry -> %) kwalifikatorow, do ktorych pasuje co najmniej min wystapien kwalifikatorow o tej dlugosci.
 * Rozwijane znak po znaku: set = kwalifikatory pasujace do poczatku wzorca, own = te, ktorych wlasny wzorzec
 * tak sie zaczyna; galaz konczy sie, gdy own jest puste albo set ma mniej niz min wystapien.
 */
function buildPatterns(quals, occ, min, tick) {
    const { pool, start, len } = quals;
    const texts = [];
    const gen = new Int32Array(quals.size).fill(-1);
    const pq = new auto_util_1.IntList();
    const pp = new auto_util_1.IntList();
    const byLen = [];
    for (let id = 0; id < quals.size; id++)
        (byLen[len[id]] ??= new auto_util_1.IntList()).push(id);
    const split = (set, d) => {
        const cnt = new Int32Array(256);
        for (let x = 0; x < set.length; x++)
            cnt[pool[start[set[x]] + d]]++;
        const out = new Map();
        for (let b = 0; b < 256; b++) {
            if (cnt[b])
                out.set(b, new Int32Array(cnt[b]));
            cnt[b] = 0;
        }
        for (let x = 0; x < set.length; x++) {
            const b = pool[start[set[x]] + d];
            out.get(b)[cnt[b]++] = set[x];
        }
        return out;
    };
    const sum = (set) => {
        let s = 0;
        for (let x = 0; x < set.length; x++)
            s += occ[set[x]];
        return s;
    };
    const grownBy = (set, d, n, own, text, part) => {
        if (d === n) {
            const id = texts.length;
            texts.push(text);
            for (let x = 0; x < set.length; x++) {
                pq.push(set[x]);
                pp.push(id);
            }
            for (let x = 0; x < own.length; x++)
                gen[own[x]] = id;
            return;
        }
        const ownBy = split(own, d);
        const digits = [];
        let nd = 0;
        for (const [b, o] of ownBy) {
            if (!(0, exports.isDigit)(b))
                continue;
            digits.push(o);
            nd += o.length;
        }
        if (nd) {
            const o = new Int32Array(nd);
            let w = 0;
            for (const x of digits) {
                o.set(x, w);
                w += x.length;
            }
            // occ(set) sie nie zmienia - set bez kopiowania
            grownBy(set, d + 1, n, o, `${text}%`, () => { });
        }
        if (nd < own.length) {
            const setBy = split(set, d);
            let no = 0;
            for (const [b, o] of ownBy) {
                part(++no / ownBy.size);
                if ((0, exports.isDigit)(b))
                    continue;
                const s = setBy.get(b);
                if (sum(s) >= min)
                    grownBy(s, d + 1, n, o, text + String.fromCharCode(b), () => { });
            }
        }
    };
    const total = byLen.length;
    byLen.forEach((l, n) => {
        const set = l.a.slice(0, l.n);
        const own = set.filter(id => {
            for (let p = start[id]; p < start[id] + n; p++)
                if ((0, exports.isDigit)(pool[p]))
                    return true;
            return false;
        });
        if (own.length && sum(set) >= min)
            grownBy(set, 0, n, own, '', x => tick((n - 1 + x) / total));
    });
    const patOff = new Int32Array(quals.size + 1);
    for (let x = 0; x < pq.n; x++)
        patOff[pq.a[x] + 1]++;
    for (let i = 0; i < quals.size; i++)
        patOff[i + 1] += patOff[i];
    const patList = new Int32Array(pq.n);
    const fill = patOff.slice();
    for (let x = 0; x < pq.n; x++)
        patList[fill[pq.a[x]]++] = pp.a[x];
    // drzewo wzorcow: wezel * 256 + bajt -> wezel; koniec wzorca -> numer
    const next = new auto_util_1.PairMap();
    const leaf = new auto_util_1.IntList();
    leaf.push(-1);
    texts.forEach((t, id) => {
        let node = 0;
        for (let i = 0; i < t.length; i++) {
            const b = t.charCodeAt(i);
            let x = next.get(node, b);
            if (x < 0) {
                x = leaf.n;
                leaf.push(-1);
                next.set(node, b, x);
            }
            node = x;
        }
        leaf.a[node] = id;
    });
    const walk = (buf, p, e, node, into) => {
        if (p === e) {
            if (leaf.a[node] >= 0)
                into.push(leaf.a[node]);
            return;
        }
        const any = next.get(node, PCT);
        if (any >= 0)
            walk(buf, p + 1, e, any, into);
        const same = next.get(node, buf[p]);
        if (same >= 0)
            walk(buf, p + 1, e, same, into);
    };
    return { texts, gen, patOff, patList, match: (buf, s, e, into) => walk(buf, s, e, 0, into) };
}
};

// ==================== src/stale-pattern.ts
MODULES["./stale-pattern"] = function (exports, require, module) {
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.dayText = void 0;
exports.qualDate = qualDate;
exports.namePattern = namePattern;
exports.parseDay = parseDay;
/**
 * Wzorzec nazwy zbioru do grupowania nieuzywanych zbiorow (stale.ts) i "data danych" z kwalifikatora.
 *
 * Kwalifikator z data, czasem albo numerem (DATED z auto-mine.ts: D261211, T010203, JOB12345) oraz D + RRRRMMDD
 * -> cyfry na %, np. D%%%%%%; generacja GDG GnnnnVnn -> G%%%%V%%. Reszta zostaje doslownie (PROD01 != PROD02),
 * chyba ze digits = 'all' (wszystkie cyfry na %).
 * "Data danych" = pierwszy kwalifikator D + RRMMDD albo D + RRRRMMDD, ktory jest poprawna data. Nie musi to byc
 * dzien utworzenia zbioru (np. dane z dnia poprzedniego) - dlatego osobna kolumna.
 */
const auto_mine_1 = require("./auto-mine");
const mask_1 = require("./mask");
const GDS = /^G[0-9]{4}V[0-9]{2}$/;
const DATE_QUAL = /^D([0-9]{6}|[0-9]{8})$/;
/** D261211 / D20261211 -> dzien od 1970-01-01; null, gdy to nie data. Rok RR: 00-69 -> 20RR, 70-99 -> 19RR. */
function qualDate(qual) {
    const m = DATE_QUAL.exec(qual);
    if (!m)
        return null;
    const t = m[1];
    const yy = Number(t.slice(0, t.length - 4));
    const year = t.length === 8 ? yy : yy < 70 ? 2000 + yy : 1900 + yy;
    const month = Number(t.slice(-4, -2));
    const day = Number(t.slice(-2));
    const ms = Date.UTC(year, month - 1, day);
    const d = new Date(ms);
    if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day)
        return null;
    return ms / 86400000;
}
function namePattern(dsn, digits = 'dated') {
    const quals = dsn.split('.');
    let dataDay = null;
    const last = quals.length - 1;
    const out = quals.map((q, i) => {
        if (dataDay === null)
            dataDay = qualDate(q);
        if (i === last && GDS.test(q))
            return 'G%%%%V%%';
        if (digits === 'all' || auto_mine_1.DATED.test(q) || DATE_QUAL.test(q))
            return (0, mask_1.digitMask)(q) ?? q;
        return q;
    });
    return { pattern: out.join('.'), dataDay };
}
/** Dzien od 1970-01-01 -> RRRR-MM-DD. */
const dayText = (day) => new Date(day * 86400000).toISOString().slice(0, 10);
exports.dayText = dayText;
/** RRRR-MM-DD -> dzien od 1970-01-01; null, gdy niepoprawna data. */
function parseDay(text) {
    const m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(text.trim());
    if (!m)
        return null;
    return qualDate(`D${m[1]}${m[2]}${m[3]}`);
}
};

// ==================== src/stale.ts
MODULES["./stale"] = function (exports, require, module) {
"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OPTIONS = exports.recheckCsv = exports.candidatesTxt = exports.EXPDT_MODES = void 0;
exports.findStale = findStale;
exports.staleReport = staleReport;
exports.patternsCsv = patternsCsv;
exports.groupsCsv = groupsCsv;
exports.candidatesCsv = candidatesCsv;
exports.parseList = parseList;
exports.recheck = recheck;
exports.recheckReport = recheckReport;
exports.main = main;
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
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_util_1 = require("node:util");
const auto_conds_1 = require("./auto-conds");
const auto_check_1 = require("./auto-check");
const auto_read_1 = require("./auto-read");
const auto_util_1 = require("./auto-util");
const dataset_1 = require("./dataset");
const mask_1 = require("./mask");
const outdir_1 = require("./outdir");
const stale_pattern_1 = require("./stale-pattern");
const STDIO = { out: t => process.stdout.write(t), err: t => process.stderr.write(t), tty: process.stderr.isTTY };
exports.EXPDT_MODES = ['any', 'date', 'off'];
const FIELDS = ['ageDays', 'unrefDays', 'expDays', 'sg', 'mc', 'vol', 'createJob', 'temp', 'catalog'];
const MAX_EXAMPLES = 3;
const MAX_LIST = 5;
const dayDate = (day) => new Date(day * 86400000);
function store(file, today, extra, bar) {
    const st = (0, auto_read_1.readStore)(file, new Set([...FIELDS, ...extra]), bar.stage('Czytanie CSV'), dayDate(today), undefined, { keepGds: true });
    bar.done(`${(0, auto_util_1.thousands)(st.records)} rekordow, ${(0, auto_util_1.thousands)(st.sets)} zbiorow`);
    return st;
}
/** Powod pominiecia zbioru albo null. */
function skipReason(dsn, catalog, temp, exp, excludes, expdt) {
    if (catalog)
        return 'katalog ICF';
    if (dsn.startsWith('SYS1.VVDS.'))
        return 'VVDS';
    if (dsn.startsWith('SYS1.'))
        return 'SYS1.**';
    if (temp)
        return 'zbior tymczasowy';
    if (exp === Infinity) {
        if (expdt === 'any')
            return 'EXPDT nigdy (1999365)';
    }
    else if (exp !== null && exp > 0 && expdt !== 'off')
        return 'EXPDT w przyszlosci';
    for (const m of excludes)
        if ((0, mask_1.matches)(m, dsn))
            return `--exclude ${m.text}`;
    return null;
}
const minOf = (a, b) => (a === null || b < a ? b : a);
const maxOf = (a, b) => (a === null || b > a ? b : a);
/** Lista wartosci: najwyzej MAX_LIST, reszta jako +N. */
function listOf(values) {
    const all = [...new Set(values)].map(v => v || '(brak)').sort();
    return all.length > MAX_LIST ? [...all.slice(0, MAX_LIST), `+${all.length - MAX_LIST}`] : all;
}
function findStale(file, o, bar) {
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
    const groups = new Map();
    const skips = new Map();
    const sgs = new Map();
    let outOfScope = 0;
    let grouped = 0;
    let future = 0;
    for (let r = 0; r < st.rows; r++) {
        if ((r & 0xffff) === 0)
            tick(r / st.rows);
        if (st.dead[r])
            continue;
        if (!inScope(r)) {
            outOfScope++;
            continue;
        }
        const dsn = st.names.text(r);
        const kb = st.allocKb[r];
        const reason = skipReason(dsn, catalog(r), temp(r), exp(r), o.excludes, o.expdt ?? 'any');
        if (reason) {
            let s = skips.get(reason);
            if (!s)
                skips.set(reason, s = { reason, count: 0, kb: 0, examples: [] });
            s.count++;
            s.kb += kb;
            if (s.examples.length < MAX_EXAMPLES)
                s.examples.push(dsn);
            continue;
        }
        grouped++;
        const a = age(r);
        const u = unref(r);
        const day = a === null ? null : o.today - a;
        const isStale = u !== null ? u >= o.unused : a !== null && a >= o.unused;
        if ((u !== null && u < 0) || (a !== null && a < 0))
            future++;
        const { pattern, dataDay } = (0, stale_pattern_1.namePattern)(dsn, o.digits);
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
        if (isStale)
            g.stale++;
        if (u === null)
            g.never++;
        else
            g.lastUse = maxOf(g.lastUse, o.today - u);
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
    const list = [];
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
    const patterns = new Map();
    const candidates = [];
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
        if (g.lastUse !== null)
            p.lastUse = maxOf(p.lastUse, g.lastUse);
        // grupy sa posortowane wg dnia: pierwsza nie-STARA wyznacza granice
        if (g.state !== 'STARA' && g.day !== null && p.boundary === null)
            p.boundary = g.day;
        for (const r of g.rows) {
            const s = sg(r) || '(brak)';
            let sum = sgs.get(s);
            if (!sum)
                sgs.set(s, sum = { sg: s, count: 0, kb: 0, staleCount: 0, staleKb: 0 });
            sum.count++;
            sum.kb += st.allocKb[r];
            if (g.state === 'STARA') {
                sum.staleCount++;
                sum.staleKb += st.allocKb[r];
            }
        }
        if (g.state !== 'STARA')
            continue;
        p.staleDays++;
        if (p.boundary !== null)
            p.staleAfter++;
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
    bar.done(`${(0, auto_util_1.thousands)(list.length)} grup, ${(0, auto_util_1.thousands)(patterns.size)} wzorcow`);
    return {
        sets: st.sets, outOfScope, grouped, groups: list,
        patterns: [...patterns.values()].sort((x, y) => y.staleKb - x.staleKb || y.staleCount - x.staleCount
            || (x.pattern < y.pattern ? -1 : 1)),
        skipped: [...skips.values()].sort((x, y) => y.count - x.count || (x.reason < y.reason ? -1 : 1)),
        sgs: [...sgs.values()].sort((x, y) => (x.sg < y.sg ? -1 : 1)),
        candidates,
        warnings: [...st.warnings, ...(future ? [`${(0, auto_util_1.thousands)(future)} zbiorow z CREDT albo LSTRF po dniu odniesienia `
                    + `${(0, stale_pattern_1.dayText)(o.today)} - czy --today to dzien DCOLLECT?`] : [])],
    };
}
// ---------------------------------------------------------------- wyniki
const gb = (kb, digits = 2) => (kb / 1048576).toFixed(digits).replace('.', ',');
const dateOr = (day, none = '') => (day === null ? none : (0, stale_pattern_1.dayText)(day));
const range = (a, b) => (a === null || b === null ? '' : a === b ? String(a) : `${a}..${b}`);
const dateRange = (a, b) => (a === null || b === null ? '' : a === b ? (0, stale_pattern_1.dayText)(a) : `${(0, stale_pattern_1.dayText)(a)}..${(0, stale_pattern_1.dayText)(b)}`);
const expText = (e, today) => (e === null ? '' : e === Infinity ? 'nigdy' : (0, stale_pattern_1.dayText)(today + e));
const EXPDT_TEXT = {
    any: 'data w przyszlosci i "nigdy" (1999365 / 1999366)',
    date: 'tylko data w przyszlosci; "nigdy" nie chroni (--expdt date) - usuniecie wymaga PURGE',
    off: 'nic (--expdt off) - kandydaci moga miec EXPDT, usuniecie wymaga PURGE',
};
function head(i) {
    return [
        `Grupy nieuzywanych zbiorow: ${i.file}`,
        `Dzien odniesienia: ${(0, stale_pattern_1.dayText)(i.today)}${i.todayGiven ? '' : ' (dzis na PC - podaj --today z data DCOLLECT)'}`,
        `Nieuzywany: LSTRF co najmniej ${i.unused} dni temu; nigdy nieotwierany - utworzony co najmniej ${i.unused} dni temu`,
        `Zakres: ${i.scope ?? 'wszystkie zbiory'}${i.exclude ? `   pominiete maski: ${i.exclude}` : ''}`
            + `   wzorzec: ${i.digits === 'all' ? 'wszystkie cyfry na %' : 'cyfry na % w kwalifikatorach z data / numerem'}`,
        `Pomijane wg EXPDT: ${EXPDT_TEXT[i.expdt ?? 'any']}`,
    ];
}
function staleReport(r, i) {
    const lines = head(i);
    const skipped = r.skipped.reduce((n, s) => n + s.count, 0);
    const by = (s) => r.groups.filter(g => g.state === s);
    const sum = (gs) => `${(0, auto_util_1.thousands)(gs.length)} grup, ${(0, auto_util_1.thousands)(gs.reduce((n, g) => n + g.count, 0))} zbiorow, `
        + `${gb(gs.reduce((n, g) => n + g.kb, 0))} GB`;
    lines.push(`Zbiory: ${(0, auto_util_1.thousands)(r.sets)} w pliku, ${(0, auto_util_1.thousands)(r.outOfScope)} poza zakresem, ${(0, auto_util_1.thousands)(skipped)} pominietych, `
        + `${(0, auto_util_1.thousands)(r.grouped)} w grupach (${(0, auto_util_1.thousands)(r.groups.length)} grup, ${(0, auto_util_1.thousands)(r.patterns.length)} wzorcow)`);
    lines.push(`  STARA     ${sum(by('STARA'))}  -> kandydaci do usuniecia`);
    lines.push(`  MIESZANA  ${sum(by('MIESZANA'))}`);
    lines.push(`  UZYWANA   ${sum(by('UZYWANA'))}`);
    lines.push('', 'Storage group'.padEnd(12) + 'Zbiorow'.padStart(12) + 'GB'.padStart(12) + 'W STARA'.padStart(12)
        + 'STARA GB'.padStart(12));
    const sg = (name, s) => name.padEnd(12) + (0, auto_util_1.thousands)(s.count).padStart(12)
        + gb(s.kb).padStart(12) + (0, auto_util_1.thousands)(s.staleCount).padStart(12) + gb(s.staleKb).padStart(12);
    for (const s of r.sgs)
        lines.push(sg(s.sg, s));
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
            + (0, auto_util_1.thousands)(p.staleCount).padStart(9) + gb(p.staleKb).padStart(10) + `  ${dateOr(p.lastUse, 'nigdy').padEnd(15)}`
            + `  ${p.boundary === null ? 'wszystkie dni STARA' : `przed ${(0, stale_pattern_1.dayText)(p.boundary)}${p.staleAfter ? ` (+${p.staleAfter} dni STARA po)` : ''}`}`);
    }
    if (shown.length) {
        lines.push('Granica: utworzone przed ta data (z tym wzorcem) sa nieuzywane; "+N dni STARA po" - dalsze stare dni po niej.');
    }
    lines.push('', 'Pominiete (poza grupami):');
    if (!r.skipped.length)
        lines.push('  (brak)');
    for (const s of r.skipped) {
        lines.push(`  ${s.reason.padEnd(30)} ${(0, auto_util_1.thousands)(s.count).padStart(9)} zbiorow ${gb(s.kb).padStart(10)} GB   np. ${s.examples.join(', ')}`);
    }
    for (const w of r.warnings)
        lines.push('', `Uwaga: ${w}`);
    return lines.join('\n') + '\n';
}
function patternsCsv(r) {
    return ['wzorzec;dni;dni_stara;dni_stara_po_granicy;zbiorow;zbiorow_stara;gb;gb_stara;ostatnie_uzycie;granica',
        ...r.patterns.map(p => [p.pattern, p.days, p.staleDays, p.staleAfter, p.count, p.staleCount, gb(p.kb, 3),
            gb(p.staleKb, 3), dateOr(p.lastUse), dateOr(p.boundary)].join(';'))].join('\n') + '\n';
}
function groupsCsv(r) {
    return ['wzorzec;dzien_utworzenia;stan;zbiorow;nieuzywanych;nigdy_otwieranych;gb;data_danych_od;data_danych_do;'
            + 'utworzenie_minus_data_danych;ostatnie_uzycie;sg;mc;joby;przyklad',
        ...r.groups.map(g => [g.pattern, dateOr(g.day), g.state, g.count, g.stale, g.never, gb(g.kb, 3), dateOr(g.dataMin),
            dateOr(g.dataMax), range(g.lagMin, g.lagMax), dateOr(g.lastUse), g.sgs.join(' '), g.mcs.join(' '), g.jobs.join(' '),
            g.sample].join(';'))].join('\n') + '\n';
}
function candidatesCsv(r, today) {
    return ['dsn;sg;vol;mc;credt;lstrf;expdt;gb;wzorzec;dzien_grupy',
        ...r.candidates.map(c => [c.dsn, c.sg, c.vol, c.mc, dateOr(c.created), dateOr(c.lastRef), expText(c.exp, today),
            gb(c.kb, 3), c.pattern, dateOr(c.day)].join(';'))].join('\n') + '\n';
}
const candidatesTxt = (r) => r.candidates.map(c => `${c.dsn}\n`).join('');
exports.candidatesTxt = candidatesTxt;
/** Lista DSN: kandydaci.txt (nazwa w linii) albo kandydaci.csv (kolumny dsn i lstrf). */
function parseList(text, file) {
    const lines = text.replace(/^﻿/, '').split(/\r?\n/).map(l => l.trim());
    const header = lines.findIndex(l => l !== '');
    const cols = header >= 0 && /^dsn;/i.test(lines[header]) ? lines[header].toLowerCase().split(';') : null;
    const lst = cols ? cols.indexOf('lstrf') : -1;
    const out = [];
    const seen = new Set();
    lines.forEach((l, i) => {
        if (l === '' || l.startsWith('*') || l.startsWith('#') || (cols && i === header))
            return;
        const f = l.split(';');
        const dsn = f[0].trim().replace(/^'(.*)'$/, '$1').toUpperCase();
        if (!/^[A-Z#@$][A-Z0-9#@$-]{0,7}(\.[A-Z#@$][A-Z0-9#@$-]{0,7})*$/.test(dsn) || dsn.length > 44) {
            throw new auto_conds_1.ArgError(`--recheck: ${file}, wiersz ${i + 1}: "${f[0].trim()}" to nie nazwa zbioru`);
        }
        if (seen.has(dsn))
            return;
        seen.add(dsn);
        if (lst < 0)
            out.push({ dsn });
        else {
            const v = (f[lst] ?? '').trim();
            const d = v === '' ? null : (0, stale_pattern_1.parseDay)(v);
            if (v !== '' && d === null)
                throw new auto_conds_1.ArgError(`--recheck: ${file}, wiersz ${i + 1}: lstrf "${v}" - oczekiwano RRRR-MM-DD`);
            out.push({ dsn, lastRef: d });
        }
    });
    return out;
}
function recheck(file, list, o, bar) {
    const st = store(file, o.today, [], bar);
    const want = new Map(list.map((e, i) => [e.dsn, i]));
    const found = new Int32Array(list.length).fill(-1);
    for (let r = 0; r < st.rows; r++) {
        if (st.dead[r])
            continue;
        const i = want.get(st.names.text(r));
        if (i !== undefined)
            found[i] = r;
    }
    const age = st.num('ageDays');
    const unref = st.num('unrefDays');
    const rows = list.map((e, i) => {
        const r = found[i];
        if (r < 0)
            return { dsn: e.dsn, state: 'BRAK', lastRef: null, kb: 0 };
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
const CHECK_TEXT = {
    OK: 'nadal nieuzywane - zostaja na liscie (kandydaci-ok.txt)',
    BRAK: 'nie ma ich juz w CSV (usuniete, zmigrowane albo poza zakresem DCOLLECT)',
    OTWIERANY: 'otwierane po poprzednim DCOLLECT - wypadaja z listy',
    UZYWANY: `uzywane w ostatnich --unused dniach - wypadaja z listy`,
};
function recheckReport(rows, info) {
    const lines = [
        `Kontrola listy przed usunieciem: ${info.list} na ${info.file}`,
        `Dzien odniesienia: ${(0, stale_pattern_1.dayText)(info.today)}${info.todayGiven ? '' : ' (dzis na PC - podaj --today z data DCOLLECT)'}`
            + `   nieuzywany: co najmniej ${info.unused} dni`,
        info.withLst ? 'Otwarcie po poprzednim DCOLLECT: LSTRF nowszy niz w liscie (kandydaci.csv)'
            : info.since !== null ? `Otwarcie po poprzednim DCOLLECT: LSTRF od ${(0, stale_pattern_1.dayText)(info.since)} (--since)`
                : 'Bez --since (lista .txt): otwarcie po poprzednim DCOLLECT widac tylko przez --unused',
        '',
    ];
    for (const s of ['OK', 'OTWIERANY', 'UZYWANY', 'BRAK']) {
        const of = rows.filter(r => r.state === s);
        lines.push(`  ${s.padEnd(10)} ${(0, auto_util_1.thousands)(of.length).padStart(9)} zbiorow ${gb(of.reduce((n, r) => n + r.kb, 0)).padStart(10)} GB  ${CHECK_TEXT[s]}`);
    }
    const out = rows.filter(r => r.state !== 'OK');
    if (out.length) {
        lines.push('', 'Wypadaja z listy:');
        for (const r of out)
            lines.push(`  ${r.dsn.padEnd(44)} ${r.state.padEnd(10)} ${r.state === 'BRAK' ? '' : `LSTRF ${dateOr(r.lastRef, 'nigdy')}`}`.trimEnd());
    }
    return lines.join('\n') + '\n';
}
const recheckCsv = (rows) => ['dsn;stan;lstrf;gb',
    ...rows.map(r => [r.dsn, r.state, dateOr(r.lastRef), gb(r.kb, 3)].join(';'))].join('\n') + '\n';
exports.recheckCsv = recheckCsv;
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
const text = { type: 'string' };
exports.OPTIONS = {
    unused: text, today: text, scope: text, exclude: text, digits: text, expdt: text, top: text, out: { type: 'string', short: 'o' },
    recheck: text, since: text, 'dry-run': { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
};
function int(v, name, min, max) {
    const x = Number(v);
    if (v.trim() === '' || !Number.isInteger(x) || x < min || x > max) {
        throw new auto_conds_1.ArgError(`--${name}: niepoprawna wartosc "${v}" (liczba ${min}-${max})`);
    }
    return x;
}
function day(v, name) {
    const d = (0, stale_pattern_1.parseDay)(v);
    if (d === null)
        throw new auto_conds_1.ArgError(`--${name}: "${v}" - podaj date RRRR-MM-DD`);
    return d;
}
function main(argv, io = STDIO) {
    let bar = null;
    try {
        const { values: o, positionals } = (0, node_util_1.parseArgs)({ args: argv, allowPositionals: true, options: exports.OPTIONS });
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
        const today = todayGiven ? day(o.today, 'today') : Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
        if (o.since !== undefined && o.recheck === undefined)
            throw new auto_conds_1.ArgError('--since: tylko z --recheck');
        let outDir = null;
        const save = (files) => {
            if (o['dry-run'])
                return;
            outDir = o.out ? node_path_1.default.resolve(o.out) : (0, outdir_1.runDir)('stale');
            node_fs_1.default.mkdirSync(outDir, { recursive: true });
            node_fs_1.default.writeFileSync(node_path_1.default.join(outDir, 'wywolanie.txt'), (0, outdir_1.runInfo)('', argv, 'node stale-groups.cjs'));
            for (const [name, t] of Object.entries(files))
                node_fs_1.default.writeFileSync(node_path_1.default.join(outDir, name), t);
            io.err(`Zapisano: ${outDir}${node_path_1.default.sep} (${Object.keys(files).join(', ')}, wywolanie.txt)\n`);
        };
        bar = new auto_util_1.Progress(o.recheck === undefined ? 2 : 1, io.err, io.tty ?? false, () => process.stderr.columns || 80);
        if (o.recheck !== undefined) {
            const other = ['scope', 'exclude', 'digits', 'expdt', 'top'].find(k => o[k] !== undefined);
            if (other)
                throw new auto_conds_1.ArgError(`--${other}: nie z --recheck`);
            const list = parseList(node_fs_1.default.readFileSync(o.recheck, 'latin1'), o.recheck);
            if (!list.length)
                throw new auto_conds_1.ArgError(`--recheck: ${o.recheck} - pusta lista`);
            const withLst = list[0].lastRef !== undefined;
            if (withLst && o.since !== undefined)
                throw new auto_conds_1.ArgError('--since: lista kandydaci.csv ma juz LSTRF - bez --since');
            const since = o.since === undefined ? null : day(o.since, 'since');
            const r = recheck(file, list, { unused, today, since }, bar);
            const report = recheckReport(r.rows, { file, list: o.recheck, unused, today, todayGiven, since, withLst })
                + r.warnings.map(w => `\nUwaga: ${w}\n`).join('');
            io.out(report);
            save({
                'raport.txt': report, 'sprawdzenie.csv': (0, exports.recheckCsv)(r.rows),
                'kandydaci-ok.txt': r.rows.filter(x => x.state === 'OK').map(x => `${x.dsn}\n`).join(''),
            });
            return 0;
        }
        if (o.digits !== undefined && o.digits !== 'all' && o.digits !== 'dated')
            throw new auto_conds_1.ArgError(`--digits: "${o.digits}" - dozwolone: all, dated`);
        const digits = o.digits === 'all' ? 'all' : 'dated';
        const expdt = (o.expdt ?? 'any');
        if (!exports.EXPDT_MODES.includes(expdt))
            throw new auto_conds_1.ArgError(`--expdt: "${o.expdt}" - dozwolone: ${exports.EXPDT_MODES.join(', ')}`);
        const excludes = o.exclude === undefined ? []
            : (0, auto_check_1.parseMaskList)(node_fs_1.default.readFileSync(o.exclude, 'latin1'), o.exclude).masks.map(m => (0, mask_1.parseMask)(m));
        const scope = o.scope === undefined ? null : (0, auto_conds_1.parseConds)(o.scope, 'scope');
        const top = int(o.top ?? '20', 'top', 1, 1e6);
        const r = findStale(file, { unused, digits, scope, excludes, today, expdt }, bar);
        const report = staleReport(r, { file, unused, today, todayGiven, scope: o.scope, exclude: o.exclude, digits, top, expdt });
        io.out(report);
        save({
            'raport.txt': report, 'wzorce.csv': patternsCsv(r), 'grupy.csv': groupsCsv(r),
            'kandydaci.csv': candidatesCsv(r, today), 'kandydaci.txt': (0, exports.candidatesTxt)(r),
        });
        return 0;
    }
    catch (err) {
        bar?.abort();
        const e = err;
        if (e instanceof auto_conds_1.ArgError || e instanceof dataset_1.CsvError || e instanceof mask_1.MaskError || e instanceof auto_check_1.MaskListError) {
            io.err(`Blad: ${e.message}\n`);
        }
        else if (e.code?.startsWith('ERR_PARSE_ARGS')) {
            io.err(`${e.message}\n${USAGE}`);
        }
        else if (e.code && e.path) {
            io.err(`Blad: ${e.path}: ${e.code === 'ENOENT' ? 'brak pliku albo katalogu' : e.code}\n`);
        }
        else {
            throw err;
        }
        return 1;
    }
}
if (require.main === module)
    process.exitCode = main(process.argv.slice(2));
};

module.exports = load("./stale");
