/* On-demand local text-to-speech. No voice is chosen or enabled without user selection. */
(() => {
  const key = 'void-ai-voice-v1';
  const defaults = { voiceURI: '', lang: '', rate: 1, volume: 1, autoSpeak: false };
  function read() {
    try { return { ...defaults, ...JSON.parse(localStorage.getItem(key) || '{}') }; }
    catch { return { ...defaults }; }
  }
  let settings = read();
  const voices = () => window.speechSynthesis?.getVoices().filter(v => /^(ru|en)(-|$)/i.test(v.lang)) || [];
  function save(next) {
    settings = {
      voiceURI: String(next.voiceURI || ''),
      lang: String(next.lang || ''),
      rate: Math.max(0.7, Math.min(1.3, Number(next.rate) || 1)),
      volume: Math.max(0, Math.min(1, Number(next.volume) || 0)),
      autoSpeak: !!next.autoSpeak,
    };
    localStorage.setItem(key, JSON.stringify(settings));
    return settings;
  }
  function stop() { window.speechSynthesis?.cancel(); }
  function speak(text) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return { ok: false, error: 'Озвучка недоступна в этой сборке.' };
    const voice = voices().find(v => v.voiceURI === settings.voiceURI && v.lang === settings.lang);
    if (!voice) return { ok: false, error: 'Выберите доступный голос в настройках озвучки.' };
    const clean = String(text || '').replace(/```[\s\S]*?```/g, ' фрагмент кода ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`#]/g, '').trim().slice(0, 5000);
    if (!clean) return { ok: false, error: 'Нет текста для озвучки.' };
    stop();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = settings.rate;
    utterance.volume = settings.volume;
    window.speechSynthesis.speak(utterance);
    return { ok: true };
  }
  window.voidVoice = { get settings() { return { ...settings }; }, voices, save, stop, speak };
})();
