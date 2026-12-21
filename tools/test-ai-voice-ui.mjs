import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.connectOverCDP(process.env.VOID_TEST_CDP || 'http://127.0.0.1:9342');
try {
  const page = browser.contexts().flatMap(c => c.pages()).find(p => p.url().endsWith('/src/ui.html'));
  assert.ok(page, 'VOID UI target not found');
  await page.reload();
  await page.waitForFunction(() => window.void && window.voidVoice);
  if (await page.locator('#launch').count()) await page.locator('#launch').click();
  await page.evaluate(() => window.void.command('welcome', { reason: 'skipped' }));
  await page.evaluate(() => toggleAiDrawer(true));
  await page.locator('[data-act="aiVoiceSettings"]').click();
  await page.locator('#aiVoiceDialog').waitFor();
  await page.waitForFunction(() => window.voidVoice.voices().length > 0);
  const choices = await page.evaluate(() => window.voidVoice.voices().map(v => ({ uri: v.voiceURI, lang: v.lang })));
  const russian = choices.find(v => v.lang.startsWith('ru'));
  assert.ok(russian, 'No Russian system voice available for test');
  await page.locator('#aiVoiceChoice').selectOption(russian.uri);
  await page.locator('[data-voice="preview"]').click();
  await page.waitForFunction(() => speechSynthesis.speaking || speechSynthesis.pending, null, { timeout: 5000 });
  await page.locator('[data-voice="stop"]').click();
  assert.equal(await page.evaluate(() => speechSynthesis.speaking), false);
  assert.equal(await page.evaluate(() => window.voidVoice.settings.voiceURI), russian.uri);
  await page.locator('[data-voice="close"]').click();
  await page.evaluate(() => {
    localStorage.setItem('void-ai-stt-consent', 'yes');
    window.SpeechRecognition = class {
      start() { window.__testRecognizer = this; }
      stop() { this.onend?.(); }
    };
  });
  const tabsBeforeSpeech = (await page.evaluate(() => window.void.command('state'))).tabs.length;
  await page.locator('[data-chat="voiceInput"]').click();
  await page.evaluate(() => window.__testRecognizer.onresult({ results: [{ 0: { transcript: 'открой YouTube' }, isFinal: true }] }));
  assert.equal(await page.locator('#aiInput').inputValue(), 'открой YouTube');
  assert.equal((await page.evaluate(() => window.void.command('state'))).tabs.length, tabsBeforeSpeech, 'Recognition must not auto-submit');
  await page.locator('[data-chat="voiceStop"]').click();
  assert.equal(await page.locator('#aiInput').inputValue(), 'открой YouTube');
  const before = (await page.evaluate(() => window.void.command('state'))).tabs.length;
  const reply = await page.evaluate(() => window.void.command('aiSend', 'VOID, открой новую вкладку'));
  const after = (await page.evaluate(() => window.void.command('state'))).tabs.length;
  assert.equal(reply.ok, true);
  assert.equal(after, before + 1);
  for (const profile of ['chrome','firefox','edge','safari','opera','brave','vivaldi','opera-gx','arc','zen','void']) {
    await page.evaluate(id => window.void.command('prefs', { designProfile: id }), profile);
    await page.waitForFunction(id => document.body.classList.contains('profile-' + id), profile);
    const layout = await page.evaluate(() => {
      const drawer = document.querySelector('#aiDrawer').getBoundingClientRect();
      const composer = document.querySelector('#aiForm').getBoundingClientRect();
      return { drawer, composer, width: innerWidth, height: innerHeight };
    });
    assert.ok(layout.drawer.width > 250 && layout.drawer.right <= layout.width + 1, `${profile}: drawer outside window`);
    assert.ok(layout.composer.bottom <= layout.height + 1, `${profile}: composer clipped`);
  }
  await page.reload();
  await page.waitForFunction(() => window.voidVoice);
  assert.equal(await page.evaluate(() => window.voidVoice.settings.voiceURI), russian.uri);
  console.log('Electron voice preview, stop, editable transcript and local tab command verified');
} finally {
  await browser.close();
}
