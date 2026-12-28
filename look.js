// node look.js    (needs Playwright, which is not part of the tool)
// Opens the finished program in a real browser, plays a case and saves pictures in shots/.
// Fails on an error in the program, a refused connection or a page that is wider than the screen.
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const TOOL = require('./tool.js');
(async () => {
  execFileSync(process.execPath, [`${__dirname}/build.js`]);
  const browser = await chromium.launch(), problems = [];
  for (const [locale, colorScheme, width, height] of [['nl-NL', 'light', 1280, 800], ['en-GB', 'dark', 1280, 800], ['nl-NL', 'dark', 390, 844], ['en-GB', 'light', 390, 844]]) {
    const name = `${locale.slice(0, 2)}-${colorScheme}-${width}`;
    const context = await browser.newContext({ locale, colorScheme, viewport: { width, height }, deviceScaleFactor: 2 });
    await context.route(/^https?:/, (r) => r.abort()); // no real requests during a test
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) problems.push(`${name}: ${m.text()}`); });
    await page.goto(`file://${__dirname}/dist/${TOOL.file}`);
    const shot = async (part) => {
      const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (over > 0) problems.push(`${name} ${part}: ${over} px too wide`);
      await page.screenshot({ path: `${__dirname}/shots/${name}-${part}.png` });
    };
    // Now and then the test browser shows a page an empty storage after a reload, even a page of one line. The data is back after the next one.
    const reload = async () => { for (let i = 0; i < 4; i++) { await page.reload(); if (await page.evaluate((id) => localStorage.getItem(`${id}:play`), TOOL.id)) return; } };
    await shot('start');
    // Plays a whole case: a fixed code, three tests, a report with one mistake, and the same case after a reload.
    await page.fill('#code', '9-ZZZZ'); await page.press('#code', 'Enter');
    if (!(await page.textContent('#codeState'))) problems.push(`${name}: no message for a wrong code`);
    await page.fill('#code', '4-K7PM'); await page.press('#code', 'Enter');
    await shot('case');
    const buy = (item, test) => page.locator('.item').nth(item).locator('.test').nth(test).locator('button').click();
    await buy(0, 0); // swabbing the handle first wipes out the print
    await buy(0, 1);
    await buy(3, 0);
    await reload();
    await page.click('#example'); // now says: continue
    if (await page.locator('.test.done').count() !== 3) problems.push(`${name}: the tests are gone after a reload`);
    await shot('tests');
    await page.click('#toReport');
    if (await page.isEnabled('#send')) problems.push(`${name}: an empty report can be handed in`);
    for (const set of await page.locator('#findings .scale').all()) await set.locator('input').nth(2).check();
    for (const set of await page.locator('.claim').all()) await set.locator('input').first().check();
    await shot('report');
    await page.click('#lang'); await page.click('#lang');
    await page.click('#send');
    await shot('score');
    await page.screenshot({ path: `${__dirname}/shots/${name}-whole.png`, fullPage: true });
    await page.locator('#findings').screenshot({ path: `${__dirname}/shots/${name}-review.png` });
    await page.click('#clear');
    if (!/\d/.test(await page.locator('#cases .facts').nth(3).locator('span').last().textContent())) problems.push(`${name}: no best score`);
    // A large case: tests at three places, three totals, and a result that makes a follow-up test pointless or possible.
    await page.fill('#code', 'A-K7PM'); await page.press('#code', 'Enter');
    await shot('pack');
    await page.locator('#scenes button').nth(2).click();
    await page.waitForTimeout(100);
    await shot('pack-scene');
    for (const [item, test] of [[0, 0], [3, 0], [5, 0], [7, 0]]) await buy(item, test);
    await page.screenshot({ path: `${__dirname}/shots/${name}-pack-whole.png`, fullPage: true });
    await reload();
    await page.click('#example');
    await page.click('#toReport');
    if (await page.locator('.total').count() !== 3) problems.push(`${name}: not one total per question`);
    for (const set of await page.locator('#findings .scale').all()) await set.locator('input').nth(1).check();
    if (await page.isEnabled('#send')) problems.push(`${name}: a report without the sentences can be handed in`);
    for (const set of await page.locator('.claim').all()) await set.locator('input').first().check();
    await page.click('#send');
    await shot('pack-score');
    await page.screenshot({ path: `${__dirname}/shots/${name}-pack-report.png`, fullPage: true });
    await page.click('#clear');
    if (!/\d/.test(await page.locator('#packs .facts').first().locator('span').last().textContent())) problems.push(`${name}: no best score for a large case`);
    // Makes a case, plays it, and gives the file to someone with an empty browser.
    await page.selectOption('#copyFrom', '3');
    await page.click('#newCase');
    await page.locator('.editTest summary').first().click();
    await page.fill('[data-path="tests.0.out.0.a"]', '');
    if (await page.isEnabled('#playOwn')) problems.push(`${name}: a case with a gap can be played`);
    await page.click('#problems li button');
    await shot('editor');
    await page.fill('[data-path="tests.0.out.0.a"]', '80');
    await page.fill('[data-path="title"]', '<b>Test</b>');
    const [file] = await Promise.all([page.waitForEvent('download'), page.click('#saveOwn')]);
    await page.click('#playOwn');
    const code = (await page.textContent('#caseCode')).split(' ').pop();
    await buy(0, 0);
    const result = await page.textContent('.result');
    await reload();
    await page.click('#example');
    if (await page.locator('.result').count() !== 1) problems.push(`${name}: an own case is gone after a reload`);
    await page.click('#clear');
    await shot('own');
    const other = await browser.newContext({ locale });
    await other.route(/^https?:/, (r) => r.abort());
    const friend = await other.newPage();
    await friend.goto(page.url());
    await friend.setInputFiles('#files', await file.path());
    await friend.waitForSelector('#ownCases li');
    await friend.fill('#code', code); await friend.press('#code', 'Enter');
    await friend.locator('.buy button').first().click();
    if (await friend.textContent('.result') !== result) problems.push(`${name}: a shared case and code give another result`);
    await other.close();
    await page.click('#help');
    await shot('help');
    await context.close();
  }
  await browser.close();
  console.log(problems.length ? problems.join('\n') : 'No problems. Now look at the pictures in shots/.');
  process.exitCode = problems.length ? 1 : 0;
})();
