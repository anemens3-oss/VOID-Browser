const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {validateWav,transcribe}=require("../src/local-speech");
function pcmWav(pcm) {
  const b=Buffer.alloc(44+pcm.length);
  b.write("RIFF"); b.writeUInt32LE(36+pcm.length,4); b.write("WAVEfmt ",8);
  b.writeUInt32LE(16,16); b.writeUInt16LE(1,20); b.writeUInt16LE(1,22);
  b.writeUInt32LE(16000,24); b.writeUInt32LE(32000,28); b.writeUInt16LE(2,32);
  b.writeUInt16LE(16,34); b.write("data",36); b.writeUInt32LE(pcm.length,40); pcm.copy(b,44);
  return b;
}
const sample=pcmWav(Buffer.alloc(32000));
assert.doesNotThrow(()=>validateWav(sample));
assert.throws(()=>validateWav(Buffer.from("invalid")));
const broken=Buffer.from(sample); broken.writeUInt32LE(44100,24);
assert.throws(()=>validateWav(broken));
assert.throws(()=>validateWav(pcmWav(Buffer.alloc(16000*2*31))));
async function integration() {
  if (!process.env.VOID_SPEECH_TEST_WAV) return;
  const raw=fs.readFileSync(process.env.VOID_SPEECH_TEST_WAV);
  assert.equal(raw.readUInt32LE(24),16000);
  let pos=12;
  while(pos+8<raw.length && raw.toString("ascii",pos,pos+4)!=="data")
    pos+=8+raw.readUInt32LE(pos+4)+(raw.readUInt32LE(pos+4)%2);
  assert.ok(pos+8<raw.length);
  const runtime=path.resolve(".tools/void-speech/runtime");
  const text=await transcribe({exe:path.join(runtime,"whisper-cli.exe"),model:path.join(runtime,"ggml-base.bin")},
    pcmWav(raw.subarray(pos+8,pos+8+raw.readUInt32LE(pos+4))),"ru");
  assert.match(text,/[А-Яа-яЁё]/);
  console.log("Russian local transcription:",text);
}
integration().then(()=>console.log("Stage 6 speech tests passed")).catch(e=>{console.error(e.message);process.exitCode=1;});
