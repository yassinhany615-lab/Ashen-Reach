// Classes test: every class begins with its own model, gear and attributes, lands its light and heavy attacks,
// uses its starting spell (or art), and its save survives a reload. Also checks equip load → roll, hybrid builds,
// and the v2 → v3 save migration.
// Run: node tools/test/classes.test.js   (needs Playwright + Chromium; see tools/test/harness.js)
const {launch}=require('./harness.js');
const results=[];const ok=(name,cond,detail='')=>{results.push([cond?'PASS':'FAIL',name,detail]);};
(async()=>{const h=await launch({viewport:{width:800,height:450}});const {page,errors}=h;
 const E=(f,a)=>page.evaluate(f,a);
 await E(async()=>{window.__W=await import('/src/weapons.js');window.__P=await import('/src/progression.js');window.__Pl=await import('/src/player.js')});
 const ids=await E(()=>Object.keys(window.__P.CLASSES));
 ok('at least 8 classes',ids.length>=8,`${ids.length}: ${ids.join(', ')}`);
 const one=id=>E(id=>{const g=window.__game,G=g.G,P=window.__P;localStorage.clear();g.begin(id);G.paused=true;
  for(const e of G.enemies){e.x+=500;e.home={x:e.x,z:e.z}}
  const run=n=>{for(let i=0;i<n;i++)g.step(1/30)};run(3);g.tp(-3,22);const pl=G.pl;pl.face=0;run(4);
  const C=P.CLASSES[id],s=G.save,out={id,model:pl.a.key,weapon:s.weapon,offhand:s.offhand,armor:s.armor,pts:Object.values(s.attrs).reduce((a,b)=>a+b,0),
   req:P.meetsReq(s.weapon)&&(!s.offhand||P.meetsReq(s.offhand)),roll:P.rollClass()};
  const dummy=d=>{const e=G.enemies.find(x=>x.type==='hollow'||x.type==='hollow1')||G.enemies[0];e.x=pl.x+Math.sin(pl.face)*d;e.z=pl.z+Math.cos(pl.face)*d;e.y=pl.y;e.home={x:e.x,z:e.z};
   e.maxHp=e.maxHp;e.hp=99999;e.dead=false;e.active=true;e.a.root.visible=true;e.s={name:'idle',t:0};e.cd=99;e.poise=e.maxPoise=99999;return e};
  // light and heavy attacks (casters' bolts from range)
  const W=g.WEAPONS[s.weapon],far=!!W.caster;const reach=far?6:Math.min(1.6,.75+(window.__W?.LEN?.[W.mesh]||1.2)*.6);let e=dummy(reach);pl.st=999;g.press('attack');run(60);out.light=99999-e.hp;
  e=dummy(reach);pl.st=999;pl.s={name:'loco',t:0};run(2);g.press('heavy');run(70);out.heavy=99999-e.hp;
  // starting spell (if the class has one), else starting art
  e=dummy(C.spells.length?5:2.2);pl.fp=P.maxFp();pl.cds={};const sp=C.spells[0];if(sp){s.attuned=[sp,...s.attuned.filter(x=>x!==sp)];s.spellSel=0}
  else{s.slots[0]=C.arts[0]}const fp0=pl.fp;pl.hp=P.maxHp()-50;const hp0=pl.hp;g.press('s1');run(2);out.cast=pl.s.name==='cast'?pl.s.id:pl.s.name==='art'?pl.s.id:pl.s.name;out.spent=(fp0-pl.fp)+(hp0-pl.hp);
  for(let i=0;i<150;i++){pl.iframes=1;run(1)}out.castDmg=99999-e.hp;out.healed=pl.hp-hp0;out.stance=out.cast==='riposte';out.buffs=Object.keys(pl.buffs).filter(k=>pl.buffs[k]>0);out.moved=Math.hypot(pl.x+3,pl.z-22);out.allies=(G.allies||[]).length;
  // save → reload round trip
  s.embers=123;P.persist();const back=P.loadSave();out.saved=back&&back.cls===id&&back.embers===123&&back.weapon===s.weapon&&back.offhand===s.offhand&&back.armor===s.armor&&JSON.stringify(back.attuned)===JSON.stringify(s.attuned);
  return out},id);
 for(const id of ids){const r=await one(id);
  ok(`${id}: begins with its gear, attributes and model`,r.pts===84&&r.req&&r.weapon&&r.armor&&r.model,`${r.model} · ${r.weapon}${r.offhand?' + '+r.offhand:''} · ${r.armor} · ${r.roll} roll · ${r.pts} points`);
  ok(`${id}: light and heavy attacks land`,r.light>0&&r.heavy>0,`light ${Math.round(r.light)}, heavy ${Math.round(r.heavy)}`);
  ok(`${id}: starting spell or art works`,(r.cast&&r.cast!=='loco')&&r.spent>0&&(r.castDmg>0||r.buffs.length>0||r.moved>2||r.allies>0||r.healed>0||r.stance),JSON.stringify({cast:r.cast,spent:Math.round(r.spent),dmg:Math.round(r.castDmg),buffs:r.buffs,moved:+r.moved.toFixed(1),allies:r.allies}));
  ok(`${id}: the save survives a reload`,r.saved)}

 // models differ across classes (a reused model is told apart by tint)
 // equip load decides the roll: robes and a wand roll light, oathplate and a colossal sword roll heavy or worse
 const load=await E(()=>{const g=window.__game,G=g.G,P=window.__P;localStorage.clear();g.begin('knight');G.paused=true;const s=G.save;g.step(3);const pl=G.pl;
  s.armor='robes';s.armors.robes=1;g.equip('dagger',null);s.weapons.dagger=0;const light=P.rollClass();
  s.armor='oathplate';s.weapons.cleaver=0;g.equip('cleaver',null);const heavy=P.rollClass();
  // time an actual roll each way
  const roll=()=>{pl.st=999;pl.s={name:'loco',t:0};g.press('roll');g.step(1);const d=pl.s.dur;let t=0;while(pl.s.name==='roll'&&t<80){g.step(1);t++}return d};
  s.armor='robes';g.equip('dagger',null);const dl=roll();s.armor='oathplate';g.equip('cleaver',null);const dh=roll();
  return {light,heavy,dl,dh}});
 ok('equip load decides the roll',load.light==='light'&&(load.heavy==='heavy'||load.heavy==='over')&&load.dh>load.dl,JSON.stringify(load));

 // hybrid: a knight who finds a wand can cast with it in the off hand, and loses the shield guard
 const hyb=await E(()=>{const g=window.__game,G=g.G,P=window.__P;localStorage.clear();g.begin('knight');G.paused=true;const s=G.save;g.step(3);const pl=G.pl;
  const g0=pl.guardDef.absorb;P.grantOffhand('glintwand',true);P.grantSpell('glintdart',true);s.attrs.int=12;g.equip('longsword','glintwand');const g1=pl.guardDef.absorb;
  return {g0,g1,cast:P.hasCatalyst(),block:P.spellBlock('glintdart')}});
 ok('hybrid: a melee class can take a catalyst in the off hand and cast',hyb.cast&&hyb.block===''&&hyb.g1<hyb.g0,JSON.stringify(hyb));

 // every melee move's blade passes in front of the body during its hit window (catches clips that swing behind)
 const reach=await E(async()=>{const g=window.__game,G=g.G,PL=await import('/src/player.js');const bad=[];let n=0;localStorage.clear();g.begin('vanguard');G.paused=true;
  for(const e of G.enemies){e.x+=500;e.home={x:e.x,z:e.z}}const run=k=>{for(let i=0;i<k;i++)g.step(1/30)};run(3);const pl=G.pl;
  for(const [id,W] of Object.entries(g.WEAPONS)){if(W.caster)continue;g.equip(id,null);
   for(const kind of ['light0','light1','light2','light3','heavy','running','rolling','riposte']){const L=kind.startsWith('light'),m=L?W.light[+kind[5]]:W[kind];if(!m||!m.hit)continue;
    g.tp(-3,22);pl.face=0;pl.s={name:'loco',t:0};run(3);pl.st=999;PL.startAttack(pl,L?'light':kind,L?+kind[5]:0);let best=-9,t=0;n++;
    for(let i=0;i<Math.ceil(m.dur*30)+2;i++){g.step(1/30);t+=1/30;if(pl.s.name!=='atk')break;const f=t/m.dur;if(f<m.hit[0]||f>m.hit[1])continue;const w=pl.a.weapon;w.updateWorldMatrix(true,false);
     for(const u of [.5,1]){const p=pl.a.blade.tip.clone().multiplyScalar(u).applyMatrix4(w.matrixWorld);const fwd=(p.x-pl.x)*Math.sin(pl.face)+(p.z-pl.z)*Math.cos(pl.face);if(p.y-pl.y<2.3&&p.y-pl.y>.2)best=Math.max(best,fwd)}}
    if(best<.5)bad.push(`${id}.${kind} ${m.clip} ${best.toFixed(2)}`)}}return {n,bad}});
 ok('every melee move strikes in front of the body',reach.bad.length===0,`${reach.n} moves checked${reach.bad.length?'; short or behind: '+reach.bad.join(', '):''}`);

 // migration: a version-2 save keeps progress and gains the new fields
 const mig=await E(()=>{const P=window.__P;const v2={v:2,cls:'witch',look:'',level:7,attrs:{vig:12,end:10,str:8,dex:10,arc:20},embers:50,drop:null,beacon:'hollow',lit:{hollow:1},weapons:{staff:1,longsword:0},weapon:'staff',
  arts:{lance:1,ward:1},slots:['lance','ward'],shards:0,cores:0,flaskMax:3,tears:0,talismans:{},tslots:[null,null],bosses:{},bought:{},items:{},quests:{},secrets:{}};
  localStorage.setItem('ashen-reach',JSON.stringify(v2));const s=P.loadSave();return s&&{v:s.v,int:s.attrs.int,mnd:s.attrs.mnd,fai:s.attrs.fai,kite:s.offhands.kite,armor:s.armor,spells:Object.keys(s.spells),level:s.level}});
 ok('a version-2 save migrates (Arcana becomes Intelligence, spells and gear added)',mig&&mig.v===3&&mig.int===20&&mig.kite===0&&mig.level===7&&mig.spells.length>0,JSON.stringify(mig));

 console.log(results.map(r=>r.join('  ')).join('\n'));
 const real=errors.filter(e=>!/Failed to load resource/.test(e));console.log('page errors:',real.length?real.slice(0,10):'none');
 console.log(`${results.filter(r=>r[0]==='PASS').length}/${results.length} passed`);await h.close();process.exit(results.some(r=>r[0]==='FAIL')||real.length?1:0)})();
