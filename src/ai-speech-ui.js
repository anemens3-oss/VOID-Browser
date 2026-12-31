async function startAiVoiceInput() {
  if (aiRecognitionSession || aiRecognitionStarting) return;
  aiRecognitionStarting=true;
  try {
    await toggleAiDrawer(true);
    const config=await cmd("speechConfig");
    if (!config?.configured) {
      aiVoiceState="Локальный Whisper не найден. Проверьте установку или выберите программу и модель в настройках голоса.";
      renderAiDrawer(); return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      aiVoiceState="Микрофон недоступен в этом окне."; renderAiDrawer(); return;
    }
    if (!confirm("Включить микрофон? Запись будет распознана локально на этом компьютере.")) return;
    window.voidVoice?.stop();
    const session={startedAt:Date.now(),stopping:false,controller:null,timer:null};
    aiRecognitionSession=session;
    aiVoiceState="Подключаю микрофон…"; renderAiDrawer();
    const finish=()=>{
      clearInterval(session.timer);
      if(aiVoiceState==="Микрофон остановлен. Завершаю распознавание…") aiVoiceState="Запись завершена. Проверьте текст перед отправкой.";
      if(aiRecognitionSession===session){aiRecognitionSession=null; aiRecognition=null; renderAiDrawer();}
    };
    try {
      session.controller=await window.voidSpeech.start({
        ...aiRecognitionSettings(),lang:aiRecognitionSettings().lang.slice(0,2),
        onLevel:level=>{
          if(p?.ecoMode||p?.reducedMotion||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
          const wave=document.querySelector("#aiDrawer .aiWave");
          if(wave)wave.style.setProperty("--level",String(level));
        },
        onText:text=>{
          const input=$("aiInput");
          if(input && input.value.length+text.length+1<=8000) input.value+=(input.value.trim()?" ":"")+text;
          else aiVoiceState="Достигнут предел 8 000 символов.";
        },
        onStatus:status=>{if(!session.stopping)aiVoiceState=status; aiRecognitionStatus();},
        onError:error=>{aiVoiceState=error; aiRecognitionStatus();},
        onEnd:finish
      });
      if(session.stopping){session.controller.stop();return;}
      aiVoiceState="Слушаю…";
      session.timer=setInterval(()=>{
        if(Date.now()-session.startedAt>=600000){aiVoiceState="Достигнут предел 10 минут.";stopAiVoiceInput();}
        else aiRecognitionStatus();
      },1000);
      aiRecognitionStatus();
    } catch(e) {
      aiVoiceState=({NotAllowedError:"Доступ к микрофону запрещён.",NotFoundError:"Микрофон не найден.",
        NotReadableError:"Микрофон занят или недоступен."})[e.name] || "Не удалось запустить микрофон.";
      finish();
    }
  } finally { aiRecognitionStarting=false; }
}
function stopAiVoiceInput() {
  const session=aiRecognitionSession;
  if(!session || session.stopping)return;
  session.stopping=true; clearInterval(session.timer);
  if(aiVoiceState==="Слушаю…" || aiVoiceState==="Распознаю…") aiVoiceState="Микрофон остановлен. Завершаю распознавание…";
  session.controller?.stop();
  renderAiDrawer();
}
