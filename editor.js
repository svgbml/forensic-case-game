'use strict';
// The case editor. Every change is stored at once. own.js says what is still missing; app.js calls openEditor and renderEditor.
let draft, draftId;
let live = [];  // small updates after typing, for texts that depend on other fields
let undo = null; // the case as it was before the last removal

function makeCase(data) { const id = newId(); if (storeOwn(id, data)) openEditor(id); else ownSays(t('f_full')); }
function openEditor(id) {
  syncOwn();
  draftId = id;
  draft = own.find((x) => x.id === id).data;
  undo = null;
  show('edit');
}

function keep(show = true) {
  $('editUndo').replaceChildren(...(storeOwn(draftId, draft) ? [] : [t('f_full')]));
  if (show) refresh();
}
const redraw = () => { keep(false); renderEditor(); };
/** For adding and removing parts: draws the form again and puts the cursor at a path. */
function change(edit, path, removed) {
  undo = removed ? structuredClone(draft) : null;
  edit();
  draft = Own.clean(draft);
  redraw();
  if (removed) $('editUndo').replaceChildren(t('partGone'), ' ', el('button', { type: 'button', className: 'plain', onclick: () => { if (undo) { draft = undo; undo = null; redraw(); } } }, t('undo')));
  if (path) jump(path);
}
function jump(path) {
  const e = $('form').querySelector(`[data-path="${path}"]`);
  if (!e) return;
  for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
  e.focus({ preventScroll: true });
  e.scrollIntoView({ block: 'center' });
}

// ---------- fields ----------
const mark = (e, path) => { e.dataset.path = path; return e; };
function field(label, path, obj, key, { area, hint, className } = {}) {
  const input = el(area ? 'textarea' : 'input', { value: obj[key], maxLength: area ? Own.MAX.text : Own.MAX.line, oninput: () => { obj[key] = input.value; keep(); } });
  if (area) input.rows = area;
  return el('label', { className: `field ${className ?? ''}` }, el('span', {}, label), ...(hint ? [el('small', {}, hint)] : []), mark(input, path));
}
const written = (n) => (n === null ? '' : lang === 'nl' ? String(n).replace('.', ',') : String(n));
const readEuro = (s) => { const n = Kit.number(s.trim().replace(/^€\s*/, '').replace(/^(\d{1,3})((?:[., ]\d{3})+)$/, (_, a, b) => a + b.replace(/\D/g, ''))); return Number.isInteger(n) && n >= 0 && n <= 1e6 ? n : null; };
const readChance = (s) => { const n = Kit.number(s.replace('%', '')); return n !== null && n >= 0 && n <= 100 ? n : null; };
function numberField(label, path, obj, key, read, className = '') {
  const input = el('input', { value: written(obj[key]), inputMode: 'decimal', autocomplete: 'off', oninput: () => { obj[key] = read(input.value); input.setAttribute('aria-invalid', obj[key] === null && input.value.trim() !== ''); keep(); } });
  return el('label', { className: `field number ${className}` }, el('span', {}, label), mark(input, path));
}
function choice(label, path, options, value, pick) { // options: [value, function that gives the text]
  const select = el('select', { onchange: () => { pick(select.value); keep(); } }, ...options.map(([v, text]) => { const o = el('option', { value: v }); live.push(() => { o.textContent = text(); }); return o; }));
  select.value = value;
  return el('label', { className: 'field' }, el('span', {}, label), mark(select, path));
}
function ticks(label, path, x, key) { // which other tests
  const others = draft.tests.filter((o) => o !== x);
  return mark(el('fieldset', { className: 'field', tabIndex: -1 }, el('legend', {}, label), ...others.map((o) => {
    const text = el('span');
    live.push(() => { text.textContent = testName(o); });
    return el('label', { className: 'check' }, el('input', { type: 'checkbox', checked: x[key].includes(o.id), onchange: (e) => { x[key] = e.target.checked ? [...x[key], o.id].sort() : x[key].filter((id) => id !== o.id); keep(); } }), text);
  })), path);
}
const button = (text, onclick, path, className = '') => { const b = el('button', { type: 'button', className, onclick }, text); return path ? mark(b, path) : b; };
const testNo = (x) => draft.tests.filter((o) => o.item === x.item).indexOf(x) + 1;
const testName = (x) => x.name.trim() || t('testAt', { item: x.item + 1, n: testNo(x) });

// ---------- the form ----------
function renderEditor() {
  live = [];
  const open = new Set([...$('form').querySelectorAll('details[open]')].map((d) => d.dataset.key)), k = draft;
  $('form').replaceChildren(
    el('div', { className: 'sheet' },
      field(t('f1_title'), 'title', k, 'title'), field(t('f1_field'), 'field', k, 'field', { hint: t('f1_fieldHint') }),
      field(t('f1_story'), 'story', k, 'story', { area: 5, hint: t('f1_storyHint') }),
      el('div', { className: 'pair' }, field(t('h1'), 'h.0', k.h, 0, { area: 2, className: 'one' }), field(t('h2'), 'h.1', k.h, 1, { area: 2, className: 'two' })),
      el('p', { className: 'info' }, t('hypHint')),
      numberField(t('f1_budget'), 'budget', k, 'budget', readEuro)),
    el('h2', {}, t('evidence')),
    ...k.items.map(itemForm),
    ...(k.items.length < Own.MAX.items ? [button(t('addItem'), () => change(() => { k.items.push(Own.newItem()); if (k.tests.length < Own.MAX.tests) k.tests.push(Own.newTest(k.items.length - 1)); }, `items.${k.items.length}.name`), 'addItem')] : []),
    el('h2', {}, t('claimsForm')), el('p', {}, t('claimsHint')),
    ...k.claims.map((x, i) => el('div', { className: 'sheet part' },
      field(t('claimAt', { n: i + 1 }), `claims.${i}.text`, x, 'text', { area: 2 }),
      choice(t('claimsTitle'), `claims.${i}.right`, [['yes', () => t('yes')], ['no', () => t('no')]], x.right ? 'yes' : 'no', (v) => { x.right = v === 'yes'; }),
      field(t('why'), `claims.${i}.why`, x, 'why', { area: 2 }),
      button(t('removeClaim'), () => change(() => k.claims.splice(i, 1), null, true), null, 'plain'))),
    ...(k.claims.length < Own.MAX.claims ? [button(t('addClaim'), () => change(() => k.claims.push(Own.newClaim(true)), `claims.${k.claims.length}.text`), 'addClaim')] : []),
    el('h2', {}, t('sources')), el('p', {}, t('sourcesHint')),
    ...k.sources.map((x, i) => el('div', { className: 'sheet part pair' }, field(t('sourceTitle'), `sources.${i}.title`, x, 'title'), field(t('sourceUrl'), `sources.${i}.url`, x, 'url'),
      button(t('removeSource'), () => change(() => k.sources.splice(i, 1), null, true), null, 'plain'))),
    ...(k.sources.length < Own.MAX.sources ? [button(t('addSource'), () => change(() => k.sources.push({}), `sources.${k.sources.length}.title`))] : []));
  $('form').querySelectorAll('details').forEach((d) => { d.open = open.has(d.dataset.key); });
  refresh();
}
function itemForm(item, i) {
  const k = draft, tests = k.tests.filter((x) => x.item === i);
  return el('div', { className: 'sheet part' },
    el('div', { className: 'pair' }, field(t('itemAt', { n: i + 1 }), `items.${i}.name`, item, 'name'), field(t('itemText'), `items.${i}.text`, item, 'text')),
    choice(t('amount'), `items.${i}.amount`, [...Array(10).keys()].map((n) => [n, () => (n ? t('amountN', { n }) : t('amount0'))]), item.amount, (v) => { item.amount = Number(v); }),
    ...tests.map(testForm),
    el('div', { className: 'row' },
      ...(k.tests.length < Own.MAX.tests ? [button(t('addTest'), () => { const at = k.tests.filter((x) => x.item <= i).length; change(() => k.tests.push(Own.newTest(i)), `tests.${at}.name`); })] : [el('p', { className: 'info' }, t('testsFull', { n: Own.MAX.tests }))]),
      button(t('removeItem'), () => change(() => { k.items.splice(i, 1); k.tests = k.tests.filter((x) => x.item !== i); k.tests.forEach((x) => { if (x.item > i) x.item--; }); }, null, true), null, 'plain')));
}
function testForm(x) {
  const k = draft, p = `tests.${k.tests.indexOf(x)}`, title = el('span'), sums = el('p', { className: 'sums' });
  live.push(() => { title.textContent = testName(x); });
  live.push(() => { sums.replaceChildren(...['a', 'b'].map((h, i) => { const n = Number(x.out.reduce((s, o) => s + (o[h] ?? 0), 0).toFixed(6)); return el('span', { className: n === 100 ? 'good' : 'bad' }, el('b', {}, t('sumOf', { h: i + 1, n: num(n, 6) }))); })); });
  const use = numberField(t('use'), `${p}.use`, x, 'use', (s) => (/^\d$/.test(s.trim()) ? Number(s) : null));
  live.push(() => { use.hidden = !k.items[x.item].amount; });
  const dropOut = (n) => change(() => {
    x.out.splice(n, 1);
    k.tests.forEach((o) => { if (o.onlyIf?.test !== x.id) return; if (o.onlyIf.out === n) o.onlyIf = null; else if (o.onlyIf.out > n) o.onlyIf.out--; });
  }, null, true);
  const outs = x.out.map((o, n) => {
    const verdict = el('p', { className: 'verdict' });
    live.push(() => {
      const step = o.a && o.b ? Game.stepOf(o.a / o.b) : null;
      verdict.className = `verdict ${step > 0 ? 'one' : step < 0 ? 'two' : ''}`;
      verdict.textContent = step === null ? '' : step ? t('verdict', { n: TICKS[Math.abs(step)], h: step > 0 ? 1 : 2 }) : t('verdict0');
    });
    return el('div', { className: 'out' }, field(t('resultAt', { n: n + 1 }), `${p}.out.${n}.text`, o, 'text'), numberField(t('ifH', { h: 1 }), `${p}.out.${n}.a`, o, 'a', readChance, 'one'), numberField(t('ifH', { h: 2 }), `${p}.out.${n}.b`, o, 'b', readChance, 'two'), verdict,
      ...(x.out.length > 2 ? [button(t('removeResult'), () => dropOut(n), null, 'plain')] : []));
  });
  const results = k.tests.filter((o) => o !== x).flatMap((o) => o.out.map((r, n) => [`${o.id} ${n}`, () => `${testName(o)}: ${r.text.trim() || t('resultAt', { n: n + 1 })}`]));
  const box = el('details', { className: 'editTest' }, el('summary', {}, title),
    el('div', { className: 'pair' }, field(t('testName'), `${p}.name`, x, 'name'), el('div', { className: 'pair' }, numberField(t('cost'), `${p}.cost`, x, 'cost', readEuro), use)),
    field(t('info'), `${p}.info`, x, 'info', { area: 3, hint: t('infoHint') }),
    el('h4', {}, t('resultsTitle')), el('p', { className: 'info' }, t('chanceHint')), ...outs, sums,
    ...(x.out.length < Own.MAX.out ? [button(t('addResult'), () => change(() => x.out.push(Own.newOut()), `${p}.out.${x.out.length}.text`), `${p}.addOut`)] : []),
    field(t('why'), `${p}.why`, x, 'why', { area: 2, hint: t('whyHint') }),
    ...(k.tests.length > 1 ? [el('details', { className: 'more' }, el('summary', {}, t('more')),
      ticks(t('needs'), `${p}.needs`, x, 'needs'), ticks(t('harms'), `${p}.harms`, x, 'harms'),
      choice(t('onlyIf'), `${p}.onlyIf`, [['', () => t('always')], ...results], x.onlyIf ? `${x.onlyIf.test} ${x.onlyIf.out}` : '', (v) => { const [test, out] = v.split(' '); x.onlyIf = v ? { test, out: Number(out) } : null; }),
      el('p', { className: 'info' }, t('onlyIfHint')),
      choice(t('group'), `${p}.group`, [0, 1, 2, 3].map((n) => [n, () => (n ? t('groupN', { n }) : t('group0'))]), x.group, (v) => { x.group = Number(v); }),
      el('p', { className: 'info' }, t('groupHint')))] : []),
    button(t('removeTest'), () => change(() => k.tests.splice(k.tests.indexOf(x), 1), null, true), null, 'plain'));
  box.dataset.key = p;
  box.querySelectorAll('.more').forEach((d) => { d.dataset.key = `${p} more`; });
  return box;
}

// ---------- what is still missing ----------
const PLACES = { title: 'f1_title', story: 'f1_story', budget: 'f1_budget', addItem: 'evidence', addClaim: 'claimsForm' };
const PARTS = { name: 'pName', info: 'info', why: 'why', cost: 'cost', use: 'use', needs: 'more', text: 'pText', url: 'sourceUrl', title: 'sourceTitle' };
function place(path) {
  const [a, i, b, n] = path.split('.');
  if (a === 'h') return t(i === '0' ? 'h1' : 'h2');
  if (PLACES[path]) return t(PLACES[path]);
  if (a === 'items') return t('itemAt', { n: Number(i) + 1 });
  if (a === 'claims') return b === 'why' ? `${t('claimAt', { n: Number(i) + 1 })}, ${t('why')}` : t('claimAt', { n: Number(i) + 1 });
  if (a === 'sources') return `${t('sources')} ${Number(i) + 1}, ${t(PARTS[b])}`;
  return `${testName(draft.tests[i])}, ${b === 'out' ? t('resultAt', { n: Number(n) + 1 }) : b === 'addOut' ? t('resultsTitle') : t(PARTS[b])}`;
}
function refresh() {
  live.forEach((f) => f());
  const all = Own.check(draft), needed = all.filter((x) => !x.tip), tips = all.filter((x) => x.tip);
  const say = ({ key, vars }) => t(key, { ...vars, ...(vars.list ? { list: vars.list.map((n) => num(n, 6)).join(', ') } : {}), ...(typeof vars.n === 'number' ? { n: num(vars.n, 6) } : {}) });
  const show = (title, list, max) => (list.length ? [el('h3', {}, title), el('ul', {}, ...list.slice(0, max).map((x) => el('li', {}, el('button', { type: 'button', className: 'plain', onclick: () => jump(x.path) }, place(x.path)), ' ', say(x)))), ...(list.length > max ? [el('p', {}, t('andMore', { n: list.length - max }))] : [])] : []);
  $('playOwn').disabled = needed.length > 0;
  $('problems').replaceChildren(...(needed.length ? [] : [el('p', { className: 'good' }, el('b', {}, t('canPlay'))), ...bestLine()]), ...show(t('needed', { n: needed.length }), needed, 6), ...show(t('tips'), tips, 4));
}
function bestLine() { // which tests a player should choose; with a follow-up test that depends on the results, so it is left out
  if (draft.tests.some((x) => x.onlyIf)) return [];
  const key = own.find((x) => x.id === draftId)?.key;
  if (!key) return []; // storing failed
  const best = Game.bestPlan(Game.open(`${key}-2222`));
  return [el('p', {}, t('bestIs', { tests: best.ids.map((id) => testName(draft.tests.find((x) => x.id === id))).join(', '), n: euro(best.cost) }))];
}
$('playOwn').onclick = () => { const x = own.find((o) => o.id === draftId); if (x?.key) begin(Game.newCode(x.key)); };
$('saveOwn').onclick = () => saveFile(draft);
