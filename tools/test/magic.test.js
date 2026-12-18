// Magic test: every spell in the library casts (cost, cooldown, requirements) and does its job against a dummy, charged and
// channelled spells respond to holding the button, and catalysts and requirements gate casting.
// Run: node tools/test/magic.test.js   (needs Playwright + Chromium; see tools/test/harness.js)
const {launch}=require('./harness.js');
const results=[];const ok=(name,cond,detail='')=>{results.push([cond?'PASS':'FAIL',name,detail]);};
(async()=>{const h=await launch({viewport:{width:800,height:450}});const {page,errors}=h;
 const E=(f,a)=>page.evaluate(f,a);
 await E(()=>{const g=window.__game;localStorage.clear();g.begin('spellblade');g.G.paused=true});
 await E(async()=>{const g=window.__game,G=g.G;window.__P=await import('/src/progression.js');window.__C=await import('/src/combat.js');window.__W=await import('/src/world.js');
  for(const e of G.enemies){e.x+=500;e.home={x:e.x,z:e.z}}
  window.T={run(n,dt=1/30){for(let i=0;i<n;i++)g.step(dt)},
   dummy(dist,side=0){const pl=G.pl;const e=G.enemies.find(x=>x.type==='knight');e.x=pl.x+Math.sin(pl.face)*dist+Math.cos(pl.face)*side;e.z=pl.z+Math.cos(pl.face)*dist-Math.sin(pl.face)*side;e.y=pl.y;e.home={x:e.x,z:e.z};
    e.baseMax=e.baseMax||e.maxHp;e.maxHp=e.baseMax;e.hp=50000;e.poise=e.maxPoise=99999;e.dead=false;e.active=true;e.a.root.visible=true;e.s={name:'idle',t:0};e.frozen=true;e.cd=99;e.bleedB=0;e.frostB=0;e.curseT=0;e.brittleT=0;e.burnT=0;return e}}});

 const ids=await E(()=>Object.keys(window.__game.SPELLS));
 ok('the spell library has at least 30 spells across 8 schools',ids.length>=30&&(await E(()=>Object.keys(window.__game.SCHOOLS).length))>=8,`${ids.length} spells`);
 const cast=id=>E(id=>{const g=window.__game,G=g.G,pl=G.pl,s=G.save,P=window.__P,S=g.SPELLS[id],fam=g.SCHOOLS[S.school].family;
  g.clearMagic();g.respawn();T.run(3);g.tp(-3,22);pl.face=0;pl.lock=null;pl.buffs={};pl.cds={};
  for(const k in s.attrs)s.attrs[k]=40;s.spells[id]=1;s.attuned=[id];s.spellSel=0;
  // a catalyst of the right family
  if(fam==='sorcery'){s.weapon='saber';s.offhand='glintwand'}else{s.weapon='mace';s.offhand='sacredseal'}g.equip(s.weapon,s.offhand);T.run(5);
  const far=['glintdart','arcanevolley','rimeshard','hex','radiantspear','arcbolt','flametoss','stormcall','starfall','judgment','collapse','gravitywell','eventhorizon','crimsonrite'].includes(id);
  const e=T.dummy(id==='embermine'?2.2:id==='thunderstep'?3:far?7:2.6);if(id==='hemorrhage')e.bleedB=40;
  pl.hp=P.maxHp()-60;const hp0=pl.hp;pl.fp=P.maxFp();const fp0=pl.fp,x0=pl.x,z0=pl.z;const allies0=(G.allies||[]).length,walls0=window.__W.walls.filter(w=>w.on&&w.tag==='ice').length;
  const hold=!!(S.charge||S.channel);if(hold)g.input.held.s1=true;g.press('s1');T.run(1);
  const started=pl.s.name==='cast'&&pl.s.id===id;const cost=fp0-pl.fp,hpCost=hp0-pl.hp;
  let buff=0,veil=0,sanct=false,allies=0,walls=0,maxMove=0,orbs=0;
  for(let i=0;i<200;i++){if(hold&&i===45)g.input.held.s1=false;pl.iframes=Math.max(pl.iframes,1);T.run(1);
   buff=Math.max(buff,...['edge','static','pact','winter','regen','ambush'].map(k=>pl.buffs[k]||0));veil=Math.max(veil,pl.veilT||0);sanct=sanct||!!pl.inSanct;
   allies=Math.max(allies,(G.allies||[]).length-allies0);walls=Math.max(walls,window.__W.walls.filter(w=>w.on&&w.tag==='ice').length-walls0);maxMove=Math.max(maxMove,Math.hypot(pl.x-x0,pl.z-z0));
   if(pl.s.orbs)orbs=Math.max(orbs,pl.s.orbs)}
  g.input.held.s1=false;
  // mirror veil: a blow during the veil is turned back on the attacker
  pl.iframes=0;let veilHit=null;if(id==='mirrorveil'){const e2=T.dummy(2);pl.veilT=.5;const r=window.__C.hitPlayer({dmg:30,poise:10,from:{x:e2.x,z:e2.z},att:e2,melee:true});veilHit={r,dmg:50000-e2.hp}}
  return {started,cost,hpCost,cd:S.cd?(pl.cds['sp_'+id]!==undefined):true,dmg:50000-e.hp,healed:pl.hp-(hp0-hpCost),buff,veil,veilHit,sanct,allies,walls,moved:maxMove,orbs,state:pl.s.name,bleed:e.bleedB,curse:e.curseT}},id);
 const R={};
 for(const id of ids){const r=await cast(id);R[id]=r;
  ok(`${id}: casts and pays its cost`,r.started&&(r.cost>0||r.hpCost>0)&&r.cd,`focus ${r.cost.toFixed(0)}${r.hpCost?`, health ${r.hpCost.toFixed(0)}`:''}`);
  const job={spectraledge:r.buff>0,staticblade:r.buff>0,crimsonpact:r.buff>0,wintersheart:r.buff>0&&r.dmg>0,mending:r.healed>0||r.buff>0,
   mirrorveil:r.veil>0&&r.veilHit.r==='dodged'&&r.veilHit.dmg>0,sanctuary:r.sanct,gravecall:r.allies>=2,glacialwall:r.walls>0&&r.dmg>0,
   shadowstep:r.moved>2,thunderstep:r.moved>4&&r.dmg>0,soulsiphon:r.dmg>0&&r.healed>0,arcanevolley:r.dmg>0&&r.orbs>=3,stormcall:r.dmg>0&&r.orbs>=3,
   hex:r.dmg>0&&r.curse>0}[id]??r.dmg>0;
  ok(`${id}: does its job`,job,JSON.stringify({dmg:Math.round(r.dmg),healed:Math.round(r.healed),buff:+r.buff.toFixed(1),moved:+r.moved.toFixed(1),allies:r.allies,walls:r.walls,orbs:r.orbs,veil:r.veilHit}));
  ok(`${id}: ends back in free movement`,r.state==='loco',r.state)}

 // gating: no catalyst, missing attributes, not enough focus
 const gate=await E(()=>{const g=window.__game,G=g.G,pl=G.pl,s=G.save,P=window.__P;g.respawn();T.run(3);const out={};
  s.weapon='greatsword';s.offhand=null;g.equip('greatsword',null);s.attuned=['glintdart'];T.run(2);out.noCat=P.spellBlock('glintdart');pl.fp=99;g.press('s1');T.run(2);out.noCatState=pl.s.name;
  s.weapon='saber';s.offhand='glintwand';g.equip('saber','glintwand');for(const k in s.attrs)s.attrs[k]=10;s.spells.starfall=1;s.attuned=['starfall'];T.run(2);out.req=P.spellBlock('starfall');
  g.press('s1');T.run(2);out.reqState=pl.s.name;for(const k in s.attrs)s.attrs[k]=40;s.attuned=['glintdart'];pl.fp=0;T.run(20);pl.fp=1;g.press('s1');T.run(2);out.fpState=pl.s.name;
  // two-handed weapons drop the off hand
  g.equip('greatsword','glintwand');out.twoHand=s.offhand;
  // spell power rises with the casting attribute and with catalyst upgrades
  s.weapon='saber';s.offhand='glintwand';g.equip('saber','glintwand');s.attrs.int=12;const p1=P.spellPower('glintdart');s.attrs.int=40;const p2=P.spellPower('glintdart');s.offhands.glintwand=3;const p3=P.spellPower('glintdart');s.offhands.glintwand=0;
  out.pow=[p1,p2,p3].map(Math.round);
  // cast speed rises with dexterity
  s.attrs.dex=10;const c1=P.castSpeed();s.attrs.dex=40;out.cs=[c1,P.castSpeed()];return out});
 ok('no catalyst: the spell is refused with a reason',/Needs/.test(gate.noCat)&&gate.noCatState!=='cast',gate.noCat);
 ok('missing attributes: the spell is refused with a reason',/Needs/.test(gate.req)&&gate.reqState!=='cast',gate.req);
 ok('not enough focus: the spell is refused',gate.fpState!=='cast');
 ok('a two-handed weapon takes the off hand',gate.twoHand===null);
 ok('spell power rises with the attribute and with catalyst upgrades',gate.pow[1]>gate.pow[0]&&gate.pow[2]>gate.pow[1],gate.pow.join(' → '));
 ok('cast speed rises with dexterity',gate.cs[1]>gate.cs[0],gate.cs.map(x=>x.toFixed(2)).join(' → '));

 // resistances: the same holy spear against the undead and against a frost-weak, fire-resistant guard
 const res=await E(()=>{const g=window.__game,G=g.G,C=window.__C;const h=G.enemies.find(e=>e.undead),gd=G.enemies.find(e=>e.type==='guard');
  const f=(e,kind)=>Math.round(C.foeDamage(e,{dmg:100,kind}));return {hollowHoly:f(h,'holy'),hollowPhys:f(h,'phys'),guardFire:f(gd,'fire'),guardFrost:f(gd,'frost')}});
 ok('the undead take more holy damage than physical',res.hollowHoly>res.hollowPhys,JSON.stringify(res));
 ok('guards resist fire and are weak to frost',res.guardFire<100&&res.guardFrost>100,JSON.stringify(res));

 console.log(results.map(r=>r.join('  ')).join('\n'));
 const real=errors.filter(e=>!/Failed to load resource/.test(e));console.log('page errors:',real.length?real.slice(0,10):'none');
 console.log(`${results.filter(r=>r[0]==='PASS').length}/${results.length} passed`);await h.close();process.exit(results.some(r=>r[0]==='FAIL')||real.length?1:0)})();
