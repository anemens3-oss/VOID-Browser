import { _electron } from "playwright-core";
import path from "node:path";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
const root=path.resolve(".tools/visual-captures/stage6");
await fs.mkdir(root,{recursive:true});
const app=await _electron.launch({executablePath:path.resolve(".tools/electron/electron.exe"),
  args:[".","--user-data-dir="+path.resolve(".tools/stage6-profile-"+Date.now()),
    "--use-fake-device-for-media-stream","--use-file-for-fake-audio-capture="+path.resolve(".tools/void-speech/russian-test.wav")]});
try {
  const page=await app.firstWindow();
  page.on("dialog",d=>d.accept());
  await page.waitForFunction(()=>window.void && typeof toggleAiDrawer==="function" && typeof cmd==="function" && window.voidSpeech);
  await page.evaluate(()=>document.querySelector("#launch")?.remove());
  await page.evaluate(()=>window.void.command("welcome",{reason:"skipped"}));
  await page.evaluate(()=>toggleAiDrawer(true));
  await page.screenshot({path:path.join(root,"assistant.png")});
  await page.evaluate(()=>showAiVoiceSettings());
  await page.screenshot({path:path.join(root,"settings.png")});
  const voices=await page.evaluate(()=>window.voidVoice.voices().map(v=>({name:v.name,lang:v.lang,local:v.localService})));
  console.log("Electron local voices",JSON.stringify(voices));
  await page.waitForFunction(()=>window.voidVoice.preferredVoice(),null,{timeout:15000});
  const playback=await page.evaluate(async()=>{
    const voice=window.voidVoice.preferredVoice();
    window.voidVoice.save({voiceURI:voice.voiceURI,lang:voice.lang,rate:1,volume:0.6,autoSpeak:false});
    const started=new Promise(resolve=>{
      const timer=setTimeout(()=>resolve(false),10000);
      const listener=e=>{if(e.detail){clearTimeout(timer);window.removeEventListener("void-voice-state",listener);resolve(e.detail==="Воспроизводится озвучка");}};
      window.addEventListener("void-voice-state",listener);
    });
    const result=window.voidVoice.speak("Здравствуйте. Проверка озвучки VOID.");
    const speaking=await started;
    window.voidVoice.stop();
    return {result,speaking,settings:window.voidVoice.settings};
  });
  assert.equal(playback.result.ok,true);
  assert.equal(playback.speaking,true,"Speech synthesis did not start");
  assert.equal(playback.settings.volume,0.6);
  await page.locator('[data-voice="close"]').click();
  await page.evaluate(()=>startAiVoiceInput());
  await page.waitForFunction(()=>!!aiRecognitionSession?.controller,null,{timeout:15000});
  await page.screenshot({path:path.join(root,"recording.png")});
  await page.waitForFunction(()=>document.querySelector("#aiInput")?.value.length>10,null,{timeout:90000});
  await page.evaluate(()=>stopAiVoiceInput());
  await page.waitForFunction(()=>!aiRecognitionSession,null,{timeout:90000});
  const text=await page.locator("#aiInput").inputValue();
  assert.match(text,/[А-Яа-яЁё]/);
  await page.screenshot({path:path.join(root,"transcribed.png")});
  await page.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException("Denied","NotAllowedError");};});
  await page.evaluate(()=>startAiVoiceInput());
  assert.match(await page.locator(".aiVoiceState").innerText(),/запрещён/);
  await page.evaluate(()=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException("Missing","NotFoundError");};});
  await page.evaluate(()=>startAiVoiceInput());
  assert.match(await page.locator(".aiVoiceState").innerText(),/не найден/);
  await page.evaluate(()=>toggleAiDrawer(false));
  await page.evaluate(()=>toggleAiDrawer(true));
  assert.equal(await page.locator("#aiInput").inputValue(),text);
  console.log("Fake microphone, Russian transcription, stop, permission denial and reopen passed");
} finally {
  const child=app.process();
  await Promise.race([app.close().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,3000))]);
  if(child.exitCode===null)child.kill();
}

