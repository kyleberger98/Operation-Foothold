const { test, expect, GAME_URL } = require('./helpers/game');

test('shared and old game URLs have previews and preserve invites', async ({ page, context, request }) => {
  test.setTimeout(120_000);
  const origin = new URL(GAME_URL).origin;
  await context.route(u => u.origin !== origin, r => r.abort());
  const meta = /<meta property="og:image" content="(https:[^"]+)">/;
  for (const [i, path] of ['index.html', 'operation-foothold-final.html', 'gridline-command.html'].entries()) {
    const url = new URL(path, GAME_URL);
    const response = await request.get(url.href);
    expect(response.ok()).toBe(true);
    const html = await response.text();
    expect(html).toMatch(/<meta property="og:title" content="Gridline Command">/);
    expect(html).toMatch(/<meta name="twitter:card" content="summary_large_image">/);
    expect(html.match(meta)?.[1]).toBe('https://kyleberger98.github.io/Operation-Foothold/icons/social-preview.jpg');
    const source = 'share' + i, code = 'ABCD' + i;
    const gameUrl = new URL(GAME_URL); gameUrl.searchParams.set('source', source);
    await page.goto(url.href + '?source=' + source + '#join=' + code, {waitUntil:'domcontentloaded'});
    await expect(page.locator('#mpCode')).toHaveValue(code);
    await expect(page).toHaveURL(gameUrl.href);
  }
  const image = await request.get(new URL('icons/social-preview.jpg', GAME_URL).href);
  expect(image.ok()).toBe(true);
  expect(image.headers()['content-type']).toBe('image/jpeg');
  const size = await page.evaluate(async bytes => {
    const data = Uint8Array.from(atob(bytes), c => c.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([data], {type:'image/jpeg'}));
    try { return [bitmap.width, bitmap.height]; } finally { bitmap.close(); }
  }, (await image.body()).toString('base64'));
  expect(size).toEqual([1200, 630]);
});

test.describe('installed offline game', () => {
  test.use({ serviceWorkers: 'allow' });
  test('activation cleans up only old Gridline versions and the game reloads offline', async ({ page, context }) => {
    await context.route('https://fonts.googleapis.com/**', r => r.fulfill({contentType:'text/css', body:''}));
    const fixture = new URL('cache-test-setup', GAME_URL).href;
    await page.route(fixture, r => r.fulfill({contentType:'text/html',body:'<!doctype html><title>Cache test</title>'}));
    await page.goto(fixture);
    await page.evaluate(async () => {
      for (const name of ['other-app-v1', 'gc-v1', 'gc-fonts']) await caches.open(name);
    });
    await page.goto(GAME_URL);
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    const names = await page.evaluate(() => caches.keys());
    expect(names).toEqual(expect.arrayContaining(['gc-v4', 'gc-fonts', 'other-app-v1']));
    expect(names).not.toContain('gc-v1');
    await context.setOffline(true);
    await page.reload();
    await expect(page.locator('#quickBtn')).toBeVisible();
    await page.locator('#quickBtn').click();
    await expect(page.locator('#coachText')).toContainText('Infantry');
  });
});
