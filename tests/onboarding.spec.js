// First launch: the guided tutorial starts from Quick play and can be skipped; the Field Manual opens and every tab has text.
const { test, expect, openGame, newSolo } = require('./helpers/game');

test('first Quick play starts the guided tutorial, which advances and can be skipped', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 640, height: 480 } });
  // the coach bubble is updated by the draw loop, so drawing stays on here
  const page = await openGame(context, { tutorialDone: false, gfx: 'low' });
  expect(await page.evaluate(() => tutDone())).toBe(false);
  await page.evaluate(() => { aiSpeed = 0; });
  await page.click('#quickBtn');
  await page.waitForFunction(() => map && coach.on && !$('coach').hidden);
  const first = await page.evaluate(() => ({ i: coach.i, step: $('coachStep').textContent, text: $('coachText').textContent, enemies: enemySides.length, intro: introOn(), dip: !$('dipBtn').hidden }));
  expect(first.i).toBe(0);
  // it is a first game: no diplomacy yet
  expect(first.intro).toBe(true);
  expect(first.dip).toBe(false);
  expect(first.text.length).toBeGreaterThan(10);
  expect(first.enemies).toBe(1);
  // do what the first step asks: select your unit
  await page.evaluate(() => { const u = units.find(q => q.owner === MYSIDE); sel = { kind: 'unit', id: u.id }; refresh(); });
  await page.waitForFunction(() => coach.i > 0);
  const second = await page.evaluate(() => $('coachText').textContent);
  expect(second).not.toBe(first.text);
  // Skip ends it for good
  await page.click('#coachSkip');
  await page.waitForFunction(() => !coach.on);
  expect(await page.evaluate(() => localStorage.getItem('foothold-tutorial-done'))).toBe('1');
  expect(page.errors).toEqual([]);
  await context.close();
});

test('How to play replays the tutorial for a returning player', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 640, height: 480 } });
  const page = await openGame(context, { gfx: 'low' });
  await page.evaluate(() => { aiSpeed = 0; });
  await page.click('#tutBtn');
  await page.waitForFunction(() => map && coach.on && !$('coach').hidden);
  expect(await page.evaluate(() => coach.i)).toBe(0);
  expect(page.errors).toEqual([]);
  await context.close();
});

test('the Field Manual opens, every tab has entries, and Escape closes it', async ({ game }) => {
  await newSolo(game, {});
  await game.click('#helpBtn');
  await expect(game.locator('#overlay')).toHaveClass(/manual/);
  await expect(game.locator('#ovTitle')).toHaveText('Field Manual');
  const tabs = game.locator('#overlay .mTabs button');
  const n = await tabs.count();
  expect(n).toBe(await game.evaluate(() => MANUAL.length));
  for (let i = 0; i < n; i++) {
    await tabs.nth(i).click();
    await expect(tabs.nth(i)).toHaveAttribute('aria-selected', 'true');
    const entries = await game.evaluate(() => [...document.querySelectorAll('#overlay .mEnt')].map(e => e.textContent.trim()));
    expect(entries.length, 'tab ' + i).toBeGreaterThan(0);
    for (const e of entries) expect(e.length).toBeGreaterThan(3);
  }
  await game.keyboard.press('Escape');
  await expect(game.locator('#overlay')).not.toHaveClass(/show/);
  // H opens it from the board too
  await game.keyboard.press('h');
  await expect(game.locator('#overlay')).toHaveClass(/manual/);
});

// Until a player has finished two games, Quick play leaves out airdrops and diplomacy and brings in the commander power on turn 4.
async function quickPlay(page, played) {
  await page.evaluate(n => { localStorage.setItem('foothold-progress', JSON.stringify({ played: n, xp: n * 100 })); aiSpeed = 0; }, played);
  await page.click('#quickBtn');
  await page.waitForFunction(() => map && side === MYSIDE && !gameOver);
}
// what the first-game rule changes, read from the running game; mood and contact are forced so a rival would make an offer
const FIRST_GAME = () => {
  const A = enemySides[0], r = { intro: introOn(), dip: !$('dipBtn').hidden, power: !$('powerBtn').hidden, block: dipBlock(MYSIDE, A, 'peace') };
  openDip(); r.dipOpen = !$('dipPanel').hidden; $('dipPanel').hidden = true;
  const mood = aiMood, contact = inContact;
  aiMood = () => ({ score: 9 }); inContact = () => true;
  turn = 10; aiDiplomacy(A); r.offers = dip.offers.length;
  aiMood = mood; inContact = contact;
  turn = 12; mx.adN = 10; mx.ad = null; roundTick(); r.airdrop = !!mx.ad;
  mx.ad = null; turn = 3; refresh(); r.power3 = !$('powerBtn').hidden;
  turn = 4; refresh(); r.power4 = !$('powerBtn').hidden;
  return r;
};

test('a new player’s first Quick play games have no airdrops or diplomacy, and the power button arrives on turn 4', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 640, height: 480 } });
  const page = await openGame(context, { render: false });
  await quickPlay(page, 0);
  expect(await page.evaluate(() => ({ intro: introOn(), dip: !$('dipBtn').hidden, power: !$('powerBtn').hidden })))
    .toEqual({ intro: true, dip: false, power: false });
  const r = await page.evaluate(FIRST_GAME);
  expect(r).toEqual({ intro: true, dip: false, power: false, block: 'not in this game', dipOpen: false, offers: 0, airdrop: false, power3: false, power4: true });
  // a save keeps the rule, and the menu's settings do not pick it up
  const kept = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') || null; return { cfg: !!cfg.intro, saved: d ? !!(d.cfg && d.cfg.intro) : null }; });
  expect(kept.cfg).toBe(false);
  if (kept.saved !== null) expect(kept.saved).toBe(true);
  expect(page.errors).toEqual([]);
  await context.close();
});

test('the first-game rule is off after two finished games, and in Custom', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 640, height: 480 } });
  const page = await openGame(context, { render: false });
  await quickPlay(page, 2);
  const r = await page.evaluate(FIRST_GAME);
  expect(r.intro).toBe(false);
  expect(r.dip).toBe(true);
  expect(r.power).toBe(true);
  expect(r.block).toBe('');
  expect(r.dipOpen).toBe(true);
  expect(r.offers).toBe(1);
  expect(r.airdrop).toBe(true);
  // Custom with no games played: everything as normal
  await page.evaluate(() => { localStorage.setItem('foothold-progress', '{}'); gameOver = true; showSetup(); });
  await page.click('#customBtn');
  await page.click('#startBtn');
  await page.waitForFunction(() => map && side === MYSIDE && !gameOver);
  const c = await page.evaluate(FIRST_GAME);
  expect(c.intro).toBe(false);
  expect(c.dip).toBe(true);
  expect(c.offers).toBe(1);
  expect(c.airdrop).toBe(true);
  expect(page.errors).toEqual([]);
  await context.close();
});

test('Quick play starts on a small map, where a one-on-one game is over by turn 25', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 640, height: 480 } });
  const page = await openGame(context, { render: false });
  await quickPlay(page, 2);
  // the stalemate clock starts at turn 16 on a small map: the top score wins after turn 25 unless an HQ falls
  const clock = () => { mx.ad = null; mx.adN = 99; mx.sd = 0; mx.hq = 0; turn = 15; roundTick(); const r = [mx.sd]; turn = 16; roundTick(); r.push(mx.sd, turnLimit()); return r; };
  expect(await page.evaluate(() => W)).toBe(9);
  expect(await page.evaluate(clock)).toEqual([0, 25, 25]);
  // a standard map keeps the long game: no clock until turn 50
  await newSolo(page, { size: 11 });
  expect(await page.evaluate(clock)).toEqual([0, 0, 0]);
  expect(await page.evaluate(() => { turn = 50; roundTick(); return mx.sd; })).toBe(59);
  expect(page.errors).toEqual([]);
  await context.close();
  // a new player's first game never ends on the short clock
  const fresh = await browser.newContext({ viewport: { width: 640, height: 480 } });
  const first = await openGame(fresh, { render: false });
  await quickPlay(first, 0);
  expect(await first.evaluate(() => [W, introOn()])).toEqual([9, true]);
  expect(await first.evaluate(clock)).toEqual([0, 0, 0]);
  expect(first.errors).toEqual([]);
  await fresh.close();
});
