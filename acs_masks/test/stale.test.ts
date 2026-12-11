import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { parseConds } from '../src/auto';
import { readStore } from '../src/auto-read';
import { main, parseList } from '../src/stale';
import { dayText, namePattern, parseDay, qualDate } from '../src/stale-pattern';
import { csv, dline, DOpts } from './helpers';

const ROOT = path.join(__dirname, '..');
const NAME = 'stale-groups.cjs';
const TODAY = '2026-12-11';
let dir: string;

/** RRRR-MM-DD -> data spakowana jak w CSV (RRRRDDDF). */
function pd(iso: string): string {
    const d = Date.parse(`${iso}T00:00:00Z`);
    const year = new Date(d).getUTCFullYear();
    const doy = (d - Date.UTC(year, 0, 1)) / 86400000 + 1;
    return `${year}${String(doy).padStart(3, '0')}F`;
}
const NEVER = '0000000F';
const write = (name: string, text: string) => {
    fs.writeFileSync(path.join(dir, name), text);
    return path.join(dir, name);
};
const read = (out: string, name: string) => fs.readFileSync(path.join(out, name), 'utf-8');
const rows = (out: string, name: string) => read(out, name).trim().split('\n').slice(1).map(l => l.split(';'));
let runs = 0;
async function run(argv: string[]) {
    let out = '';
    let err = '';
    const outDir = path.join(dir, `run${++runs}`);
    const code = await main([...argv, '--out', outDir], { out: t => void (out += t), err: t => void (err += t) });
    return { code, out, err, dir: outDir };
}
const ds = (dsn: string, cre: string, lst: string | null, o: Partial<DOpts> = {}) =>
    dline({ dsn, cre: pd(cre), lst: lst === null ? NEVER : pd(lst), allkb: 1048576, sg: 'SGA1', ...o });

/** Dane: wzorzec ABC.LOG.D%%%%%% w trzech dniach (stary, uzywany, stary po granicy), grupa mieszana, GDG, pominiete. */
const LINES = [
    ds('ABC.LOG.D250109', '2025-01-10', '2025-01-11'),
    ds('ABC.LOG.D250110', '2025-01-10', null),
    ds('ABC.LOG.D250131', '2025-02-01', '2026-12-01'),
    ds('ABC.LOG.D250228', '2025-03-01', '2025-03-02'),
    ds('MIX.DATA.PROD01', '2025-05-05', '2025-05-06'),
    ds('MIX.DATA.PROD01.B', '2025-05-05', '2026-11-30'),
    ds('MIX.DATA.PROD02', '2025-05-05', '2025-05-06'),
    ds('NEW.EMPTY.FILE', '2026-10-01', null),
    ds('PROD.ARCH.G0001V00', '2024-06-01', '2024-06-02', { f1: '48' }),
    ds('PROD.ARCH.G0002V00', '2024-06-01', '2024-06-03', { f1: '48' }),
    ds('SYS1.OLD.LIB', '2020-01-01', '2020-01-02'),
    ds('SYS1.VVDS.VVOL001', '2020-01-01', '2020-01-02'),
    ds('CAT.UCAT.OLD', '2020-01-01', '2020-01-02', { f2: '4C' }),
    ds('SYS99.T1.TEMP', '2020-01-01', '2020-01-02', { f1: '60' }),
    ds('KEEP.FUTURE.EXP', '2020-01-01', '2020-01-02', { exp: pd('2027-06-30') }),
    ds('KEEP.NEVER.EXP', '2020-01-01', '2020-01-02', { exp: '1999365F' }),
    ds('KEEP.PAST.EXP', '2020-01-01', '2020-01-02', { exp: pd('2021-01-01') }),
    ds('NOKEEP.ME', '2020-01-01', '2020-01-02', { sg: 'SGB1' }),
    ds('OTHER.SG.DATA', '2020-01-01', '2020-01-02', { sg: 'SGX9' }),
];

before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'acs-stale-'));
    write('D.CSV', csv(LINES));
    write('excl.txt', 'NOKEEP.**\n');
});
after(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('stale - wzorzec nazwy', () => {
    it('kwalifikator z data -> %, data danych; reszta doslownie', () => {
        const p = namePattern('ABC.LOG.D261211');
        assert.equal(p.pattern, 'ABC.LOG.D%%%%%%');
        assert.equal(dayText(p.dataDay!), '2026-12-11');
        assert.deepEqual(namePattern('APP.PROD01.OUT'), { pattern: 'APP.PROD01.OUT', dataDay: null });
        assert.equal(namePattern('APP.PROD01.OUT', 'all').pattern, 'APP.PROD%%.OUT');
        assert.equal(namePattern('X.T010203.JOB12345.LIST').pattern, 'X.T%%%%%%.JOB%%%%%.LIST');
        assert.equal(namePattern('X.DAY.G0012V00').pattern, 'X.DAY.G%%%%V%%');
        const long = namePattern('X.D20261211.Y');
        assert.equal(long.pattern, 'X.D%%%%%%%%.Y');
        assert.equal(dayText(long.dataDay!), '2026-12-11');
    });

    it('data z kwalifikatora tylko poprawna; rok RR 70-99 -> 19RR', () => {
        assert.equal(qualDate('D261332'), null);
        assert.equal(qualDate('D260230'), null);
        assert.equal(dayText(qualDate('D991231')!), '1999-12-31');
        assert.equal(qualDate('X261211'), null);
        const p = namePattern('X.D999999.Y');
        assert.equal(p.pattern, 'X.D%%%%%%.Y');
        assert.equal(p.dataDay, null);
        assert.equal(parseDay('2026-02-29'), null);
        assert.equal(dayText(parseDay('2026-12-11')!), '2026-12-11');
    });
});

describe('stale - czytnik', () => {
    it('expDays, catalog i keepGds; domyslnie GDG bez GnnnnVnn', () => {
        const file = path.join(dir, 'D.CSV');
        const today = new Date(`${TODAY}T00:00:00Z`);
        const st = readStore(file, new Set(['expDays', 'catalog'] as const), () => {}, today, undefined, { keepGds: true });
        const byName = new Map(Array.from({ length: st.rows }, (_, r) => [st.names.text(r), r]));
        const exp = st.num('expDays');
        assert.equal(exp(byName.get('KEEP.FUTURE.EXP')!), 201);
        assert.equal(exp(byName.get('KEEP.NEVER.EXP')!), Infinity);
        assert.ok(exp(byName.get('KEEP.PAST.EXP')!)! < 0);
        assert.equal(exp(byName.get('ABC.LOG.D250109')!), null);
        assert.equal(st.bool('catalog')(byName.get('CAT.UCAT.OLD')!), true);
        assert.equal(st.bool('catalog')(byName.get('ABC.LOG.D250109')!), false);
        assert.ok(byName.has('PROD.ARCH.G0001V00'));
        const plain = readStore(file, new Set(['ageDays'] as const), () => {}, today);
        const names = Array.from({ length: plain.rows }, (_, r) => plain.names.text(r));
        assert.equal(names.filter(n => n === 'PROD.ARCH').length, 2);
    });
});

describe('stale - grupy i kandydaci', () => {
    let r: Awaited<ReturnType<typeof run>>;
    before(async () => {
        r = await run(['D.CSV', '--today', TODAY, '--exclude', path.join(dir, 'excl.txt')].map(a => (a === 'D.CSV' ? path.join(dir, a) : a)));
    });

    it('stan grup: STARA, MIESZANA, UZYWANA; nigdy nieotwierany liczy sie od utworzenia', () => {
        assert.equal(r.code, 0, r.err);
        const g = new Map(rows(r.dir, 'grupy.csv').map(c => [`${c[0]} ${c[1]}`, c]));
        assert.equal(g.get('ABC.LOG.D%%%%%% 2025-01-10')![2], 'STARA');
        assert.equal(g.get('ABC.LOG.D%%%%%% 2025-01-10')![3], '2');
        assert.equal(g.get('ABC.LOG.D%%%%%% 2025-01-10')![5], '1', 'nigdy otwieranych');
        assert.equal(g.get('ABC.LOG.D%%%%%% 2025-01-10')![7], '2025-01-09', 'data danych od');
        assert.equal(g.get('ABC.LOG.D%%%%%% 2025-01-10')![9], '0..1', 'utworzenie - data danych');
        assert.equal(g.get('ABC.LOG.D%%%%%% 2025-02-01')![2], 'UZYWANA');
        assert.equal(g.get('ABC.LOG.D%%%%%% 2025-03-01')![2], 'STARA');
        assert.equal(g.get('MIX.DATA.PROD01 2025-05-05')![2], 'STARA', 'PROD01 nie sklejony z PROD01.B ani PROD02');
        assert.equal(g.get('MIX.DATA.PROD01.B 2025-05-05')![2], 'UZYWANA');
        assert.equal(g.get('NEW.EMPTY.FILE 2026-10-01')![2], 'UZYWANA');
        assert.equal(g.get('PROD.ARCH.G%%%%V%% 2024-06-01')![3], '2');
    });

    it('wzorce: granica i stare dni po niej', () => {
        const w = new Map(rows(r.dir, 'wzorce.csv').map(c => [c[0], c]));
        const abc = w.get('ABC.LOG.D%%%%%%')!;
        assert.deepEqual(abc.slice(1, 6), ['3', '2', '1', '4', '3']);
        assert.equal(abc[8], '2026-12-01', 'ostatnie uzycie');
        assert.equal(abc[9], '2025-02-01', 'granica');
        assert.equal(w.get('PROD.ARCH.G%%%%V%%')![9], '', 'bez granicy - wszystkie STARA');
        assert.match(r.out, /ABC\.LOG\.D%%%%%%\s+3\s+2\s+3\s+3,00\s+2026-12-01\s+przed 2025-02-01 \(\+1 dni STARA po\)/);
    });

    it('kandydaci tylko z grup STARA, pelne nazwy GDG; pominiete z powodem', () => {
        const txt = read(r.dir, 'kandydaci.txt').trim().split('\n');
        assert.deepEqual(txt, ['ABC.LOG.D250109', 'ABC.LOG.D250110', 'ABC.LOG.D250228', 'KEEP.PAST.EXP', 'MIX.DATA.PROD01',
            'MIX.DATA.PROD02', 'OTHER.SG.DATA', 'PROD.ARCH.G0001V00', 'PROD.ARCH.G0002V00']);
        const c = new Map(rows(r.dir, 'kandydaci.csv').map(x => [x[0], x]));
        assert.deepEqual(c.get('ABC.LOG.D250110'), ['ABC.LOG.D250110', 'SGA1', 'VOL001', 'MCSTD', '2025-01-10', '', '', '1,000',
            'ABC.LOG.D%%%%%%', '2025-01-10']);
        assert.equal(c.get('KEEP.PAST.EXP')![6], '2021-01-01');
        for (const reason of ['SYS1.**', 'VVDS', 'katalog ICF', 'zbior tymczasowy', 'EXPDT w przyszlosci', 'EXPDT nigdy (1999365)',
            '--exclude NOKEEP.**']) {
            assert.match(r.out, new RegExp(`^  ${reason.replace(/[.*()+]/g, '\\$&')}\\s+1 zbiorow`, 'm'), reason);
        }
        assert.match(r.out, /^SGA1\s+11\s+11,00\s+8\s+8,00$/m);
        assert.match(read(r.dir, 'wywolanie.txt'), /wywolanie: node stale-groups\.cjs /);
        assert.equal(read(r.dir, 'raport.txt'), r.out);
    });

    it('--expdt date i off', async () => {
        const f = path.join(dir, 'D.CSV');
        const has = (d: string, dsn: string) => read(d, 'kandydaci.txt').split('\n').includes(dsn);
        const date = await run([f, '--today', TODAY, '--expdt', 'date']);
        assert.ok(has(date.dir, 'KEEP.NEVER.EXP') && !has(date.dir, 'KEEP.FUTURE.EXP'));
        assert.match(date.out, /^  EXPDT w przyszlosci\s+1 zbiorow/m);
        assert.doesNotMatch(date.out, /EXPDT nigdy \(1999365\)\s+1 zbiorow/);
        assert.match(date.out, /Pomijane wg EXPDT: tylko data w przyszlosci/);
        const c = new Map(rows(date.dir, 'kandydaci.csv').map(x => [x[0], x]));
        assert.equal(c.get('KEEP.NEVER.EXP')![6], 'nigdy');
        const off = await run([f, '--today', TODAY, '--expdt', 'off']);
        assert.ok(has(off.dir, 'KEEP.NEVER.EXP') && has(off.dir, 'KEEP.FUTURE.EXP'));
        assert.doesNotMatch(off.out, /EXPDT w przyszlosci\s+1 zbiorow/);
        const bad = await run([f, '--expdt', 'nie']);
        assert.match(bad.err, /--expdt: "nie" - dozwolone: any, date, off/);
    });

    it('--scope, --today, --unused, --digits all', async () => {
        const f = path.join(dir, 'D.CSV');
        const s = await run([f, '--today', TODAY, '--scope', 'sg=SGA*']);
        assert.ok(!read(s.dir, 'kandydaci.txt').includes('OTHER.SG.DATA'));
        assert.match(s.out, /19 w pliku, 2 poza zakresem/);
        const early = await run([f, '--today', '2025-06-01']);
        assert.deepEqual(read(early.dir, 'kandydaci.txt').trim().split('\n'), ['KEEP.PAST.EXP', 'NOKEEP.ME', 'OTHER.SG.DATA']);
        assert.match(early.out, /Uwaga: 3 zbiorow z CREDT albo LSTRF po dniu odniesienia 2025-06-01/);
        assert.doesNotMatch(s.out, /po dniu odniesienia/);
        const short = await run([f, '--today', TODAY, '--unused', '3']);
        assert.ok(read(short.dir, 'kandydaci.txt').includes('NEW.EMPTY.FILE'));
        const all = await run([f, '--today', TODAY, '--digits', 'all']);
        const g = rows(all.dir, 'grupy.csv').find(c => c[0] === 'MIX.DATA.PROD%%')!;
        assert.equal(g[2], 'STARA');
        assert.equal(g[3], '2');
    });

    it('--dry-run bez plikow; bledy argumentow', async () => {
        const f = path.join(dir, 'D.CSV');
        const d = await run([f, '--today', TODAY, '--dry-run']);
        assert.equal(d.code, 0);
        assert.ok(!fs.existsSync(d.dir));
        for (const [args, msg] of [[['--since', TODAY], /--since: tylko z --recheck/], [['--digits', 'x'], /--digits/],
            [['--today', '2026-13-01'], /--today/], [['--unused', '0'], /--unused/], [['--scope', 'foo=1'], /nieznane pole/]] as const) {
            const e = await run([f, ...args]);
            assert.equal(e.code, 1);
            assert.match(e.err, msg);
        }
    });
});

describe('stale --recheck', () => {
    it('lista .txt: BRAK, UZYWANY, OK; --since: OTWIERANY', async () => {
        const list = write('k.txt', 'ABC.LOG.D250109\nABC.LOG.D250110\nPROD.ARCH.G0001V00\nMIX.DATA.PROD02\n');
        // nowy DCOLLECT: jeden zbior otwarty, jednego nie ma, inny otwarty dawno (po poprzednim DCOLLECT)
        const lines = LINES.filter(l => !l.includes(';PROD.ARCH.G0001V00;'))
            .map(l => (l.includes(';ABC.LOG.D250110;') ? l.replace(pd('2025-01-10') + ';' + NEVER, `${pd('2025-01-10')};${pd('2027-01-10')}`) : l))
            .map(l => (l.includes(';MIX.DATA.PROD02;') ? l.replace(pd('2025-05-06'), pd('2026-12-20')) : l));
        const f = write('N.CSV', csv(lines));
        const r = await run([f, '--today', '2027-12-31', '--recheck', list]);
        assert.equal(r.code, 0, r.err);
        const st = new Map(rows(r.dir, 'sprawdzenie.csv').map(c => [c[0], c[1]]));
        assert.deepEqual(Object.fromEntries(st), {
            'ABC.LOG.D250109': 'OK', 'ABC.LOG.D250110': 'UZYWANY', 'PROD.ARCH.G0001V00': 'BRAK', 'MIX.DATA.PROD02': 'OK',
        });
        assert.equal(read(r.dir, 'kandydaci-ok.txt'), 'ABC.LOG.D250109\nMIX.DATA.PROD02\n');
        const s = await run([f, '--today', '2027-12-31', '--recheck', list, '--since', TODAY]);
        assert.equal(rows(s.dir, 'sprawdzenie.csv').find(c => c[0] === 'MIX.DATA.PROD02')![1], 'OTWIERANY');
        assert.match(s.out, /Wypadaja z listy:\n {2}ABC\.LOG\.D250110 +OTWIERANY/);
    });

    it('lista kandydaci.csv: LSTRF nowszy niz w liscie = OTWIERANY; ten sam CSV z przesunietym --today = wszystko OK', async () => {
        const base = await run([path.join(dir, 'D.CSV'), '--today', TODAY]);
        const listCsv = path.join(base.dir, 'kandydaci.csv');
        const same = await run([path.join(dir, 'D.CSV'), '--today', '2027-06-01', '--recheck', listCsv]);
        assert.ok(rows(same.dir, 'sprawdzenie.csv').every(c => c[1] === 'OK'));
        assert.equal(read(same.dir, 'kandydaci-ok.txt'), read(base.dir, 'kandydaci.txt'));
        const lines = LINES.map(l => (l.includes(';MIX.DATA.PROD02;') ? l.replace(pd('2025-05-06'), pd('2025-07-01')) : l));
        const f = write('N2.CSV', csv(lines));
        const r = await run([f, '--today', '2027-06-01', '--recheck', listCsv]);
        assert.equal(rows(r.dir, 'sprawdzenie.csv').find(c => c[0] === 'MIX.DATA.PROD02')![1], 'OTWIERANY');
        const e = await run([f, '--recheck', listCsv, '--since', TODAY]);
        assert.equal(e.code, 1);
    });

    it('parseList: komentarze, apostrofy, bledna nazwa', () => {
        assert.deepEqual(parseList("* lista\n'a.b'\nA.B\n\nC.D\n", 'k'), [{ dsn: 'A.B' }, { dsn: 'C.D' }]);
        assert.throws(() => parseList('A..B\n', 'k'), /to nie nazwa zbioru/);
    });
});

describe('stale - jeden plik', () => {
    it('plik jest aktualny wobec src/, bez zaleznosci, dziala poza projektem', async () => {
        const { buildStandalone } = await import(pathToFileURL(path.join(ROOT, 'tools/standalone.mjs')).href);
        const text = fs.readFileSync(path.join(ROOT, NAME), 'utf-8');
        assert.equal(text, buildStandalone('stale'), 'uruchom: npm run standalone:stale');
        const specs = [...text.matchAll(/require\("([^"]+)"\)/g)].map(m => m[1]);
        assert.ok(specs.every(s => s.startsWith('node:') || s.startsWith('./')), specs.join(' '));
        assert.ok(!text.includes('src/auto.ts'), 'bez auto.ts (uruchomilby acs-masks-auto)');
        fs.copyFileSync(path.join(ROOT, NAME), path.join(dir, NAME));
        const r = spawnSync(process.execPath, [path.join(dir, NAME), 'D.CSV', '--today', TODAY, '--out', 'w'], { cwd: dir, encoding: 'utf-8' });
        assert.equal(r.status, 0, r.stderr);
        assert.match(r.stdout, /STARA {5}8 grup, 10 zbiorow/);
        assert.ok(fs.existsSync(path.join(dir, 'w', 'kandydaci.txt')));
    });

    it('scope jak w acs-masks-auto (parseConds wspolny)', () => {
        assert.deepEqual(parseConds('sg=SGA* unrefDays>700', 's').fields, ['sg', 'unrefDays']);
    });
});
