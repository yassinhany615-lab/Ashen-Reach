// Bosses: one shared fight loop (arena, intro, phases, death, rewards) and a moveset per boss.
//
//  Haldric, the Hollow Warden   bridge arena · greatsword duel; phase 2 sets his blade alight (ember bursts, delayed combos)
//  Brannoch, the Drowned Antler graves arena · huge beast: slams, charges, a grab; phase 2 calls the drowned and pools miasma
//  Vael, Choir of Cinders       keep arena · caster: orb volleys, fire lances, novas, teleports; phase 2 splits into echoes
//  Oriel, the Pale Oath         hidden crypt · fast duelist who parries careless attacks
import {THREE} from './core.js';
import {G,note,toast,later} from './state.js';
import {makeActor,play,drive,stepActor,naturalSpeed,setOpacity,removeActor} from './assets.js';
import {enemyWeapon} from './weapons.js';
import {groundY,moveBody,ARENAS,CRYPT} from './world.js';
import {angDiff,clamp} from './util.js';
import {sweep,inArc,hitPlayer,areaBlow,lineBlow,statusTick,shake,hitstop} from './combat.js';
import {glow,burst,zone,shoot,C,ring,makeTrail,trailPush,clearZones,clearShots} from './fx.js';
import {sfx,say,setMusic} from './audio.js';
import {fogWalls} from './props.js';
import {grantWeapon,grantArt,grantTalisman,grantSpell,grantArmor,grantOffhand,persist} from './progression.js';
import {spawnMinion,clearMinions} from './enemies.js';

const glint=new THREE.Color(5,4.6,3.6),redGlint=new THREE.Color(6,.7,.3);
const V=new THREE.Vector3(),V2=new THREE.Vector3();

/* ---------- movesets ----------
   same fields as regular enemy attacks; plus: phase (from which phase it's used), w (weight), zoneAt (show a danger
   decal at the landing point), fx(b,s,f) for anything special each frame. */
const DEFS={
 warden:{name:'Haldric, the Hollow Warden',model:'warden',scale:1.45,weapon:'greatsword',wscale:1.35,hp:1500,poise:150,dmg:34,embers:3200,
  arena:'warden',intro:'warden_intro',death:'warden_death',music:'music_boss',
  clips:{idle:'gs_idle',walk:'gs_walk',run:'gs_run',stagger:'stagger',death:'gs_death',roar:'gs_power'},
  moves:[{clip:'tc1',dur:1.2,hit:[.46,.8],range:3.6,dmg:1,poise:30,track:.32,chain:'tc2',w:3},
   {clip:'tc2',dur:1.1,hit:[.34,.68],range:3.6,dmg:1.05,poise:30,track:.2,chain:'tc3',noStart:true},
   {clip:'tc3',dur:1.3,hit:[.2,.48],range:3.8,dmg:1.4,poise:45,track:.12,noStart:true},
   {clip:'gs_heavy',dur:1.55,hit:[.38,.6],range:4,dmg:1.6,poise:60,track:.36,w:2},
   {clip:'leap',dur:1.8,hit:[.54,.68],range:4.5,dmg:1.8,poise:70,track:.34,w:2,quake:{at:.7,r:3.2,phase:2}},
   {clip:'leap',dur:2.0,hit:[.54,.68],range:12,minRange:5,dmg:1.6,poise:80,track:.4,leap:3.7,zoneAt:.56,knock:true,w:2},
   {clip:'gs_kick',dur:1.2,hit:[.3,.48],range:2.4,dmg:.6,poise:60,limb:'arc',arc:[2.4,.8],unblockable:true,track:.3,w:1},
   {clip:'gs_slashA',dur:1.4,hit:[.46,.68],range:4,dmg:1.2,poise:40,track:.36,chain:'gs_slashB',phase:2,w:3,fire:true},
   {clip:'gs_slashB',dur:1.0,hit:[.24,.5],range:4,dmg:1.2,poise:40,track:.25,chain:'gs_slashC',noStart:true,fire:true},
   {clip:'gs_slashC',dur:1.3,hit:[.08,.38],range:4,dmg:1.5,poise:60,track:.25,noStart:true,fire:true},
   {clip:'gs_spin',dur:1.8,hit:[.18,.66],range:3.4,dmg:1.3,poise:50,track:.2,phase:2,w:2,fire:true,rehit:.5}]},
 antler:{name:'Brannoch, the Drowned Antler',model:'antler',scale:1.85,hp:2600,poise:240,dmg:42,embers:6500,flesh:true,
  arena:'antler',intro:'antler_intro',death:'antler_death',music:'music_boss',
  clips:{idle:'mu_idle',walk:'z_walk',run:'mu_run',stagger:'stagger',death:'mu_death',roar:'mu_idle'},
  moves:[{clip:'z_swipe',dur:1.6,hit:[.28,.46],range:4,dmg:1,poise:40,limb:'r',reach:.45,track:.4,chain:'swipeL',w:3},
   {id:'swipeL',clip:'z_swipe',dur:1.5,hit:[.28,.46],range:4,dmg:1,poise:40,limb:'r',reach:.45,track:.3,noStart:true},
   {clip:'mu_leap',dur:2.3,hit:[.7,.82],range:13,minRange:4,dmg:1.5,poise:90,limb:'slam',slam:4.2,leap:1.7,knock:true,unblockable:true,track:.45,w:2},
   {id:'grab',clip:'z_bite',dur:1.6,hit:[.3,.5],range:3,dmg:2.1,poise:120,limb:'arc',arc:[3,.7],unblockable:true,knock:true,track:.38,w:1,grab:true},
   {id:'charge',clip:'mu_run',dur:1.9,range:16,minRange:6,dmg:1.3,poise:90,track:.15,w:1.5,charge:7.5,knock:true},
   {id:'pound',clip:'leap',dur:1.9,hit:[.56,.64],range:5,dmg:1.3,poise:80,limb:'slam',slam:5.5,unblockable:true,track:.3,phase:2,w:2,miasma:true}]},
 vael:{name:'Vael, Choir of Cinders',model:'vael',scale:1.12,weapon:'staff',wscale:1.2,hp:1900,poise:90,dmg:30,embers:5200,caster:true,keep:9,
  arena:'vael',intro:'vael_intro',death:'vael_death',music:'music_keep',
  clips:{idle:'idle',walk:'walk',run:'gs_run',stagger:'stagger',death:'dying',roar:'m_channel'},
  moves:[{id:'volley',clip:'m_heavy',dur:1.5,cast:.65,range:22,dmg:.7,poise:14,track:.5,w:3,orbs:5},
   {id:'lance',clip:'m_lance',dur:1.9,cast:.62,range:20,dmg:1.6,poise:50,track:.38,w:2,lance:true},
   {id:'nova',clip:'m_channel',dur:2.1,cast:.72,range:5,dmg:1.8,poise:70,track:0,w:2,nova:6.5},
   {id:'pillars',clip:'m_bloom',dur:2.2,cast:.35,range:16,dmg:1.3,poise:40,track:.3,w:2,pillars:4},
   {id:'blink',clip:'m_quick',dur:.9,cast:.4,range:4.5,dmg:0,track:0,w:3,blink:true},
   {id:'echo',clip:'m_ward',dur:1.4,cast:.55,range:30,dmg:0,track:0,phase:2,w:2,echo:true}]},
 oriel:{name:'Oriel, the Pale Oath',model:'oriel',scale:1.08,weapon:'oathkeeper',wscale:1.1,hp:1600,poise:110,dmg:30,embers:4200,duelist:true,
  arena:'oriel',intro:'oriel_intro',death:'oriel_death',music:'music_boss',
  clips:{idle:'gs_idle',walk:'gs_walk',run:'gs_run',stagger:'stagger',death:'death_front',roar:'parry',guard:'block'},
  moves:[{clip:'os1',dur:.7,hit:[.46,.7],range:2.8,dmg:1,poise:22,track:.3,chain:'os2',w:3},
   {clip:'os2',dur:.7,hit:[.44,.76],range:2.8,dmg:1,poise:22,track:.25,chain:'os3',noStart:true},
   {clip:'os3',dur:.8,hit:[.42,.74],range:2.8,dmg:1.3,poise:30,track:.2,noStart:true,chain:'gs_heavy2'},
   {clip:'gs_heavy2',dur:1.3,hit:[.52,.74],range:3,dmg:1.6,poise:50,track:.45,noStart:true,delay:.25},
   {clip:'ss_jump',dur:1.0,hit:[.55,.95],range:6,minRange:3,dmg:1.4,poise:40,track:.42,rm:1.6,w:2},
   {clip:'gs_heavy',dur:1.4,hit:[.38,.6],range:3,dmg:1.7,poise:55,track:.5,w:1.5,delay:.3},
   {id:'evade',clip:'evade',dur:.9,range:2.2,dmg:0,track:0,w:1.5,evade:true},
   {id:'thrusts',clip:'tc3',dur:1.1,hit:[.2,.48],range:3.4,dmg:1.3,poise:40,track:.3,phase:2,w:2,chain:'tc3b'},
   {id:'tc3b',clip:'tc3',dur:1.0,hit:[.2,.48],range:3.4,dmg:1.3,poise:40,track:.3,noStart:true,delay:.3}]},
};
// boss resistances: each fight favours some builds and punishes others (multipliers; absent = 1)
const BRES={warden:{res:{fire:.6,frost:1.2,lightning:1.15,holy:1.1},resB:{bleed:.6,frost:.7}},
 antler:{res:{holy:1.3,fire:1.3,frost:.55,gravity:1.2,shadow:.8},resB:{bleed:1.2,frost:.3}},
 vael:{res:{fire:.3,frost:1.4,magic:.8,holy:1.2,phys:1.05},resB:{frost:1.2,bleed:.8}},
 oriel:{res:{holy:.5,shadow:1.35,blood:1.2,lightning:1.1},resB:{bleed:1.1,frost:.6}}};
// rewards: each boss gives a weapon or catalyst, an art or a rare tier-3 spell, gear, and an Ember Core
const REWARDS={
 warden(){grantWeapon('cleaver');grantArt('sunder');grantSpell('pyrenova');grantArmor('cinderhide');G.save.cores++;note('Ember Core',2600);
  const r=fogWalls['warden:rubble'];if(r){r.mesh.visible=false;r.wall.on=false}},
 antler(){grantWeapon('gravestaff');grantArt('bloom');grantSpell('wintersheart');grantTalisman('memory');G.save.cores++},
 vael(){grantArt('lance');grantTalisman('bead');grantSpell('starfall');grantOffhand('umbralwand');G.save.cores++},
 oriel(){grantWeapon('oathkeeper');grantArt('ashstep');grantSpell('judgment');grantArmor('palecloak');G.save.cores++},
};

export function spawnBosses(){for(const [id,D] of Object.entries(DEFS)){const a=makeActor(D.model,D.scale);if(D.weapon)enemyWeapon(a,D.weapon,D.wscale);
  const A=ARENAS[D.arena];const b={id,D,a,name:D.name,res:{...BRES[id]?.res},resB:{...BRES[id]?.resB},team:'foe',big:true,flesh:!!D.flesh,armored:!D.flesh,parryable:id!=='antler',r:.55*D.scale,h:(a.height||1.8),maxHp:D.hp,maxPoise:D.poise,flinchAt:9999,
   x:A.x,z:A.z,y:0,face:0,s:{name:'idle',t:0},trail:makeTrail(D.id==='vael'?C.EMBER:C.TRAIL,10),minions:[],staggerTime:2.2,poiseRegenDelay:5};
  if(id==='oriel'){b.y=CRYPT.floor}
  Object.assign(b,bossApi(b));G.bosses[id]=b;resetBoss(b)}}
function arenaCenter(b){const A=ARENAS[b.D.arena];return A}
export function resetBoss(b){const A=arenaCenter(b);const dead=!!G.save?.bosses[b.id];
 Object.assign(b,{x:A.x,z:A.z+(b.id==='warden'?6:b.id==='oriel'?4:0),hp:b.maxHp,poise:b.maxPoise,phase:1,engaged:false,dead,invuln:false,ripT:0,burnT:0,chillT:0,bleedB:0,frostB:0,curseT:0,brittleT:0,cd:1.5,last:null,s:{name:'idle',t:0}});
 b.face=b.id==='oriel'?Math.PI:Math.atan2((A.gate?.x??A.x)-b.x,(A.gate?.z??A.z)-b.z);b.y=groundY(b.x,b.z);
 for(const m of b.minions){removeActor(m.a)}b.minions.length=0;
 b.a.root.visible=!dead;setOpacity(b.a,1);b.a.mixer.stopAllAction();b.a.cur=null;b.a.curName='';b.a.ref=null;if(b.a.weapon)b.a.weapon.visible=true;
 play(b.a,b.id==='oriel'?'pray':b.D.clips.idle);b.trail.on=false;setFog(b,false)}
function setFog(b,fight){const k=b.D.arena;const g=fogWalls[k],x=fogWalls[k+':exit'];const dead=!!G.save?.bosses[b.id];
 if(g){g.wall.on=fight;g.mesh.visible=!dead}if(x){x.wall.on=fight;x.mesh.visible=fight}}

function bossApi(b){return {
 onFlinch(){},
 onStagger(t){if(b.dead)return;b.trail.on=false;set(b,'stagger',{dur:t||b.staggerTime});b.ripT=t||b.staggerTime;b.a.flash=1.8;sfx('roar_boss',{pos:b,rate:1.4,vol:.5})},
 onParried(){if(b.dead)return;b.parried=(b.parried||0)+1;if(b.parried>=2||b.id==='oriel'&&b.parried>=3){b.parried=0;b.onStagger(2)}else{set(b,'recoil',{dur:.6});b.trail.on=false}},
 onBlocked(){},
 die(info){if(b.dead)return;b.dead=true;b.ripT=0;b.trail.on=false;set(b,'dead',{dur:6});play(b.a,b.D.clips.death,{loop:false,fade:.15});
  for(const m of b.minions){if(!m.dead)m.die()}clearMinions();clearZones();clearShots();
  G.slowmo=1.2;sfx('roar_boss',{pos:b,rate:.7});setMusic(null);
  later(1.6,()=>{toast('Enemy Felled',false,3400);sfx('levelup')});
  later(2.2,()=>say(b.D.death));
  G.save.bosses[b.id]=1;G.save.embers+=b.D.embers;REWARDS[b.id]();persist();setFog(b,false);G.activeBoss=null;G.hooks.onBossDead?.(b)}}}

function set(b,name,o={}){b.s={name,t:0,...o};b.hyper=name==='attack';return b.s}

// entering the arena starts the fight
export function updateBosses(dt){const pl=G.pl;
 for(const b of Object.values(G.bosses)){if(G.save.bosses[b.id]&&!b.dead){b.dead=true;b.a.root.visible=false;continue}
  const A=arenaCenter(b),dPl=Math.hypot(pl.x-A.x,pl.z-A.z);
  // only simulate nearby bosses
  const near=Math.hypot(pl.x-b.x,pl.z-b.z)<90;b.a.root.visible=near&&!(b.dead&&b.s.t>5.4);if(!near)continue;
  if(!b.engaged&&!b.dead&&!pl.dead){const inside=b.id==='oriel'?(pl.y<CRYPT.floor+1.5&&dPl<CRYPT.r):dPl<A.r-1.5;if(inside)engage(b)}
  if(b.engaged&&!b.dead&&(pl.dead)){/* reset happens on respawn */}
  think(b,dt,pl);
  const rm=stepActor(b.a,b.chillT>0?dt*.8:dt,b.face);if((rm.dx||rm.dz)&&b.s.name!=='dead')moveBody(b,rm.dx,rm.dz,.9);
  if(b.s.name==='charge'){/* moves itself */}
  // stay in the arena
  const dx=b.x-A.x,dz=b.z-A.z,d=Math.hypot(dx,dz),R=(A.r||10)-1;if(d>R){b.x=A.x+dx/d*R;b.z=A.z+dz/d*R}
  if(!b.dead)statusTick(b,dt);
  b.y+=(groundY(b.x,b.z)-b.y)*Math.min(1,dt*12);b.a.root.position.set(b.x,b.y,b.z);b.a.root.rotation.y=b.face;
  if(b.dead&&b.s.t>3.5){setOpacity(b.a,Math.max(0,1-(b.s.t-3.5)/1.8));if(Math.random()<dt*30)glow(b.x+(Math.random()-.5)*1.5,b.y+Math.random()*b.h*.7,b.z+(Math.random()-.5)*1.5,C.EMBER2,.3,1.2,[0,1.4,0],.4)}
  for(const m of b.minions)updateEcho(b,m,dt,pl)}}

function engage(b){b.engaged=true;G.activeBoss=b;setFog(b,true);b.invuln=true;set(b,'intro',{dur:2.6});
 play(b.a,b.D.clips.roar,{loop:false,dur:2.4,fade:.3});later(.6,()=>{sfx('roar_boss',{pos:b,rate:b.id==='antler'?.7:b.id==='vael'?1.3:1});shake(.35)});
 say(b.D.intro);setMusic(b.D.music);G.hooks.bossIntro?.(b)}
export function resetActiveBoss(){const b=G.activeBoss;if(b){G.activeBoss=null;resetBoss(b);clearMinions();setMusic(null)}}

function chooseMove(b,d){const L=b.D.moves.filter(m=>!m.noStart&&(m.phase||1)<=b.phase&&d<=m.range&&d>=(m.minRange||0)&&m!==b.last);if(!L.length)return null;
 let tot=0;for(const m of L)tot+=m.w||1;let r=Math.random()*tot;for(const m of L){r-=m.w||1;if(r<=0)return m}return L[0]}

function startMove(b,m){const pl=G.pl;b.last=m;const k=b.phase>=2?.92:1,dur=(m.dur+(m.delay||0))*k;const s=set(b,'attack',{m,dur,hitSet:new Set(),prev:null,cast:false,glinted:false,swung:false});
 let rm=m.rm;if(m.leap){const d=Math.hypot(pl.x-b.x,pl.z-b.z);rm=clamp((d-1.2)/(m.leap*b.a.rmK),.3,4);s.lx=pl.x;s.lz=pl.z}
 // a delayed swing: the clip is slowed through its wind-up, then snaps through
 play(b.a,m.clip,{loop:false,dur,fade:.16,rm:m.charge?0:rm});
 if(m.zoneAt)zone(pl.x,pl.z,2.6,m.zoneAt*dur,C.DANGER);
 if(m.slam){const x=pl.x,z=pl.z;s.sx=x;s.sz=z;zone(x,z,m.slam,m.hit[0]*dur,m.unblockable?C.DANGER:C.EMBER)}
 if(m.charge){s.dir=Math.atan2(pl.x-b.x,pl.z-b.z);b.face=s.dir;zone(b.x+Math.sin(s.dir)*m.charge*.75,b.z+Math.cos(s.dir)*m.charge*.75,0,.55,C.DANGER,{rect:true,w:2.6,l:m.charge*1.5,ry:s.dir});sfx('roar_beast',{pos:b,rate:.8})}
 if(m.nova)zone(b.x,b.z,m.nova,m.cast*dur,C.DANGER);
 if(m.lance){s.dir=Math.atan2(pl.x-b.x,pl.z-b.z);b.face=s.dir}
 return s}

function think(b,dt,pl){const s=b.s;s.t+=dt;if(b.ripT>0)b.ripT-=dt;if(b.poiseT>0)b.poiseT-=dt;else b.poise=Math.min(b.maxPoise,b.poise+dt*b.maxPoise*.15);
 const CL=b.D.clips,d=Math.hypot(pl.x-b.x,pl.z-b.z),toPl=Math.atan2(pl.x-b.x,pl.z-b.z);
 if(b.engaged&&!b.dead&&b.phase===1&&b.hp<b.maxHp*.5&&s.name!=='attack'&&s.name!=='stagger'){phaseTwo(b);return}
 switch(s.name){
 case 'dead':return;
 case 'idle':if(b.id==='oriel'&&!b.engaged)drive(b.a,s,'pray');return;
 case 'intro':if(s.t>s.dur){b.invuln=false;set(b,'chase')}return;
 case 'phase':if(s.t>s.dur){b.invuln=false;set(b,'chase')}return;
 case 'stagger':drive(b.a,s,CL.stagger,{loop:false,dur:s.dur,fade:.08});if(s.t>s.dur){b.ripT=0;set(b,'chase')}return;
 case 'recoil':drive(b.a,s,'hurt',{loop:false,dur:s.dur,fade:.06});if(s.t>s.dur)set(b,'chase');return;
 case 'attack':attackTick(b,s,dt,pl,d,toPl);return}
 if(!b.engaged||pl.dead){drive(b.a,s,CL.idle);return}
 b.cd-=dt;
 // a duelist watches for your swing and parries it
 if(b.D.duelist&&pl.s.name==='atk'&&pl.s.t<.15&&d<3.2&&Math.random()<(b.phase>=2?.35:.22)&&Math.abs(angDiff(b.face,toPl))<.6){oriParry(b,pl);return}
 const m=b.cd<=0?chooseMove(b,d):null;if(m&&(Math.abs(angDiff(b.face,toPl))<.7||m.blink||m.nova||m.echo)){startMove(b,m);return}
 // approach, or (casters) keep distance and drift sideways
 let want=toPl,speed=0,clip=CL.idle;const ideal=b.D.caster?b.D.keep:3.2;
 if(b.D.caster&&d<ideal-2){want=toPl+Math.PI;speed=2.4;clip=CL.walk}
 // off cooldown a melee boss keeps closing until one of its moves is in range (it used to strafe just outside reach)
 else if(d>ideal+1.5||(!b.D.caster&&b.cd<=0&&d>2.4)){speed=d>9?4.2*(b.id==='antler'?1.3:1):1.9;clip=speed>3?CL.run:CL.walk}
 else{s.side=s.side||1;if(Math.random()<dt*.4)s.side*=-1;want=toPl+s.side*Math.PI/2;speed=1.4;clip=CL.walk}
 b.face+=clamp(angDiff(b.face,speed>3?want:toPl),-dt*3.4,dt*3.4);
 if(speed>0)moveBody(b,Math.sin(want)*speed*dt,Math.cos(want)*speed*dt,.9);
 if(b.a.curName!==clip)play(b.a,clip,{fade:.25});
 if(clip!==CL.idle){const rel=Math.cos(angDiff(b.face,want));b.a.cur.timeScale=clamp(speed/Math.max(.4,naturalSpeed(b.a,clip))*(rel<-.2?-1:1),-2,2)}}

function phaseTwo(b){b.phase=2;b.invuln=true;b.trail.on=false;set(b,'phase',{dur:2.4});play(b.a,b.D.clips.roar,{loop:false,dur:2.3,fade:.2});sfx('roar_boss',{pos:b,rate:.85});shake(.5);
 ring(b.x,b.y+.2,b.z,7,C.EMBER,.8,1.6);
 if(b.id==='warden'){later(1.1,()=>{zone(b.x,b.z,5.5,.01);burst(b.x,b.y+1.5,b.z,3);areaBlow(b.x,b.z,5.5,[G.pl],{dmg:b.D.dmg*.8,poise:60,kind:'fire',knock:true})});b.trail.color.copy(C.EMBER2);
  b.a.weapon?.traverse(o=>{if(o.isMesh&&o.material.emissive){o.material=o.material.clone();o.material.emissive.set('#ff5a1a');o.material.emissiveIntensity=1.6}})}
 if(b.id==='antler'){later(1,()=>{const A=arenaCenter(b);for(let i=0;i<3;i++){const a=i/3*6.28+.5;spawnMinion('hollow',A.x+Math.sin(a)*10,A.z+Math.cos(a)*10)}note('The drowned answer its call',2400)})}
 if(b.id==='vael')later(1,()=>makeEchoes(b,2));
 if(b.id==='oriel')b.a.mixer.timeScale=1.12;
 G.hooks.bossPhase?.(b)}

function attackTick(b,s,dt,pl,d,toPl){const m=s.m,f=s.t/s.dur;
 if(f<(m.track??.3))b.face+=clamp(angDiff(b.face,toPl),-dt*(b.id==='antler'?2.6:3.6),dt*(b.id==='antler'?2.6:3.6));
 const dm=b.D.dmg*(b.phase>=2?1.12:1);
 const ht=m.hit?m.hit[0]:m.cast;if(ht!==undefined&&!s.glinted&&f>=ht-.2&&m.dmg>0){s.glinted=true;if(b.a.weapon&&b.a.blade){V.copy(b.a.blade.tip).applyMatrix4(b.a.weapon.matrixWorld)}else b.a.hand.getWorldPosition(V);
  glow(V.x,V.y,V.z,m.unblockable?redGlint:glint,m.unblockable?2.2:1.6,.35,[0,0,0],.3);if(m.unblockable)sfx('growl',{pos:b,rate:1.2,vol:.7})}
 if(m.hit){const live=f>=m.hit[0]&&f<=m.hit[1];b.trail.on=live&&!!b.a.weapon;
  if(live&&b.a.weapon){V.copy(b.a.blade.base).applyMatrix4(b.a.weapon.matrixWorld);V2.copy(b.a.blade.tip).applyMatrix4(b.a.weapon.matrixWorld);trailPush(b.trail,V,V2);
   if(m.fire&&Math.random()<.5)glow(V2.x,V2.y,V2.z,C.EMBER,.5,.5,[0,.8,0],.4)}
  if(live&&!s.swung){s.swung=true;sfx(m.dmg>=1.4?'swing_heavy':'swing_light',{pos:b,rate:.8})}
  if(m.rehit&&f>m.hit[0]+(m.hit[1]-m.hit[0])*m.rehit&&!s.rehit){s.rehit=true;s.hitSet.clear()}
  if(live&&!pl.dead){const info={dmg:dm*m.dmg,poise:m.poise,from:{x:b.x,z:b.z},att:b,melee:true,heavy:m.dmg>=1.3,knock:m.knock,unblockable:m.unblockable,kind:m.fire?'fire':'phys'};
   if(m.limb==='arc'){if(!s.hitSet.has(pl)&&inArc(b,pl,m.arc[0],m.arc[1])){s.hitSet.add(pl);const r=hitPlayer({...info,at:{x:pl.x,y:pl.y+1.1,z:pl.z}});if(m.grab&&r==='hit')grab(b,pl,dm)}}
   else if(m.limb==='slam'){if(!s.slammed){s.slammed=true;const x=s.sx??b.x,z=s.sz??b.z;const lx=b.x+Math.sin(b.face)*2,lz=b.z+Math.cos(b.face)*2;
     burst(lx,groundY(lx,lz)+.2,lz,3);ring(lx,groundY(lx,lz)+.1,lz,m.slam,C.EMBER,.6,1.6);sfx('explode',{pos:b,rate:.7});shake(.7);
     areaBlow(lx,lz,m.slam,[pl],info);if(m.miasma)miasma(b,lx,lz)}}
   else sweep(b,s,[pl],(t,p)=>hitPlayer({...info,at:{x:p.x,y:p.y,z:p.z}}),{which:m.limb||'r',reach:(m.reach||0)+.12})}
  else s.prev=null
  if(m.quake&&b.phase>=(m.quake.phase||1)&&f>=m.quake.at&&!s.quaked){s.quaked=true;const x=b.x+Math.sin(b.face)*3,z=b.z+Math.cos(b.face)*3;burst(x,groundY(x,z)+.2,z,2);ring(x,groundY(x,z)+.1,z,m.quake.r,C.EMBER,.5);areaBlow(x,z,m.quake.r,[pl],{dmg:dm*.6,poise:40,kind:'fire'})}}
 // charges: run straight through, knocking aside what's in the path
 if(m.charge){const go=f>.2&&f<.85;if(go){const sp=m.charge/((.65)*s.dur)*2;moveBody(b,Math.sin(s.dir)*sp*dt,Math.cos(s.dir)*sp*dt,.9);b.face=s.dir;
   if(!s.hitSet.has(pl)&&Math.hypot(pl.x-b.x,pl.z-b.z)<b.r+pl.r+.6){s.hitSet.add(pl);hitPlayer({dmg:dm*m.dmg,poise:m.poise,from:{x:b.x,z:b.z},att:b,melee:true,heavy:true,knock:true,unblockable:false})}}
  if(b.a.curName!=='mu_run')play(b.a,'mu_run',{fade:.15});b.a.cur.timeScale=go?1.6:.6}
 if(m.cast!==undefined&&!s.cast&&f>=m.cast){s.cast=true;castMove(b,m,dm,pl)}
 if(s.t>=s.dur){b.trail.on=false;const next=m.chain&&b.D.moves.find(x=>(x.id||x.clip)===m.chain);
  if(next&&!pl.dead&&d<next.range+1.5&&Math.random()<(b.phase>=2?.9:.7)){startMove(b,next);return}
  b.cd=(b.phase>=2?.35:.75)+Math.random()*(b.D.caster?1.2:.9);set(b,'chase')}}

function castMove(b,m,dm,pl){const tip=b.a.weapon?.userData.tip;if(tip)tip.getWorldPosition(V);else V.set(b.x,b.y+1.8,b.z);
 if(m.orbs){sfx('bolt',{pos:b,rate:.8});for(let i=0;i<m.orbs;i++){const a=Math.atan2(pl.x-b.x,pl.z-b.z)+(i-(m.orbs-1)/2)*.35;
   later(i*.12,()=>shoot({x:V.x,y:V.y,z:V.z,dir:a,speed:9,life:3,size:.6,home:G.pl,turn:1.1,color:C.EMBER,targets:()=>G.pl.dead?[]:[G.pl],wall:(x,z,y)=>y<groundY(x,z)+.1,
    onHit:(t,s)=>hitPlayer({dmg:dm*m.dmg,poise:m.poise,from:{x:s.x-s.vx*.1,z:s.z-s.vz*.1},kind:'fire',at:{x:s.x,y:s.y,z:s.z}})}))}}
 if(m.lance){const ry=b.s.dir??b.face,L=22;zone(b.x+Math.sin(ry)*L/2,b.z+Math.cos(ry)*L/2,0,.45,C.DANGER,{rect:true,w:2,l:L,ry});
  later(.45,()=>{if(b.dead)return;sfx('bolt',{pos:b,rate:.6});shake(.25);for(let i=0;i<30;i++){const u=i/29,x=b.x+Math.sin(ry)*u*L,z=b.z+Math.cos(ry)*u*L;later(u*.15,()=>glow(x,groundY(x,z)+1.3,z,i%2?C.EMBER:C.EMBER2,1,.5,[0,.5,0],.5))}
   lineBlow(b.x,b.z,ry,L,1,[G.pl],{dmg:dm*m.dmg,poise:m.poise,kind:'fire',heavy:true})})}
 if(m.nova){burst(b.x,b.y+1,b.z,3);ring(b.x,b.y+.2,b.z,m.nova,C.EMBER,.6,1.8);sfx('explode',{pos:b});shake(.5);areaBlow(b.x,b.z,m.nova,[pl],{dmg:dm*m.dmg,poise:m.poise,kind:'fire',knock:true});
  later(.6,()=>blink(b,pl,9))}
 if(m.pillars){sfx('cast',{pos:b});for(let i=0;i<m.pillars+(b.phase>=2?2:0);i++)later(i*.5,()=>{if(b.dead)return;const x=G.pl.x,z=G.pl.z;zone(x,z,1.9,.85,C.DANGER);
   later(.85,()=>{if(b.dead)return;const y=groundY(x,z);burst(x,y+.4,z,1.6);for(let j=0;j<6;j++)glow(x+(Math.random()-.5)*1.6,y+Math.random()*3.5,z+(Math.random()-.5)*1.6,C.EMBER,1.1,.6,[0,4,0],.5);sfx('explode',{pos:{x,z},vol:.6});
    areaBlow(x,z,1.9,[G.pl],{dmg:dm*m.dmg,poise:m.poise,kind:'fire'})})})}
 if(m.blink)blink(b,pl,b.D.keep+2);
 if(m.echo)makeEchoes(b,1)}

function blink(b,pl,dist,A=arenaCenter(b)){for(let i=0;i<10;i++)glow(b.x+(Math.random()-.5),b.y+Math.random()*2,b.z+(Math.random()-.5),C.ASH,.6,.7,[0,1,0],1.4,{normal:true});
 let best=null,bs=-1;for(let k=0;k<12;k++){const a=Math.random()*6.28,r=Math.random()*(A.r-3),x=A.x+Math.sin(a)*r,z=A.z+Math.cos(a)*r,d=Math.hypot(x-pl.x,z-pl.z);const sc=-Math.abs(d-dist);if(best===null||sc>bs){bs=sc;best={x,z}}}
 b.x=best.x;b.z=best.z;b.y=groundY(b.x,b.z);b.face=Math.atan2(pl.x-b.x,pl.z-b.z);sfx('roll',{pos:b,rate:1.6});for(let i=0;i<10;i++)glow(b.x+(Math.random()-.5),b.y+Math.random()*2,b.z+(Math.random()-.5),C.EMBER2,.5,.6,[0,1,0],.6)}

// the antler's grab: the player is held and crushed, then thrown
function grab(b,pl,dm){sfx('grab',{pos:b});shake(.6);hitstop(.12);pl.takeDamage(dm*.6,{});G.hooks.note?.('Grabbed!',900)}
// standing miasma that chills and wears you down
function miasma(b,x,z){zone(x,z,3,6,C.GRAVE);for(let i=1;i<=12;i++)later(i*.5,()=>{if(b.dead)return;glow(x+(Math.random()-.5)*4,groundY(x,z)+.3,z+(Math.random()-.5)*4,C.GRAVE,1.2,1,[0,.4,0],1.4);
  const pl=G.pl;if(!pl.dead&&Math.hypot(pl.x-x,pl.z-z)<3){pl.takeDamage(4,{});pl.st=Math.max(0,pl.st-10)}})}

// Oriel turns your blade aside: you're thrown off balance
function oriParry(b,pl){set(b,'attack',{m:{clip:'parry',dur:.55,dmg:0},dur:.55,hitSet:new Set()});play(b.a,'parry',{loop:false,dur:.55,fade:.08});
 later(.12,()=>{if(pl.s.name!=='atk'||b.dead)return;sfx('parry',{pos:b});glow(b.x,b.y+1.4,b.z,C.TELE,2.2,.25,[0,0,0],2);pl.hurt('guardbreak');hitstop(.12);b.cd=0})}

/* ---------- Vael's echoes: half-real copies that cast and die in one hit ---------- */
function makeEchoes(b,n){for(let i=0;i<n;i++){if(b.minions.filter(m=>!m.dead).length>=3)return;const a=makeActor(b.D.model,b.D.scale);setOpacity(a,.45);
  const m={team:'foe',a,x:b.x,z:b.z,y:b.y,face:b.face,r:.45,h:2,hp:1,maxHp:1,poise:1,maxPoise:1,flinchAt:99,t:Math.random()*2,dead:false,echo:true,active:true,
   onFlinch(){},onStagger(){},die(){if(m.dead)return;m.dead=true;burst(m.x,m.y+1,m.z,1.2,C.ASH,C.EMBER2);sfx('crumble',{pos:m,rate:1.6,vol:.5});m.a.root.visible=false}};
  blink(m,G.pl,7,arenaCenter(b));m.x+=(Math.random()-.5)*2;b.minions.push(m);play(a,'idle')}}
function updateEcho(b,m,dt,pl){if(m.dead)return;m.t+=dt;m.face=Math.atan2(pl.x-m.x,pl.z-m.z);
 if(m.t>3.2&&!pl.dead&&!b.dead){m.t=0;play(m.a,'m_bolt',{loop:false,dur:1.1});later(.6,()=>{if(m.dead||b.dead)return;const hp=new THREE.Vector3(m.x,m.y+1.6,m.z);
  shoot({x:hp.x,y:hp.y,z:hp.z,dir:Math.atan2(G.pl.x-m.x,G.pl.z-m.z),speed:10,life:2.5,size:.5,home:G.pl,turn:.9,color:C.EMBER,targets:()=>G.pl.dead?[]:[G.pl],
   onHit:(t,s)=>hitPlayer({dmg:b.D.dmg*.5,poise:10,from:{x:s.x,z:s.z},kind:'fire'})})})}
 else if(m.a.curName==='m_bolt'&&!m.a.cur.isRunning())play(m.a,'idle');
 stepActor(m.a,dt,m.face);m.a.root.position.set(m.x,m.y,m.z);m.a.root.rotation.y=m.face}
