// node --test    (only invented data)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const TOOL = require('./tool.js');
for (const f of ['kit-text', 'kit', 'cases', 'packs', 'game', 'own', 'text']) require(`./${f}.js`);
const read = (f) => fs.readFileSync(`${__dirname}/${f}`, 'utf8');

const LISTS = [...CASES.map((k, i) => [k, i]), ...PACKS.map((k, i) => [k, 'AB'[i]])];
const all = (fn) => LISTS.forEach(([k, key]) => fn(k, key, Game.open(Game.newCode(key, () => 0))));
const codes = (i, n) => Array.from({ length: n }, () => Game.newCode(i));
const near = (x, border) => Math.max(x / border, border / x);

test('cases: chances add up to one, references exist and both languages are there', () => {
  const pair = (p) => assert.ok(Array.isArray(p) && p.length === 2 && p.every((s) => typeof s === 'string' && s.trim()), JSON.stringify(p));
  all((k) => {
    const ids = k.tests.map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length);
    [k.title, k.field, k.story, ...(k.questions ?? [k]).flatMap((x) => [...x.h, ...(x.name ? [x.name] : [])]), ...(k.scenes ?? []).flatMap((x) => [x.short, x.name, x.text]), ...k.items.flatMap((x) => [x.name, x.text]), ...k.tests.flatMap((x) => [x.name, x.info, x.why, ...x.out.map((o) => o[2])]), ...k.claims.flatMap((x) => [x[1], x[2]])].forEach(pair);
    for (const x of k.tests) {
      for (const h of [0, 1]) assert.ok(Math.abs(x.out.reduce((s, o) => s + o[h], 0) - 1) < 1e-9, x.id);
      assert.ok(x.out.every((o) => o[0] > 0 && o[1] > 0), x.id);
      assert.ok(k.items[x.item] && [...(x.needs ?? []), ...(x.harms ?? []), ...(x.onlyIf ? [x.onlyIf[0]] : []), ...(x.notIf ? [x.notIf[0]] : [])].every((n) => ids.includes(n)), x.id);
      assert.equal(!!x.use, !!k.items[x.item].amount, x.id);
    }
    assert.ok(k.items.every((_, i) => k.tests.some((x) => x.item === i)));
    assert.ok(k.sources.every((s) => SOURCES[s]));
    assert.equal(k.claims.filter((x) => x[0]).length, k.claims.length / 2);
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
  assert.deepEqual([Game.open('1-ABCD').truths[0], Game.open('1-ABCD').result], [1,{"kleur":0,"dna":1,"glas":1,"vezels":1,"schoen":1,"steen":0}]);
  assert.equal(Game.readCode(' 3 k7pm'), '3-K7PM');
  for (const bad of ['', '7-ABCD', 'C-ABCD', '0-ABCD', '1-ABC', '1-ABCO', '1-ABCDE', '<b>']) assert.equal(Game.readCode(bad), null, bad);
  const runs = codes(0, 6000).map(Game.open), guilty = runs.filter((c) => c.truths[0] === 0);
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

test('linked scenes: every question has a scene, tests and a result that fits its own truth', () => {
  PACKS.forEach((k, i) => {
    assert.ok(k.items.every((x) => k.scenes[x.scene]) && k.scenes.every((_, n) => k.items.some((x) => x.scene === n)));
    assert.ok(k.questions.every((_, q) => k.tests.filter((x) => x.q === q).length >= 3) && k.tests.every((x) => k.questions[x.q]));
    for (const [q] of k.questions.entries()) for (const h of [0, 1]) assert.ok(k.worlds.some((w) => w[q] === h));
    assert.ok(k.worlds.every((w) => w.length === k.questions.length));
    const runs = codes('AB'[i], 4000).map(Game.open);
    k.tests.forEach((x) => [0, 1].forEach((h) => { const some = runs.filter((c) => c.truths[x.q] === h); assert.ok(Math.abs(some.filter((c) => c.result[x.id] === 0).length / some.length - x.out[0][h]) < 0.06, x.id); }));
    assert.ok(new Set(Game.bestPlan(runs[0]).ids.map((id) => runs[0].test[id].q)).size > 1, 'the best choice looks at more than one question');
  });
  assert.ok(PACKS[1].worlds.every(([moved, , car]) => !(moved === 1 && car === 0)));
  const c = codes('A', 200).map(Game.open).find((x) => x.result.bloed === 2);
  assert.equal(Game.blocked(c, ['bloed'], 'blikje').why, 'pointless');
  assert.equal(Game.blocked(c, [], 'blikje').why, 'first');
  // The totals stay apart: a test for one question does not change another.
  assert.equal(Game.totalRatio(c, ['bloed', 'glas'], 0), Game.ratio(c, 'bloed'));
  assert.equal(Game.totalRatio(c, ['bloed', 'glas'], 1), 1);
  assert.deepEqual(Game.asked(c, ['bloed', 'glas']), [0, 2]);
});

test('weighing: steps follow the NFI terms, and tests on one sample count once', () => {
  assert.deepEqual([1, 1.9, 2, 9.9, 10, 99, 100, 1e6, 0.51, 0.5, 0.1, 0.01].map(Game.stepOf), [0, 0, 1, 1, 2, 2, 3, 3, 0, -1, -2, -3]);
  const c = Game.open('2-2345'), done = ['bac', 'ratio', 'urine'], one = Game.counted(c, done);
  assert.equal(one.length, 2);
  assert.ok(Math.abs(Game.totalRatio(c, done) - Game.ratio(c, 'bac') * Game.ratio(c, one.find((id) => id !== 'bac'))) < 1e-9);
});

const perfect = (c) => {
  const done = Game.bestPlan(c).ids;
  return { code: c.code, done, marks: Object.fromEntries(done.map((id) => [id, Game.stepOf(Game.ratio(c, id))])), totals: c.questions.map((_, q) => (Game.asked(c, done).includes(q) ? Game.stepOf(Game.totalRatio(c, done, q)) : undefined)), claims: c.claims.map((x) => x[0]) };
};
test('score: perfect play gives 100 for any course, and luck does not matter', () => {
  LISTS.forEach(([, i]) => codes(i, 25).forEach((code) => { const c = Game.open(code); assert.equal(Game.score(c, perfect(c)).sum, 100, code); }));
  const c = Game.open('1-2345'), p = perfect(c);
  assert.equal(Game.score(c, { ...p, claims: p.claims.map((v) => !v) }).sum, 80);
  assert.equal(Game.score(c, { ...p, done: ['kleur'], marks: { kleur: 0 }, totals: [0] }).points.choice, 0);
});

test('a game saved by version 1.1 keeps its total', () => {
  assert.deepEqual(Game.restore({ code: '1-ABCD', done: ['dna'], total: -2 }).totals, [-2]);
});

test('a saved game comes back, and damaged storage is ignored', () => {
  const p = { ...perfect(Game.open('5-ABCD')), sent: true };
  const back = Game.restore(JSON.parse(JSON.stringify(p)));
  assert.ok(back.sent);
  assert.deepEqual([back.done, back.marks, back.totals], [p.done, p.marks, p.totals]);
  for (const bad of [null, 1, {}, { code: '9-ABCD', done: [] }, { code: '1-ABCD', done: ['x'] }, { code: '1-ABCD', done: ['dna', 'dna'] }, { code: '1-ABCD', done: ['dna', 'glas', 'vezels'] }]) assert.equal(Game.restore(bad), null);
  assert.equal(Game.restore({ code: '1-ABCD', done: ['dna'], sent: true }).sent, false);
});

// ---------- own cases ----------
const copy = (i = 0, l = 0) => Own.copyOf(CASES[i], l);
const errors = (k) => Own.check(k).filter((x) => !x.tip).map((x) => `${x.path} ${x.key}`);

test('own cases: a copy of every built-in case is complete and plays the same', () => {
  CASES.forEach((base, i) => [0, 1].forEach((l) => {
    const k = copy(i, l);
    assert.ok(Own.check(k).every((x) => x.key === 'w_unsaid'), base.title[l]); // two tests give a chance in words
    const [key] = Game.useOwn([Own.compile(k)]), mine = Game.open(`${key}-2345`), open = Game.open(`${i + 1}-2345`);
    const real = { ...open, tests: [...open.tests].sort((x, y) => x.item - y.item) }; // the editor keeps the tests of one item together
    assert.equal(mine.title, base.title[l]);
    mine.tests.forEach((x, n) => { assert.equal(x.item, real.tests[n].item); x.out.forEach((o, m) => [0, 1].forEach((h) => assert.ok(Math.abs(o[h] - real.tests[n].out[m][h]) < 1e-12))); });
    assert.equal(Math.round(Game.planWorth(mine, Game.bestPlan(mine).ids) * 1e6), Math.round(Game.planWorth(real, Game.bestPlan({ ...real, result: Object.fromEntries(real.tests.map((x, n) => [x.id, mine.result[`t${n + 1}`]])) }).ids) * 1e6));
    codes(key, 10).forEach((code) => { const c = Game.open(code); assert.equal(Game.score(c, perfect(c)).sum, 100, code); assert.ok(Game.restore({ ...perfect(c), sent: true }).sent); });
  }));
  Game.useOwn([]);
});

test('own cases: a file brings back the same case and code, and an edit changes the code', () => {
  const k = copy(5), back = Own.unpack(Own.pack(k));
  assert.deepEqual(back, k);
  assert.deepEqual(Own.clean(back), back);
  const [a, b] = Game.useOwn([Own.compile(k), Own.compile(back)]);
  assert.equal(a, b);
  assert.equal(Game.readCode(`${a.toLowerCase()} k7pm`), `${a}-K7PM`);
  back.title += '!';
  assert.notEqual(Game.useOwn([Own.compile(back)])[0], a);
  assert.equal(Game.readCode(`${a}-K7PM`), null);
  Game.useOwn([]);
  // Files are shared between students: a change here means that shared codes no longer fit shared files.
  assert.equal(Game.useOwn([Own.compile(copy(0))])[0], '7DR8');
  Game.useOwn([]);
});

test('own cases: other files are refused, and damaged ones never break the rules', () => {
  for (const s of ['', 'x', 'null', '[]', '{}', '{"type":"forensic-case-game","version":1}', '{"type":"other","version":1,"case":{}}']) assert.throws(() => Own.unpack(s), /f_other/, s);
  assert.throws(() => Own.unpack('{"type":"forensic-case-game","version":2,"case":{}}'), /f_newer/);
  const bad = [null, 5, 'x', [], {}, -1, 1e99, NaN, '__proto__', [null, {}], { length: 3 }];
  const swap = (v, n) => { // puts something odd at place n of the tree
    let count = 0;
    const go = (x) => (count++ === n ? bad[n % bad.length] : Array.isArray(x) ? x.map(go) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([a, b]) => [a, go(b)])) : x);
    return go(v);
  };
  for (let n = 0; n < 400; n++) {
    const k = Own.clean(swap(copy(n % 6), n));
    if (!Own.ready(k)) continue;
    const c = Game.open(`${Game.useOwn([Own.compile(k)])[0]}-2345`);
    assert.equal(Game.score(c, perfect(c)).sum, 100, String(n));
  }
  for (const x of bad) assert.ok(!Own.ready(Own.clean(x)));
  Game.useOwn([]);
});

test('own cases: the check finds every mistake', () => {
  const after = (edit) => { const k = copy(); edit(k); return errors(k); };
  assert.ok(errors(Own.blank()).length > 8);
  assert.deepEqual(after((k) => { k.title = ' '; }), ['title e_empty']);
  assert.deepEqual(after((k) => { k.tests[1].out[0].a = 80; }), ['tests.1.out.0.a e_sum']);
  assert.deepEqual(after((k) => { k.tests[1].out[1].b = 0; }), ['tests.1.out.1.b e_zero']);
  assert.deepEqual(after((k) => { k.tests[0].needs = ['t2']; k.tests[1].needs = ['t1']; }), ['tests.0.needs e_circle', 'tests.1.needs e_circle']);
  assert.deepEqual(after((k) => { k.tests[5].cost = 2000; }), ['tests.5.cost e_dear']);
  assert.deepEqual(after((k) => { k.tests[1].needs = ['t1']; k.items[0].amount = 1; }), ['tests.1.use e_sample']);
  assert.deepEqual(after((k) => { k.tests[1].needs = ['t1']; k.tests[0].harms = ['t2']; }), ['tests.1.needs e_harm']);
  assert.deepEqual(after((k) => { k.sources[0].url = 'javascript:alert(1)'; }), ['sources.0.url e_url']);
  assert.deepEqual(after((k) => { k.tests.forEach((x) => x.out.forEach((o) => { o.b = o.a; })); }), ['tests.0.out.0.a e_useless']);
  const tips = (edit) => { const k = copy(); k.tests.splice(5, 1); k.items.splice(3, 1); edit(k); return Own.check(k).map((x) => `${x.path} ${x.key} ${x.vars.list ?? ''}`.trim()); };
  assert.deepEqual(tips((k) => { k.budget = 5000; }), ['budget w_budget']);
  assert.deepEqual(tips((k) => { k.tests[2].info = 'Bij 65 van de 100.'; }), ['tests.2.info w_unsaid 1,99']);
  assert.deepEqual(tips((k) => { k.tests[2].out[0].b = 32; k.tests[2].out[1].b = 68; k.tests[2].info = '65 en 32'; }), ['tests.2.out.0.a w_edge', 'tests.2.out.1.a w_edge']);
  assert.deepEqual(tips((k) => { k.tests[2].out[0].b = 0.01; k.tests[2].out[1].b = 99.99; k.tests[2].info = '65 van de 100, en 1 van de 10.000'; }), []);
});

test('weighing: a ratio of exactly 10 is not lost in rounding, and a full case is worked out quickly', () => {
  for (const [a, b] of [[70, 7], [60, 6], [30, 3], [20, 0.2]]) assert.equal(Game.stepOf((a / 100) / (b / 100)), a / b === 10 ? 2 : 3);
  const k = copy(1), x = k.tests[0];
  k.tests = Array.from({ length: 12 }, (_, i) => ({ ...x, id: `t${i + 1}`, item: 1, group: 0, cost: 10 }));
  k.items = [k.items[1]]; k.tests.forEach((o) => { o.item = 0; });
  const c = Game.open(`${Game.useOwn([Own.compile(Own.clean(k))])[0]}-2345`), start = performance.now();
  assert.equal(Game.bestPlan(c).ids.length, 12);
  assert.ok(performance.now() - start < 2000);
  Game.useOwn([]);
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
  const source = read('index.html') + read('app.js') + read('editor.js') + read('kit.js');
  for (const [, k] of source.matchAll(/(?:data-t="|\bt\(')(\w+)["']/g)) if (!k.endsWith('_')) assert.ok(k in TEXT.nl || k in KIT_TEXT.nl, k);
});

test('every element that the code asks for is on the page', () => {
  const html = read('index.html');
  for (const [, id] of (read('app.js') + read('editor.js') + read('kit.js')).matchAll(/\$\('([\w-]+)'\)/g)) if (!['hint'].includes(id)) assert.ok(html.includes(`id="${id}"`), id); // for tools with a drop area
});

test('the build is one file that loads nothing from elsewhere', () => {
  execFileSync(process.execPath, [`${__dirname}/build.js`]);
  const html = read(`dist/${TOOL.file}`);
  assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href="(?!data:)|@import/);
});
