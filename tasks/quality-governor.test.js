const fs=require('fs'), vm=require('vm');
const ctx={}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(require('path').join(__dirname,'..','arena.js'),'utf8')+';this.G=createQualityGovernor;',ctx);
// Old rule, verbatim logic from main, for comparison
function oldRule(){let samples=0,slow=0;return {update(t,d,playing){if(t<2&&playing&&d>0&&d<500){samples++;if(d>21)slow++;if(samples===60){if(slow>12)t++;slow=0;samples=0;}}return t;}}}
function sim(g, segments){ // segments: [ms, playing, frameFn(i)->delta]
  let tier=0, now=0, hist=[];
  for(const [dur,playing,fn] of segments){let el=0,i=0;while(el<dur){const d=fn(i++);now+=d;el+=d;tier=g.update(tier,d,playing,!playing);} hist.push(tier);}
  return {tier,hist};
}
const T=['high','medium','low'];
const title=[5000,false,()=>16.7], title30=[5000,false,()=>33.4], title120=[5000,false,()=>8.33];
const hitchStart=[3000,true,i=>i%3===0?50:16.7]; // choppy first 3 s
const smooth=s=>[s*1000,true,()=>16.7];
const choppy1s=[1000,true,()=>30];
const gpu=s=>[s*1000,true,i=>i%2?30:24]; // sustained overload ~37 fps
const cases=[
 ['60 Hz smooth for 60 s', [title,smooth(60)], 'high'],
 ['choppy first 3 s of a run, then smooth', [title,hitchStart,smooth(30)], 'high'],
 ['one choppy second mid-run', [title,smooth(10),choppy1s,smooth(20)], 'high'],
 ['two choppy seconds mid-run', [title,smooth(10),[2000,true,()=>30],smooth(20)], 'high'],
 ['iPhone Low Power Mode: 30 fps cap everywhere', [title30,[60000,true,()=>33.4]], 'high'],
 ['120 Hz device, occasional 20 ms frames', [title120,[30000,true,i=>i%4?8.33:20]], 'high'],
 ['sustained overload (~37 fps) for 12 s', [title,gpu(12)], 'medium'],
 ['sustained overload for 30 s', [title,gpu(30)], 'low'],
 ['overload 12 s then smooth 15 s (recovers)', [title,gpu(12),smooth(15)], 'high'],
 ['overload, recover, overload again within 20 s, then smooth (locks lower)', [title,gpu(12),smooth(10),gpu(12),smooth(30)], 'medium'],
 ['pause in the middle of overload does not count', [title,[4000,true,i=>i%2?30:24],[20000,false,()=>30],[4000,true,i=>i%2?30:24]], 'high'],
];
let fail=0;
for(const [name,segs,want] of cases){
  const n=T[sim(ctx.G(false),segs).tier], o=T[sim(oldRule(),segs).tier];
  const ok=n===want; if(!ok)fail++;
  console.log((ok?'PASS':'FAIL').padEnd(5), name.padEnd(74), 'new:',n.padEnd(7),'old:',o);
}
const L=sim(ctx.G(true),[title,gpu(30)]).tier; console.log((L===0?'PASS':'FAIL').padEnd(5),'?quality=high locks the tier'.padEnd(74),'new:',T[L]); if(L!==0)fail++;
process.exit(fail?1:0);
