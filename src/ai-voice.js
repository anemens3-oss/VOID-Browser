/* On-demand local text-to-speech. No voice is chosen or enabled without user selection. */
(() => {
  const key = 'void-ai-voice-v1';
  const defaults = { voiceURI: '', lang: '', rate: 1, volume: 1, autoSpeak: false };
  function read() {
    try { return { ...defaults, ...JSON.parse(localStorage.getItem(key) || '{}') }; }
    catch { return { ...defaults }; }
  }
  let settings = read();
  const voices = () => window.speechSynthesis?.getVoices().filter(v => v.localService && /^(ru|en)(-|$)/i.test(v.lang)) || [];
  function preferredVoice() {
    const russian = voices().filter(v => /^ru(-|$)/i.test(v.lang));
    const score = v =>
      (/neural|natural/i.test(v.name) ? 2 : 0) +
      (/male|pavel|dmitry|dmitri|alexander|максим|павел|дмитрий|александр/i.test(v.name) ? 5 : 0) +
      (v.localService ? 1 : 0);
    return russian.sort((a, b) => score(b) - score(a))[0] || voices()[0];
  }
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
  let generation = 0;
  const state = value => window.dispatchEvent(new CustomEvent("void-voice-state",{detail:value}));
  function stop() { generation++; window.speechSynthesis?.cancel(); state(""); }
  function speak(text) {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return { ok: false, error: 'Озвучка недоступна в этой сборке.' };
    const voice = voices().find(v => v.voiceURI === settings.voiceURI && v.lang === settings.lang) || (!settings.voiceURI ? preferredVoice() : null);
    if (!voice) return { ok: false, error: 'Выберите доступный голос в настройках озвучки.' };
    const clean = String(text || '').replace(/```[\s\S]*?```/g, ' фрагмент кода ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[*_`#]/g, '').trim();
    if (!clean) return { ok: false, error: 'Нет текста для озвучки.' };
    window.stopAiVoiceInput?.();
    stop();
    const current = generation;
    const chunks = clean.match(/.{1,650}(?:[.!?;:]\s|$)|.{1,650}/gu) || [clean];
    let index = 0;
    const next = () => {
      if (current !== generation) return;
      if (index >= chunks.length) { state(""); return; }
      const utterance = new SpeechSynthesisUtterance(chunks[index++]);
      utterance.voice = voice;
      utterance.lang = voice.lang;
      utterance.rate = settings.rate;
      utterance.volume = settings.volume;
      utterance.onstart = () => { if (current === generation) state("Воспроизводится озвучка"); };
      utterance.onend = next;
      utterance.onerror = () => { if (current === generation) state("Не удалось воспроизвести голос."); };
      window.speechSynthesis.speak(utterance);
    };
    next();
    return { ok: true };
  }
  window.voidVoice = { get settings() { return { ...settings }; }, voices, preferredVoice, save, stop, speak };
})();
