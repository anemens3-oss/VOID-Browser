import sys,json,struct,subprocess,base64,pathlib,io,time,resource
from PIL import Image,ImageDraw,ImageFont
exe=sys.argv[1]
measurements=[]
def native(payload):
 data=json.dumps(payload,ensure_ascii=False).encode()
 start=time.perf_counter();before=resource.getrusage(resource.RUSAGE_CHILDREN)
 p=subprocess.run([exe],input=struct.pack("=I",len(data))+data,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=40,check=True)
 after=resource.getrusage(resource.RUSAGE_CHILDREN)
 measurements.append({"op":payload["op"],"language":payload.get("language"),"elapsedMs":(time.perf_counter()-start)*1000,"childCpuMs":((after.ru_utime+after.ru_stime)-(before.ru_utime+before.ru_stime))*1000,"childrenLifetimeMaxRssKiB":after.ru_maxrss})
 assert len(p.stdout)>=4, "No native response"
 size=struct.unpack("=I",p.stdout[:4])[0]
 assert size==len(p.stdout)-4, "Bad native framing"
 return json.loads(p.stdout[4:])
def call(payload):
 r=native(payload);assert r["ok"],r
 return r["data"]
out=pathlib.Path(".tools/smart-host-evidence");out.mkdir(parents=True,exist_ok=True)
qr=call({"op":"qrEncode","text":"VOID SMART TOOLS TEST"})
svg=base64.b64decode(qr["image"].split(",",1)[1]);(out/"qr.svg").write_bytes(svg)
subprocess.run(["rsvg-convert",str(out/"qr.svg"),"-o",str(out/"qr.png")],check=True)
img="data:image/png;base64,"+base64.b64encode((out/"qr.png").read_bytes()).decode()
assert "VOID SMART TOOLS TEST" in call({"op":"qrDecode","image":img})["texts"]
assert not native({"op":"shell","command":"anything"})["ok"]
assert not native({"op":"qrDecode","image":"not_base64"})["ok"]
assert not native({"op":"qrEncode","text":"x"*2049})["ok"]
results={"qrRoundTrip":True,"unknownOperationRejected":True,"invalidImageRejected":True,"ocr":{}}
for lang,text in [("eng","HELLO VOID"),("rus","ПРИВЕТ МИР"),("ukr","ПРИВІТ СВІТ")]:
 im=Image.new("RGB",(1000,180),"white");d=ImageDraw.Draw(im);font=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",64);d.text((20,40),text,font=font,fill="black")
 b=io.BytesIO();im.save(b,format="PNG")
 value=call({"op":"ocr","language":lang,"image":base64.b64encode(b.getvalue()).decode()})["text"].strip()
 assert text in value, (lang,value)
 results["ocr"][lang]=value
results["measurements"]=measurements
results["measurementScope"]="Single Linux fixture runs. CPU includes waited children; max RSS is lifetime high-water across children, not per-module PSS."
(out/"results.json").write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding="utf-8")
print(json.dumps(results,ensure_ascii=False))
