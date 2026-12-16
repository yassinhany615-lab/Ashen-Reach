const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});await p.goto(process.env.GAME_URL||'http://localhost:8765/index.html');
await p.waitForFunction(()=>!document.getElementById('start').disabled,null,{timeout:240000});await p.tap('#start');await p.waitForTimeout(1500);
for(const [n,x,z,f] of [['start',3.9,7.4,0],['road',1,30,0],['bridge',0,118,0],['arena',0,150,0]]){
 const r=await p.evaluate(([x,z,f])=>new Promise(res=>{const g=window.__game;g.pl.x=x;g.pl.z=z;g.pl.face=f;g.setCam(f,.25);g.step(3);const R=g.renderer;
  // time the CPU side of update (animation mixers etc.)
  let t0=performance.now();for(let i=0;i<30;i++)g.step(1);const upd=(performance.now()-t0)/30;
  setTimeout(()=>{R.info.autoReset=false;R.info.reset();requestAnimationFrame(()=>{const i=R.info.render;res({calls:i.calls,tris:i.triangles,updateMs:upd.toFixed(2),skinned:(()=>{let c=0;g.renderer&&0;return c})()});R.info.autoReset=true})},600)}),[x,z,f]);
 console.log(n,JSON.stringify(r))}
await b.close()})();
