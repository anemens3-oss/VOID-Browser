// Local whisper.cpp adapter. Audio never leaves this process/machine.
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const run = promisify(execFile);

function validateWav(wav) {
  if (!Buffer.isBuffer(wav) || wav.length < 44 || wav.length > 44 + 16000 * 2 * 30 ||
      wav.toString("ascii",0,4) !== "RIFF" || wav.toString("ascii",8,12) !== "WAVE" ||
      wav.toString("ascii",12,16) !== "fmt " || wav.readUInt16LE(20) !== 1 ||
      wav.readUInt16LE(22) !== 1 || wav.readUInt32LE(24) !== 16000 ||
      wav.readUInt16LE(34) !== 16 || wav.toString("ascii",36,40) !== "data" ||
      wav.readUInt32LE(40) !== wav.length - 44) throw Error("Некорректный WAV");
}
async function transcribe(config, wav, lang) {
  validateWav(wav);
  if (!["ru","en"].includes(lang) || !config?.exe || !config?.model) throw Error("Настройте локальный Whisper");
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),"void-stt-"));
  try {
    const input=path.join(dir,"input.wav"), model=path.join(dir,"model.bin");
    await fs.writeFile(input,wav);
    // Windows CLI builds may use narrow file paths. Pass ASCII relative names.
    try { await fs.link(config.model,model); }
    catch { await fs.copyFile(config.model,model); }
    await run(config.exe,["-m","model.bin","-f","input.wav","-l",lang,"-nt","-otxt","-of","result"],
      {cwd:dir,windowsHide:true,timeout:120000,maxBuffer:2*1024*1024});
    return (await fs.readFile(path.join(dir,"result.txt"),"utf8")).trim();
  } finally { await fs.rm(dir,{recursive:true,force:true}); }
}
module.exports = {validateWav,transcribe};
