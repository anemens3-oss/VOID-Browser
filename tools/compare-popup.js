const fs=require('node:fs'),path=require('node:path'),{PNG}=require('pngjs');
const [reference,capture,output,...crop]=process.argv.slice(2);
if(!reference||!capture||!output||crop.length!==4)throw Error('Usage: reference.png capture.png output-directory x y width height');
const a=PNG.sync.read(fs.readFileSync(reference)),b=PNG.sync.read(fs.readFileSync(capture));
const [x,y,w,h]=crop.map(Number);
if(![x,y,w,h].every(Number.isInteger)||x<0||y<0||w<1||h<1||x+w>a.width||y+h>a.height)throw Error('Invalid original crop');
const width=Math.max(w,b.width),height=Math.max(h,b.height);
const original=new PNG({width,height}),current=new PNG({width,height}),diff=new PNG({width,height}),overlay=new PNG({width,height});
original.data.fill(255);current.data.fill(255);
PNG.bitblt(a,original,x,y,w,h,0,0);PNG.bitblt(b,current,0,0,b.width,b.height,0,0);
let error=0;
for(let i=0;i<diff.data.length;i+=4){for(let c=0;c<3;c++){const d=Math.abs(original.data[i+c]-current.data[i+c]);diff.data[i+c]=d;overlay.data[i+c]=Math.round((original.data[i+c]+current.data[i+c])/2);error+=d;}diff.data[i+3]=overlay.data[i+3]=255;}
fs.mkdirSync(output,{recursive:true});
for(const [name,img]of Object.entries({original,current,difference:diff,overlay}))fs.writeFileSync(path.join(output,name+'.png'),PNG.sync.write(img));
fs.writeFileSync(path.join(output,'measurement.json'),JSON.stringify({reference,capture,crop:{x,y,width:w,height:h},void:{width:b.width,height:b.height},resized:false,meanAbsoluteChannelError:error/(width*height*3),note:'Unscaled crop comparison; different content and locale contribute to error. Not a fidelity percentage.'},null,2));
