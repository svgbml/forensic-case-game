'use strict';
// The screen. kit.js supplies $, el, t, num, recall, remember and start; game.js has the rules.
let own = []; // the cases made with the editor: { id, data, key }, key only when the case can be played
syncOwn();
let play = Game.restore(recall('play')); // the case in progress, kept in this browser
let c = play && Game.open(play.code);
let screen = 'home', tried;

const L = (pair) => (typeof pair === 'string' ? pair : pair[lang === 'nl' ? 0 : 1]); // own cases have one language
const euro = (n) => num(n, 0);
const name = (id) => L(c.test[id].name);
const scoreText = (n) => t('scoreTitle', { n });
const says = (step) => t(`s${Math.abs(step)}`, { h: step < 0 ? 2 : 1 });
const save = () => remember('play', play);
const link = ([text, href]) => el('li', {}, el('a', { href, target: '_blank', rel: 'noreferrer' }, text));

// ---------- own cases ----------
// Each case has its own place in the storage, own:<id> = { at, case }. A tab that does not see the others can then never overwrite them.
function ownKey(id) { return `own:${id}`; }
function moveOld() { // version 1.1 kept all cases in one list
  const old = recall('own');
  if (Array.isArray(old) && old.every((x, at) => typeof x?.id !== 'string' || recall(ownKey(x.id)) || remember(ownKey(x.id), { at, case: x.case }))) localStorage.removeItem(`${TOOL.id}:own`);
}
function syncOwn() { // reads the storage again, because another tab may have changed it
  const start = `${TOOL.id}:own:`;
  let keys = [];
  try { moveOld(); keys = Object.keys(localStorage).filter((k) => k.startsWith(start)); } catch { /* the browser blocks storage */ }
  own = keys.map((k) => { const x = recall(k.slice(TOOL.id.length + 1), {}); return { id: k.slice(start.length), at: Number(x.at) || 0, data: Own.clean(x.case) }; }).sort((x, y) => x.at - y.at || (x.id < y.id ? -1 : 1));
  const done = own.filter((x) => Own.ready(x.data));
  Game.useOwn(done.map((x) => Own.compile(x.data))).forEach((key, i) => { done[i].key = key; });
}
function storeOwn(id, data, at = own.find((x) => x.id === id)?.at ?? Date.now()) {
  const ok = remember(ownKey(id), { at, case: data });
  syncOwn();
  return ok;
}
function dropOwn(id) { localStorage.removeItem(`${TOOL.id}:${ownKey(id)}`); syncOwn(); }
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (n) => n.toString(16).padStart(2, '0')).join('');
const titleOf = (k) => k.title.trim() || t('untitled');
const saveFile = (k) => download(Own.fileName(k, t('fileFallback')), Own.pack(k), 'application/json');

// ---------- the scale: a photo scale with seven boxes, hypothesis 1 on the left ----------
const STEPS = [3, 2, 1, 0, -1, -2, -3], TICKS = { 3: '> 100', 2: '10–100', 1: '2–10', 0: '1–2' };
let scales = 0;
function scale(legend, value, pick, right) {
  const now = right !== undefined && value !== right ? t('youSaid', { text: says(value) }) : Number.isInteger(value) ? says(value) : t('pick');
  const line = el('p', { className: 'says' }, now), group = `scale${scales++}`;
  const boxes = STEPS.map((step) => {
    const input = el('input', { type: 'radio', name: group, checked: step === value, disabled: right !== undefined, onchange: () => { line.textContent = says(step); pick(step); } });
    input.setAttribute('aria-label', says(step));
    const box = el('label', {}, input, el('i'), el('span', {}, TICKS[Math.abs(step)]));
    if (step === right) { box.className = 'right'; box.append(el('b', {}, t('right'))); }
    return box;
  });
  return el('fieldset', { className: 'scale' }, el('legend', { className: 'hide' }, legend),
    el('div', { className: 'ends' }, el('span', { className: 'one' }, t('h1')), el('span', { className: 'two' }, t('h2'))), el('div', { className: 'boxes' }, ...boxes), line);
}

// ---------- screens ----------
function render() { // called at the start and after a change of language
  for (const id of ['home', 'case', 'edit']) $(id).hidden = screen !== id;
  $('clear').hidden = screen === 'home';
  $('aboutSources').replaceChildren(...Object.values(SOURCES).map(link));
  if (screen === 'home') return renderHome();
  if (screen === 'edit') return renderEditor();
  $('title').textContent = L(c.title);
  $('caseCode').textContent = t('caseCode', { code: c.code });
  $('copy').textContent = t('copy');
  $('editThis').hidden = !c.own;
  $('story').textContent = L(c.story);
  $('questions').replaceChildren(...c.questions.map((x, q) => el('div', {}, ...(c.scenes ? [el('h2', {}, questionName(q))] : []), pairOf(q))));
  const lab = play.view === 'lab' && !play.sent;
  $('lab').hidden = !lab;
  $('report').hidden = lab;
  $('questions').hidden = !!c.scenes && !lab; // the report repeats them per question
  $('packNote').hidden = !c.scenes || !lab;
  if (lab) renderLab(); else renderReport();
}

const questionName = (q) => t('questionAt', { n: q + 1, name: L(c.questions[q].name) });
const pairOf = (q) => el('dl', { className: 'hyp' }, ...c.questions[q].h.map((x, i) => el('div', { className: i ? 'two' : 'one' }, el('dt', {}, t(i ? 'h2' : 'h1')), el('dd', {}, L(x)))));
/** What newCode needs for another course of this case, and the name under which the best score is kept. */
const caseKey = () => (/^\d$/.test(c.key) ? c.key - 1 : c.key);

function renderHome() {
  syncOwn();
  play = play && Game.restore(play); // its case may have been changed or removed
  c = play && Game.open(play.code);
  const going = play && !play.sent && play.done.length;
  $('example').textContent = going ? t('resume', { title: L(c.title) }) : t('example');
  $('tryScale').replaceChildren(scale(t('tryTitle'), tried, (s) => { tried = s; renderTry(); }));
  renderTry();
  const best = recall('best', {});
  renderOwn(best);
  const row = (k, i, sign) => el('li', {}, el('button', { type: 'button', onclick: () => begin(Game.newCode(i)) },
    el('span', { className: 'tent' }, sign),
    el('span', { className: 'what' }, el('strong', {}, L(k.title)), el('span', {}, L(k.field))),
    el('span', { className: 'facts' }, el('span', {}, t('budgetOf', { n: euro(k.budget) })), el('span', {}, best[i] === undefined ? t('never') : t('best', { n: best[i] })))));
  $('cases').replaceChildren(...CASES.map((k, i) => row(k, i, String(i + 1))));
  $('packs').replaceChildren(...PACKS.map((k, i) => row(k, 'AB'[i], 'AB'[i])));
  const played = [...CASES.map((k, i) => [k, i]), ...PACKS.map((k, i) => [k, 'AB'[i]])].filter(([, i]) => best[i] !== undefined); // not the person's own cases
  showProgress($('packs'), played.map(([k, i]) => [...k.title, best[i], 100]), true);
}
function renderOwn(best) {
  $('ownCases').hidden = !own.length;
  $('ownCases').replaceChildren(...own.map((x) => el('li', {},
    el('button', { type: 'button', className: 'open', onclick: () => (x.key ? begin(Game.newCode(x.key)) : openEditor(x.id)) },
      el('span', { className: 'what' }, el('strong', {}, titleOf(x.data)), el('span', {}, x.key ? x.data.field : t('unfinished'))),
      ...(x.key ? [el('span', { className: 'facts' }, el('span', {}, t('budgetOf', { n: euro(x.data.budget) })), el('span', {}, best[x.key] === undefined ? t('never') : t('best', { n: best[x.key] })))] : [])),
    el('div', { className: 'row' },
      el('button', { type: 'button', onclick: () => openEditor(x.id) }, t('edit')),
      el('button', { type: 'button', onclick: () => saveFile(x.data) }, t('saveFile')),
      el('button', { type: 'button', onclick: () => {
        dropOwn(x.id);
        renderHome();
        ownSays(t('removed', { title: titleOf(x.data) }), el('button', { type: 'button', className: 'plain', onclick: () => { storeOwn(x.id, x.data, x.at); renderHome(); ownSays(''); } }, t('undo')));
      } }, t('remove'))))));
  $('copyFrom').replaceChildren(el('option', { value: '' }, t('emptyCase')), ...CASES.map((k, i) => el('option', { value: i }, t('copyOf', { title: L(k.title) }))));
}
const ownSays = (...parts) => $('ownState').replaceChildren(...parts.flatMap((p) => [p, ' ']));
async function openFiles(files) {
  const says = [];
  for (const file of files) {
    try {
      if (file.size > Own.MAX.bytes) throw new Error('f_other');
      const data = Own.unpack(await readText(file)), same = own.some((x) => Own.pack(x.data) === Own.pack(data));
      if (!same && !storeOwn(newId(), data)) throw new Error('f_full');
      says.push(t(same ? 'f_same' : 'f_opened', { title: titleOf(data) }));
    } catch (e) { says.push(t(/^f_/.test(e.message) ? e.message : 'f_other', { file: file.name })); }
  }
  show('home');
  ownSays(...says);
  $('ownState').scrollIntoView({ block: 'center' });
}
function renderTry() { $('trySays').textContent = tried === undefined ? '' : t(tried === 2 ? 'tryRight' : 'tryWrong'); }

function begin(code) {
  play = Game.restore({ code, done: [] });
  c = Game.open(code);
  save();
  show('case');
}
function show(to) { screen = to; ownSays(''); render(); scrollTo(0, 0); }

function renderLab() {
  const left = c.budget - Game.spent(c, play.done);
  $('left').textContent = t('left', { n: euro(left) });
  $('ofBudget').textContent = t('ofBudget', { n: euro(c.budget) });
  $('meter').style.width = `${(100 * left) / c.budget}%`;
  $('toReport').disabled = !play.done.length;
  $('toReport').title = play.done.length ? '' : t('needOne');
  const itemRow = (item, i) => el('article', { className: 'item' },
    el('span', { className: 'tent' }, String(i + 1)),
    el('div', { className: 'about' }, el('h3', {}, L(item.name)), el('p', {}, L(item.text)),
      ...(item.amount ? [el('p', { className: 'amount' }, t('sample', { n: Game.sampleLeft(c, play.done, i), all: item.amount }))] : [])),
    el('div', { className: 'tests' }, ...c.tests.filter((x) => x.item === i).map(testRow)));
  const rows = c.items.map(itemRow);
  $('items').replaceChildren(...(c.scenes ? c.scenes.map((s, n) => el('section', { className: 'scene' }, el('h2', { id: `scene${n}`, tabIndex: -1 }, L(s.name)), el('p', {}, L(s.text)), ...rows.filter((_, i) => c.items[i].scene === n))) : rows));
  $('evidence').hidden = !!c.scenes;
  $('scenes').hidden = !c.scenes;
  $('scenes').replaceChildren(...(c.scenes ?? []).map((s, n) => {
    const all = c.tests.filter((x) => c.items[x.item].scene === n);
    return el('button', { type: 'button', className: 'plain', onclick: () => { const h = $(`scene${n}`); h.focus({ preventScroll: true }); h.scrollIntoView(); } }, t('sceneAt', { name: L(s.short), n: all.filter((x) => play.done.includes(x.id)).length, all: all.length }));
  }));
}
function testRow(x) {
  const block = Game.blocked(c, play.done, x.id), done = block?.why === 'done';
  const row = el('div', { className: done ? 'test done' : 'test' }, el('h4', {}, L(x.name)), ...(c.scenes ? [el('p', { className: 'asks' }, questionName(x.q))] : []), el('p', {}, L(x.info)));
  if (done) row.append(el('p', { className: 'result', id: `r-${x.id}`, tabIndex: -1 }, el('b', {}, t('result')), ' ', resultText(x.id)));
  else {
    row.append(el('div', { className: 'buy' }, el('button', { type: 'button', disabled: !!block, onclick: () => order(x.id) }, t('order', { n: euro(x.cost) })),
      el('span', {}, block ? t('b_' + block.why, { test: block.test ? name(block.test) : '' }) : x.use && c.items[x.item].amount > 1 ? t('uses') : '')));
  }
  return row;
}
const resultText = (id) => { const by = Game.spoiledBy(c, play.done, id); return by ? t('spoiled', { test: name(by) }) : L(c.test[id].out[c.result[id]][2]); };
function order(id) {
  if (Game.blocked(c, play.done, id)) return;
  play.done.push(id);
  save();
  renderLab();
  document.getElementById(`r-${id}`).focus({ preventScroll: true });
}

const chance = (p) => (p > 0.995 ? t('almostAll') : p >= 0.01 ? t('of100', { n: num(p * 100, 1) }) : t('ofMany', { n: num(1 / p, 0) }));
const rounded = (n) => num(Number(n.toPrecision(2)), 1);
function renderReport() {
  const sent = play.sent, list = Game.valid(c, play.done), counted = Game.counted(c, play.done);
  for (const id of ['toLab', 'reportText', 'sendBar']) $(id).hidden = sent;
  $('score').hidden = !sent;
  const finding = (id) => {
    const x = c.test[id], ok = list.includes(id), lr = Game.ratio(c, id), right = Game.stepOf(lr);
    const box = el('article', { className: 'sheet' }, el('h3', {}, L(x.name)), el('p', { className: 'result' }, resultText(id)));
    if (!ok) { if (sent && x.why) box.append(el('p', { className: 'why' }, L(x.why))); return box; }
    if (!sent) box.append(el('p', { className: 'info' }, L(x.info)));
    box.append(scale(L(x.name), play.marks[id], (s) => { play.marks[id] = s; changed(); }, sent ? right : undefined));
    if (sent) {
      const [a, b] = x.out[c.result[id]], big = Math.max(a, b), small = Math.min(a, b);
      if (play.marks[id] !== right) box.append(el('p', { className: 'fix' }, t('rightIs', { text: says(right) })));
      box.append(el('p', {}, t('calc', { a: chance(a), b: chance(b) }), ' ', t('calcRatio', { big: num(big * 100, 2), small: num(small * 100, 2), n: rounded(big / small) })), ...(x.why ? [el('p', { className: 'why' }, L(x.why))] : []));
      if (!counted.includes(id)) box.append(el('p', {}, t('grouped')));
    }
    return box;
  };
  const asked = Game.asked(c, play.done);
  const total = (q) => {
    const all = Game.totalRatio(c, play.done, q), step = Game.stepOf(all), title = c.scenes ? t('totalOf', { n: q + 1 }) : t('totalTitle');
    const box = el('div', { className: 'sheet total' }, el(c.scenes ? 'h3' : 'h2', {}, title), ...(sent ? [] : [el('p', {}, t('totalText'))]), scale(title, play.totals[q], (s) => { play.totals[q] = s; changed(); }, sent ? step : undefined));
    if (sent && play.totals[q] !== step) box.append(el('p', { className: 'fix' }, t('rightIs', { text: says(step) })));
    if (sent) box.append(el('p', {}, step ? t('totalCalc', { n: rounded(Math.max(all, 1 / all)), h: all > 1 ? 1 : 2 }) : t('totalEven')));
    return box;
  };
  $('findings').replaceChildren(...(c.scenes
    ? c.questions.map((_, q) => { const ids = Game.about(c, play.done, q); return el('section', { className: 'question' }, el('h2', {}, questionName(q)), pairOf(q), ...ids.map(finding), asked.includes(q) ? total(q) : el('p', {}, t('notAsked'))); })
    : [...play.done.map(finding), total(0)]));
  $('claims').replaceChildren(el('h2', {}, t('claimsTitle')), ...c.claims.map(([right, text, why], i) => {
    const options = [true, false].map((v) => el('label', {}, el('input', { type: 'radio', name: `claim${i}`, checked: play.claims[i] === v, disabled: sent, onchange: () => { play.claims[i] = v; changed(); } }), el('span', {}, t(v ? 'yes' : 'no'))));
    const set = el('fieldset', { className: 'claim' }, el('legend', {}, L(text)), el('div', { className: 'yesno' }, ...options));
    if (sent) set.append(el('p', { className: play.claims[i] === right ? 'good' : 'bad' }, el('b', {}, t(play.claims[i] === right ? 'claimRight' : 'claimWrong')), ' ', t(right ? 'mayYes' : 'mayNo'), ' ', L(why)));
    return set;
  }));
  $('after').replaceChildren();
  if (sent) renderScore(); else changed();
}
function changed() { // after every answer: save, and say how much is left
  save();
  const open = Game.valid(c, play.done).filter((id) => play.marks[id] === undefined).length + Game.asked(c, play.done).filter((q) => play.totals[q] === undefined).length + play.claims.filter((v) => v === null).length;
  // Without a valid result there is nothing to weigh, but the rest of the report can still be handed in.
  $('send').disabled = !Game.complete(c, play);
  $('todo').textContent = open ? t('todo', { n: open }) : t('ready');
}
function renderScore() {
  const { points, sum, best } = Game.score(c, play), odd = Game.asked(c, play.done).some((q) => Math.sign(Game.stepOf(Game.totalRatio(c, play.done, q))) === (c.truths[q] ? 1 : -1));
  $('score').replaceChildren(el('h2', {}, scoreText(sum)),
    el('dl', { className: 'points' }, ...Object.entries(points).map(([k, n]) => {
      const bar = el('i'); bar.style.width = `${(100 * n) / Game.POINTS[k]}%`;
      return el('div', {}, el('dt', {}, t('p_' + k)), el('dd', {}, el('span', { className: 'meter' }, bar), `${n} / ${Game.POINTS[k]}`));
    })),
    ...(c.scenes ? [el('p', {}, t('truths')), el('ul', {}, ...c.truths.map((h, q) => el('li', {}, `${questionName(q)}${/\?$/.test(L(c.questions[q].name)) ? '' : ':'} ${L(c.questions[q].h[h])}`)))] : []),
    el('p', {}, ...(c.scenes ? [] : [t('truth', { h: c.truths[0] + 1, text: L(c.h[c.truths[0]]) }), ' ']), ...(odd ? [t(c.scenes ? 'truthOddPack' : 'truthOdd'), ' '] : []), t('truthNote')),
    el('h3', {}, t('planTitle')),
    el('p', {}, Game.planWorth(c, Game.valid(c, play.done)) > best.worth - 1e-9 ? t('planBest') : t('planBetter', { tests: best.ids.map(name).join(', '), n: euro(best.cost) }), ' ', t('planRule')),
    el('div', { className: 'row' }, el('button', { type: 'button', className: 'act', onclick: () => begin(Game.newCode(caseKey())) }, t('again')), el('button', { type: 'button', onclick: () => show('home') }, t('others'))));
  const rest = c.tests.filter((x) => !play.done.includes(x.id));
  if (rest.length) $('after').append(el('details', { className: 'sheet' }, el('summary', {}, t('skipped')), ...rest.flatMap((x) => [el('h3', {}, L(x.name)), el('p', {}, L(x.why))])));
  $('after').append(el('div', { className: 'sheet' }, el('h2', {}, t('sources')), el('p', {}, t(c.own ? 'ownInvented' : 'invented')), el('ul', {}, ...[...new Set([...c.sources, 'nfi', 'enfsi'])].map((k) => link(SOURCES[k] ?? k)))));
}

// ---------- buttons ----------
$('example').onclick = () => { if (play && !play.sent && play.done.length) show('case'); else begin(Game.newCode(0)); };
$('codeForm').onsubmit = (e) => {
  e.preventDefault();
  const code = Game.readCode($('code').value);
  $('codeState').textContent = code ? '' : t($('code').value.replace(/[\s-]/g, '').length === 8 ? 'codeOwn' : 'codeBad');
  if (code) begin(code);
};
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(c.code); $('copy').textContent = t('copied'); } catch { getSelection().selectAllChildren($('caseCode')); } };
$('editThis').onclick = () => { const x = own.find((o) => o.key === c.key); if (x) openEditor(x.id); };
$('newCase').onclick = () => { const from = $('copyFrom').value; makeCase(from ? Own.copyOf(CASES[from], lang === 'nl' ? 0 : 1) : Own.blank()); };
$('openFile').onclick = () => $('files').click();
$('files').onchange = (e) => { const list = [...e.target.files]; e.target.value = ''; if (list.length) openFiles(list); };
addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
addEventListener('drop', (e) => { if (e.dataTransfer?.files.length) { e.preventDefault(); openFiles([...e.dataTransfer.files]); } });
$('toReport').onclick = () => { play.view = 'report'; save(); show('case'); };
$('toLab').onclick = () => { play.view = 'lab'; save(); show('case'); };
$('send').onclick = () => {
  if (!Game.complete(c, play)) return;
  play.sent = true;
  save();
  const best = recall('best', {}), i = caseKey();
  best[i] = Math.max(best[i] ?? 0, Game.score(c, play).sum);
  remember('best', best);
  show('case');
  $('score').focus({ preventScroll: true });
};
start();
$('clear').onclick = () => show('home'); // in this tool the button of the kit goes back to the list of cases
