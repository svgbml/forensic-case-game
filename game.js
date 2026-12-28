'use strict';
// The rules, without a screen. A play is { code, done: [test id, ...], marks: { test id: step }, totals: [step per question], claims: [true/false, ...], sent }.
// Steps run from 3 (at least 100 times more probable if hypothesis 1 is true) through 0 to -3 (the same for hypothesis 2).
globalThis.Game = (() => {
  const DIGITS = '23456789ABCDEFGHJKMNPQRSTVWXYZ'; // nothing that is easily misread
  const POINTS = { choice: 30, marks: 35, total: 15, claims: 20 };
  const LIMITS = [2, 10, 100]; // borders of the NFI terms; everything above 100 is one step here

  const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  function random(seed) { // mulberry32
    let a = hash(seed);
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // The part before the dash names the case: 1 to 6, A or B for a case with linked scenes, or four characters made from the content of an own case.
  // So a code only opens an own case for someone who has exactly the same version of it.
  let own = new Map();
  function letters(seed) { const rnd = random(seed); return Array.from({ length: 4 }, () => DIGITS[Math.floor(rnd() * DIGITS.length)]).join(''); }
  /** Takes finished cases in the shape of CASES, and returns the key of each. */
  function useOwn(cases) { const keys = cases.map((k) => letters(JSON.stringify(k))); own = new Map(cases.map((k, i) => [keys[i], k])); return keys; }
  const PACK = 'AB';
  const baseOf = (key) => own.get(key) ?? (key.length === 1 ? CASES[key - 1] ?? PACKS[PACK.indexOf(key)] : undefined);
  const keyOf = (code) => code.split('-')[0];
  const newCode = (key, rnd = Math.random) => `${typeof key === 'number' ? key + 1 : key}-${Array.from({ length: 4 }, () => DIGITS[Math.floor(rnd() * DIGITS.length)]).join('')}`;
  function readCode(text) {
    const s = text.toUpperCase().replace(/[\s-]/g, ''), key = s.slice(0, -4), rest = s.slice(-4);
    const ok = baseOf(key) && rest.length === 4 && [...rest].every((c) => DIGITS.includes(c));
    return ok ? `${key}-${rest}` : null;
  }

  // The code fixes which hypothesis is true and what every test will show, whatever order they are done in.
  function open(code) {
    const key = keyOf(code), base = baseOf(key), pick = random(`${code} truth`)(), result = {};
    const questions = base.questions ?? [{ h: base.h }], truths = base.worlds ? base.worlds[Math.floor(pick * base.worlds.length)] : [pick < 0.5 ? 0 : 1];
    for (const t of base.tests) {
      let x = random(`${code} ${t.id}`)();
      const i = t.out.findIndex((o) => (x -= o[truths[t.q ?? 0]]) < 0);
      result[t.id] = i < 0 ? t.out.length - 1 : i;
    }
    return { ...base, code, key, questions, truths, result, test: Object.fromEntries(base.tests.map((t) => [t.id, t])) };
  }

  const spent = (c, done) => done.reduce((s, id) => s + c.test[id].cost, 0);
  const sampleLeft = (c, done, item) => c.items[item].amount - done.reduce((s, id) => s + (c.test[id].item === item ? c.test[id].use ?? 0 : 0), 0);
  const spoiledBy = (c, done, id) => done.slice(0, done.includes(id) ? done.indexOf(id) : undefined).find((d) => c.test[d].harms?.includes(id)) ?? null;
  /** Why a test cannot be ordered now: null when it can. */
  function blocked(c, done, id) {
    const t = c.test[id];
    if (done.includes(id)) return { why: 'done' };
    const first = [...(t.needs ?? []), ...(t.onlyIf ? [t.onlyIf[0]] : [])].find((n) => !done.includes(n));
    if (first) return { why: 'first', test: first };
    if (t.onlyIf && c.result[t.onlyIf[0]] !== t.onlyIf[1]) return { why: 'pointless', test: t.onlyIf[0] };
    if (t.notIf && c.result[t.notIf[0]] === t.notIf[1]) return { why: 'pointless', test: t.notIf[0] };
    if (t.use && sampleLeft(c, done, t.item) < t.use) return { why: 'sample' };
    if (spent(c, done) + t.cost > c.budget) return { why: 'money' };
    return null;
  }

  const ratio = (c, id) => { const [a, b] = c.test[id].out[c.result[id]]; return a / b; };
  function stepOf(lr) { const size = Math.max(lr, 1 / lr) * (1 + 1e-9), n = LIMITS.filter((x) => size >= x).length; return lr < 1 ? -n || 0 : n; }
  const valid = (c, done) => done.filter((id) => !spoiledBy(c, done, id));
  /** The tests that count towards the total: of a group only the strongest. */
  function counted(c, done) {
    const size = (id) => Math.abs(Math.log(ratio(c, id))), list = valid(c, done);
    return list.filter((id) => !c.test[id].group || !list.some((o) => o !== id && c.test[o].group === c.test[id].group && (size(o) > size(id) || (size(o) === size(id) && o < id))));
  }
  const about = (c, ids, q) => ids.filter((id) => (c.test[id].q ?? 0) === q);
  /** The questions that at least one valid test says something about. */
  const asked = (c, done) => c.questions.map((_, q) => q).filter((q) => about(c, valid(c, done), q).length);
  const totalRatio = (c, done, q = 0) => about(c, counted(c, done), q).reduce((p, id) => p * ratio(c, id), 1);

  // How much a test is expected to tell, before the result is known. Above a factor 1000 more does not count.
  const worth = (t) => t.out.reduce((s, [a, b]) => s + ((a + b) / 2) * Math.min(3, Math.abs(Math.log10(a / b))), 0);
  function planWorth(c, ids) {
    const groups = {};
    ids.forEach((id) => { const k = c.test[id].group ?? id; groups[k] = Math.max(groups[k] ?? 0, worth(c.test[id])); });
    return Object.values(groups).reduce((a, b) => a + b, 0);
  }
  /** The set of tests with the highest expected value that fits the budget and the samples, in an order that spoils nothing. */
  function bestPlan(c) {
    let best = { ids: [], worth: 0, cost: 0 };
    const seen = new Set(); // what can still be done depends on which tests are done, not on their order
    const visit = (done) => {
      const set = [...done].sort().join(' ');
      if (seen.has(set)) return;
      seen.add(set);
      const w = planWorth(c, valid(c, done)), cost = spent(c, done);
      if (w > best.worth + 1e-9 || (Math.abs(w - best.worth) < 1e-9 && cost < best.cost)) best = { ids: done, worth: w, cost };
      for (const t of c.tests) if (!blocked(c, done, t.id) && !spoiledBy(c, [...done, t.id], t.id)) visit([...done, t.id]);
    };
    visit([]);
    return best;
  }

  /** 1 when right, half when one step off. A ratio within a factor 1.5 of a border is right on both sides. */
  function near(mark, lr) {
    if ([lr, lr * 1.5, lr / 1.5].some((x) => stepOf(x) === mark)) return 1;
    return Math.abs(mark - stepOf(lr)) === 1 ? 0.5 : 0;
  }
  const exact = (mark, lr) => (mark === stepOf(lr) ? 1 : Math.abs(mark - stepOf(lr)) === 1 ? 0.5 : 0);
  function score(c, play) {
    const list = valid(c, play.done), best = bestPlan(c), open = asked(c, play.done);
    const part = {
      choice: best.worth ? Math.min(1, planWorth(c, list) / best.worth) : 0,
      marks: list.length ? list.reduce((s, id) => s + exact(play.marks[id], ratio(c, id)), 0) / list.length : 0,
      total: open.length ? open.reduce((s, q) => s + near(play.totals[q], totalRatio(c, play.done, q)), 0) / open.length : 0,
      claims: c.claims.filter(([right], i) => play.claims[i] === right).length / c.claims.length,
    };
    const points = Object.fromEntries(Object.entries(part).map(([k, v]) => [k, Math.round(v * POINTS[k])]));
    return { points, sum: Object.values(points).reduce((a, b) => a + b, 0), best };
  }
  /** Everything filled in? */
  const complete = (c, play) => play.done.length > 0 && valid(c, play.done).every((id) => Number.isInteger(play.marks[id])) && asked(c, play.done).every((q) => Number.isInteger(play.totals[q])) && c.claims.every((_, i) => typeof play.claims[i] === 'boolean');
  /** Checks a saved play, because the browser storage may hold anything. Returns null when it cannot be used. */
  function restore(p) {
    const code = p && typeof p.code === 'string' && readCode(p.code);
    if (!code || !Array.isArray(p.done)) return null;
    const c = open(code), done = [];
    for (const id of p.done) { if (!c.test[id] || blocked(c, done, id)) return null; done.push(id); }
    const step = (n) => (Number.isInteger(n) && Math.abs(n) <= 3 ? n : undefined);
    const play = { code, done, marks: {}, totals: c.questions.map((_, q) => step((Array.isArray(p.totals) ? p.totals : [p.total])[q])), // version 1.1 and older had one total
      claims: c.claims.map((_, i) => (typeof p.claims?.[i] === 'boolean' ? p.claims[i] : null)), view: p.view === 'report' && done.length ? 'report' : 'lab' };
    done.forEach((id) => { const m = step(p.marks?.[id]); if (m !== undefined) play.marks[id] = m; });
    play.sent = !!p.sent && complete(c, play);
    return play;
  }
  return { POINTS, newCode, readCode, useOwn, open, spent, sampleLeft, about, asked, spoiledBy, blocked, ratio, stepOf, valid, counted, totalRatio, worth, planWorth, bestPlan, score, complete, restore };
})();
