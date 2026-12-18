// Combat systems test: drives the game frame by frame and checks the rules hold.
// Run: node tools/test/combat.test.js   (needs Playwright + Chromium; see tools/test/harness.js)
const {launch}=require('./harness.js');
const results=[];const ok=(name,cond,detail='')=>{results.push([cond?'PASS':'FAIL',name,detail]);};
(async()=>{const h=await launch({viewport:{width:960,height:540}});const {page,errors}=h;
 const E=f=>page.evaluate(f);
 await E(()=>{const g=window.__game;localStorage.clear();g.begin('vanguard');g.G.paused=true});
 await E(async()=>{window.__Pg=await import('/src/progression.js')});
 // helpers inside the page
 await E(()=>{const g=window.__game,G=g.G;window.T={
  run(n,dt=1/30){for(let i=0;i<n;i++)g.step(dt)},
  // stand a dummy enemy in front of the player, AI frozen
  dummy(dist=1.6,type='hollow'){const pl=G.pl;const e=G.enemies.find(x=>x.type===type&&!x.dead);e.x=pl.x+Math.sin(pl.face)*dist;e.z=pl.z+Math.cos(pl.face)*dist;e.y=pl.y;e.home={x:e.x,z:e.z};e.hp=e.maxHp;e.poise=e.maxPoise;
   e.s={name:'idle',t:0};e.frozen=true;return e},
  pos(){const p=G.pl;return {x:p.x,z:p.z,s:p.s.name,hp:p.hp,st:p.st}}};
  // freeze AI of dummies: wrap updateEnemies think by making them notice nothing
 });
 // clear all enemies near the start so tests are controlled
 await E(()=>{const G=window.__game.G;for(const e of G.enemies){e.x+=500;e.home={x:e.x,z:e.z}}T.run(2)});

 // 1. locomotion: run speed and stride match (no foot sliding)
 const loco=await E(async()=>{const g=window.__game,G=g.G,pl=G.pl;const W=await import('/src/world.js');g.tp(W.pathX(22),22);pl.face=0;G.cam.yaw=Math.PI;T.run(5);g.input.mx=0;g.input.my=-1;const x0=pl.x,z0=pl.z;T.run(60);const d=Math.hypot(pl.x-x0,pl.z-z0);
  const clip=pl.a.curName,ts=pl.a.cur.timeScale,nat=g.naturalSpeed(pl.a,clip);g.input.my=0;T.run(10);return {d,clip,ts,nat,animSpeed:nat*ts}});
 ok('runs forward at run speed (4.3 m/s)',loco.d>7.8&&loco.d<9.2,`moved ${loco.d.toFixed(2)} m in 2 s (${loco.clip})`);
 ok('stride matches ground speed (no sliding)',Math.abs(loco.animSpeed-loco.d/2)<.35,`animation ${loco.animSpeed.toFixed(2)} m/s vs ground ${(loco.d/2).toFixed(2)} m/s`);
 const stop=await E(()=>{const pl=window.__game.G.pl;const x=pl.x,z=pl.z;T.run(45);return Math.hypot(pl.x-x,pl.z-z)});
 ok('stands still without input',stop<.02,`drift ${stop.toFixed(3)} m in 1.5 s`);

 // 2. light attack hits a target in front (blade sweep)
 const hit=await E(()=>{const g=window.__game,G=g.G,pl=G.pl;const e=T.dummy(1.7);const hp=e.hp;g.press('attack');T.run(30);return {before:hp,after:e.hp,state:pl.s.name}});
 ok('light attack lands with the blade',hit.after<hit.before,`hp ${hit.before}→${hit.after}`);
 // 3. combo chain: three buffered presses give tc1→tc2→tc3
 const chain=await E(()=>{const g=window.__game,pl=g.G.pl;for(const e of g.G.enemies)e.ripT=0;T.run(30);const seen=[];g.press('attack');for(let i=0;i<120;i++){T.run(1);if(pl.s.name==='atk'&&!seen.includes(pl.s.move.clip))seen.push(pl.s.move.clip);if(pl.s.name==='atk'&&pl.s.t/pl.s.dur>.6)g.press('attack')}return seen});
 ok('light attacks chain into a combo',chain.join()==='tc1,tc2,tc3',chain.join(' → '));
 // 4. attacks spend stamina; empty stamina blocks attacks
 const stam=await E(()=>{const g=window.__game,pl=g.G.pl;T.run(60);const s0=pl.st;g.press('attack');T.run(2);const s1=pl.st;T.run(30);pl.st=0;pl.stDelay=2;g.press('attack');T.run(2);const blocked=pl.s.name!=='atk';T.run(90);return {s0,s1,blocked,regen:pl.st}});
 ok('attacks cost stamina',stam.s1<stam.s0-10,`${stam.s0.toFixed(0)}→${stam.s1.toFixed(0)}`);
 ok('no stamina, no attack',stam.blocked);
 ok('stamina recovers',stam.regen>40,`after 3 s: ${stam.regen.toFixed(0)}`);
 // 5. roll: distance and invincibility
 const roll=await E(()=>{const g=window.__game,G=g.G,pl=G.pl;T.run(40);const x0=pl.x,z0=pl.z;g.press('roll');let iframes=0,frames=0;for(let i=0;i<30;i++){T.run(1);if(pl.s.name==='roll'){frames++;if(pl.iframes>0)iframes++}}return {d:Math.hypot(pl.x-x0,pl.z-z0),iframes,frames}});
 ok('roll travels ~3.3 m',roll.d>2.9&&roll.d<3.8,`${roll.d.toFixed(2)} m`);
 ok('roll has invincibility frames',roll.iframes>=8&&roll.iframes<roll.frames,`${roll.iframes} of ${roll.frames} frames`);
 // the roll fires as the button goes down (held, not released), and moving cancels the get-up at the end
 const rp=await E(()=>{const g=window.__game,G=g.G,pl=G.pl;T.run(40);pl.st=999;g.input.held.roll=true;g.press('roll');T.run(1);const first=pl.s.name;
  // keep holding through the roll and move: it flows into a sprint
  g.input.my=-1;for(let i=0;i<40;i++)T.run(1);const sprint=pl.sprinting;g.input.held.roll=false;g.input.my=0;T.run(30);
  // cancel: roll, then push the stick once the travel is mostly done
  g.press('roll');T.run(1);const full=Math.round(pl.s.dur*30);let t=0;while(pl.s.name==='roll'&&t<60){if(pl.s.t/pl.s.dur>.62)g.input.my=-1;T.run(1);t++}g.input.my=0;
  return {first,sprint,cancelAt:t,full,after:pl.s.name}});
 ok('roll starts on the frame the button goes down, even while held',rp.first==='roll',rp.first);
 ok('holding the roll button flows into a sprint',rp.sprint===true,String(rp.sprint));
 ok('moving cancels the roll\'s get-up',rp.after==='loco'&&rp.cancelAt<rp.full-3,`left the roll at frame ${rp.cancelAt} of ${rp.full}`);
 // 6. enemy blow during i-frames misses; outside, it lands
 const dodge=await E(()=>{const g=window.__game,G=g.G,pl=G.pl;T.run(40);const A=window.__game.G;
  const fake={x:pl.x+1,z:pl.z,team:'foe'};const hp0=pl.hp;pl.iframes=.2;const r1=A.hooks.__hit?null:null;return {hp0}});
 const guard=await E(async()=>{const C=await import('/src/combat.js');const g=window.__game,G=g.G,pl=G.pl;T.run(40);const from={x:pl.x+Math.sin(pl.face)*1.5,z:pl.z+Math.cos(pl.face)*1.5};
  pl.iframes=.3;const a=C.hitPlayer({dmg:30,poise:20,from,melee:true});pl.iframes=0;
  const hp0=pl.hp;const b=C.hitPlayer({dmg:30,poise:20,from,melee:true});const hp1=pl.hp;T.run(30);
  g.input.held.guard=true;T.run(2);pl.parryT=0;const st0=pl.st;const c=C.hitPlayer({dmg:30,poise:20,from,melee:true});const hp2=pl.hp,st1=pl.st;
  g.input.held.guard=false;T.run(20);g.input.held.guard=true;T.run(1);const d=C.hitPlayer({dmg:30,poise:20,from,melee:true,att:{onParried(){window.__parried=1}}});g.input.held.guard=false;T.run(30);
  const e=C.hitPlayer({dmg:30,poise:20,from,melee:true,unblockable:true});
  return {a,b,dmgTaken:hp0-hp1,abs:window.__Pg?window.__Pg.absorb('phys'):null,c,chip:hp1-hp2,stCost:st0-st1,d,parried:!!window.__parried,e}});
 ok('i-frames avoid a blow',guard.a==='dodged');
 ok('an unguarded blow lands, less what the armour absorbs',guard.b==='hit'&&Math.abs(guard.dmgTaken-Math.round(30*(1-guard.abs)))<=1,`took ${guard.dmgTaken} of 30 (armour absorbs ${Math.round(guard.abs*100)}%)`);
 ok('guarding blocks most damage, costs stamina',guard.c==='blocked'&&guard.chip<10&&guard.stCost>15,`chip ${guard.chip}, stamina ${guard.stCost.toFixed(0)}`);
 ok('raising the guard just in time parries',guard.d==='parried'&&guard.parried);
 ok('red-glint attacks ignore the guard',guard.e==='hit');
 // 7. poise break → stagger → riposte
 const rip=await E(()=>{const g=window.__game,G=g.G,pl=G.pl;pl.hp=999;T.run(60);const e=T.dummy(1.6,'hollowSword');e.hp=e.maxHp=5000;e.poise=1;g.press('attack');for(let i=0;i<40&&e.s.name!=='stagger';i++)T.run(1);
  const st=e.s.name,ripT=e.ripT;T.run(25);const hp=e.hp;pl.face=Math.atan2(e.x-pl.x,e.z-pl.z);e.ripT=1.5;e.s={name:'stagger',t:0,dur:1.5};g.press('attack');T.run(1);const kind=pl.s.kind;T.run(45);return {st,ripT,kind,dealt:hp-e.hp}});
 ok('breaking poise staggers the enemy',rip.st==='stagger'&&rip.ripT>0);
 ok('attacking a staggered enemy ripostes',rip.kind==='riposte'&&rip.dealt>100,`riposte dealt ${rip.dealt}`);
 // 8. lock-on and target switching
 const lock=await E(()=>{const g=window.__game,G=g.G,pl=G.pl;const a=T.dummy(5,'hollow');a.frozen=true;const b=G.enemies.find(x=>x.type==='knight');b.x=pl.x+Math.sin(pl.face+.5)*6;b.z=pl.z+Math.cos(pl.face+.5)*6;
  g.press('lock');T.run(2);const first=pl.lock&&pl.lock.type;g.press('switchR');T.run(1);g.press('switchL');T.run(1);const after=pl.lock&&pl.lock.type;g.press('lock');T.run(1);return {first,after,off:!pl.lock}});
 ok('lock-on acquires a target',!!lock.first,lock.first);
 ok('lock-on toggles off',lock.off);
 // 9. enemy AI attacks a standing player and its blow connects
 const ai=await E(()=>{const g=window.__game,G=g.G,pl=G.pl;pl.hp=9999;pl.lock=null;for(const e of G.enemies){e.x+=0}const e=G.enemies.find(x=>x.type==='hollow'&&!x.dead);e.x=pl.x+Math.sin(pl.face)*4;e.z=pl.z+Math.cos(pl.face)*4;e.home={x:e.x,z:e.z};
  e.face=Math.atan2(pl.x-e.x,pl.z-e.z);e.s={name:'idle',t:0};e.hp=e.maxHp;const hp=pl.hp;let attacked=0;for(let i=0;i<300;i++){T.run(1);if(e.s.name==='attack')attacked++}return {attacked,dmg:hp-pl.hp,state:e.s.name}});
 ok('an enemy notices, closes in and attacks',ai.attacked>0,`attack frames ${ai.attacked}`);
 ok('the enemy\'s blow hits a standing player',ai.dmg>0,`player lost ${ai.dmg}`);
 // 10. kill → embers
 const kill=await E(()=>{const g=window.__game,G=g.G,pl=G.pl;const em=G.save.embers;const e=T.dummy(1.7,'hollow');e.hp=1;g.press('attack');T.run(40);return {dead:e.dead,gained:G.save.embers-em}});
 ok('killing pays embers',kill.dead&&kill.gained>0,`+${kill.gained}`);
 // 11. arts: cost focus, go on cooldown, deal damage
 const art=await E(()=>{const g=window.__game,G=g.G,pl=G.pl;T.run(60);pl.fp=100;const e=T.dummy(1.8,'knight');e.hp=e.maxHp=3000;const fp=pl.fp,hp=e.hp;g.press('s1');T.run(60);return {fp:fp-pl.fp,cd:pl.cds.cleave,dealt:hp-e.hp}});
 ok('Whirling Cleave costs focus and recovers',art.fp>=17&&art.cd>3,`focus −${art.fp.toFixed(0)}, cooldown ${art.cd?.toFixed(1)} s`);
 ok('Whirling Cleave hits',art.dealt>0,`dealt ${art.dealt}`);
 // 12. level up and weapon upgrade change numbers
 const prog=await E(async()=>{const P=await import('/src/progression.js');const G=window.__game.G;G.save.embers=5000;G.save.shards=5;const hp0=P.maxHp(),ar0=P.attackRating();
  P.levelUp('vig');P.levelUp('str');const ok1=P.upgradeWeapon('greatsword');return {hp:[hp0,P.maxHp()],ar:[ar0,P.attackRating()],up:ok1,lvl:G.save.level}});
 ok('leveling Vigour raises health',prog.hp[1]>prog.hp[0],prog.hp.join('→'));
 ok('Strength and upgrades raise attack',prog.ar[1]>prog.ar[0]&&prog.up,prog.ar.join('→'));
 // 13. death drops embers; respawn at beacon
 const death=await E(()=>{const g=window.__game,G=g.G,pl=G.pl;G.save.embers=321;pl.takeDamage(99999,{});const dead=pl.dead;const drop=G.save.drop&&G.save.drop.n;window.__game.respawn();return {dead,drop,alive:!pl.dead,hp:pl.hp}});
 ok('dying leaves your embers behind',death.dead&&death.drop===321);
 ok('respawn restores the player',death.alive&&death.hp>100);
 // 14. boss: entering the arena starts the fight; phase two at half health
 const boss=await E(()=>{const g=window.__game,G=g.G,pl=G.pl;pl.hp=99999;g.tp(0,165);T.run(10);const b=G.bosses.warden;const eng=b.engaged,fog=G.activeBoss===b;T.run(90);b.hp=b.maxHp*.45;T.run(10);const ph=b.phase;
  let atk=0;for(let i=0;i<300;i++){T.run(1);if(b.s.name==='attack')atk++}b.hp=1;b.die({});T.run(10);return {eng,fog,ph,atk,dead:b.dead,saved:!!G.save.bosses.warden,cleaver:G.save.weapons.cleaver!==undefined}});
 ok('the Warden engages when you enter the arena',boss.eng&&boss.fog);
 ok('the Warden enters phase two below half health',boss.ph===2);
 ok('the Warden attacks',boss.atk>0,`attack frames ${boss.atk}`);
 ok('felling the Warden grants the Cleaver',boss.dead&&boss.saved&&boss.cleaver);
 console.log(results.map(r=>r.join('  ')).join('\n'));
 const real=errors.filter(e=>!/Failed to load resource/.test(e));console.log('page errors:',real.length?real.slice(0,10):'none');
 console.log(`${results.filter(r=>r[0]==='PASS').length}/${results.length} passed`);await h.close();process.exit(results.some(r=>r[0]==='FAIL')||real.length?1:0)})();
