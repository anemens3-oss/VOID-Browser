const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const saved = new Map();
const queue = [];
let cancelled = 0;
const context = {
  localStorage: {
    getItem: key => saved.get(key) || null,
    setItem: (key, value) => saved.set(key, value),
  },
  SpeechSynthesisUtterance: class { constructor(text) { this.text = text; } },
  speechSynthesis: {
    getVoices: () => [
      { voiceURI: 'Irina', name: 'Microsoft Irina', lang: 'ru-RU', localService: true },
      { voiceURI: 'Pavel', name: 'Microsoft Pavel', lang: 'ru-RU', localService: true },
    ],
    cancel: () => { cancelled++; },
    speak: utterance => queue.push(utterance),
  },
};
context.window = context;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'ai-voice.js'), 'utf8'), context);
assert.equal(context.voidVoice.preferredVoice().voiceURI, 'Pavel');
const answer = 'Это длинный ответ. '.repeat(400);
assert.equal(context.voidVoice.speak(answer).ok, true);
let spoken = '';
while (queue.length) {
  const utterance = queue.shift();
  assert.ok(utterance.text.length <= 652);
  spoken += utterance.text;
  utterance.onend();
}
assert.equal(spoken, answer.trim());
assert.ok(cancelled >= 1);
context.voidVoice.save({ voiceURI: 'Irina', lang: 'ru-RU', rate: 1.2, volume: 0.8, autoSpeak: true });
assert.equal(JSON.parse(saved.get('void-ai-voice-v1')).voiceURI, 'Irina');
assert.equal(context.voidVoice.speak('Проверка.').ok, true);
assert.equal(queue[0].voice.voiceURI, 'Irina');
context.voidVoice.stop();
assert.ok(cancelled >= 3);
console.log('Long TTS, Russian default, voice switch, persistence and stop verified');
