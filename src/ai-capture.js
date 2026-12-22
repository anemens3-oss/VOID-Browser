// Microphone capture for local Whisper. Each segment is mono 16 kHz PCM.
(() => {
  function wav(samples, rate) {
    const length=Math.floor(samples.length*16000/rate);
    const buf=new ArrayBuffer(44+length*2), v=new DataView(buf);
    const str=(offset,s)=>[...s].forEach((c,i)=>v.setUint8(offset+i,c.charCodeAt(0)));
    str(0,"RIFF"); v.setUint32(4,36+length*2,true); str(8,"WAVE"); str(12,"fmt ");
    v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,1,true);
    v.setUint32(24,16000,true); v.setUint32(28,32000,true); v.setUint16(32,2,true);
    v.setUint16(34,16,true); str(36,"data"); v.setUint32(40,length*2,true);
    for(let i=0;i<length;i++){
      const pos=i*rate/16000, a=Math.floor(pos), f=pos-a;
      const x=Math.max(-1,Math.min(1,(samples[a]||0)*(1-f)+(samples[a+1]||0)*f));
      v.setInt16(44+i*2,x<0?x*32768:x*32767,true);
    }
    const bytes=new Uint8Array(buf); let binary="";
    for(let i=0;i<bytes.length;i+=8192) binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(binary);
  }
  async function start({onText,onStatus,onError,onEnd,onLevel=()=>{},lang,silenceSeconds=10}) {
    const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true}});
    let ctx, node, source, gain, closed=false, chunks=[], count=0, quiet=0, heard=false;
    let queue=Promise.resolve(), pending=0, failure=false, lastSpeech=Date.now();
    const stopTracks=()=>stream.getTracks().forEach(t=>t.stop());
    try {
      ctx=new AudioContext(); source=ctx.createMediaStreamSource(stream);
      node=ctx.createScriptProcessor(4096,1,1); gain=ctx.createGain(); gain.gain.value=0;
      source.connect(node); node.connect(gain); gain.connect(ctx.destination);
      await ctx.resume();
    } catch(e) { stopTracks(); await ctx?.close().catch(()=>{}); throw e; }
    function flush(){
      if (!heard || count < ctx.sampleRate*0.3) { chunks=[]; count=0; quiet=0; heard=false; return; }
      const data=new Float32Array(count); let offset=0;
      for(const chunk of chunks){data.set(chunk,offset);offset+=chunk.length;}
      chunks=[];count=0;quiet=0;heard=false;
      if(pending>=3){failure=true;onError("Очередь распознавания переполнена. Остановите запись и дождитесь текста."); stop(); return;}
      pending++;
      const encoded=wav(data,ctx.sampleRate);
      queue=queue.then(async()=>{
        onStatus("Распознаю…");
        const result=await window.void.command("speechTranscribe",{wav:encoded,lang});
        if(!result?.ok){failure=true;onError(result?.error||"Ошибка распознавания."); stop(); return;}
        if(result.text) onText(result.text);
      }).catch(()=>{failure=true;onError("Ошибка локального распознавания.");stop();})
        .finally(()=>{pending--; if(!closed&&!failure) onStatus("Слушаю…");});
    }
    function stop(){
      if(!closed){
        closed=true; node.onaudioprocess=null; source.disconnect(); node.disconnect(); gain.disconnect();
        stopTracks(); flush(); ctx.close().catch(()=>{});
        queue.finally(()=>onEnd());
      }
      return queue;
    }
    node.onaudioprocess=ev=>{
      if(closed)return;
      const data=ev.inputBuffer.getChannelData(0); let sum=0;
      for(const x of data) sum+=x*x;
      const speech=Math.sqrt(sum/data.length)>0.008;
      onLevel(Math.min(1,Math.sqrt(sum/data.length)*12));
      if(speech){heard=true;quiet=0;lastSpeech=Date.now();}
      else quiet+=data.length;
      if(heard){chunks.push(new Float32Array(data));count+=data.length;}
      if(count>=ctx.sampleRate*8 || (heard && quiet>=ctx.sampleRate*1.2)) flush();
      if(Date.now()-lastSpeech>=silenceSeconds*1000){onStatus("Запись остановлена после паузы.");stop().then(()=>onStatus("Запись завершена."));}
    };
    stream.getTracks().forEach(t=>t.onended=()=>{onError("Микрофон отключён.");stop();});
    return {stop};
  }
  window.voidSpeech={start,wav};
})();
