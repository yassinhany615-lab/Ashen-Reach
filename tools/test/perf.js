// Performance probe. Headless Chromium renders with SwiftShader (a CPU rasteriser), so wall-clock fps here
// says nothing about a phone. What it can measure honestly:
//  - simulation cost: ms of CPU per game step (AI, animation mixers, physics, combat) with every enemy awake
//  - render load: draw calls and triangles the GPU would be asked for at each location
// Budgets are rough mid-range-phone targets: < 4 ms/step on a desktop CPU here, < 300 draw calls, < 800k triangles per frame
// (shadow pass and post-processing included).
const {launch}=require('./harness.js');
const SPOTS=[['hollow beacon',2.5,6],['hollow road',0,40],['bridge',0,112],["warden's arena",0,150],['canyon',-84,27],
 ['keep yard',-138,44],['keep (vael)',-150,108],['graves',3,220],['mire chapel',-8,272]];
(async()=>{const h=await launch({viewport:{width:844,height:390},touch:true});const {page}=h;let fail=0;
 await page.evaluate(()=>{localStorage.clear();window.__game.begin('vanguard')});await page.waitForTimeout(1500);
 const meta=await page.evaluate(()=>({enemies:window.__game.G.enemies.length,bosses:(window.__game.G.bosses||[]).length}));
 console.log(`world: ${meta.enemies} enemies`);
 const rows=[];
 for(const [n,x,z] of SPOTS){
  const r=await page.evaluate(async([x,z])=>{const g=window.__game,G=g.G;g.tp(x,z);G.pl.hp=1e6;
   g.step(10); // settle camera, wake nearby enemies
   // simulation cost: everything awake (they normally sleep beyond ~60 m; this is the worst case)
   for(const e of G.enemies){if(!e.dead){e.awake=true}}
   const N=40,t0=performance.now();g.step(N,1/60);const ms=(performance.now()-t0)/N;
   const awake=G.enemies.filter(e=>!e.dead&&Math.hypot(e.x-G.pl.x,e.z-G.pl.z)<60).length;
   // one rendered frame's counts
   const R=g.renderer,raf=()=>new Promise(res=>requestAnimationFrame(res));
   await raf();R.info.autoReset=false;R.info.reset();await raf(); // our callback runs after the game's frame: exactly one frame counted
   const i=R.info.render,out={calls:i.calls,tris:i.triangles,ms:+ms.toFixed(2),near:awake,geoms:R.info.memory.geometries,tex:R.info.memory.textures};
   R.info.autoReset=true;G.pl.hp=G.pl.maxHp||100;return out},[x,z]);
  rows.push([n,r]);
  const bad=r.ms>4||r.calls>300||r.tris>800000;if(bad)fail++;
  console.log(`${bad?'OVER':'ok  '}  ${n.padEnd(15)} step ${String(r.ms).padStart(5)} ms  calls ${String(r.calls).padStart(4)}  tris ${String(r.tris).padStart(7)}  foes<60m ${r.near}`)}
 const mem=rows.at(-1)[1];console.log(`GPU memory objects: ${mem.geoms} geometries, ${mem.tex} textures`);
 const errs=h.errors.filter(e=>!/ERR_FAILED/.test(e)); // the harness aborts Google Fonts on purpose
 if(errs.length){console.log('page errors:',errs.slice(0,5));fail++}
 console.log(fail?`${fail} over budget`:'all within budget');await h.close();process.exit(fail?1:0)})();
