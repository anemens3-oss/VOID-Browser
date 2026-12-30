import fs from "node:fs";
import {performance} from "node:perf_hooks";
const file=".tools/performance-phase02-before/profile-0/state.json";
const samples=[];
for(let i=0;i<20;i++){
 const run=twice=>{const start=performance.now();let early=JSON.parse(fs.readFileSync(file,"utf8"));const saved=twice?JSON.parse(fs.readFileSync(file,"utf8")):early;if(saved.history.length!==early.history.length)throw Error("State changed");return performance.now()-start};
 let before,after;if(i%2){after=run(false);before=run(true)}else{before=run(true);after=run(false)}
 samples.push({beforeMs:before,afterMs:after});
}
const median=v=>[...v].sort((a,b)=>a-b).slice(9,11).reduce((a,b)=>a+b)/2;
const r={bytes:fs.statSync(file).size,runs:20,scope:"Only file reads and JSON parsing, warm OS cache; not total application startup",beforeMedianMs:median(samples.map(x=>x.beforeMs)),afterMedianMs:median(samples.map(x=>x.afterMs)),samples};
fs.writeFileSync(".tools/performance-phase02-profile-read.json",JSON.stringify(r,null,2));console.log(JSON.stringify(r));
