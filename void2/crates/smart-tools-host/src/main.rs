use std::{io::{self, Read, Write, Cursor}, path::PathBuf, process::{Command, Stdio}, time::{Duration, Instant}, thread};
use serde_json::{Value,json};
use base64::{Engine as _,engine::general_purpose::STANDARD};
fn image_data(v:&Value)->Result<image::DynamicImage,String>{
 let text=v["image"].as_str().ok_or("Image required")?;
 if text.len()>8*1024*1024{return Err("Image exceeds 8 MiB".into())}
 let b=STANDARD.decode(text.split_once(',').map(|x|x.1).unwrap_or(text)).map_err(|_|"Invalid Base64")?;
 let reader=image::ImageReader::new(Cursor::new(&b)).with_guessed_format().map_err(|e|e.to_string())?;
 if !matches!(reader.format(),Some(image::ImageFormat::Png|image::ImageFormat::Jpeg)){return Err("PNG/JPEG only".into())}
 let (w,h)=reader.into_dimensions().map_err(|e|e.to_string())?;
 if w==0||h==0||w>4096||h>4096||u64::from(w)*u64::from(h)>16_000_000{return Err("Image dimensions exceed limit".into())}
 image::load_from_memory(&b).map_err(|e|e.to_string())
}
fn ocr_binary()->PathBuf{
 if cfg!(windows){std::env::current_exe().unwrap_or_default().parent().unwrap_or(std::path::Path::new(".")).join("ocr/tesseract.exe")}
 else{PathBuf::from("/usr/bin/tesseract")}
}
fn handle(v:Value)->Result<Value,String>{
 match v["op"].as_str().unwrap_or(""){
 "containersCompile"=>{
  if v["policy"].to_string().len()>1024*1024{return Err("Container policy exceeds 1 MiB".into())}
  Ok(void_containers_core::Policy::compile(v["policy"].clone())?.compiled())
 },
 "status"=>Ok(json!({"qr":true,"ocr":ocr_binary().is_file(),"supportedLanguages":["eng","rus","ukr"]})),
 "qrEncode"=>{
  let text=v["text"].as_str().ok_or("Text required")?;
  if text.len()>2048{return Err("QR text exceeds 2048 bytes".into())}
  let code=qrcode::QrCode::new(text.as_bytes()).map_err(|e|e.to_string())?;
  let svg=code.render::<qrcode::render::svg::Color>().min_dimensions(512,512).build();
  Ok(json!({"image":format!("data:image/svg+xml;base64,{}",STANDARD.encode(svg))}))
 },
 "qrDecode"=>{
  let gray=image_data(&v)?.to_luma8();
  let mut prepared=rqrr::PreparedImage::prepare(gray);
  let texts:Vec<String>=prepared.detect_grids().into_iter().filter_map(|grid|grid.decode().ok().map(|(_,text)|text)).collect();
  Ok(json!({"texts":texts}))
 },
 "ocr"=>{
  let image=image_data(&v)?;
  let language=v["language"].as_str().unwrap_or("eng");
  if language.is_empty() || language.split('+').any(|s|!["eng","rus","ukr"].contains(&s)){return Err("Unsupported language".into())}
  let binary=ocr_binary();if !binary.is_file(){return Err("Local Tesseract runtime is not installed".into())}
  let mut png=Cursor::new(Vec::new());
  image.write_to(&mut png,image::ImageFormat::Png).map_err(|e|e.to_string())?;
  let mut cmd=Command::new(&binary);
  cmd.arg("stdin").arg("stdout").arg("-l").arg(language).arg("--psm").arg("6").env("OMP_THREAD_LIMIT","1").env("OMP_NUM_THREADS","1").stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null());
  #[cfg(windows)] {use std::os::windows::process::CommandExt;cmd.creation_flags(0x08000000);if let Some(dir)=binary.parent(){cmd.current_dir(dir).arg("--tessdata-dir").arg(dir.join("tessdata"));}}
  let mut child=cmd.spawn().map_err(|e|e.to_string())?;let start=Instant::now();
  let mut input=child.stdin.take().ok_or("OCR stdin unavailable")?;
  let output=child.stdout.take().ok_or("OCR stdout unavailable")?;
  let writer=thread::spawn(move||input.write_all(png.get_ref()));
  let reader=thread::spawn(move||{let mut bytes=Vec::new();output.take(256*1024+1).read_to_end(&mut bytes).map(|_|bytes)});
  loop{
   if let Some(status)=child.try_wait().map_err(|e|e.to_string())?{if !status.success(){return Err("OCR failed. Check installed language models".into())}break}
   if start.elapsed()>Duration::from_secs(30){let _=child.kill();let _=child.wait();return Err("OCR timed out".into())}
   thread::sleep(Duration::from_millis(25));
  }
  writer.join().map_err(|_|"OCR input thread failed")?.map_err(|e|e.to_string())?;
  let bytes=reader.join().map_err(|_|"OCR output thread failed")?.map_err(|e|e.to_string())?;
  if bytes.len()>256*1024{return Err("OCR text exceeds limit".into())}
  Ok(json!({"text":String::from_utf8(bytes).map_err(|e|e.to_string())?}))
 },
 _=>Err("Unknown operation".into())
 }
}
fn main(){
 let mut input=io::stdin().lock();let mut header=[0u8;4];
 if input.read_exact(&mut header).is_err(){return}
 let len=u32::from_ne_bytes(header) as usize;if len==0||len>8*1024*1024{return}
 let mut bytes=vec![0;len];if input.read_exact(&mut bytes).is_err(){return}
 let result=serde_json::from_slice(&bytes).map_err(|_|"Invalid JSON".to_string()).and_then(|value:Value|{
  if value["op"].as_str()==Some("qrDecode"){
   let (send,receive)=std::sync::mpsc::channel();
   thread::spawn(move||{let _=send.send(handle(value));});
   receive.recv_timeout(Duration::from_secs(30)).map_err(|_|"QR decoding timed out".to_string())?
  }else{handle(value)}
 });
 let response=match result{Ok(data)=>json!({"ok":true,"data":data}),Err(error)=>json!({"ok":false,"error":error})};
 if let Ok(encoded)=serde_json::to_vec(&response){
  if encoded.len()>1024*1024{return}
  let mut out=io::stdout().lock();let _=out.write_all(&(encoded.len() as u32).to_ne_bytes());let _=out.write_all(&encoded);let _=out.flush();
 }
}
