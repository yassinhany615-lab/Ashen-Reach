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

 // the illusory wall: one strike opens the crypt
 const wall=await E(async()=>{const g=window.__game,G=g.G,pl=G.pl;g.respawn();for(let i=0;i<3;i++)g.step(1/30);g.tp(-40,58.4);pl.face=0;pl.lock=null;for(let i=0;i<5;i++)g.step(1/30);
  const before=!!G.save.opened.crypt;g.press('attack');for(let i=0;i<40;i++)g.step(1/30);return {before,after:!!G.save.opened.crypt}});
 ok('striking the illusory wall opens the crypt',!wall.before&&wall.after);

 // every pickup: stand on it, it is offered, and taking it lands in the save (none buried in rock or ground)
 const picks=await E(async()=>{const g=window.__game,G=g.G,pl=G.pl,N=await import('/src/npcs.js'),W=await import('/src/world.js');const bad=[];
  for(const p of W.PICKUPS){g.tp(p.x,p.z);for(let i=0;i<4;i++)g.step(1/30);const off=Math.hypot(pl.x-p.x,pl.z-p.z);const it=N.nearestInteract();
   if(!it||it.kind!=='item'||it.it.p.id!==p.id){bad.push(`${p.id}: not offered (pushed ${off.toFixed(1)} m, got ${it?.kind||'nothing'})`);continue}
   N.interact(it);if(!G.save.picked[p.id])bad.push(`${p.id}: not saved`)}
  return {n:W.PICKUPS.length,bad}});
 ok('every pickup can be reached and taken',picks.bad.length===0,picks.bad.length?picks.bad.join('; '):`${picks.n} pickups`);

 // every beacon lights, sets the respawn point and rests the player
 const bea=await E(async()=>{const g=window.__game,G=g.G,pl=G.pl,N=await import('/src/npcs.js');const bad=[];
  for(const b of g.BEACONS){g.tp(b.x+1.2,b.z);for(let i=0;i<3;i++)g.step(1/30);pl.hp=10;const it=N.nearestInteract();
   if(!it||it.kind!=='beacon'||it.b.id!==b.id){bad.push(b.id+': not offered');continue}N.interact(it);for(let i=0;i<5;i++)g.step(1/30);
   if(!G.save.lit[b.id]||G.save.beacon!==b.id||pl.hp<20)bad.push(`${b.id}: lit ${!!G.save.lit[b.id]} hp ${pl.hp}`);window.__game.closePanel?.();for(let i=0;i<90&&pl.s.name!=='loco';i++)g.step(1/30)}
  return bad});
 ok('every beacon lights, becomes the respawn point and restores health',bea.length===0,bea.join('; '));

 // enemies get tougher the further you go
 const diff=await E(()=>{const G=window.__game.G,by={};for(const e of G.enemies){if(e.minion)continue;(by[e.region]=by[e.region]||[]).push(e.maxHp/(e.A.hp||1))}
  const avg=k=>by[k]?by[k].reduce((a,b)=>a+b,0)/by[k].length:0;return ['hollow','bridge','crypt','keep','graves'].map(k=>[k,+avg(k).toFixed(2)])});
 ok('enemy toughness rises region by region',diff.every((d,i)=>i===0||d[1]>=diff[i-1][1]),JSON.stringify(diff));

 // the NPC threads: Wren's lantern, Calder's lesson, Varn after the Warden
 const npc=await E(async()=>{const g=window.__game,G=g.G,pl=G.pl,N=await import('/src/npcs.js');const s=G.save;
  const talk=id=>{const n=N.NPCS.find(x=>x.id===id);g.tp(n.x+1.3,n.z);for(let i=0;i<3;i++)g.step(1/30);const it=N.nearestInteract();if(it?.kind==='npc'&&it.n.id===id){N.interact(it);return true}return false};
  const out={};out.wren1=talk('wren')&&s.npc.wren===1;g.tp(-41,53);for(let i=0;i<3;i++)g.step(1/30);const it=N.nearestInteract();if(it?.kind==='item')N.interact(it);out.lantern=!!s.picked.lantern;
  talk('wren');out.wren=s.npc.wren===2&&!!s.talismans.wren;
  delete s.arts.riposte;talk('calder');await new Promise(r=>setTimeout(r,2800));out.calder=!!s.arts.riposte;
  talk('varn');await new Promise(r=>setTimeout(r,2800));out.varn=!!s.talismans.charm;return out});
 ok("Wren's quest: ask, find the lantern, get her ring",npc.wren1&&npc.lantern&&npc.wren,JSON.stringify(npc));
 ok('Ser Calder teaches Riposte Stance',npc.calder);
 ok('Varn rewards you once the Warden is dead',npc.varn);
 console.log(results.map(r=>r.join('  ')).join('\n'));
 const real=errors.filter(e=>!/Failed to load resource/.test(e));console.log('page errors:',real.length?real.slice(0,10):'none');
 console.log(`${results.filter(r=>r[0]==='PASS').length}/${results.length} passed`);await h.close();process.exit(results.some(r=>r[0]==='FAIL')||real.length?1:0)})();
