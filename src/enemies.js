// Regular enemies: archetypes (data), placement per region, and one shared AI.
//
// AI states: idle → alert (notices you, turns, brief tell) → chase → circle (keeps distance while another enemy has the
// attack token) → attack (wind-up with a glint, live window, recovery) → back to chase/circle.
// Reactions: flinch (strong enough blow) · stagger (poise broken: open to a riposte) · dead. Leashed to home.
// At most two enemies attack at once; the rest circle and wait.
import {THREE,glowTex} from './core.js';
import {G,later} from './state.js';
import {makeActor,play,drive,stepActor,naturalSpeed,setOpacity,removeActor,MODELS} from './assets.js';
import {enemyWeapon} from './weapons.js';
import {groundY,moveBody,regionAt,ARENAS} from './world.js';
import {angDiff,clamp,seeded} from './util.js';
import {sweep,inArc,hitPlayer,hitTarget,areaBlow,statusTick} from './combat.js';
import {glow,burst,zone,shoot,C,ring} from './fx.js';
import {sfx} from './audio.js';
import {pathX} from './world.js';

/* ---------- archetypes ----------
   attack: clip, dur (s), hit [from,to] as fractions, range (m) the AI starts it from, dmg × the enemy's base damage,
   poise dealt, limb ('r' weapon/right claw, 'l' left claw, 'arc' body cone), unblockable (red glint), knock (knockdown),
   rm (root-motion scale), track (fraction during which it still turns toward you), cast (projectile at fraction). */
export const ARCH={
 hollow:{name:'Hollow',models:['hollow1','hollow2','hollow3'],hp:72,poise:22,flinch:6,dmg:15,emb:30,walk:1.1,run:2.9,aggro:13,r:.4,
  clips:{idle:'z_idle',walk:'z_walk',run:'z_run',hurt:'hurt',stagger:'stagger',death:['z_death','z_dying']},
  attacks:[{clip:'z_swipe',dur:1.45,hit:[.28,.46],range:1.8,dmg:1,poise:14,limb:'r',track:.38},
   {clip:'z_bite',dur:1.3,hit:[.3,.5],range:1.5,dmg:1.2,poise:18,limb:'arc',arc:[1.6,.8],track:.36}]},
 hollowSword:{name:'Hollow Soldier',models:['hollow1','hollow2','hollow3'],weapon:'longsword',wscale:.95,hp:90,poise:26,flinch:8,dmg:17,emb:40,walk:1.2,run:3.1,aggro:14,r:.4,
  clips:{idle:'z_idle',walk:'z_walk',run:'z_run',hurt:'hurt',stagger:'stagger',death:['z_death','gs_death']},
  attacks:[{clip:'z_atk1',dur:1.05,hit:[.42,.7],range:2.2,dmg:1,poise:14,limb:'r',track:.3,chain:'z_atk2'},
   {clip:'z_atk2',dur:1.05,hit:[.4,.66],range:2.2,dmg:1.05,poise:14,limb:'r',track:.25,noStart:true},
   {clip:'z_swipe',dur:1.45,hit:[.28,.46],range:1.8,dmg:1,poise:14,limb:'r',track:.38}]},
 ravager:{name:'Ravager',models:['ravager'],hp:150,poise:40,flinch:14,dmg:22,emb:90,walk:1.6,run:5.2,aggro:17,r:.5,flesh:true,
  clips:{idle:'mu_idle',walk:'z_walk',run:'mu_run',hurt:'hurt',stagger:'stagger',death:['mu_death']},
  attacks:[{clip:'mu_leap',dur:1.9,hit:[.7,.82],range:6,minRange:3,dmg:1.4,poise:40,limb:'arc',arc:[2.2,1],knock:true,leap:true,track:.42,hyper:30},
   {clip:'z_swipe',dur:1.15,hit:[.28,.46],range:2.1,dmg:.9,poise:20,limb:'r',track:.35,chain:'z_swipe2'},
   {id:'z_swipe2',clip:'z_swipe',dur:1.1,hit:[.28,.46],range:2.1,dmg:.9,poise:20,limb:'r',track:.3,noStart:true}]},
 knight:{name:'Fallen Knight',models:['knight'],weapon:'longsword',hp:190,poise:48,flinch:16,dmg:24,emb:150,walk:1.5,run:3.8,aggro:14,r:.42,armored:true,guard:70,parryable:true,
  clips:{idle:'ss_idle',walk:'ss_walk',run:'gs_run',hurt:'ss_hurt',stagger:'stagger',death:['ss_death'],guard:'ss_block'},
  attacks:[{clip:'os1',dur:.75,hit:[.46,.7],range:2.3,dmg:1,poise:16,limb:'r',track:.3,chain:'os2'},
   {clip:'os2',dur:.75,hit:[.44,.76],range:2.3,dmg:1,poise:16,limb:'r',track:.25,chain:'os3',noStart:true},
   {clip:'os3',dur:.85,hit:[.42,.74],range:2.3,dmg:1.3,poise:24,limb:'r',track:.2,noStart:true},
   {clip:'ss_slash',dur:1.25,hit:[.28,.5],range:2.6,dmg:1.6,poise:34,limb:'r',track:.35,hyper:20},
   {clip:'ss_jump',dur:1.05,hit:[.55,.95],range:4.2,minRange:2.6,dmg:1.4,poise:30,limb:'r',track:.4,rm:1.3}]},
 guard:{name:'Cinder Guard',models:['guard'],weapon:'greatsword',wscale:1,hp:260,poise:70,flinch:22,dmg:30,emb:220,walk:1.3,run:3.6,aggro:15,r:.45,armored:true,parryable:true,
  clips:{idle:'gs_idle',walk:'gs_walk',run:'gs_run',hurt:'hurt',stagger:'stagger',death:['gs_death']},
  attacks:[{clip:'tc1',dur:1.05,hit:[.46,.8],range:2.8,dmg:1,poise:26,limb:'r',track:.32,chain:'tc2',hyper:20},
   {clip:'tc2',dur:1.0,hit:[.34,.68],range:2.8,dmg:1.05,poise:26,limb:'r',track:.2,noStart:true,hyper:20},
   {clip:'gs_heavy',dur:1.5,hit:[.38,.6],range:3,dmg:1.7,poise:50,limb:'r',track:.35,hyper:40},
   {clip:'gs_kick',dur:1.1,hit:[.3,.48],range:1.6,dmg:.5,poise:40,limb:'arc',arc:[1.5,.7],track:.3,unblockable:true}]},
 brute:{name:'Ash Brute',models:['brute'],scale:1.25,hp:380,poise:110,flinch:40,dmg:36,emb:420,walk:1.3,run:3.4,aggro:15,r:.75,big:true,
  clips:{idle:'mu_idle',walk:'z_walk',run:'mu_run',hurt:'hurt',stagger:'stagger',death:['mu_death']},
  attacks:[{clip:'z_swipe',dur:1.7,hit:[.28,.46],range:2.6,dmg:1,poise:40,limb:'r',reach:.3,track:.4,hyper:60},
   {clip:'mu_leap',dur:2.2,hit:[.7,.82],range:7,minRange:3,dmg:1.5,poise:80,limb:'slam',slam:3.2,knock:true,leap:true,unblockable:true,track:.45,hyper:80},
   {clip:'z_bite',dur:1.5,hit:[.3,.5],range:2,dmg:1.1,poise:50,limb:'arc',arc:[2.2,.9],track:.35,hyper:60}]},
 acolyte:{name:'Ember Acolyte',models:['acolyte'],weapon:'staff',hp:95,poise:18,flinch:5,dmg:20,emb:110,walk:1.4,run:3.4,aggro:18,r:.4,caster:true,keep:7,
  clips:{idle:'idle',walk:'walk',run:'gs_run',hurt:'hurt',stagger:'stagger',death:['death_front']},
  attacks:[{clip:'m_bolt',dur:1.1,cast:.32,range:16,minRange:3,dmg:.9,poise:12,track:.55,bolt:{speed:12,home:1.4,n:1}},
   {clip:'m_heavy',dur:1.5,cast:.65,range:14,minRange:4,dmg:.75,poise:10,track:.5,bolt:{speed:10,home:.6,n:3,spread:.3}},
   {clip:'m_bloom',dur:1.9,cast:.4,range:10,minRange:3,dmg:1.3,poise:30,track:.4,pillar:{r:1.8,delay:1}}]},
};
/* ---------- resistances ----------
   Damage-kind multipliers (absent = 1) and buildup multipliers. Each type has something it fears and something it shrugs off,
   so no single build walks through every region. undead: holy and fire sear them. */
export const RES={
 hollow:{res:{holy:1.5,fire:1.3,shadow:.75,frost:.9},resB:{bleed:1.2},undead:true},
 hollowSword:{res:{holy:1.5,fire:1.3,shadow:.75,frost:.9},resB:{bleed:1.2},undead:true},
 ravager:{res:{fire:1.2,frost:1.25,shadow:.8,phys:1.05},resB:{bleed:1.5,frost:1.2}},
 knight:{res:{phys:.85,lightning:1.35,magic:1.1,fire:.9,gravity:1.15},resB:{bleed:.5}},
 guard:{res:{fire:.35,frost:1.45,lightning:1.2,phys:.85},resB:{frost:1.3,bleed:.6}},
 brute:{res:{phys:.9,fire:.6,frost:1.3,gravity:1.35,holy:.9},resB:{bleed:1.2}},
 acolyte:{res:{fire:.3,frost:1.5,shadow:1.2,holy:1.2,magic:.85},resB:{frost:1.3}},
};
// elites: a few named, tougher foes with an affinity — their own resistances and an effect on their blows
export const ELITES={
 frost:{name:'Frostbound',color:'#8fd8ff',res:{frost:.25,fire:1.35},resB:{frost:0},onHit:{chill:true}},
 ember:{name:'Ashen',color:'#ff8a3a',res:{fire:.25,frost:1.35},onHit:{burn:true}},
 blood:{name:'Bloodmad',color:'#ff3030',res:{blood:.5,holy:1.2},resB:{bleed:0},leech:.3},
 storm:{name:'Stormtouched',color:'#ffe680',res:{lightning:.25,phys:.9},speed:1.2},
};
// regional strength: health and damage multipliers, and embers
export const REGION_K={hollow:1,bridge:1.25,crypt:1.55,keep:1.75,graves:2};

/* ---------- placement ---------- */
const P=(type,x,z,o={})=>({type,x,z,...o});
const SPAWNS=[
 // Ashfall Hollow (start, easy)
 P('hollow',pathX(22)+5,22),P('hollow',pathX(30)-4,31),P('hollowSword',pathX(41)+2,41),P('hollow',pathX(52)+6,52),P('hollow',pathX(55)-5,56),
 P('hollow',-36,50),P('hollow',-44,58),P('hollowSword',-35,64),             // around the ruined chapel
 P('ravager',30,70),P('ravager',38,78),                                       // the east ridge Odric warns about
 P('hollow',pathX(70),70),P('hollowSword',pathX(80)+3,80),P('knight',pathX(88)-2,88,{note:'bridge-guard'}),
 P('hollow',-20,8),P('hollow',-26,-2),                                        // by the knight's grave
 // the bridge and the Warden's approach
 P('hollowSword',0,108),P('hollow',1,116),P('knight',-2,128),P('knight',3,140),P('hollowSword',-4,145),
 // the canyon and the Cinder Keep (optional, hard)
 P('hollow',-62,25),P('hollowSword',-70,29),P('acolyte',-82,22),P('hollow',-90,31),
 P('guard',-110,30),P('acolyte',-118,48),P('hollowSword',-124,20),P('guard',-136,62),P('acolyte',-146,70),P('brute',-160,40),P('hollowSword',-150,10),P('guard',-170,90),P('acolyte',-130,100),P('knight',-112,80),
 // the crypt (secret)
 P('hollowSword',-44,72),P('knight',-36,80),P('hollow',-40,84),
 // the Sunken Graves (after the Warden)
 P('hollow',-4,206),P('hollowSword',8,226),P('hollow',-12,232),P('ravager',26,240),P('acolyte',-30,250),P('hollow',20,256),P('hollowSword',-18,262),
 P('brute',36,270),P('ravager',-40,280),P('acolyte',30,294),P('knight',-10,286),P('ravager',44,300),P('hollow',-30,318),P('guard',12,276),
];

const glint=new THREE.Color(5,4.6,3.6),redGlint=new THREE.Color(6,.7,.3);
let tokens=0;

// which spawns are elites: chosen by region so each later region holds a few (stable across loads)
const ELITE_PICK={bridge:['storm','frost'],graves:['frost','blood','frost'],keep:['ember','blood','ember','storm'],crypt:['blood']};
export function spawnAll(){const n={};for(const sp of SPAWNS){const A=ARCH[sp.type];const r=regionAt(sp.x,sp.z),list=ELITE_PICK[r];
  if(list&&!A.big&&sp.type!=='acolyte'){n[r]=(n[r]||0)+1;if(n[r]%3===2&&!sp.elite&&list.length)sp.elite=list[(n[r]/3|0)%list.length]}
  const e=makeEnemy(sp,A);G.enemies.push(e)}}
// ordinary foes' health relative to the table above: at 1.0 a new character cut down Hollows in 2-3 light blows
const ENEMY_HP=1.6;
function makeEnemy(sp,A){const R=seeded(Math.round(sp.x*13+sp.z*7)+11),model=A.models[(R()*A.models.length)|0],scale=(A.scale||1)*(.95+R()*.1);
 const a=makeActor(model,scale);if(A.weapon)enemyWeapon(a,A.weapon,A.wscale||1);
 const region=regionAt(sp.x,sp.z),K=REGION_K[region]||1;
 const e={team:'foe',type:sp.type,A,a,model,home:{x:sp.x,z:sp.z},spawn:sp,region,K,r:A.r*scale/(A.scale||1),h:(MODELS[model].height||1.8)*scale,
  big:!!A.big,armored:!!A.armored,flesh:A.flesh!==false,parryable:!!A.parryable,maxHp:Math.round(A.hp*K*ENEMY_HP),maxPoise:A.poise,flinchAt:A.flinch,maxGuard:A.guard||0,
  x:0,y:0,z:0,face:0,s:{name:'idle',t:0},dead:false,active:true,staggerTime:1.7,poiseRegenDelay:3};
 const R0=RES[sp.type]||{};e.res={...R0.res};e.resB={...R0.resB};e.undead=!!R0.undead;e.name=A.name;e.embK=1;
 const El=sp.elite&&ELITES[sp.elite];
 if(El){e.elite=sp.elite;e.name=El.name+' '+A.name;Object.assign(e.res,El.res);Object.assign(e.resB,El.resB||{});e.maxHp=Math.round(e.maxHp*1.6);e.maxPoise=Math.round(e.maxPoise*1.3);e.embK=2.5;e.speedK=El.speed||1;
  const g=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:El.color,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,opacity:.55}));g.scale.set(1.6/scale,2.6/scale,1);g.position.y=.95/scale;a.root.add(g);e.aura=g}
 Object.assign(e,enemyApi(e));reset(e);return e}
export function reset(e){Object.assign(e,{bleedB:0,frostB:0,curseT:0,brittleT:0,burnT:0,chillT:0,target:null,x:e.home.x,z:e.home.z,y:groundY(e.home.x,e.home.z),face:Math.random()*6.28,hp:e.maxHp,poise:e.maxPoise,guardHP:e.maxGuard,dead:false,active:true,
  burnT:0,chillT:0,ripT:0,hyper:false,guarding:false,cd:1+Math.random(),aggro:false,s:{name:'idle',t:Math.random()*3}});
 if(e.hasToken){tokens--;e.hasToken=false}e.a.root.visible=true;setOpacity(e.a,1);e.a.ref=null;e.a.curName='';e.a.mixer.stopAllAction();e.a.cur=null;
 if(e.a.weapon)e.a.weapon.visible=true;play(e.a,e.A.clips.idle).time=Math.random()*2}
// extra bodies a boss calls into its fight
export function spawnMinion(type,x,z){const e=makeEnemy({type,x,z},ARCH[type]);e.minion=true;e.aggro=true;e.leash=80;e.s={name:'alert',t:0,dur:1.2};
 burst(x,groundY(x,z)+.5,z,1.4,C.GRAVE,C.GRAVE);sfx('groan',{pos:e});G.enemies.push(e);return e}
export function clearMinions(){for(let i=G.enemies.length-1;i>=0;i--){const e=G.enemies[i];if(e.minion){if(e.hasToken)tokens--;removeActor(e.a);G.enemies.splice(i,1)}}}
export function resetEnemies(){clearMinions();tokens=0;for(const e of G.enemies){e.hasToken=false;reset(e)}}

function enemyApi(e){return {
 onFlinch(){if(e.dead||e.s.name==='stagger')return;release(e);set(e,'hurt',{dur:.55})},
 onStagger(t){if(e.dead)return;release(e);e.guarding=false;set(e,'stagger',{dur:t||e.staggerTime});e.ripT=t||e.staggerTime;e.a.flash=1.6},
 onParried(){if(e.dead)return;e.onStagger(1.8)},
 onBlocked(){if(e.s.name==='circle'||e.s.name==='chase'){e.cd=Math.min(e.cd,.4)}},
 die(info){if(e.dead)return;release(e);e.dead=true;e.ripT=0;e.guarding=false;const D=e.A.clips.death;const clip=D[(Math.random()*D.length)|0];
  if(info?.from)e.face=Math.atan2(info.from.x-e.x,info.from.z-e.z);
  set(e,'dead',{dur:5});play(e.a,clip,{loop:false,fade:.12});sfx(e.big?'roar_beast':'groan',{pos:e,rate:e.big?.6:.9+Math.random()*.3,vol:.7});
  G.hooks.onKill?.(e)}}}

function set(e,name,o={}){e.s={name,t:0,...o};if(name!=='attack')e.hyper=false;return e.s}
function release(e){if(e.hasToken){e.hasToken=false;tokens--}}
const turnTo=(e,want,max)=>{e.face+=clamp(angDiff(e.face,want),-max,max)};

function chooseAttack(e,d){const L=e.A.attacks.filter(a=>!a.noStart&&d<=a.range+.25&&d>=(a.minRange||0));if(!L.length)return null;
 // favour attacks whose range fits snugly
 L.sort((a,b)=>(a.range-d)-(b.range-d)+(Math.random()-.5)*1.5);return L[0]}
function startAttack(e,atk){const s=set(e,'attack',{atk,dur:atk.dur,hitSet:new Set(),prev:null,cast:false,glinted:false,swung:false});e.hyper=!!atk.hyper;
 let rm=atk.rm;if(atk.leap){const pl=G.pl,d=Math.hypot(pl.x-e.x,pl.z-e.z);const nat=atk.clip==='mu_leap'?1.7:3.7;rm=clamp((d-.8)/(nat*e.a.rmK),.3,3)}
 const k=e.chillT>0?1.35:1;s.dur*=k;play(e.a,atk.clip,{loop:false,dur:s.dur,fade:.15,rm});
 if(atk.slam){s.slamAt=atk.hit[0]*s.dur}return s}

// shared per-frame update; returns nothing
export function updateEnemies(dt){const pl=G.pl;
 for(const e of G.enemies){const far=Math.hypot(e.x-pl.x,e.z-pl.z);
  // dormant far away: hidden, not simulated
  const awake=far<70||e.aggro;e.a.root.visible=awake&&!(e.dead&&e.s.t>4.6);if(!awake||e.dead&&e.s.t>4.6){if(e.dead&&e.s.t<=4.6)e.s.t+=dt;continue}
  // summoned shades draw foes off you: an enemy turns on one that is closer than you
  let tgt=pl,td=far;if(G.allies?.length){for(const al of G.allies){if(al.dead)continue;const d=Math.hypot(al.x-e.x,al.z-e.z);if(d<12&&d<td*.85){tgt=al;td=d}}}
  e.target=tgt;think(e,dt,tgt,td);
  const rm=stepActor(e.a,(e.chillT>0?dt*.72:dt)*(e.speedK||1),e.face);
  if((rm.dx||rm.dz)&&e.s.name!=='dead'||e.s.name==='dead'&&e.s.t<1.5)moveBody(e,rm.dx,rm.dz,e.big?.9:1.15);
  if(!e.dead)statusTick(e,dt);
  e.y+=(groundY(e.x,e.z)-e.y)*Math.min(1,dt*14);e.a.root.position.set(e.x,e.y,e.z);e.a.root.rotation.y=e.face;
  if(e.dead&&e.s.t>3.4)setOpacity(e.a,Math.max(0,1-(e.s.t-3.4)/1.2))}
 // keep bodies apart
 const L=G.enemies;for(let i=0;i<L.length;i++){const a=L[i];if(a.dead||!a.a.root.visible)continue;for(let j=i+1;j<L.length;j++){const b=L[j];if(b.dead||!b.a.root.visible)continue;
  const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz),m=a.r+b.r;if(d<m&&d>1e-3){const k=(m-d)/2/d;a.x-=dx*k;a.z-=dz*k;b.x+=dx*k;b.z+=dz*k}}
  if(!pl.dead){const dx=pl.x-a.x,dz=pl.z-a.z,d=Math.hypot(dx,dz),m=a.r+pl.r;if(d<m&&d>1e-3){const k=(m-d)/d;if(a.big){pl.x+=dx*k;pl.z+=dz*k}else{a.x-=dx*k*.5;a.z-=dz*k*.5;pl.x+=dx*k*.5;pl.z+=dz*k*.5}}}}}

function think(e,dt,pl,d){const s=e.s;s.t+=dt;const A=e.A,CL=A.clips;const toPl=Math.atan2(pl.x-e.x,pl.z-e.z);
 if(e.ripT>0)e.ripT-=dt;if(e.poiseT>0)e.poiseT-=dt;else e.poise=Math.min(e.maxPoise,e.poise+dt*e.maxPoise*.25);
 const spd=e.chillT>0?.6:1;
 const homeD=Math.hypot(e.x-e.home.x,e.z-e.home.z);
 switch(s.name){
 case 'dead':return;
 case 'idle':{drive(e.a,s,CL.idle);
  // notice the player if close, or in front and in range, and not hidden behind the bridge chasm etc.
  if(!pl.dead&&(d<A.aggro*.45||d<A.aggro&&Math.abs(angDiff(e.face,toPl))<1.3)&&Math.abs(pl.y-e.y)<4){e.aggro=true;set(e,'alert',{dur:.55});sfx(e.big?'growl':'groan',{pos:e,vol:.5,rate:.8+Math.random()*.4})}
  else if(homeD>1.5){const w=Math.atan2(e.home.x-e.x,e.home.z-e.z);turnTo(e,w,dt*3);drive(e.a,s,CL.walk);e.a.cur.timeScale=A.walk/Math.max(.4,naturalSpeed(e.a,CL.walk));moveBody(e,Math.sin(e.face)*A.walk*dt,Math.cos(e.face)*A.walk*dt)}
  return}
 case 'alert':{drive(e.a,s,CL.idle);turnTo(e,toPl,dt*5);if(s.t>s.dur)set(e,'chase');return}
 case 'return':{const w=Math.atan2(e.home.x-e.x,e.home.z-e.z);turnTo(e,w,dt*6);drive(e.a,s,CL.run);e.a.cur.timeScale=A.run/Math.max(.5,naturalSpeed(e.a,CL.run));moveBody(e,Math.sin(e.face)*A.run*dt,Math.cos(e.face)*A.run*dt);
  e.hp=Math.min(e.maxHp,e.hp+e.maxHp*dt*.2);if(homeD<1.5){e.aggro=false;set(e,'idle')}return}
 case 'hurt':{drive(e.a,s,CL.hurt,{loop:false,dur:s.dur,fade:.06});if(s.t>s.dur)set(e,'chase');return}
 case 'stagger':{drive(e.a,s,CL.stagger,{loop:false,dur:s.dur,fade:.08});if(s.t>s.dur){e.ripT=0;set(e,'chase')}return}
 case 'attack':attackTick(e,s,dt,pl,d,toPl);return}
 // chase / circle
 if(pl.dead){release(e);set(e,'return');return}
 if(homeD>(e.leash||32)||d>A.aggro*2.2){release(e);set(e,'return');return}
 e.cd-=dt;
 const canTake=e.hasToken||tokens<2||e.big,wants=canTake&&e.cd<=0;
 const atk=wants?chooseAttack(e,d):null;
 if(atk&&Math.abs(angDiff(e.face,toPl))<.6){if(!e.hasToken&&!e.big){e.hasToken=true;tokens++}startAttack(e,atk);return}
 // wanting to attack: close to the shortest reach; waiting: keep a wary distance and circle; casters keep their range
 const reach=Math.min(...A.attacks.filter(x=>!x.noStart&&!x.minRange).map(x=>x.range).concat([9]));
 let want=toPl,speed=A.run*spd,clip=CL.run;
 const ideal=A.caster?A.keep:wants?reach*.8:2.8+e.r;
 if(d<ideal-1&&(A.caster||!wants)){want=toPl+Math.PI;speed=A.walk*(A.caster?1.2:.8)*spd;clip=CL.walk;s.name='circle'}
 else if(d<ideal+.5&&!wants||A.caster&&d<ideal+1.5){// in position: strafe around, facing the player (shields up)
  s.name='circle';s.dirSide=s.dirSide||(Math.random()<.5?-1:1);if(Math.random()<dt*.3)s.dirSide*=-1;
  want=toPl+s.dirSide*Math.PI/2;speed=A.walk*.7*spd;clip=CL.walk}
 else if(d<ideal){speed=0;clip=CL.idle;s.name='circle'}
 else{s.name='chase';if(d<5){speed=A.walk*1.7*spd;clip=CL.walk}}
 e.guarding=!!A.guard&&s.name==='circle';
 if(e.guarding)clip=CL.guard;
 // face the player while circling, the travel direction while chasing
 turnTo(e,s.name==='circle'||A.caster&&d<ideal?toPl:want,dt*(s.name==='circle'?5:6));
 if(speed>0){moveBody(e,Math.sin(want)*speed*dt,Math.cos(want)*speed*dt,e.big?.9:1.15)}
 if(e.a.curName!==clip)play(e.a,clip,{fade:.22});
 if(clip!==CL.idle&&clip!==CL.guard){const rel=Math.cos(angDiff(e.face,want));e.a.cur.timeScale=clamp(speed/Math.max(.4,naturalSpeed(e.a,clip))*(rel<-.2?-1:1),-2,2.4)}else e.a.cur.timeScale=1}

function attackTick(e,s,dt,pl,d,toPl){const atk=s.atk,f=s.t/s.dur;e.guarding=false;
 if(f<(atk.track??.35))turnTo(e,toPl,dt*(e.big?3.2:4.6));
 // the tell: a glint on the weapon or hand just before the live window (red: can't be blocked or parried)
 const ht=atk.hit?atk.hit[0]:atk.cast;if(!s.glinted&&f>=ht-.22){s.glinted=true;const h=e.a.weapon?.userData.tip||e.a.hand,p=new THREE.Vector3();(e.a.weapon||h).getWorldPosition(p);
  if(e.a.weapon&&e.a.blade){p.copy(e.a.blade.tip).applyMatrix4(e.a.weapon.matrixWorld)}
  glow(p.x,p.y,p.z,atk.unblockable?redGlint:glint,atk.unblockable?1.6:1.1,.32,[0,0,0],.3);if(atk.unblockable)sfx('growl',{pos:e,rate:1.4,vol:.6})}
 if(atk.slam&&!s.zoned){s.zoned=true;const tx=pl.x,tz=pl.z;s.sx=tx;s.sz=tz;zone(tx,tz,atk.slam,s.slamAt,C.DANGER)}
 const dm=e.A.dmg*e.K;
 if(atk.hit){const live=f>=atk.hit[0]&&f<=atk.hit[1];
  if(live&&!s.swung){s.swung=true;sfx(atk.dmg>=1.3?'swing_heavy':'swing_light',{pos:e,rate:e.big?.75:1})}
  if(live&&!pl.dead){const El=e.elite&&ELITES[e.elite];const info={dmg:dm*atk.dmg*(e.curseT>0?.8:1),poise:atk.poise,from:{x:e.x,z:e.z},att:e,melee:true,heavy:atk.dmg>=1.3,knock:atk.knock,unblockable:atk.unblockable,...(El?.onHit||{})};
   if(El?.leech&&!s.leeched){s.leeched=true;e.hp=Math.min(e.maxHp,e.hp+dm*atk.dmg*El.leech)}
   if(atk.limb==='arc'){if(!s.hitSet.has(pl)&&inArc(e,pl,atk.arc[0],atk.arc[1])){s.hitSet.add(pl);hitTarget(pl,{...info,at:{x:pl.x,y:pl.y+1.1,z:pl.z}})}}
   else if(atk.limb==='slam'){if(!s.slammed){s.slammed=true;const x=e.x+Math.sin(e.face)*1.4,z=e.z+Math.cos(e.face)*1.4;burst(x,groundY(x,z)+.2,z,2);ring(x,groundY(x,z)+.1,z,atk.slam,C.EMBER,.5,1.5);sfx('explode',{pos:e});G.shake=Math.max(G.shake,.5*Math.max(0,1-d/14));
     areaBlow(x,z,atk.slam,[pl],info)}}
   else sweep(e,s,[pl],(t,p)=>hitTarget(pl,{...info,at:{x:p.x,y:p.y,z:p.z}}),{which:atk.limb,reach:(atk.reach||0)+.08})}
  else s.prev=null}
 if(atk.cast&&!s.cast&&f>=atk.cast){s.cast=true;cast(e,atk,dm,pl)}
 if(s.t>=s.dur){const next=atk.chain&&e.A.attacks.find(a=>(a.id||a.clip)===atk.chain);
  if(next&&d<next.range+1&&!pl.dead&&Math.random()<.75){startAttack(e,next);return}
  release(e);e.cd=(e.A.caster?1.4:1.1)+Math.random()*(e.big?2.4:1.8);set(e,'chase')}}

function cast(e,atk,dm,pl){const tip=e.a.weapon?.userData.tip,p=new THREE.Vector3();if(tip)tip.getWorldPosition(p);else p.set(e.x,e.y+1.6,e.z);sfx(atk.pillar?'cast':'bolt',{pos:e});
 if(atk.bolt){const b=atk.bolt,base=Math.atan2(pl.x-e.x,pl.z-e.z);for(let i=0;i<b.n;i++){const dir=base+(i-(b.n-1)/2)*(b.spread||0);
  shoot({x:p.x,y:p.y,z:p.z,dir,speed:b.speed,life:2.4,size:.5,home:b.n===1?pl:null,turn:b.home,color:C.EMBER,targets:()=>G.pl.dead?[]:[G.pl],wall:(x,z,y)=>y<groundY(x,z)+.1,
   onHit:(t,s)=>hitPlayer({dmg:dm*atk.dmg,poise:atk.poise,from:{x:s.x-s.vx*.1,z:s.z-s.vz*.1},kind:'fire',at:{x:s.x,y:s.y,z:s.z}})})}}
 if(atk.pillar){const x=pl.x,z=pl.z,r=atk.pillar.r;zone(x,z,r,atk.pillar.delay,C.DANGER);
  later(atk.pillar.delay,()=>{if(e.dead)return;const y=groundY(x,z);burst(x,y+.5,z,1.8);for(let i=0;i<8;i++)glow(x+(Math.random()-.5)*r,y+Math.random()*3,z+(Math.random()-.5)*r,C.EMBER,1,.7,[0,3,0],.5);sfx('explode',{pos:{x,z},vol:.7});
   areaBlow(x,z,r,[G.pl],{dmg:dm*atk.dmg,poise:atk.poise,kind:'fire',unblockable:false})})}}
