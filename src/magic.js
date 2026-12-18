// Magic: casting (state, costs, charge and channel), every spell's behaviour, lasting effects in the world (snares,
// walls, wells, sanctuaries), and summoned shades.
//
// A cast is a player state like an attack: an animation, a release point, then recovery. Charged spells gather while the
// cast button is held (each step costs focus) and release on letting go; channelled spells run while it is held and drain
// focus per second. Blood spells also cost a share of health.
import {THREE,scene,glowTex} from './core.js';
import {G,hostiles,note,later} from './state.js';
import {play,setOpacity,makeActor,removeActor,stepActor,naturalSpeed} from './assets.js';
import {SPELLS,SCHOOLS} from './spells.js';
import {spellPower,healPower,spellBlock,maxHp,maxFp,castSpeed,eqT,persist} from './progression.js';
import {strike,areaBlow,lineBlow,shake,hitstop,curse,build,inArc} from './combat.js';
import {glow,burst,ring,zone,shoot,C,number} from './fx.js';
import {sfx} from './audio.js';
import {groundY,moveBody,collide,addWall} from './world.js';
import {angDiff,clamp} from './util.js';
import {castHeld} from './input.js';

const SC={};for(const[k,v]of Object.entries(SCHOOLS))SC[k]=new THREE.Color(...v.color);
const V=new THREE.Vector3();
export const schoolColor=k=>SC[k];

/* ---------- helpers ---------- */
const targetOf=(pl,r=16,cone=1.2)=>{if(pl.lock&&!pl.lock.dead&&Math.hypot(pl.lock.x-pl.x,pl.lock.z-pl.z)<r+2)return pl.lock;let best=null,bd=r;
 for(const t of hostiles()){const d=Math.hypot(t.x-pl.x,t.z-pl.z);if(d<bd&&Math.abs(angDiff(pl.face,Math.atan2(t.x-pl.x,t.z-pl.z)))<cone){bd=d;best=t}}return best};
const faceTo=(pl,t)=>{if(t)pl.face=Math.atan2(t.x-pl.x,t.z-pl.z)};
const ahead=(pl,d)=>({x:pl.x+Math.sin(pl.face)*d,z:pl.z+Math.cos(pl.face)*d});
// where the spell leaves from: the catalyst's tip (off-hand wand/seal, or the staff), else the hand
function tip(pl){const t=pl.a.offItem?.userData.tip||pl.a.weapon?.userData.tip;if(t){t.getWorldPosition(V);return {x:V.x,y:V.y,z:V.z}}return {x:pl.x+Math.sin(pl.face)*.4,y:pl.y+1.45,z:pl.z+Math.cos(pl.face)*.4}}
const wall=(x,z,y)=>y<groundY(x,z)+.1;
let dmgMulRef=()=>1;export function setDmgMul(f){dmgMulRef=f}
// damage info for a spell hit
const hit=(id,mult,extra={})=>({dmg:spellPower(id)*mult*dmgMulRef(),kind:SCHOOLS[SPELLS[id].school].kind,poise:12,fromSpell:true,...extra});
const from=p=>({x:p.x,z:p.z});
// a column of light/sparks (pillars, strikes)
function column(x,z,col,h=6,n=10,size=.9){const y=groundY(x,z);for(let i=0;i<n;i++)glow(x+(Math.random()-.5)*.3,y+i*h/n,z+(Math.random()-.5)*.3,col,size*(1-i/n*.5),.35+Math.random()*.15,[0,2,0],.8)}
function zigzag(a,b,col){const n=7;let px=a.x,py=a.y,pz=a.z;for(let i=1;i<=n;i++){const u=i/n,j=i<n?.35:0;const x=a.x+(b.x-a.x)*u+(Math.random()-.5)*j,y=a.y+(b.y-a.y)*u+(Math.random()-.5)*j,z=a.z+(b.z-a.z)*u+(Math.random()-.5)*j;
 for(let k=0;k<3;k++){const v=k/3;glow(px+(x-px)*v,py+(y-py)*v,pz+(z-pz)*v,col,.32,.18,[0,0,0],.6)}px=x;py=y;pz=z}}
const bodyPt=t=>({x:t.x,y:(t.y??0)+(t.h||1.7)*.6,z:t.z});

/* ---------- lasting effects ---------- */
const ACT=[];
function effect(o){o.t=0;ACT.push(o);return o}
export function updateMagic(dt){const pl=G.pl;
 for(let i=ACT.length-1;i>=0;i--){const e=ACT[i];e.t+=dt;if(e.update?.(dt,e)===false||e.t>=e.life){e.end?.(e);ACT.splice(i,1)}}
 updateAllies(dt);
 // buffs that act every frame
 if(pl&&!pl.dead){if(pl.buffs.regen>0)pl.hp=Math.min(maxHp(),pl.hp+pl.regenRate*dt);
  if(pl.buffs.winter>0){pl.winterAcc=(pl.winterAcc||0)+dt;for(let k=0;k<2;k++){const a=G.T*3+k*3.14+Math.random(),r=1+Math.random()*3.5;glow(pl.x+Math.sin(a)*r,pl.y+.3+Math.random()*2,pl.z+Math.cos(a)*r,SC.frost,.3,.5,[Math.cos(a)*3,.2,-Math.sin(a)*3],.6)}
   if(pl.winterAcc>.5){pl.winterAcc=0;areaBlow(pl.x,pl.z,4.5,hostiles(),{...hit('wintersheart',SPELLS.wintersheart.mult),frost:SPELLS.wintersheart.frost,poise:4,chill:true})}}
  if(pl.buffs.edge>0||pl.buffs.static>0){const w=pl.a.weapon;if(w&&Math.random()<dt*14){w.updateWorldMatrix(true,false);V.set(0,.2+Math.random()*(pl.a.blade?.tip.y||1),0).applyMatrix4(w.matrixWorld);glow(V.x,V.y,V.z,pl.buffs.static>0?SC.lightning:SC.arcane,.22,.3,[0,.3,0],.5)}}
  if(pl.buffs.pact>0&&Math.random()<dt*6)glow(pl.x+(Math.random()-.5)*.6,pl.y+.4+Math.random()*1.4,pl.z+(Math.random()-.5)*.6,SC.blood,.25,.6,[0,.6,0],.5)}}
export function clearMagic(){for(const e of ACT)e.end?.(e);ACT.length=0;clearAllies();mines=0}
let mines=0;

/* ---------- spells ----------
   fire(pl,s,mv) runs at the release point. start(pl,s,mv) at the beginning (aim, wind-up). tick(pl,s,dt,mv) every frame. */
const X={
 // ===== arcane =====
 glintdart:{start:(pl,s)=>{s.tgt=targetOf(pl,24);faceTo(pl,s.tgt)},
  fire(pl,s){const n=s.rank>=2?2:1;for(let i=0;i<n;i++)later(i*.09,()=>{const o=tip(pl),dir=(s.tgt?Math.atan2(s.tgt.x-o.x,s.tgt.z-o.z):pl.face)+(n>1?(i?.12:-.12):0);sfx('bolt',{pos:pl,rate:1.4,vol:.7});
   shoot({...o,dir,speed:24,life:1.7,size:.42,home:s.tgt,turn:3.4,color:SC.arcane,color2:SC.arcane,targets:hostiles,wall,onHit:(t,b)=>strike(t,{...hit('glintdart',1),poise:10,from:from(b)})})})}},
 arcanevolley:{start:(pl,s)=>{s.tgt=targetOf(pl,24);faceTo(pl,s.tgt);s.orbs=1;s.orbSpr=[orb(SC.arcane)]},
  charging(pl,s,dt){const C=SPELLS.arcanevolley.charge;s.acc=(s.acc||0)+dt;if(s.acc>=C.per&&s.orbs<C.cap){if(pl.fp>=6){pl.fp-=6;s.acc=0;s.orbs++;s.orbSpr.push(orb(SC.arcane));sfx('cast',{pos:pl,rate:1.6+s.orbs*.1,vol:.35})}}
   s.orbSpr.forEach((o,i)=>{const a=G.T*4+i/s.orbSpr.length*6.28;o.position.set(pl.x+Math.sin(a)*.9,pl.y+1.7+Math.sin(G.T*6+i)*.1,pl.z+Math.cos(a)*.9)})},
  fire(pl,s){const tg=s.tgt&&!s.tgt.dead?s.tgt:targetOf(pl,24);faceTo(pl,tg);s.orbSpr.forEach((o,i)=>later(i*.08,()=>{const p={x:o.position.x,y:o.position.y,z:o.position.z};scene.remove(o);sfx('bolt',{pos:pl,rate:1.3,vol:.6});
   shoot({...p,dir:pl.face+(i-(s.orbs-1)/2)*.25,speed:20,life:2,size:.5,home:tg,turn:4,color:SC.arcane,color2:SC.arcane,targets:hostiles,wall,onHit:(t,b)=>strike(t,{...hit('arcanevolley',SPELLS.arcanevolley.mult),poise:14,from:from(b)})})}));s.orbSpr=[]},
  cancel(pl,s){for(const o of s.orbSpr||[])scene.remove(o)}},
 spectraledge:{fire(pl){pl.buffs.edge=SPELLS.spectraledge.buff;pl.buffs.static=0;sfx('cast',{pos:pl,rate:1.3});ring(pl.x,pl.y+.2,pl.z,1.6,SC.arcane,.5);glow(pl.x,pl.y+1.2,pl.z,SC.arcane,1.8,.5,[0,0,0],1.6)}},
 mirrorveil:{fire(pl,s){pl.veilT=.75;pl.iframes=Math.max(pl.iframes,.75);s.veil=true;setOpacity(pl.a,.55);glow(pl.x,pl.y+1,pl.z,SC.arcane,2,.4,[0,0,0],1.5);sfx('parry',{pos:pl,rate:1.3});
   later(.8,()=>{if(G.pl)setOpacity(G.pl.a,1)})}},
 starfall:{start:(pl,s)=>{const t=targetOf(pl,20);s.tgt=t;faceTo(pl,t);const p=t?{x:t.x,z:t.z}:ahead(pl,8);s.px=p.x;s.pz=p.z;zone(p.x,p.z,4,1.6,SC.arcane)},
  fire(pl,s){const P=hit('starfall',SPELLS.starfall.mult);sfx('cast',{pos:pl,rate:.6});const tg=s.tgt;
   // the volley follows its target while it falls: each star aims at where the target is when it is called down
   for(let i=0;i<7;i++){const a=Math.random()*6.28,r=i%2?1+Math.random()*2.4:Math.random()*.6;
    later(.35+i*.11,()=>{const cx=tg&&!tg.dead?tg.x:s.px,cz=tg&&!tg.dead?tg.z:s.pz,x=cx+Math.sin(a)*r,z=cz+Math.cos(a)*r,y=groundY(x,z);glow(x,y+11,z,SC.arcane,1.1,.5,[0,-21,0],.7);later(.5,()=>{burst(x,y+.3,z,1.3,SC.arcane,SC.arcane);ring(x,y+.1,z,1.8,SC.arcane,.4);sfx('explode',{pos:{x,z},rate:1.3,vol:.55});shake(.18);
     areaBlow(x,z,1.7,hostiles(),{...P,poise:22,heavy:true})})})}}},
 // ===== frost =====
 rimeshard:{start:(pl,s)=>{s.tgt=targetOf(pl,24);faceTo(pl,s.tgt)},
  fire(pl,s){const o=tip(pl),dir=s.tgt?Math.atan2(s.tgt.x-o.x,s.tgt.z-o.z):pl.face;sfx('bolt',{pos:pl,rate:.9});
   shoot({...o,dir,speed:26,life:1.2,size:.55,pierce:true,color:SC.frost,color2:SC.frost,targets:hostiles,wall,
    onHit:(t,b)=>{const was=t.brittleT>0;strike(t,{...hit('rimeshard',SPELLS.rimeshard.mult),frost:SPELLS.rimeshard.frost,poise:14,from:from(b)});
     if(s.rank>=2&&was&&!t.dead){burst(t.x,t.y+1,t.z,1.4,SC.frost,SC.frost);areaBlow(t.x,t.z,2.2,hostiles(),{...hit('rimeshard',.7),frost:20,poise:20})}}})}},
 frostnova:{fire(pl,s){const P=hit('frostnova',SPELLS.frostnova.mult);sfx('explode',{pos:pl,rate:1.5,vol:.7});shake(.25);ring(pl.x,pl.y+.2,pl.z,3.6,SC.frost,.55,1.6);
   for(let i=0;i<24;i++){const a=i/24*6.28;glow(pl.x,pl.y+.5,pl.z,SC.frost,.4,.45,[Math.sin(a)*8,.3,Math.cos(a)*8],.5)}
   for(const t of areaBlow(pl.x,pl.z,3.6,hostiles(),{...P,frost:SPELLS.frostnova.frost,poise:30,chill:true})){if(t.dead||t.big)continue;const d=Math.hypot(t.x-pl.x,t.z-pl.z)||1;moveBody(t,(t.x-pl.x)/d*1.2,(t.z-pl.z)/d*1.2);if(s.rank>=2)t.onStagger?.(1.3)}}},
 glacialwall:{fire(pl){const c=ahead(pl,3.6),px=Math.cos(pl.face),pz=-Math.sin(pl.face),W=5.4;const ax=c.x-px*W/2,az=c.z-pz*W/2,bx=c.x+px*W/2,bz=c.z+pz*W/2;
   const y=groundY(c.x,c.z);const m=new THREE.Mesh(new THREE.BoxGeometry(W,2.6,.7),new THREE.MeshStandardMaterial({color:'#bfe4ff',roughness:.1,metalness:.1,emissive:new THREE.Color('#3a8cff'),emissiveIntensity:.5,transparent:true,opacity:.78}));
   m.position.set(c.x,y-1.3,c.z);m.rotation.y=pl.face;m.castShadow=true;scene.add(m);const w=addWall(ax,az,bx,bz,.45,'ice');sfx('crumble',{pos:c,rate:1.6});shake(.3);
   lineBlow(ax,az,Math.atan2(bx-ax,bz-az),W,.9,hostiles(),{...hit('glacialwall',SPELLS.glacialwall.mult),frost:SPELLS.glacialwall.frost,poise:30});
   for(let i=0;i<14;i++)glow(ax+(bx-ax)*i/13,y+.3,az+(bz-az)*i/13,SC.frost,.6,.5,[0,2.5,0],.6);
   effect({life:8,update:(dt,e)=>{m.position.y=Math.min(y+1.1,m.position.y+dt*12);if(e.t>7.4){m.position.y-=dt*5;m.material.opacity=Math.max(0,m.material.opacity-dt*1.3)}},end:()=>{w.on=false;scene.remove(m);m.geometry.dispose()}})}},
 wintersheart:{fire(pl){pl.buffs.winter=9;sfx('wind',{pos:pl,rate:1.4,vol:.8});ring(pl.x,pl.y+.2,pl.z,4.5,SC.frost,.8,1.4);glow(pl.x,pl.y+1,pl.z,SC.frost,3,.6,[0,0,0],1.6)}},
 // ===== gravity =====
 collapse:{start:(pl,s)=>{s.tgt=targetOf(pl,14);faceTo(pl,s.tgt);if(s.tgt)ring(s.tgt.x,s.tgt.y+.1,s.tgt.z,1.4,SC.gravity,.5)},
  fire(pl,s){const t=s.tgt&&!s.tgt.dead?s.tgt:null,p=t?{x:t.x,z:t.z}:ahead(pl,6),y=groundY(p.x,p.z);
   for(let i=0;i<10;i++)glow(p.x+(Math.random()-.5)*1.2,y+3+Math.random()*2,p.z+(Math.random()-.5)*1.2,SC.gravity,.5,.3,[0,-14,0],.4);
   later(.22,()=>{burst(p.x,y+.4,p.z,1.4,SC.gravity,SC.gravity);ring(p.x,y+.1,p.z,2.2,SC.gravity,.4);sfx('hit_heavy',{pos:p,rate:.6});shake(.3);hitstop(.07);
    if(t&&!t.dead)strike(t,{...hit('collapse',SPELLS.collapse.mult),poise:55,guardBreak:true,heavy:true,from:{x:pl.x,z:pl.z}});
    if(s.rank>=2)areaBlow(p.x,p.z,2.5,hostiles().filter(o=>o!==t),{...hit('collapse',.6),poise:30,guardBreak:true})})}},
 repulse:{fire(pl){sfx('explode',{pos:pl,rate:.7,vol:.6});shake(.25);ring(pl.x,pl.y+.3,pl.z,4.5,SC.gravity,.45,1.8);
   for(const t of areaBlow(pl.x,pl.z,4.5,hostiles(),{...hit('repulse',SPELLS.repulse.mult),poise:45})){if(t.dead)continue;const d=Math.hypot(t.x-pl.x,t.z-pl.z)||1,k=t.big?.6:3.5;
    for(let i=0;i<6;i++)later(i*.03,()=>moveBody(t,(t.x-pl.x)/d*k/6,(t.z-pl.z)/d*k/6));if(!t.big)t.onStagger?.(1.1)}}},
 gravitywell:{start:(pl,s)=>{const t=targetOf(pl,18);faceTo(pl,t);const p=t?{x:t.x,z:t.z}:ahead(pl,7);s.px=p.x;s.pz=p.z},
  fire(pl,s){const x=s.px,z=s.pz,y=groundY(x,z);sfx('cast',{pos:{x,z},rate:.5});zone(x,z,3,2,SC.gravity);
   effect({life:2,update:(dt)=>{for(const t of hostiles()){if(t.big)continue;const d=Math.hypot(t.x-x,t.z-z);if(d<6.5&&d>.6)moveBody(t,(x-t.x)/d*dt*5,(z-t.z)/d*dt*5)}
     for(let k=0;k<3;k++){const a=Math.random()*6.28,r=3+Math.random()*2;glow(x+Math.sin(a)*r,y+.4+Math.random(),z+Math.cos(a)*r,SC.gravity,.35,.4,[-Math.sin(a)*r*2,0,-Math.cos(a)*r*2],.4)}},
    end:()=>{burst(x,y+.6,z,2,SC.gravity,SC.gravity);ring(x,y+.1,z,3.2,SC.gravity,.5,1.5);sfx('explode',{pos:{x,z},rate:.8});shake(.35);hitstop(.06);
     areaBlow(x,z,3.2,hostiles(),{...hit('gravitywell',SPELLS.gravitywell.mult),poise:60,heavy:true})}})}},
 eventhorizon:{start:(pl,s)=>{const t=targetOf(pl,18);faceTo(pl,t);const p=t?{x:t.x,z:t.z}:ahead(pl,8);s.px=p.x;s.pz=p.z},
  fire(pl,s){const x=s.px,z=s.pz,y=groundY(x,z)+1.6;const core=new THREE.Mesh(new THREE.SphereGeometry(.7,20,14),new THREE.MeshBasicMaterial({color:'#000'}));core.position.set(x,y,z);scene.add(core);sfx('roar_boss',{pos:{x,z},rate:.5,vol:.6});
   effect({life:4,acc:0,update:(dt,e)=>{core.scale.setScalar(.6+Math.sin(e.t*9)*.08+e.t*.15);for(const t of hostiles()){const d=Math.hypot(t.x-x,t.z-z);if(d<9&&d>.8){const k=t.big?1.3:4;moveBody(t,(x-t.x)/d*dt*k,(z-t.z)/d*dt*k)}}
     for(let k=0;k<4;k++){const a=Math.random()*6.28,r=2.5+Math.random()*4;glow(x+Math.sin(a)*r,y+(Math.random()-.5)*2,z+Math.cos(a)*r,SC.gravity,.4,.35,[-Math.sin(a)*r*3,0,-Math.cos(a)*r*3],.3)}
     e.acc+=dt;if(e.acc>.4){e.acc=0;areaBlow(x,z,3,hostiles(),{...hit('eventhorizon',SPELLS.eventhorizon.mult),poise:12})}},
    end:()=>{scene.remove(core);burst(x,y,z,3,SC.gravity,SC.gravity);ring(x,y-1.5,z,5,SC.gravity,.7,1.6);sfx('explode',{pos:{x,z},rate:.6});shake(.7);hitstop(.1);
     areaBlow(x,z,5,hostiles(),{...hit('eventhorizon',2.4),poise:80,heavy:true})}})}},
 // ===== shadow =====
 umbrallash:{start:(pl,s)=>faceTo(pl,targetOf(pl,5)),
  fire(pl){sfx('swing_heavy',{pos:pl,rate:.7});for(let i=0;i<14;i++){const a=pl.face+(i/13-.5)*2.1,r=1+Math.random()*2.4;glow(pl.x+Math.sin(a)*r,pl.y+1+Math.random()*.5,pl.z+Math.cos(a)*r,i%2?SC.shadow:C.SHADE,.6,.4,[Math.sin(a)*2,0,Math.cos(a)*2],.8,{normal:i%2===0})}
   for(const t of hostiles())if(inArc(pl,t,3.4,1.05))strike(t,{...hit('umbrallash',SPELLS.umbrallash.mult),curse:SPELLS.umbrallash.curse,poise:26,from:{x:pl.x,z:pl.z}})}},
 hex:{start:(pl,s)=>{s.tgt=targetOf(pl,22);faceTo(pl,s.tgt)},
  fire(pl,s){const o=tip(pl);sfx('cast',{pos:pl,rate:.6,vol:.7});shoot({...o,dir:s.tgt?Math.atan2(s.tgt.x-o.x,s.tgt.z-o.z):pl.face,speed:11,life:2.6,size:.55,home:s.tgt,turn:3,color:SC.shadow,color2:C.SHADE,targets:hostiles,wall,
   onHit:(t,b)=>{strike(t,{...hit('hex',SPELLS.hex.mult),curse:SPELLS.hex.curse,poise:4,from:from(b)});t.hexed=s.rank>=2}})}},
 soulsiphon:{start:(pl,s)=>{s.tgt=targetOf(pl,10,1.4);faceTo(pl,s.tgt);s.acc=0},
  channel(pl,s,dt){const t=s.tgt;if(!t||t.dead||Math.hypot(t.x-pl.x,t.z-pl.z)>11)return false;faceTo(pl,t);const a=bodyPt(t),b={x:pl.x,y:pl.y+1.3,z:pl.z};
   for(let k=0;k<2;k++){const u=Math.random();glow(a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u,a.z+(b.z-a.z)*u,k?SC.shadow:C.SHADE,.3,.25,[(b.x-a.x)*.8,0,(b.z-a.z)*.8],.5,{normal:!k})}
   s.acc+=dt;if(s.acc>=.25){s.acc=0;const I=hit('soulsiphon',SPELLS.soulsiphon.mult);const before=t.hp;strike(t,{...I,poise:2,from:{x:pl.x,z:pl.z}});const got=Math.max(0,before-t.hp);
    if(got>0){const h=got*.4;pl.hp=Math.min(maxHp(),pl.hp+h)}}}},
 shadowstep:{start(pl,s,mv){const t=targetOf(pl,11,1.6);s.ox=pl.x;s.oz=pl.z;let dx,dz;
   if(t){const a=Math.atan2(pl.x-t.x,pl.z-t.z)+Math.PI;dx=t.x+Math.sin(a)*(t.r+1.1);dz=t.z+Math.cos(a)*(t.r+1.1);s.face=Math.atan2(t.x-dx,t.z-dz)}
   else{const d=mv&&mv.mag>.2?mv.dir:pl.face;dx=pl.x+Math.sin(d)*6;dz=pl.z+Math.cos(d)*6;s.face=d}
   const p={x:dx,z:dz};collide(p,pl.r);if(Math.abs(groundY(p.x,p.z)-pl.y)>3){p.x=pl.x;p.z=pl.z}s.dx=p.x;s.dz=p.z;setOpacity(pl.a,.1);pl.iframes=.5;sfx('roll',{pos:pl,rate:1.6});
   for(let i=0;i<12;i++)glow(pl.x+(Math.random()-.5)*.6,pl.y+.2+Math.random()*1.6,pl.z+(Math.random()-.5)*.6,C.SHADE,.5,.7,[0,.6,0],1.3,{normal:true})},
  tick(pl,s,dt){const f=Math.min(1,s.t/s.dur);if(f>.45&&!s.moved){s.moved=true;pl.x=s.dx;pl.z=s.dz;pl.y=groundY(pl.x,pl.z);pl.face=s.face;
    for(let i=0;i<12;i++)glow(pl.x+(Math.random()-.5)*.6,pl.y+.2+Math.random()*1.6,pl.z+(Math.random()-.5)*.6,C.SHADE,.5,.7,[0,.6,0],1.3,{normal:true})}
   pl.iframes=Math.max(pl.iframes,.05);if(s.t>=s.dur-dt){setOpacity(pl.a,1);pl.buffs.ambush=2}},
  fire(pl,s){if(s.rank>=2){const x=s.ox,z=s.oz;later(.35,()=>{burst(x,groundY(x,z)+.6,z,1.4,SC.shadow,C.SHADE);areaBlow(x,z,2.4,hostiles(),{...hit('shadowstep',.9),curse:6,poise:20})})}},rm:0},
 gravecall:{fire(pl,s){const n=s.rank>=2?3:2;sfx('summon',{pos:pl});for(let i=0;i<n;i++){const a=pl.face+(i-(n-1)/2)*1.1+Math.PI*.15,x=pl.x+Math.sin(a)*1.8,z=pl.z+Math.cos(a)*1.8;
   later(i*.25,()=>{burst(x,groundY(x,z)+.4,z,1.2,SC.shadow,C.SHADE);spawnAlly(x,z,pl.face)})}}},
 // ===== fire =====
 flametoss:{start:(pl,s)=>{s.tgt=targetOf(pl,18);faceTo(pl,s.tgt)},
  fire(pl,s){const n=s.rank>=2?3:1,o=tip(pl),d=s.tgt?Math.min(16,Math.hypot(s.tgt.x-pl.x,s.tgt.z-pl.z)):9;sfx('cast',{pos:pl,rate:1.2});
   for(let i=0;i<n;i++)lob({...o},pl.face+(i-(n-1)/2)*.28,d,SC.fire,p=>{burst(p.x,p.y+.3,p.z,1.3);sfx('explode',{pos:p,rate:1.4,vol:.6});ring(p.x,p.y+.1,p.z,1.8,SC.fire,.35);
    areaBlow(p.x,p.z,1.8,hostiles(),{...hit('flametoss',SPELLS.flametoss.mult),burn:true,poise:22})})}},
 cinderbreath:{start:(pl,s)=>{faceTo(pl,targetOf(pl,6));s.acc=0;s.snd=0},
  channel(pl,s,dt,mv){const t=targetOf(pl,7,.9);if(t)pl.face+=clamp(angDiff(pl.face,Math.atan2(t.x-pl.x,t.z-pl.z)),-dt*2,dt*2);else if(mv?.mag>.2)pl.face+=clamp(angDiff(pl.face,mv.dir),-dt*2,dt*2);
   const o=tip(pl);for(let k=0;k<3;k++){const a=pl.face+(Math.random()-.5)*.7,sp=7+Math.random()*3;glow(o.x,o.y,o.z,k?SC.fire:C.EMBER2,.45,.5,[Math.sin(a)*sp,-.5+Math.random(),Math.cos(a)*sp],1.8)}
   s.snd-=dt;if(s.snd<=0){s.snd=2.6;sfx('breath',{pos:pl,vol:.8})}
   s.acc+=dt;if(s.acc>=.25){s.acc=0;for(const tg of hostiles())if(inArc(pl,tg,4.8,.5))strike(tg,{...hit('cinderbreath',SPELLS.cinderbreath.mult),burn:true,poise:4,from:{x:pl.x,z:pl.z}})}}},
 embermine:{fire(pl,s){const cap=s.rank>=2?5:3;if(mines>=cap){note('Too many snares set ('+cap+')',1200);return}
   const p=ahead(pl,1.2),y=groundY(p.x,p.z)+.12;mines++;sfx('crumble',{pos:p,rate:1.8,vol:.5});const g=glow(p.x,y,p.z,SC.fire,.5,30);let left=s.rank>=2?2:1,armed=false;
   effect({life:30,update:(dt,e)=>{g.scale.setScalar(.4+Math.sin(e.t*6)*.1);if(e.t>.6)armed=true;if(!armed)return;
     for(const t of hostiles())if(Math.hypot(t.x-p.x,t.z-p.z)<1.8+(t.r||.4)){boom(p,y);left--;armed=false;if(left>0){later(.45,()=>{boom(p,y)})}return false}},
    end:()=>{g.visible=false;mines=Math.max(0,mines-1)}})
   function boom(p,y){burst(p.x,y+.4,p.z,1.6);ring(p.x,y+.05,p.z,2.5,SC.fire,.45);sfx('explode',{pos:p});shake(.25);areaBlow(p.x,p.z,2.5,hostiles(),{...hit('embermine',SPELLS.embermine.mult),burn:true,poise:40,heavy:true})}}},
 pyrenova:{start:(pl,s)=>{s.hyper=45;zone(pl.x,pl.z,6,s.dur*.6,SC.fire);sfx('fire',{pos:pl,rate:1.5,vol:.8})},
  tick(pl,s,dt){if(s.t<s.dur*.6&&Math.random()<dt*30){const a=Math.random()*6.28,r=5;glow(pl.x+Math.sin(a)*r,pl.y+.4,pl.z+Math.cos(a)*r,SC.fire,.5,.4,[-Math.sin(a)*r*2.4,1,-Math.cos(a)*r*2.4],.5)}},
  fire(pl){const P=hit('pyrenova',SPELLS.pyrenova.mult);burst(pl.x,pl.y+1,pl.z,3.4);ring(pl.x,pl.y+.2,pl.z,6.2,SC.fire,.8,2);sfx('explode',{pos:pl,rate:.6});shake(.8);hitstop(.12);
   for(let i=0;i<30;i++){const a=i/30*6.28;glow(pl.x,pl.y+.8,pl.z,SC.fire,.8,.6,[Math.sin(a)*12,1.5,Math.cos(a)*12],.8)}
   areaBlow(pl.x,pl.z,6.2,hostiles(),{...P,burn:true,poise:75,heavy:true});const x=pl.x,z=pl.z;zone(x,z,5,5,SC.fire);
   effect({life:5,acc:0,update:(dt,e)=>{e.acc+=dt;if(Math.random()<dt*20)glow(x+(Math.random()-.5)*9,groundY(x,z)+.3,z+(Math.random()-.5)*9,SC.fire,.6,.6,[0,1.6,0],.5);if(e.acc>.5){e.acc=0;areaBlow(x,z,5,hostiles(),{...hit('pyrenova',.2),burn:true,poise:0})}}})}},
 // ===== holy =====
 mending:{fire(pl,s){const k=healPower(),now=Math.round(maxHp()*.25*k);pl.hp=Math.min(maxHp(),pl.hp+now);number(pl.x,pl.y+2,pl.z,'+'+now,'heal');sfx('heal',{pos:pl,rate:1.2});
   const dur=s.rank>=2?8:4;pl.buffs.regen=dur;pl.regenRate=maxHp()*.15*k/dur;if(s.rank>=2){pl.burnT=0;pl.chillT=0}
   glow(pl.x,pl.y+1.2,pl.z,SC.holy,2.6,.7,[0,0,0],1.6);for(let i=0;i<14;i++)glow(pl.x+(Math.random()-.5)*1.4,pl.y+Math.random()*.4,pl.z+(Math.random()-.5)*1.4,SC.holy,.25,1.1,[0,1.6,0],.4)}},
 radiantspear:{start:(pl,s)=>{s.tgt=targetOf(pl,26);faceTo(pl,s.tgt)},
  fire(pl,s){const o=tip(pl);sfx('bolt',{pos:pl,rate:.8});shoot({...o,dir:s.tgt?Math.atan2(s.tgt.x-o.x,s.tgt.z-o.z):pl.face,speed:34,life:.9,size:.75,pierce:true,color:SC.holy,color2:SC.holy,targets:hostiles,wall,
   onHit:(t,b)=>strike(t,{...hit('radiantspear',SPELLS.radiantspear.mult),poise:30,heavy:true,from:from(b)})})}},
 sanctuary:{fire(pl){const x=pl.x,z=pl.z,y=groundY(x,z);const dome=new THREE.Mesh(new THREE.SphereGeometry(3.5,28,14,0,Math.PI*2,0,Math.PI/2),new THREE.MeshBasicMaterial({color:new THREE.Color(1,.85,.5),transparent:true,opacity:.14,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide}));
   dome.position.set(x,y,z);scene.add(dome);ring(x,y+.1,z,3.5,SC.holy,10);sfx('heal',{pos:pl,rate:.8});
   effect({life:10,acc:0,update:(dt,e)=>{dome.material.opacity=.1+Math.sin(e.t*3)*.03;const p=G.pl;p.inSanct=Math.hypot(p.x-x,p.z-z)<3.5;if(p.inSanct&&!p.dead)p.hp=Math.min(maxHp(),p.hp+maxHp()*.02*healPower()*dt);
     e.acc+=dt;if(e.acc>.5){e.acc=0;areaBlow(x,z,3.5,hostiles().filter(t=>t.undead),{...hit('sanctuary',.25),kind:'holy',poise:4})}},
    end:()=>{scene.remove(dome);if(G.pl)G.pl.inSanct=false}})}},
 judgment:{start:(pl,s)=>{const t=targetOf(pl,20);faceTo(pl,t);const p=t?{x:t.x,z:t.z}:ahead(pl,7);s.px=p.x;s.pz=p.z},
  fire(pl,s){const pts=[[0,0]];for(let i=0;i<4;i++){const a=i/4*6.28+Math.random()*.4;pts.push([Math.sin(a)*1.7,Math.cos(a)*1.7])}pts.push(pts.shift());
   pts.forEach(([dx,dz],i)=>{const x=s.px+dx,z=s.pz+dz,last=i===4,r=last?2.6:1.8,d=.45+i*.32;zone(x,z,r,d,SC.holy);
    later(d,()=>{column(x,z,SC.holy,9,14,last?1.4:1);burst(x,groundY(x,z)+.3,z,last?2:1.2,SC.holy,SC.holy);sfx(last?'explode':'bolt',{pos:{x,z},rate:last?1:1.6});shake(last?.45:.15);
     areaBlow(x,z,r,hostiles(),{...hit('judgment',last?2.6:SPELLS.judgment.mult),poise:last?60:25,heavy:last})})})}},
 // ===== lightning =====
 arcbolt:{start:(pl,s)=>{s.tgt=targetOf(pl,26);faceTo(pl,s.tgt)},
  fire(pl,s){const o=tip(pl),n=s.rank>=2?4:2;sfx('bolt',{pos:pl,rate:1.8});
   shoot({...o,dir:s.tgt?Math.atan2(s.tgt.x-o.x,s.tgt.z-o.z):pl.face,speed:42,life:.75,size:.45,color:SC.lightning,color2:SC.lightning,targets:hostiles,wall,
    onHit:(t,b)=>{strike(t,{...hit('arcbolt',SPELLS.arcbolt.mult),poise:14,from:from(b)});chain(t,n,new Set([t]))}})
   function chain(src,left,seen){if(left<=0)return;let best=null,bd=6;for(const t of hostiles()){if(seen.has(t))continue;const d=Math.hypot(t.x-src.x,t.z-src.z);if(d<bd){bd=d;best=t}}
    if(!best)return;seen.add(best);later(.07,()=>{if(best.dead)return;zigzag(bodyPt(src),bodyPt(best),SC.lightning);sfx('zap',{pos:best,rate:1.3,vol:.4});strike(best,{...hit('arcbolt',.7),poise:8,from:{x:src.x,z:src.z}});chain(best,left-1,seen)})}}},
 thunderstep:{start(pl,s,mv){s.dir=mv&&mv.mag>.2?mv.dir:pl.face;pl.face=s.dir;s.dist=eqT('stormband')?9:7;s.hitSet=new Set();setOpacity(pl.a,.25);pl.iframes=s.dur+.05;sfx('bolt',{pos:pl,rate:1.1})},
  tick(pl,s,dt){const k=Math.min(dt,Math.max(0,s.dur-s.t+dt))/s.dur*s.dist;moveBody(pl,Math.sin(s.dir)*k,Math.cos(s.dir)*k,2.5);pl.iframes=Math.max(pl.iframes,.05);
   for(let i=0;i<3;i++)glow(pl.x+(Math.random()-.5)*.5,pl.y+.3+Math.random()*1.5,pl.z+(Math.random()-.5)*.5,SC.lightning,.4,.3,[0,0,0],.5);
   for(const t of hostiles()){if(s.hitSet.has(t))continue;if(Math.hypot(t.x-pl.x,t.z-pl.z)<(t.r||.45)+1){s.hitSet.add(t);strike(t,{...hit('thunderstep',SPELLS.thunderstep.mult),poise:20,from:{x:pl.x,z:pl.z}});zigzag(bodyPt(t),{x:pl.x,y:pl.y+1,z:pl.z},SC.lightning)}}
   if(s.t>=s.dur-dt)setOpacity(pl.a,1)},fire(){},rm:0},
 stormcall:{start:(pl,s)=>{s.tgt=targetOf(pl,20);faceTo(pl,s.tgt);s.orbs=1;s.orbSpr=[orb(SC.lightning)]},
  charging(pl,s,dt){const C=SPELLS.stormcall.charge;s.acc=(s.acc||0)+dt;if(s.acc>=C.per&&s.orbs<C.cap&&pl.fp>=8){pl.fp-=8;s.acc=0;s.orbs++;s.orbSpr.push(orb(SC.lightning));sfx('bolt',{pos:pl,rate:2.2,vol:.25})}
   s.orbSpr.forEach((o,i)=>{const a=G.T*5+i/s.orbSpr.length*6.28;o.position.set(pl.x+Math.sin(a)*.6,pl.y+2.4,pl.z+Math.cos(a)*.6)})},
  fire(pl,s){for(const o of s.orbSpr)scene.remove(o);s.orbSpr=[];const tg=s.tgt&&!s.tgt.dead?s.tgt:targetOf(pl,20),c=tg?{x:tg.x,z:tg.z}:ahead(pl,8);
   for(let i=0;i<s.orbs;i++){later(.15+i*.22,()=>{const t2=tg&&!tg.dead?tg:null,a=Math.random()*6.28,r=i?Math.random()*2.4:0,x=(t2?t2.x:c.x)+Math.sin(a)*r,z=(t2?t2.z:c.z)+Math.cos(a)*r,y=groundY(x,z);
    zigzag({x:x+(Math.random()-.5)*2,y:y+12,z:z+(Math.random()-.5)*2},{x,y,z},SC.lightning);burst(x,y+.3,z,1.1,SC.lightning,SC.lightning);sfx('zap',{pos:{x,z},rate:.8});shake(.2);
    areaBlow(x,z,1.7,hostiles(),{...hit('stormcall',SPELLS.stormcall.mult),poise:30,heavy:true})})}},
  cancel(pl,s){for(const o of s.orbSpr||[])scene.remove(o)}},
 staticblade:{fire(pl){pl.buffs.static=SPELLS.staticblade.buff;pl.buffs.edge=0;sfx('bolt',{pos:pl,rate:1.4});ring(pl.x,pl.y+.2,pl.z,1.6,SC.lightning,.5);glow(pl.x,pl.y+1.2,pl.z,SC.lightning,1.8,.4,[0,0,0],1.6)}},
 // ===== blood =====
 bloodlash:{start:(pl,s)=>faceTo(pl,targetOf(pl,6)),
  fire(pl,s){const lash=()=>{sfx('swing_heavy',{pos:pl,rate:1.2});for(let i=0;i<16;i++){const a=pl.face+(i/15-.5)*2.1,r=1.5+i%4;glow(pl.x+Math.sin(a)*r,pl.y+1.1,pl.z+Math.cos(a)*r,SC.blood,.45,.35,[0,-.5,0],.7)}
    for(const t of hostiles())if(inArc(pl,t,5.6,1.05))strike(t,{...hit('bloodlash',SPELLS.bloodlash.mult),bleed:SPELLS.bloodlash.bleed,poise:20,from:{x:pl.x,z:pl.z}})};
   lash();if(s.rank>=2)later(.3,lash)}},
 crimsonpact:{fire(pl){pl.buffs.pact=SPELLS.crimsonpact.buff;sfx('roar_beast',{pos:pl,rate:1.6,vol:.5});burst(pl.x,pl.y+1,pl.z,1.4,SC.blood,SC.blood);ring(pl.x,pl.y+.2,pl.z,2,SC.blood,.6)}},
 hemorrhage:{fire(pl){let n=0;sfx('hit_heavy',{pos:pl,rate:.5});ring(pl.x,pl.y+.2,pl.z,10,SC.blood,.6,1.3);
   for(const t of hostiles()){if(Math.hypot(t.x-pl.x,t.z-pl.z)>10||!(t.bleedB>0))continue;n++;later(.1+n*.05,()=>{if(!t.dead)build(t,'bleed',1000)})}if(!n)note('Nothing nearby is bleeding',1400)}},
 crimsonrite:{fire(pl){const blades=[];for(let i=0;i<6;i++)blades.push(orb(SC.blood,.55));sfx('cast',{pos:pl,rate:.7});
   effect({life:.9,update:(dt,e)=>{blades.forEach((o,i)=>{const a=e.t*6+i/6*6.28;o.position.set(pl.x+Math.sin(a)*1.3,pl.y+1.3,pl.z+Math.cos(a)*1.3)})},
    end:()=>{const foes=hostiles().filter(t=>Math.hypot(t.x-pl.x,t.z-pl.z)<18).sort((a,b)=>Math.hypot(a.x-pl.x,a.z-pl.z)-Math.hypot(b.x-pl.x,b.z-pl.z));
     blades.forEach((o,i)=>{const p={x:o.position.x,y:o.position.y,z:o.position.z};scene.remove(o);const tg=foes.length?foes[i%foes.length]:null;later(i*.07,()=>{sfx('swing_light',{pos:pl,rate:1.5,vol:.5});
      shoot({...p,dir:tg?Math.atan2(tg.x-p.x,tg.z-p.z):pl.face+i,speed:22,life:1.6,size:.5,home:tg,turn:5,color:SC.blood,color2:C.BLOOD,targets:hostiles,wall,
       onHit:(t,b)=>strike(t,{...hit('crimsonrite',SPELLS.crimsonrite.mult),bleed:SPELLS.crimsonrite.bleed,poise:16,from:from(b)})})})})}})}},
};
export const SPELL_FX=X;

// floating orbs (charged spells, circling blades)
function orb(col,size=.45){const m=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:col,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false}));m.scale.setScalar(size);scene.add(m);return m}
// a lobbed ball that falls under gravity and bursts on landing or on touching a foe
function lob(o,dir,dist,col,onBurst){const T=.75,vy=9.81*T/2+(groundY(o.x+Math.sin(dir)*dist,o.z+Math.cos(dir)*dist)-o.y)/T,vh=dist/T,g=orb(col,.6);const p={...o};let vY=vy;
 effect({life:2,update:(dt)=>{p.x+=Math.sin(dir)*vh*dt;p.z+=Math.cos(dir)*vh*dt;vY-=9.81*dt;p.y+=vY*dt;g.position.set(p.x,p.y,p.z);if(Math.random()<.6)glow(p.x,p.y,p.z,C.EMBER2,.3,.35,[0,.5,0],.4);
   const gy=groundY(p.x,p.z);let hitT=null;for(const t of hostiles())if(Math.hypot(t.x-p.x,t.z-p.z)<(t.r||.45)+.3&&p.y<t.y+(t.h||1.8)){hitT=t;break}
   if(p.y<=gy+.15||hitT){p.y=Math.max(gy,p.y);onBurst(p);return false}},end:()=>scene.remove(g)})}

/* ---------- casting ---------- */
// each school has its own voice at the moment of release (the spells add their own impacts on top)
const SCHOOL_SFX={frost:'frost',gravity:'gravity',shadow:'shade',holy:'holy',lightning:'zap',blood:'blood'};
export function cooldownOfSpell(id){return SPELLS[id].cd||0}
export function selectedSpell(s=G.save){const L=s.attuned.filter(Boolean);if(!L.length)return null;return L[((s.spellSel%L.length)+L.length)%L.length]}
export function cycleSpell(dir=1){const s=G.save,L=s.attuned.filter(Boolean);if(L.length<2)return;s.spellSel=((s.spellSel+dir)%L.length+L.length)%L.length;persist();sfx('pickup',{vol:.25,rate:1.8})}
export function hpCost(id){const S=SPELLS[id];return S.hp?S.hp*maxHp()*(eqT('fang')?.5:1):0}
export function startSpell(pl,id,mv){const S=SPELLS[id],x=X[id];if(!S||!x)return false;const why=spellBlock(id);if(why){G.hooks.note?.(why,1500);return false}
 const cd=pl.cds['sp_'+id]||0;if(cd>0){G.hooks.note?.(S.name+' is recovering',900);return false}
 if(pl.fp<S.fp){G.hooks.note?.('Not enough focus',1000);return false}
 const hc=hpCost(id);if(hc&&pl.hp<=hc+1){G.hooks.note?.('Not enough blood',1000);return false}
 pl.fp-=S.fp;if(hc){pl.hp-=hc;number(pl.x,pl.y+2,pl.z,'-'+Math.round(hc),'bleed');G.hurtFlash=Math.min(1,(G.hurtFlash||0)+.25)}
 if(S.cd)pl.cds['sp_'+id]=S.cd;pl.trail.on=false;pl.sprinting=false;pl.guarding=false;
 const quick=id==='thunderstep'||id==='shadowstep',dur=quick?S.dur:S.dur/castSpeed();
 const s={name:'cast',id,rank:G.save.spells[id]||1,t:0,dur,at:S.at,hyper:12,fired:false,phase:S.charge?'charge':S.channel?'channel':'cast'};pl.s=s;
 x.start?.(pl,s,mv);
 play(pl.a,S.clip,{loop:false,dur:S.charge?S.dur*2.2:S.channel?S.channel.max+.5:dur,fade:.12,rm:x.rm});
 // casting light from the catalyst
 const o=tip(pl);glow(o.x,o.y,o.z,SC[S.school],.9,.35,[0,0,0],1.6);return true}

// returns false when the cast is over
export function updateSpell(pl,s,dt,mv){const S=SPELLS[s.id],x=X[s.id];const held=castHeld(1);
 if(s.phase==='charge'){x.charging(pl,s,dt);
  // the body holds the gathering pose
  if(pl.a.cur&&s.t>.45)pl.a.cur.timeScale=.05;
  if(!held||s.t>=S.charge.max){s.phase='cast';s.t=0;s.dur=.55/castSpeed();s.at=.15;if(pl.a.cur)pl.a.cur.timeScale=1;play(pl.a,'m_quick',{loop:false,dur:s.dur,fade:.1})}
  return true}
 if(s.phase==='channel'){if(pl.a.cur&&s.t>.5)pl.a.cur.timeScale=.15;
  const cost=S.channel.fpPerS*dt;if(!held&&s.t>.35||s.t>=S.channel.max||pl.fp<cost){pl.a.cur&&(pl.a.cur.timeScale=1);return false}
  pl.fp-=cost;if(x.channel(pl,s,dt,mv)===false)return false;return true}
 x.tick?.(pl,s,dt,mv);
 if(!s.fired&&s.t>=s.dur*s.at){s.fired=true;const snd=SCHOOL_SFX[S.school];if(snd&&!S.charge)sfx(snd,{pos:pl,vol:.75,rate:.95+Math.random()*.1});x.fire(pl,s,mv)}
 return s.t<s.dur}
export function cancelSpell(pl,s){X[s.id]?.cancel?.(pl,s);setOpacity(pl.a,1)}
// a hexed foe died: the hex leaps on (empowered Hex of Ruin)
export function onFoeDeath(e){if(!e.hexed)return;e.hexed=false;let best=null,bd=10;for(const t of hostiles()){if(t===e)continue;const d=Math.hypot(t.x-e.x,t.z-e.z);if(d<bd){bd=d;best=t}}
 if(best){zigzag(bodyPt(e),bodyPt(best),SC.shadow);curse(best,12);best.hexed=true}}
// Mirror Veil caught a blow
export function veilCounter(pl,info){pl.veilT=0;const a=info.att;if(!a||a.dead)return;sfx('parry',{pos:pl,rate:1.6});zigzag({x:pl.x,y:pl.y+1.2,z:pl.z},bodyPt(a),SC.arcane);
 burst(a.x,a.y+1,a.z,1.6,SC.arcane,SC.arcane);strike(a,{...hit('mirrorveil',1.6),poise:40,heavy:true,from:{x:pl.x,z:pl.z}})}

/* ---------- summoned shades ----------
   Translucent dead that fight for you. Foes within reach turn on them if they are closer than you are. */
const ALLY_MODELS=['hollow1','hollow2','hollow3'];
export function spawnAlly(x,z,face){if(!G.allies)G.allies=[];const a=makeActor(ALLY_MODELS[(Math.random()*3)|0],1);setOpacity(a,.55);for(const m of a.mats){m.emissive?.set('#4a1a70');if(m.emissive)m.emissiveIntensity=.8}
 const life=25*(eqT('bell')?1.5:1),P=spellPower('gravecall');
 const al={isAlly:true,team:'pl',a,x,z,y:groundY(x,z),face,r:.4,h:1.75,hp:Math.round(60+P*2),maxHp:Math.round(60+P*2),dmg:P*.55,dead:false,life,s:{name:'rise',t:0},cd:.6,
  die(){if(al.dead)return;al.dead=true;al.s={name:'dead',t:0};play(a,'z_death',{loop:false,fade:.1});sfx('groan',{pos:al,rate:1.3,vol:.5})}};
 play(a,'getup',{loop:false,dur:1});G.allies.push(al);return al}
function updateAllies(dt){const L=G.allies;if(!L?.length)return;const pl=G.pl;
 for(let i=L.length-1;i>=0;i--){const al=L[i],s=al.s;s.t+=dt;al.life-=dt;
  if(!al.dead&&al.life<=0)al.die();
  if(al.dead){setOpacity(al.a,Math.max(0,.55*(1-s.t/1.6)));if(s.t>1.6){removeActor(al.a);L.splice(i,1)}else{stepActor(al.a,dt,al.face);al.a.root.position.set(al.x,al.y,al.z);al.a.root.rotation.y=al.face}continue}
  if(al.a.flash>0)al.a.flash-=dt;
  let tgt=null,bd=18;for(const t of hostiles()){const d=Math.hypot(t.x-al.x,t.z-al.z);if(d<bd){bd=d;tgt=t}}
  if(s.name==='rise'){if(s.t>1)al.s={name:'move',t:0}}
  else if(s.name==='atk'){const f=s.t/s.dur;if(!s.hit&&f>.4&&s.tg&&!s.tg.dead&&inArc(al,s.tg,2.1,1)){s.hit=true;strike(s.tg,{dmg:al.dmg*dmgMulRef(),kind:'shadow',poise:18,from:{x:al.x,z:al.z},fromSpell:true})}if(s.t>=s.dur){al.s={name:'move',t:0};al.cd=.5+Math.random()*.6}}
  else{al.cd-=dt;let want=null,speed=0,clip='z_idle';
   if(tgt){want=Math.atan2(tgt.x-al.x,tgt.z-al.z);if(bd>1.6){speed=3.4;clip='z_run'}else if(al.cd<=0){al.face=want;al.s={name:'atk',t:0,dur:1,tg:tgt,hit:false};play(al.a,'z_atk1',{loop:false,dur:1,fade:.1})}}
   else if(pl){const d=Math.hypot(pl.x-al.x,pl.z-al.z);if(d>3){want=Math.atan2(pl.x-al.x,pl.z-al.z);speed=d>6?3.4:1.6;clip=speed>2?'z_run':'z_walk'}}
   if(al.s.name!=='atk'){if(want!==null)al.face+=clamp(angDiff(al.face,want),-dt*8,dt*8);if(speed)moveBody(al,Math.sin(al.face)*speed*dt,Math.cos(al.face)*speed*dt);
    if(al.a.curName!==clip)play(al.a,clip,{fade:.2});if(speed&&al.a.cur)al.a.cur.timeScale=clamp(speed/Math.max(.5,naturalSpeed(al.a,clip)),.5,2)}}
  stepActor(al.a,dt,al.face);al.y+=(groundY(al.x,al.z)-al.y)*Math.min(1,dt*14);al.a.root.position.set(al.x,al.y,al.z);al.a.root.rotation.y=al.face}}
export function clearAllies(){for(const al of G.allies||[])removeActor(al.a);if(G.allies)G.allies.length=0}
