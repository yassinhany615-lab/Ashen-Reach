// Arts: the player's skills. Each has its own animation, cost (focus), cooldown, and a behaviour per rank.
import {THREE,scene} from './core.js';
import {G,hostiles,note,later} from './state.js';
import {play,drive,setOpacity} from './assets.js';
import {ARTS,artPower,maxHp,maxSt,persist} from './progression.js';
import {sweep,strike,areaBlow,lineBlow,shake,hitstop} from './combat.js';
import {glow,burst,ring,zone,C,number,makeTrail} from './fx.js';
import {sfx} from './audio.js';
import {groundY,moveBody,collide} from './world.js';
import {angDiff,clamp} from './util.js';
import {startAttack} from './player.js';

const targetOf=(pl,r=14)=>{if(pl.lock&&!pl.lock.dead)return pl.lock;let best=null,bd=r;for(const t of hostiles()){const d=Math.hypot(t.x-pl.x,t.z-pl.z);
 if(d<bd&&Math.abs(angDiff(pl.face,Math.atan2(t.x-pl.x,t.z-pl.z)))<1.2){bd=d;best=t}}return best};
const faceTo=(pl,t)=>{if(t)pl.face=Math.atan2(t.x-pl.x,t.z-pl.z)};

// the ward: a faint shell around the body while Ashen Ward holds
const wardMesh=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),new THREE.MeshBasicMaterial({color:new THREE.Color(.5,.7,1.4),transparent:true,opacity:.12,blending:THREE.AdditiveBlending,depthWrite:false}));
wardMesh.visible=false;scene.add(wardMesh);
export function updateArtVisuals(pl,T){wardMesh.visible=pl.buffs.ward>0;if(wardMesh.visible){wardMesh.position.set(pl.x,pl.y+1,pl.z);wardMesh.scale.set(.95,1.25,.95);wardMesh.material.opacity=.09+Math.sin(T*6)*.03+(pl.buffs.ward<1.2?Math.sin(T*30)*.05:0)}}

const X={
 cleave:{clip:pl=>pl.weaponDef.caster?'m_channel':'gs_spin',dur:1.35,hyper:30,
  start(pl,s){faceTo(pl,targetOf(pl,4));s.hitSet=new Set();sfx('swing_heavy',{pos:pl,rate:.8})},
  update(pl,s,dt){const f=s.t/s.dur,P=artPower()*(1.2+.2*s.rank);
   if(f>.2&&f<.72){if(f>.47&&!s.second){s.second=true;s.hitSet=new Set();s.prev=null;sfx('swing_heavy',{pos:pl,rate:.9})}
    if(pl.weaponDef.caster){if(!s.pulse||f-s.pulse>.25){s.pulse=f;ring(pl.x,pl.y+.4,pl.z,2.6,C.EMBER,.35);areaBlow(pl.x,pl.z,2.4,hostiles(),{dmg:P*.6,poise:18,fromArt:true,burn:s.rank>=3})}}
    else sweep(pl,s,hostiles(),(t,p)=>strike(t,{dmg:P,poise:30,from:{x:pl.x,z:pl.z},at:p,heavy:true,burn:s.rank>=3,fromArt:true}),{reach:.15})}else s.prev=null;
   if(s.rank>=2&&f>.55&&!s.ring){s.ring=true;ring(pl.x,pl.y+.3,pl.z,5,C.EMBER,.5,1.4);for(let i=0;i<16;i++){const a=i/16*6.28;glow(pl.x,pl.y+.6,pl.z,C.EMBER2,.3,.5,[Math.sin(a)*9,.5,Math.cos(a)*9],.4)}
    areaBlow(pl.x,pl.z,5,hostiles(),{dmg:P*.45,poise:12,burn:s.rank>=3,fromArt:true})}}},
 sunder:{clip:()=>'leap',dur:1.55,hyper:40,
  start(pl,s){const t=targetOf(pl,12);faceTo(pl,t);const d=t?clamp(Math.hypot(t.x-pl.x,t.z-pl.z)-1,1.5,8):4;s.k=d/(3.7*pl.a.rmK);
   s.lx=pl.x+Math.sin(pl.face)*(d+.6);s.lz=pl.z+Math.cos(pl.face)*(d+.6);s.r=s.rank>=2?4.2:3.2;zone(s.lx,s.lz,s.r,s.dur*.6,C.EMBER);sfx('swing_heavy',{pos:pl,rate:.7})},
  rm:s=>s.k,
  update(pl,s,dt){const f=s.t/s.dur;if(f>.6&&!s.landed){s.landed=true;const x=pl.x+Math.sin(pl.face)*.9,z=pl.z+Math.cos(pl.face)*.9,P=artPower()*(1.7+.3*s.rank);
    burst(x,groundY(x,z)+.2,z,2.2);ring(x,groundY(x,z)+.15,z,s.r,C.EMBER,.6,1.6);sfx('explode',{pos:pl});shake(.6);hitstop(.08);
    areaBlow(x,z,s.r,hostiles(),{dmg:P,poise:65,heavy:true,guardBreak:s.rank>=2,fromArt:true});
    if(s.rank>=3){zone(x,z,s.r*.8,3.2,C.EMBER);for(let i=1;i<=6;i++)later(i*.5,()=>{areaBlow(x,z,s.r*.8,hostiles(),{dmg:P*.08,poise:0,burn:true,fromArt:true});glow(x+(Math.random()-.5)*s.r,groundY(x,z)+.3,z+(Math.random()-.5)*s.r,C.EMBER,1,.6,[0,1.5,0],.6)})}}}},
 lance:{clip:()=>'m_lance',dur:1.2,hyper:10,
  start(pl,s){faceTo(pl,targetOf(pl,16));sfx('cast',{pos:pl})},
  update(pl,s,dt){const f=s.t/s.dur;if(f>.58&&!s.fired){s.fired=true;const P=artPower()*(1.6+.25*s.rank),L=15,ry=pl.face;sfx('bolt',{pos:pl,rate:.7});shake(.2);
    const hit=lineBlow(pl.x,pl.z,ry,L,.8,hostiles(),{dmg:P,poise:35,heavy:true,kind:'fire',burn:s.rank>=2,fromArt:true});
    for(let i=0;i<26;i++){const u=i/25,x=pl.x+Math.sin(ry)*u*L,z=pl.z+Math.cos(ry)*u*L;later(u*.18,()=>glow(x,groundY(x,z)+1.2,z,i%2?C.EMBER:C.EMBER2,.9-u*.3,.5,[0,.4,0],.5))}
    if(s.rank>=3){const x=pl.x+Math.sin(ry)*L,z=pl.z+Math.cos(ry)*L;later(.22,()=>{burst(x,groundY(x,z)+1,z,2);sfx('explode',{pos:{x,z}});areaBlow(x,z,3,hostiles(),{dmg:P*.6,poise:30,burn:true,fromArt:true})})}}}},
 bloom:{clip:()=>'m_bloom',dur:1.7,hyper:10,
  start(pl,s){const t=targetOf(pl,16);faceTo(pl,t);s.cx=t?t.x:pl.x+Math.sin(pl.face)*6;s.cz=t?t.z:pl.z+Math.cos(pl.face)*6;sfx('cast',{pos:pl,rate:.8})},
  update(pl,s,dt){const f=s.t/s.dur;if(f>.38&&!s.fired){s.fired=true;const n=s.rank>=2?5:3,P=artPower()*1.25;
    for(let i=0;i<n;i++){const a=i/n*6.28+Math.random()*.5,r=i===0?0:2.2,x=s.cx+Math.sin(a)*r,z=s.cz+Math.cos(a)*r;zone(x,z,1.7,.7+i*.12,C.GRAVE);
     later(.7+i*.12,()=>{if(s.rank>=3)for(const t of hostiles()){const d=Math.hypot(t.x-x,t.z-z);if(d<3.5&&d>.3&&!t.big){const p={x:t.x+(x-t.x)/d*.9,z:t.z+(z-t.z)/d*.9};collide(p,t.r);t.x=p.x;t.z=p.z}}
      const y=groundY(x,z);burst(x,y+.4,z,1.4,C.GRAVE,C.GRAVE);ring(x,y+.1,z,1.8,C.GRAVE,.45);sfx('explode',{pos:{x,z},rate:1.4,vol:.6});
      areaBlow(x,z,1.7,hostiles(),{dmg:P,poise:20,kind:'grave',chill:true,fromArt:true})})}}}},
 ward:{clip:()=>'m_ward',dur:1.0,hyper:20,
  start(pl,s){sfx('cast',{pos:pl,rate:1.2})},
  update(pl,s,dt){if(s.t/s.dur>.45&&!s.on){s.on=true;pl.buffs.ward=7;ring(pl.x,pl.y+.2,pl.z,2,C.WARD,.6);glow(pl.x,pl.y+1,pl.z,C.WARD,2.4,.5,[0,0,0],1.8)}}},
 riposte:{clip:()=>'parry',dur:1.2,hyper:0,
  start(pl,s){s.dur=s.rank>=2?1.6:1.2;s.hold=true;sfx('block',{pos:pl,rate:1.3})},
  update(pl,s,dt){pl.parryT=s.t<s.dur-.15?.05:0;
   // hold the guard pose for the whole stance
   if(pl.a.cur&&s.t>.35)pl.a.cur.timeScale=.05}},
 ashstep:{clip:()=>'dodge',dur:.38,hyper:0,
  start(pl,s,mv){const dir=mv&&mv.mag>.2?mv.dir:pl.face;pl.face=dir;s.d=5.5+s.rank*.8;s.ox=pl.x;s.oz=pl.z;setOpacity(pl.a,.12);pl.iframes=s.dur+.05;sfx('roll',{pos:pl,rate:1.5});
   for(let i=0;i<10;i++)glow(pl.x+(Math.random()-.5)*.6,pl.y+.3+Math.random()*1.5,pl.z+(Math.random()-.5)*.6,C.ASH,.5,.6,[0,.6,0],1.4,{normal:true});
   if(s.rank>=3)pl.st=Math.min(maxSt(),pl.st+15)},
  update(pl,s,dt){const k=dt/s.dur*s.d;moveBody(pl,Math.sin(pl.face)*k,Math.cos(pl.face)*k,2.5);pl.iframes=Math.max(pl.iframes,.05);
   if(s.t>=s.dur-dt){setOpacity(pl.a,1);glow(pl.x,pl.y+1,pl.z,C.ASH,1.6,.4,[0,0,0],1.6,{normal:true});
    if(s.rank>=2&&!s.cinder){s.cinder=true;const x=s.ox,z=s.oz;glow(x,groundY(x,z)+.5,z,C.EMBER,.8,.6);later(.55,()=>{burst(x,groundY(x,z)+.6,z,1.5);sfx('explode',{pos:{x,z},vol:.7});areaBlow(x,z,2.4,hostiles(),{dmg:artPower()*.9,poise:25,burn:true,fromArt:true})})}}},
  rm:()=>0},
 warcry:{clip:pl=>pl.weaponDef.caster?'m_channel':pl.weaponDef.shield?'ss_power':'gs_power',dur:1.45,hyper:40,
  start(pl,s){},
  update(pl,s,dt){if(s.t/s.dur>.35&&!s.roared){s.roared=true;pl.buffs.warcry=14;pl.buffs.warcryK=1.2;sfx('roar_beast',{pos:pl,rate:1.3,vol:.7});shake(.3);
    ring(pl.x,pl.y+.2,pl.z,5,C.EMBER,.7,1.5);glow(pl.x,pl.y+1.3,pl.z,C.EMBER,2.6,.5,[0,0,0],2);
    if(s.rank>=2)areaBlow(pl.x,pl.z,5,hostiles().filter(t=>!t.big),{dmg:5,poise:45,fromArt:true});
    if(s.rank>=3){const h=Math.round(maxHp()*.15);pl.hp=Math.min(maxHp(),pl.hp+h);number(pl.x,pl.y+2,pl.z,'+'+h,'heal')}}}},
};

export function cooldownOf(id,rank){return id==='ashstep'&&rank>=3?2:ARTS[id].cd}
export function startArt(pl,id,rank,mv){const A=ARTS[id],x=X[id];if(!A||!x)return false;
 if(pl.cds[id]>0){G.hooks.note?.(A.name+' is recovering',900);return false}if(pl.fp<A.fp){G.hooks.note?.('Not enough focus',1000);return false}
 pl.fp-=A.fp;pl.cds[id]=cooldownOf(id,rank);pl.trail.on=false;
 const s={name:'art',id,rank,t:0,dur:x.dur,hyper:x.hyper};pl.s=s;x.start(pl,s,mv);
 play(pl.a,x.clip(pl),{loop:false,dur:s.dur,fade:.12,rm:x.rm?x.rm(s):undefined});return true}
export function updateArt(pl,s,dt,mv){const x=X[s.id];x.update(pl,s,dt,mv);
 if(s.name==='art'&&s.t>=s.dur){if(s.id==='ashstep')setOpacity(pl.a,1);pl.trail.on=false;return false}return true}
// Riposte Stance caught a blow: answer it
export function artHit(pl,s,att){const r=s.rank,W=pl.weaponDef;sfx('parry',{pos:pl});
 if(att&&r>=2)att.onStagger?.(1.4);if(r>=3)pl.fp+=ARTS.riposte.fp;
 const move=W.caster?{...W.heavy}:{...W.heavy,st:0,dmg:2.4+.4*(r-1),poise:70,track:.5};pl.st+=0;startAttack(pl,'heavy',0,move)}
// when a buff ends
export function onBuffEnd(pl,k){if(k==='ward'&&G.save.arts.ward>=3){ring(pl.x,pl.y+.2,pl.z,4,C.WARD,.5,1.5);sfx('explode',{pos:pl,rate:1.6,vol:.6});
 for(const t of hostiles()){const d=Math.hypot(t.x-pl.x,t.z-pl.z);if(d<4&&d>.1){const p={x:t.x+(t.x-pl.x)/d*(t.big?.4:1.6),z:t.z+(t.z-pl.z)/d*(t.big?.4:1.6)};collide(p,t.r);t.x=p.x;t.z=p.z;t.onFlinch?.({})}}}}
