// Progression test: every art casts with its cost and cooldown and does its job at rank 1 and rank 3,
// and weapon upgrades, art upgrades, the shop and talismans change the numbers they promise.
// Run: node tools/test/progression.test.js   (needs Playwright + Chromium; see tools/test/harness.js)
const {launch}=require('./harness.js');
const results=[];const ok=(name,cond,detail='')=>{results.push([cond?'PASS':'FAIL',name,detail]);};
(async()=>{const h=await launch({viewport:{width:800,height:450}});const {page,errors}=h;
 const E=(f,a)=>page.evaluate(f,a);
 await E(()=>{const g=window.__game;localStorage.clear();g.begin('vanguard');g.G.paused=true});
 await E(()=>{const g=window.__game,G=g.G;for(const e of G.enemies){e.x+=500;e.home={x:e.x,z:e.z}}
  window.T={run(n,dt=1/30){for(let i=0;i<n;i++)g.step(dt)},
   dummy(dist){const pl=G.pl;const e=G.enemies.find(x=>x.type==='knight');e.x=pl.x+Math.sin(pl.face)*dist;e.z=pl.z+Math.cos(pl.face)*dist;e.y=pl.y;e.home={x:e.x,z:e.z};
    e.hp=e.maxHp=5000;e.poise=e.maxPoise=9999;e.dead=false;e.active=true;e.a.root.visible=true;e.s={name:'idle',t:0};e.frozen=true;e.cd=99;return e}}});

 // each art at rank 1 and rank 3, cast at a dummy in front of the player
 const ARTS=['cleave','sunder','lance','bloom','ward','riposte','ashstep','warcry'];
 const cast=(id,rank)=>E(([id,rank])=>{const g=window.__game,G=g.G,pl=G.pl,s=G.save;
  g.respawn();T.run(3);g.tp(-3,22);pl.face=0;pl.lock=null;for(const k in pl.cds)pl.cds[k]=0;pl.buffs={};T.run(5);
  const far=id==='lance'||id==='bloom';const e=T.dummy(far?5:2.2);pl.hp=pl.maxHp?.()||pl.hp;pl.hp-=40;const hp0=pl.hp;
  s.arts[id]=rank;s.slots[0]=id;pl.fp=1e3;T.run(0);const P=window.__P;pl.fp=P.maxFp();const fp0=pl.fp;g.press('s1');T.run(1);
  const started=pl.s.name==='art'&&pl.s.id===id,cd=pl.cds[id]||0,fpCost=fp0-pl.fp;let buff=0;
  // riposte: the stance answers an enemy blow with a counter
  if(id==='riposte'){T.run(6);(pl.onParry||pl.api?.onParry)?.call(pl,e)}
  let endPush=0,mark=null;for(let i=0;i<(id==='ward'?240:150);i++){const w0=pl.buffs.ward||0;const ex=e.x,ez=e.z;T.run(1);buff=Math.max(buff,pl.buffs.ward||0,pl.buffs.warcry||0);if(w0>0&&!(pl.buffs.ward>0))mark={x:ex,z:ez,i};if(mark&&i===mark.i+12)endPush=Math.hypot(e.x-mark.x,e.z-mark.z)}
  return {started,cd,fpCost,dmg:5000-e.hp,buff,heal:pl.hp-hp0,moved:Math.hypot(pl.x+3,pl.z-22),pushed:id==='ward'?endPush:Math.hypot(e.x-e.home.x,e.z-e.home.z),state:pl.s.name}},[id,rank]);
 await E(async()=>{window.__P=await import('/src/progression.js')});const R={};
 for(const id of ARTS){R[id]=[await cast(id,1),await cast(id,3)];const [a,b]=R[id];
  ok(`${id}: casts, costs focus and goes on cooldown`,a.started&&a.fpCost>0&&a.cd>0,`focus ${a.fpCost}, cooldown ${a.cd}s`);
  const does={cleave:a.dmg>0,sunder:a.dmg>0,lance:a.dmg>0,bloom:a.dmg>0,ward:a.buff>0,riposte:a.dmg>0,ashstep:a.moved>2,warcry:a.buff>0}[id];
  ok(`${id}: does its job at rank 1`,does,JSON.stringify({dmg:a.dmg,buff:+a.buff.toFixed(1),moved:+a.moved.toFixed(1)}));
  const differs=b.dmg!==a.dmg||Math.abs(b.heal-a.heal)>1||b.cd!==a.cd||Math.abs(b.moved-a.moved)>.3||b.pushed-a.pushed>.5;
  ok(`${id}: rank 3 changes what it does`,differs,`r1 ${JSON.stringify({dmg:a.dmg,heal:a.heal,cd:a.cd})} r3 ${JSON.stringify({dmg:b.dmg,heal:b.heal,cd:b.cd,pushed:+b.pushed.toFixed(1)})}`);
 }

 // equipment and upgrades
 const eq=await E(async()=>{const g=window.__game,G=g.G,s=G.save;const P=await import('/src/progression.js'),N=await import('/src/npcs.js');
  const out={};s.embers=20000;s.shards=0;s.cores=0;
  const ar0=P.attackRating();s.shards=1;out.wup=P.upgradeWeapon(s.weapon);out.ar=[ar0,P.attackRating()];
  out.wupNoShard=P.upgradeWeapon(s.weapon);                       // second upgrade needs another shard
  const sh0=s.shards;out.buy=N.buy('shard');out.shards=[sh0,s.shards];
  s.arts.cleave=1;out.artNoCore=P.upgradeArt('cleave');s.cores=1;out.artUp=P.upgradeArt('cleave');out.rank=s.arts.cleave;
  const hp0=P.maxHp();P.grantTalisman('wren');if(!s.tslots.includes('wren'))s.tslots[0]='wren';out.hp=[hp0,P.maxHp()];
  const em0=s.embers;out.lv=P.levelUp('vig');out.em=[em0,s.embers];return out});
 ok('weapon upgrade raises attack rating',eq.wup&&eq.ar[1]>eq.ar[0],`${eq.ar[0]} → ${eq.ar[1]}`);
 ok('weapon upgrade is refused without a shard',eq.wupNoShard===false);
 ok('the shop sells a smithing shard',eq.buy&&eq.shards[1]===eq.shards[0]+1);
 ok('art upgrade needs an Ember Core, then ranks up',eq.artNoCore===false&&eq.artUp&&eq.rank===2);
 ok("Wren's ring raises max health by 12%",Math.abs(eq.hp[1]/eq.hp[0]-1.12)<.01,`${eq.hp[0]} → ${eq.hp[1]}`);
 ok('levelling spends embers',eq.lv&&eq.em[1]<eq.em[0]);

 console.log(results.map(r=>r.join('  ')).join('\n'));
 const real=errors.filter(e=>!/Failed to load resource/.test(e));console.log('page errors:',real.length?real.slice(0,10):'none');
 console.log(`${results.filter(r=>r[0]==='PASS').length}/${results.length} passed`);await h.close();process.exit(results.some(r=>r[0]==='FAIL')||real.length?1:0)})();
