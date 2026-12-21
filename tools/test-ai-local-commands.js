const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { VoidAICore } = require('../src/ai-core');

const root = path.join(process.cwd(), '.tools');
fs.mkdirSync(root, { recursive: true });
const dir = fs.mkdtempSync(path.join(root, 'ai-command-test-'));
const calls = [];
let allowed = true;
let approved = false;
let activeId = 1;
const tabs = [{ id: 1, active: true }];
const core = new VoidAICore(dir, {
  getPrefs: () => ({ aiAllowNav: allowed, aiConfirmRisky: true }),
  listTabs: () => tabs.map(tab => ({ ...tab, active: tab.id === activeId })),
  newTab: () => {
    const tab = { id: tabs.length + 1 };
    tabs.push(tab);
    activeId = tab.id;
    calls.push('new');
    return tab;
  },
  openTab: url => { calls.push(url); return { id: 3, url }; },
  goBack: () => { calls.push('back'); return true; },
  goForward: () => { calls.push('forward'); return true; },
  closeTab: id => { calls.push(`close:${id}`); return true; },
  confirm: async () => approved,
  fetchFn: async () => { throw new Error('Local commands must not call a provider'); },
});

(async () => {
  for (const [command, expected] of [
    ['VOID, открой новую вкладку', 'new'],
    ['ВОИД, верни предыдущую страницу', 'back'],
    ['go forward', 'forward'],
    ['VOID, открой YouTube', 'https://www.youtube.com'],
  ]) {
    const result = await core.send(command);
    assert.equal(result.ok, true, command);
    assert.equal(calls.at(-1), expected, command);
  }
  const before = calls.length;
  const denied = await core.send('закрой текущую вкладку');
  assert.equal(denied.ok, true);
  assert.match(denied.message.content, /Отклонено/);
  assert.equal(calls.length, before);
  approved = true;
  const closed = await core.send('закрой текущую вкладку');
  assert.equal(closed.message.content, 'Закрыл вкладку.');
  assert.equal(calls.at(-1), `close:${activeId}`);
  allowed = false;
  const blocked = await core.send('создай новую вкладку');
  assert.match(blocked.message.content, /отключено/);
  console.log('Local AI browser commands verified');
})().catch(error => { console.error(error); process.exitCode = 1; });
