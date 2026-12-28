'use strict';
// Cases made with the editor, without a screen. They come out of files and browser storage, so nothing in them is trusted.
// Shape: { title, field, story, h: [2 texts], budget, items: [{ name, text, amount }],
//   tests: [{ id, item, cost, use, name, info, why, needs: [id], harms: [id], onlyIf: { test, out } | null, group, out: [{ a, b, text }] }],
//   claims: [{ right, text, why }], sources: [{ title, url }] }
// a and b are chances of 100 under hypothesis 1 and 2. A number that is not filled in yet is null.
globalThis.Own = (() => {
  const TYPE = 'forensic-case-game', VERSION = 1;
  const MAX = { items: 8, tests: 12, out: 6, claims: 10, sources: 10, line: 160, text: 1500, bytes: 1e6 };

  const list = (v, max) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').slice(0, max) : []);
  const line = (v) => (typeof v === 'string' ? v.replace(/\s/g, ' ').slice(0, MAX.line) : '');
  const text = (v) => (typeof v === 'string' ? v.slice(0, MAX.text) : '');
  const amount = (v, max) => (typeof v === 'number' && v >= 0 && v <= max ? v : null);
  const whole = (v, max) => (Number.isInteger(v) ? amount(v, max) : null);
  const newOut = () => ({ a: null, b: null, text: '' });
  const newTest = (item) => ({ id: `new${Math.random()}`, item, cost: null, use: 1, name: '', info: '', why: '', needs: [], harms: [], onlyIf: null, group: 0, out: [newOut(), newOut()] });
  const newItem = () => ({ name: '', text: '', amount: 0 });
  const newClaim = (right) => ({ right, text: '', why: '' });
  const blank = () => clean({ budget: 1000, items: [newItem()], tests: [newTest(0)], claims: [newClaim(true), newClaim(false)] });

  /** Turns anything into a case with the right shape. Tests are numbered again: t1, t2, ... */
  function clean(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const items = list(r.items, MAX.items).map((x) => ({ name: line(x.name), text: text(x.text), amount: whole(x.amount, 9) ?? 0 }));
    const kept = list(r.tests, MAX.tests).filter((x) => Number.isInteger(x.item) && items[x.item]).sort((x, y) => x.item - y.item);
    const ids = new Map(kept.map((x, i) => [x.id, `t${i + 1}`]));
    const refs = (v, own) => [...new Set((Array.isArray(v) ? v : []).filter((id) => ids.has(id) && id !== own).map((id) => ids.get(id)))].sort();
    const tests = kept.map((x) => {
      const before = x.onlyIf && kept.find((o) => o.id === x.onlyIf.test && o !== x), out = whole(x.onlyIf?.out, MAX.out);
      return {
        id: ids.get(x.id), item: x.item, cost: whole(x.cost, 1e6), use: whole(x.use, 9) ?? 0, name: line(x.name), info: text(x.info), why: text(x.why),
        needs: refs(x.needs, x.id), harms: refs(x.harms, x.id), onlyIf: before && out !== null && out < list(before.out, MAX.out).length ? { test: ids.get(before.id), out } : null, group: whole(x.group, 3) ?? 0,
        out: list(x.out, MAX.out).map((o) => ({ a: amount(o.a, 100), b: amount(o.b, 100), text: text(o.text) })),
      };
    });
    return {
      title: line(r.title), field: line(r.field), story: text(r.story), h: [0, 1].map((i) => text(r.h?.[i])), budget: whole(r.budget, 1e6), items, tests,
      claims: list(r.claims, MAX.claims).map((x) => ({ right: x.right === true, text: text(x.text), why: text(x.why) })),
      sources: list(r.sources, MAX.sources).map((x) => ({ title: line(x.title), url: line(x.url) })),
    };
  }

  /** The same case in the shape that game.js plays. */
  function compile(k) {
    const s = (v) => v.trim();
    return {
      own: true, title: s(k.title), field: s(k.field), story: s(k.story), h: k.h.map(s), budget: k.budget,
      items: k.items.map((x) => ({ name: s(x.name), text: s(x.text), ...(x.amount ? { amount: x.amount } : {}) })),
      tests: k.tests.map((x) => ({
        id: x.id, item: x.item, cost: x.cost, name: s(x.name), info: s(x.info), why: s(x.why), out: x.out.map((o) => [o.a / 100, o.b / 100, s(o.text)]),
        ...(k.items[x.item].amount && x.use ? { use: x.use } : {}), ...(x.needs.length ? { needs: x.needs } : {}), ...(x.harms.length ? { harms: x.harms } : {}),
        ...(x.onlyIf ? { onlyIf: [x.onlyIf.test, x.onlyIf.out] } : {}), ...(x.group ? { group: x.group } : {}),
      })),
      claims: k.claims.map((x) => [x.right, s(x.text), s(x.why)]),
      sources: k.sources.map((x) => [s(x.title), s(x.url)]),
    };
  }

  /** A case of the game itself as a starting point, in one language. */
  function copyOf(base, l) {
    const p = (n) => Number((n * 100).toPrecision(12)), groups = [...new Set(base.tests.map((x) => x.group).filter(Boolean))];
    return clean({
      title: base.title[l], field: base.field[l], story: base.story[l], h: base.h.map((x) => x[l]), budget: base.budget,
      items: base.items.map((x) => ({ name: x.name[l], text: x.text[l], amount: x.amount })),
      tests: base.tests.map((x) => ({ ...x, name: x.name[l], info: x.info[l], why: x.why[l], group: groups.indexOf(x.group) + 1, onlyIf: x.onlyIf && { test: x.onlyIf[0], out: x.onlyIf[1] }, out: x.out.map(([a, b, y]) => ({ a: p(a), b: p(b), text: y[l] })) })),
      claims: base.claims.map(([right, x, why]) => ({ right, text: x[l], why: why[l] })),
      sources: base.sources.map((x) => ({ title: SOURCES[x][0], url: SOURCES[x][1] })),
    });
  }

  const isLink = (s) => { try { return /^https?:$/.test(new URL(s).protocol); } catch { return false; } };
  /** The chances that a player cannot find in the explanation. One per hypothesis may be missing: it follows from the rest. */
  function unsaid(x) {
    const said = [...x.info.replace(/(?<![\d.,])([1-9]\d{0,2})[.,\u00a0 ](?=\d{3}(?!\d))/g, '$1').matchAll(/\d+(?:[.,]\d+)?/g)].map((m) => Number(m[0].replace(',', '.')));
    const has = (n) => said.some((s) => // 1 in 50 counts as 2 of 100
      Math.abs(s - n) < 1e-9 || (s > 0 && s !== 100 && Math.abs(100 / s / n - 1) < 0.01));
    return [...new Set(['a', 'b'].flatMap((h) => { const no = x.out.map((o) => o[h]).filter((n) => n !== null && !has(n)); return no.length > 1 ? no : []; }))];
  }

  /** Everything that is wrong: { path, key, vars, tip }. A case without problems that are not tips can be played. */
  function check(k) {
    const found = [], add = (path, key, vars = {}) => found.push({ path, key, vars, tip: false }), tip = (path, key, vars = {}) => found.push({ path, key, vars, tip: true });
    const need = (path, v) => { if (!v.trim()) add(path, 'e_empty'); };
    need('title', k.title); need('story', k.story); need('h.0', k.h[0]); need('h.1', k.h[1]);
    if (!k.budget) add('budget', 'e_number');
    if (!k.items.length) add('addItem', 'e_items');
    k.items.forEach((x, i) => { need(`items.${i}.name`, x.name); if (!k.tests.some((o) => o.item === i)) add(`items.${i}.name`, 'e_noTest'); });
    const byId = Object.fromEntries(k.tests.map((x) => [x.id, x]));
    // Every test that must come before this one, or null when they wait for each other.
    const before = (id, path = []) => {
      if (path.includes(id)) return null;
      const x = byId[id], all = new Set();
      for (const n of [...x.needs, ...(x.onlyIf ? [x.onlyIf.test] : [])]) { const more = before(n, [...path, id]); if (!more) return null; all.add(n); more.forEach((m) => all.add(m)); }
      return all;
    };
    k.tests.forEach((x, i) => {
      const p = `tests.${i}`;
      need(`${p}.name`, x.name); need(`${p}.info`, x.info);
      if (x.cost === null) add(`${p}.cost`, 'e_number');
      if (x.out.length < 2) add(`${p}.addOut`, 'e_results');
      x.out.forEach((o, n) => {
        need(`${p}.out.${n}.text`, o.text);
        for (const h of ['a', 'b']) if (!o[h]) add(`${p}.out.${n}.${h}`, o[h] === 0 ? 'e_zero' : 'e_chance');
      });
      const filled = x.out.length > 1 && x.out.every((o) => o.a && o.b);
      if (filled) {
        ['a', 'b'].forEach((h, n) => { const sum = x.out.reduce((s, o) => s + o[h], 0); if (Math.abs(sum - 100) > 1e-6) add(`${p}.out.0.${h}`, 'e_sum', { h: n + 1, n: Number(sum.toFixed(6)) }); });
        x.out.forEach((o, n) => { const size = Math.max(o.a / o.b, o.b / o.a), edge = [2, 10, 100].find((e) => Math.max(size / e, e / size) < 1.15); if (edge) tip(`${p}.out.${n}.a`, 'w_edge', { n: n + 1, edge }); });
        const no = x.out.some((o) => o.a !== o.b) ? unsaid(x) : []; // equal chances can be told in words
        if (x.info.trim() && no.length) tip(`${p}.info`, 'w_unsaid', { list: no });
      }
      const first = before(x.id), chain = first && [...first, x.id].map((id) => byId[id]);
      if (!first) add(`${p}.needs`, 'e_circle');
      else {
        if (k.budget && chain.reduce((s, o) => s + (o.cost ?? 0), 0) > k.budget) add(`${p}.cost`, 'e_dear');
        const left = k.items[x.item].amount;
        if (left && chain.reduce((s, o) => s + (o.item === x.item ? o.use : 0), 0) > left) add(`${p}.use`, 'e_sample');
        if ([...first].some((id) => byId[id].harms.includes(x.id))) add(`${p}.needs`, 'e_harm');
      }
      if (!x.why.trim()) tip(`${p}.why`, 'w_why');
    });
    if (k.tests.length && k.tests.every((x) => x.out.length > 1 && x.out.every((o) => o.a && o.b && Math.abs(o.a / o.b - 1) < 1e-9))) add('tests.0.out.0.a', 'e_useless');
    if (k.budget && k.tests.length && k.tests.every((x) => x.cost !== null) && k.tests.reduce((s, x) => s + x.cost, 0) <= k.budget) tip('budget', 'w_budget');
    if (!k.claims.length) add('addClaim', 'e_claims');
    k.claims.forEach((x, i) => { need(`claims.${i}.text`, x.text); if (x.text.trim() && !x.why.trim()) tip(`claims.${i}.why`, 'w_why'); });
    if (k.claims.length > 1 && k.claims.every((x) => x.right === k.claims[0].right)) tip('claims.0.text', 'w_same');
    k.sources.forEach((x, i) => { need(`sources.${i}.title`, x.title); if (!isLink(x.url.trim())) add(`sources.${i}.url`, 'e_url'); });
    return found;
  }
  const ready = (k) => check(k).every((x) => x.tip);

  const pack = (k) => JSON.stringify({ type: TYPE, version: VERSION, case: clean(k) }, null, 1);
  /** Reads a case file. Throws an error whose message is the key of the text to show. */
  function unpack(s) {
    let d;
    try { d = JSON.parse(s.replace(/^\uFEFF/, '')); } catch { throw new Error('f_other'); }
    if (d?.type !== TYPE || !d.case || typeof d.case !== 'object') throw new Error('f_other');
    if (!(d.version <= VERSION)) throw new Error('f_newer');
    return clean(d.case);
  }
  const fileName = (k, fallback) => `${k.title.normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').slice(0, 50).toLowerCase() || fallback}.json`;
  return { MAX, blank, newItem, newTest, newOut, newClaim, clean, compile, copyOf, check, ready, pack, unpack, fileName };
})();
