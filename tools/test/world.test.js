// World test: every spawn stands on solid ground, and every boss engages, attacks and pays out.
// Run: node tools/test/world.test.js   (needs Playwright + Chromium; see tools/test/harness.js)
const {launch}=require('./harness.js');
const results=[];const ok=(name,cond,detail='')=>{results.push([cond?'PASS':'FAIL',name,detail]);};
(async()=>{const h=await launch({viewport:{width:960,height:540}});const {page,errors}=h;
 const E=(f,a)=>page.evaluate(f,a);
 await E(()=>{const g=window.__game;localStorage.clear();g.begin('vanguard');g.G.paused=true});

 // ground under everything that spawns (the player dies below y=-8; the crypt floor is at -7)
 const ground=await E(()=>{const g=window.__game,G=g.G;const bad=[];
  const chk=(k,x,z)=>{g.tp(x,z);if(G.pl.y<-7.5)bad.push(`${k}@${x},${z} y=${G.pl.y.toFixed(1)}`)};
  for(const e of G.enemies)chk(e.type,e.home.x,e.home.z);
  for(const b of Object.values(G.bosses))chk('boss '+b.id,b.x,b.z);
  for(const b of g.BEACONS)chk('beacon '+(b.id||b.name),b.x,b.z);
  return {n:G.enemies.length,bad}});
 ok('every enemy, boss and beacon stands above the kill plane',ground.bad.length===0,ground.bad.length?ground.bad.join('; '):`${ground.n} enemies checked`);

 // each boss: walk in, it must engage, attack within 15 s, enter phase two, and grant its reward when felled
 const rewards={warden:s=>s.weapons.cleaver!==undefined,antler:s=>s.weapons.gravestaff!==undefined,vael:s=>s.weapons.lance!==undefined||s.arts?.lance!==undefined,oriel:s=>s.weapons.oathkeeper!==undefined};
 for(const id of Object.keys(rewards)){
  const r=await E((id)=>{const g=window.__game,G=g.G,pl=G.pl,b=G.bosses[id];if(pl.dead)g.respawn?.();pl.hp=99999;
   g.tp(b.x+4,b.z+4);for(let i=0;i<3;i++)g.step(1/30);const engaged=G.activeBoss===b;
   let atkAt=-1;for(let n=0;n<450;n++){g.step(1/30);pl.hp=99999;if(b.s.name==='attack'&&atkAt<0){atkAt=n}}
   b.hp=b.maxHp*.45;for(let n=0;n<150;n++){g.step(1/30);pl.hp=99999}const phase=b.phase;
   b.hp=1;b.die({});for(let n=0;n<10;n++)g.step(1/30);G.activeBoss=null;
   return {engaged,atkAt,phase,dead:b.dead,saved:!!G.save.bosses[id],dead_pl:pl.dead,save:G.save}},id);
  ok(`${id}: engages when you enter the arena`,r.engaged);
  ok(`${id}: attacks within 15 s`,r.atkAt>=0,r.atkAt>=0?`first attack after ${(r.atkAt/30).toFixed(1)} s`:'never attacked');
  ok(`${id}: enters phase two below half health`,r.phase===2);
  ok(`${id}: felled, saved and rewarded`,r.dead&&r.saved&&rewards[id](r.save));
 }
 console.log(results.map(r=>r.join('  ')).join('\n'));
 const real=errors.filter(e=>!/Failed to load resource/.test(e));console.log('page errors:',real.length?real.slice(0,10):'none');
 console.log(`${results.filter(r=>r[0]==='PASS').length}/${results.length} passed`);await h.close();process.exit(results.some(r=>r[0]==='FAIL')||real.length?1:0)})();
