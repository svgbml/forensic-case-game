// node --test    (only invented data)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const TOOL = require('./tool.js');
for (const f of ['kit-text', 'kit', 'cases', 'game', 'text']) require(`./${f}.js`);
const read = (f) => fs.readFileSync(`${__dirname}/${f}`, 'utf8');

const all = (fn) => CASES.forEach((k, i) => fn(k, i, Game.open(`${i + 1}-2345`)));
const codes = (i, n) => Array.from({ length: n }, () => Game.newCode(i));
const near = (x, border) => Math.max(x / border, border / x);

test('cases: chances add up to one, references exist and both languages are there', () => {
  const pair = (p) => assert.ok(Array.isArray(p) && p.length === 2 && p.every((s) => typeof s === 'string' && s.trim()), JSON.stringify(p));
  all((k) => {
    const ids = k.tests.map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length);
    [k.title, k.field, k.story, ...k.h, ...k.items.flatMap((x) => [x.name, x.text]), ...k.tests.flatMap((x) => [x.name, x.info, x.why, ...x.out.map((o) => o[2])]), ...k.claims.flatMap((x) => [x[1], x[2]])].forEach(pair);
    for (const x of k.tests) {
      for (const h of [0, 1]) assert.ok(Math.abs(x.out.reduce((s, o) => s + o[h], 0) - 1) < 1e-9, x.id);
      assert.ok(x.out.every((o) => o[0] > 0 && o[1] > 0), x.id);
      assert.ok(k.items[x.item] && [...(x.needs ?? []), ...(x.harms ?? []), ...(x.onlyIf ? [x.onlyIf[0]] : [])].every((n) => ids.includes(n)), x.id);
      assert.equal(!!x.use, !!k.items[x.item].amount, x.id);
    }
    assert.ok(k.items.every((_, i) => k.tests.some((x) => x.item === i)));
    assert.ok(k.sources.every((s) => SOURCES[s]));
    assert.equal(k.claims.filter((x) => x[0]).length, 2);
  });
});

test('cases: no ratio lies so close to a border that rounding decides the answer', () => {
  all((k) => k.tests.forEach((x) => x.out.forEach(([a, b]) => [2, 10, 100].forEach((n) => assert.ok(near(Math.max(a / b, b / a), n) > 1.15, `${x.id} ${a / b}`)))));
});

test('cases: the numbers in the rules are in the text the player reads', () => {
  // The result that is not named follows from "of 100", so at least all but one of the chances must be there.
  all((k) => k.tests.forEach((x) => {
    for (const l of [0, 1]) {
      const said = [...x.info[l].replace(/(\d)[.,](\d{3})/g, '$1$2').matchAll(/\d+/g)].map((m) => Number(m[0]));
      const has = (p) => said.includes(Math.round(p * 1000) / 10) || said.includes(Math.round(1 / p));
      for (const h of [0, 1]) assert.ok(x.out.filter((o) => !has(o[h])).length <= 1 || ['kleur', 'heftdna', 'steen'].includes(x.id), `${x.id} ${l} ${h}`);
    }
  }));
});

test('cases: no plan does everything, and every case can be solved within its budget', () => {
  all((k, i, c) => {
    const best = Game.bestPlan(c);
    assert.ok(best.ids.length >= 3 && best.cost <= k.budget, k.title[1]);
    assert.ok(k.tests.reduce((s, x) => s + x.cost, 0) > 1.5 * k.budget, k.title[1]);
  });
});

test('codes: the same code gives the same case, and results follow the chances', () => {
  assert.deepEqual(Game.open('3-K7PM').result, Game.open('3-K7PM').result);
  // Codes are shared between students: a change here means that shared codes now give another case.
  assert.deepEqual([Game.open('1-ABCD').truth, Game.open('1-ABCD').result], [1,{"kleur":0,"dna":1,"glas":1,"vezels":1,"schoen":1,"steen":0}]);
  assert.equal(Game.readCode(' 3 k7pm'), '3-K7PM');
  for (const bad of ['', '7-ABCD', '0-ABCD', '1-ABC', '1-ABCO', '1-ABCDE', '<b>']) assert.equal(Game.readCode(bad), null, bad);
  const runs = codes(0, 6000).map(Game.open), guilty = runs.filter((c) => c.truth === 0);
  assert.ok(Math.abs(guilty.length / runs.length - 0.5) < 0.04);
  assert.ok(Math.abs(guilty.filter((c) => c.result.glas === 0).length / guilty.length - 0.65) < 0.05);
});

test('rules: budget, sample, order and follow-up tests', () => {
  const flask = Game.open('2-2345');
  assert.equal(Game.blocked(flask, [], 'ratio').why, 'first');
  assert.equal(Game.blocked(flask, ['bac', 'congeneren'], 'etg').why, 'sample');
  assert.equal(Game.blocked(flask, ['congeneren'], 'glasdna').why, 'money');
  assert.equal(Game.blocked(flask, ['bac'], 'bac').why, 'done');
  const knife = Game.open('4-2345');
  assert.deepEqual(Game.valid(knife, ['heftdna', 'afdruk']), ['heftdna']);
  assert.deepEqual(Game.valid(knife, ['afdruk', 'heftdna']), ['afdruk', 'heftdna']);
  const fires = codes(2, 60).map(Game.open), with_ = fires.find((c) => c.result.gcms === 0), without = fires.find((c) => c.result.gcms === 1);
  assert.equal(Game.blocked(with_, ['gcms'], 'controle'), null);
  assert.equal(Game.blocked(without, ['gcms'], 'controle').why, 'pointless');
  assert.ok(!Game.bestPlan(without).ids.includes('controle'));
});

test('weighing: steps follow the NFI terms, and tests on one sample count once', () => {
  assert.deepEqual([1, 1.9, 2, 9.9, 10, 99, 100, 1e6, 0.51, 0.5, 0.1, 0.01].map(Game.stepOf), [0, 0, 1, 1, 2, 2, 3, 3, 0, -1, -2, -3]);
  const c = Game.open('2-2345'), done = ['bac', 'ratio', 'urine'], one = Game.counted(c, done);
  assert.equal(one.length, 2);
  assert.ok(Math.abs(Game.totalRatio(c, done) - Game.ratio(c, 'bac') * Game.ratio(c, one.find((id) => id !== 'bac'))) < 1e-9);
});

const perfect = (c) => {
  const done = Game.bestPlan(c).ids;
  return { code: c.code, done, marks: Object.fromEntries(done.map((id) => [id, Game.stepOf(Game.ratio(c, id))])), total: Game.stepOf(Game.totalRatio(c, done)), claims: c.claims.map((x) => x[0]) };
};
test('score: perfect play gives 100 for any course, and luck does not matter', () => {
  CASES.forEach((_, i) => codes(i, 25).forEach((code) => { const c = Game.open(code); assert.equal(Game.score(c, perfect(c)).sum, 100, code); }));
  const c = Game.open('1-2345'), p = perfect(c);
  assert.equal(Game.score(c, { ...p, claims: p.claims.map((v) => !v) }).sum, 80);
  assert.equal(Game.score(c, { ...p, done: ['kleur'], marks: { kleur: 0 }, total: 0 }).points.choice, 0);
});

test('a saved game comes back, and damaged storage is ignored', () => {
  const p = { ...perfect(Game.open('5-ABCD')), sent: true };
  const back = Game.restore(JSON.parse(JSON.stringify(p)));
  assert.ok(back.sent);
  assert.deepEqual([back.done, back.marks, back.total], [p.done, p.marks, p.total]);
  for (const bad of [null, 1, {}, { code: '9-ABCD', done: [] }, { code: '1-ABCD', done: ['x'] }, { code: '1-ABCD', done: ['dna', 'dna'] }, { code: '1-ABCD', done: ['dna', 'glas', 'vezels'] }]) assert.equal(Game.restore(bad), null);
  assert.equal(Game.restore({ code: '1-ABCD', done: ['dna'], sent: true }).sent, false);
});

// ---------- the same in every tool: keep these ----------

test('tables: separators, quotes and numbers', () => {
  assert.deepEqual(Kit.parseCsv('\uFEFFa;b\r\n"x;1";"say ""hi"""\r\n\r\n'), [['a', 'b'], ['x;1', 'say "hi"']]);
  assert.deepEqual(Kit.parseCsv('a,b\n1,\n'), [['a', 'b'], ['1', '']]);
  assert.deepEqual(['12,4', '1.234,5', '1,234.5', '1.234.567', '-0.5', '1e-3', 'A1', '', '1,2,3'].map(Kit.number), [12.4, 1234.5, 1234.5, 1234567, -0.5, 0.001, null, null, null]);
  assert.equal(Kit.toCsv([['a;b', 1.5, '=1+1', '-3', null]], 'nl'), `\uFEFF"a;b";1,5;'=1+1;-3;\r\n`);
  assert.ok(Kit.isNewer('1.10.0', '1.9.3') && !Kit.isNewer('1.0.0', '1.0.0') && !Kit.isNewer('0.9.9', '1.0.0'));
});

test('Dutch and English have the same texts, and every text that is used exists', () => {
  const gaps = (s) => [...JSON.stringify(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const T of [TEXT, KIT_TEXT]) {
    assert.deepEqual(Object.keys(T.nl).sort(), Object.keys(T.en).sort());
    for (const k of Object.keys(T.nl)) {
      assert.deepEqual(gaps(T.nl[k]), gaps(T.en[k]), k);
      assert.equal(Array.isArray(T.nl[k]) && T.nl[k].length, Array.isArray(T.en[k]) && T.en[k].length, k);
    }
  }
  const source = read('index.html') + read('app.js') + read('kit.js');
  for (const [, k] of source.matchAll(/(?:data-t="|\bt\(')(\w+)["']/g)) if (!k.endsWith('_')) assert.ok(k in TEXT.nl || k in KIT_TEXT.nl, k);
});

test('every element that the code asks for is on the page', () => {
  const html = read('index.html');
  for (const [, id] of (read('app.js') + read('kit.js')).matchAll(/\$\('([\w-]+)'\)/g)) if (!['files', 'hint'].includes(id)) assert.ok(html.includes(`id="${id}"`), id); // those two are for tools that open files
});

test('the build is one file that loads nothing from elsewhere', () => {
  execFileSync(process.execPath, [`${__dirname}/build.js`]);
  const html = read(`dist/${TOOL.file}`);
  assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href="(?!data:)|@import/);
});
