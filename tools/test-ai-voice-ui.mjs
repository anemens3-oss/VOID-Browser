import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const browser = await chromium.connectOverCDP(process.env.VOID_TEST_CDP || 'http://127.0.0.1:9342');
try {
  const page = browser.contexts().flatMap(c => c.pages()).find(p => p.url().endsWith('/src/ui.html'));
  assert.ok(page, 'VOID UI target not found');
  await page.reload();
  await page.waitForFunction(() => window.void && window.voidVoice);
  if (await page.locator('#launch').count()) await page.locator('#launch').click();
  await page.evaluate(() => window.void.command('welcome', { reason: 'skipped' }));
  const shots = path.join(process.cwd(), '.tools', 'visual-captures');
  fs.mkdirSync(shots, { recursive: true });
  await page.screenshot({ path: path.join(shots, 'ai-closed.png') });
  await page.evaluate(() => toggleAiDrawer(true));
  await page.screenshot({ path: path.join(shots, 'ai-open.png') });
  await page.locator('[data-act="aiVoiceSettings"]').click();
  await page.locator('#aiVoiceDialog').waitFor();
  await page.screenshot({ path: path.join(shots, 'ai-voice-settings.png') });
  await page.waitForFunction(() => window.voidVoice.voices().length > 0);
  const choices = await page.evaluate(() => window.voidVoice.voices().map(v => ({ uri: v.voiceURI, lang: v.lang })));
  const russian = choices.find(v => v.lang.startsWith('ru'));
  assert.ok(russian, 'No Russian system voice available for test');
  await page.locator('#aiVoiceChoice').selectOption(russian.uri);
  await page.locator('#aiVoiceRate').fill('1.2');
  await page.locator('#aiVoiceVolume').fill('0.8');
  await page.locator('#aiSilenceSeconds').fill('15');
  assert.equal(await page.evaluate(() => aiRecognitionSettings().silenceSeconds), 15);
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
  assert.equal(await page.evaluate(() => window.__testRecognizer.continuous), true);
  assert.equal(await page.evaluate(() => window.__testRecognizer.lang), 'ru-RU');
  await page.screenshot({ path: path.join(shots, 'ai-recording.png') });
  await page.evaluate(() => window.__testRecognizer.onresult({ results: [{ 0: { transcript: 'открой YouTube' }, isFinal: true }] }));
  assert.equal(await page.locator('#aiInput').inputValue(), 'открой YouTube');
  const firstRecognizer = await page.evaluate(() => { window.__firstRecognizer = window.__testRecognizer; window.__testRecognizer.onend(); return true; });
  assert.equal(firstRecognizer, true);
  await page.waitForFunction(() => window.__testRecognizer !== window.__firstRecognizer);
  await page.evaluate(() => window.__testRecognizer.onresult({ results: [{ 0: { transcript: 'и найди' }, isFinal: false }] }));
  assert.equal(await page.locator('#aiInput').inputValue(), 'открой YouTube и найди');
  await page.evaluate(() => window.__testRecognizer.onresult({ results: [{ 0: { transcript: 'и найди музыку' }, isFinal: true }] }));
  assert.equal(await page.locator('#aiInput').inputValue(), 'открой YouTube и найди музыку', 'Long dictation must survive service restart');
  await page.evaluate(() => { window.__secondRecognizer = window.__testRecognizer; window.__testRecognizer.onend(); });
  await page.waitForFunction(() => window.__testRecognizer !== window.__secondRecognizer);
  await page.evaluate(() => window.__testRecognizer.onresult({ results: [{ 0: { transcript: 'пожалуйста' }, isFinal: false }] }));
  await page.evaluate(() => { window.__thirdRecognizer = window.__testRecognizer; window.__testRecognizer.onend(); });
  await page.waitForFunction(() => window.__testRecognizer !== window.__thirdRecognizer);
  await page.evaluate(() => window.__testRecognizer.onresult({ results: [{ 0: { transcript: 'сейчас' }, isFinal: true }] }));
  assert.equal(await page.locator('#aiInput').inputValue(), 'открой YouTube и найди музыку пожалуйста сейчас', 'Interim transcript must survive service restart');
  assert.equal((await page.evaluate(() => window.void.command('state'))).tabs.length, tabsBeforeSpeech, 'Recognition must not auto-submit');
  await page.locator('[data-chat="voiceStop"]').click();
  assert.equal(await page.locator('#aiInput').inputValue(), 'открой YouTube и найди музыку пожалуйста сейчас');
  const before = (await page.evaluate(() => window.void.command('state'))).tabs.length;
  await page.locator('#aiInput').fill('VOID, открой новую вкладку');
  await page.locator('#aiForm button[type="submit"]').click();
  await page.waitForFunction(async count => (await window.void.command('state')).tabs.length === count + 1, before);
  const after = (await page.evaluate(() => window.void.command('state'))).tabs.length;
  assert.equal(after, before + 1);
  await page.locator('[data-chat="voiceInput"]').click();
  await page.evaluate(() => window.__testRecognizer.onerror({ error: 'not-allowed' }));
  await page.waitForFunction(() => !document.querySelector('[data-chat="voiceStop"]'));
  assert.match(await page.locator('.aiVoiceState').textContent(), /Нет доступа к микрофону/);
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
  assert.equal(await page.evaluate(() => window.voidVoice.settings.rate), 1.2);
  assert.equal(await page.evaluate(() => window.voidVoice.settings.volume), 0.8);
  assert.equal(await page.evaluate(() => aiRecognitionSettings().silenceSeconds), 15);
  console.log('Electron voice preview, stop, editable transcript and local tab command verified');
} finally {
  await browser.close();
}
