// The player: a state machine driven by buffered inputs.
//
//  loco ─ light/heavy ─▶ atk ─(combo window + attack)─▶ atk (next in chain)
//   │                     └─(cancel window + roll)───▶ roll ─(late in roll + attack)─▶ rolling attack
//   ├ roll (i-frames)  ├ guard (held; the first instant of raising it parries)  ├ heal (flask)  ├ art
//   └ hit reactions: hurt · blockhit · guardbreak · knock (falls and rises)  · dead
//
// Movement comes from the animation's own travel (root motion) during attacks and rolls, and from input during
// locomotion, with the walk/run clips played at the speed that keeps the feet planted.
import {THREE} from './core.js';
import {G,hostiles,note} from './state.js';
import {makeActor,play,drive,stepActor,naturalSpeed,MODELS} from './assets.js';
import {WEAPONS,equipWeapon,MESH} from './weapons.js';
import {take,peek,input,rumble} from './input.js';
import {groundY,moveBody,inWater} from './world.js';
import {angDiff,clamp,lerp} from './util.js';
import {sweep,strike,hitstop,shake} from './combat.js';
import {makeTrail,trailPush,shoot,glow,burst,ring,C,number} from './fx.js';
import {sfx} from './audio.js';
import {maxHp,maxSt,maxFp,flaskHeal,attackRating,eqT,ARTS,persist} from './progression.js';
import {startArt,updateArt,artHit} from './arts.js';

const V0=new THREE.Vector3(),V1=new THREE.Vector3();
const SPEED={walk:1.8,run:4.3,sprint:6.4,guard:1.5,lockWalk:2.2};
const ST={roll:16,sprintPerS:12,parry:6,regen:46,regenGuard:14};

export function createPlayer(){const s=G.save,look=s.look&&MODELS['c_'+s.look]?'c_'+s.look:(s.cls==='witch'?'witch':'vanguard');
 const a=makeActor(look);const pl={team:'pl',a,x:2.5,y:0,z:9,face:Math.PI,r:.38,h:1.75,hp:0,st:0,fp:0,flask:0,stDelay:0,iframes:0,parryT:0,guarding:false,
  s:{name:'loco',t:0},combo:0,lock:null,buffs:{},cds:{},dead:false,sinceRoll:9,stepAcc:0,trail:makeTrail(C.TRAIL,12),weaponDef:null,model:look};
 G.pl=pl;equip(s.weapon);refill();Object.assign(pl,api(pl));return pl}

export function equip(id){const pl=G.pl;pl.weaponDef=WEAPONS[id];equipWeapon(pl.a,id);G.save.weapon=id;
 pl.trail.color.copy(id==='cleaver'?C.EMBER2:id==='gravestaff'?C.GRAVE:C.TRAIL).multiplyScalar(id==='staff'||id==='gravestaff'?.6:1);
 pl.a.curName='';persist()}
export function refill(){const pl=G.pl;pl.hp=maxHp();pl.st=maxSt();pl.fp=maxFp();pl.flask=G.save.flaskMax}

function api(pl){return {
 takeDamage(n,info){if(pl.dead)return;if(pl.buffs.ward>0)n*=.5;n=Math.max(1,Math.round(n));pl.hp-=n;G.hurtFlash=Math.min(1,(G.hurtFlash||0)+n/maxHp()*3);
  if(pl.hp<=0){pl.hp=0;die(pl)}},
 hurt(kind,info){if(pl.dead)return;pl.trail.on=false;
  if(kind==='blockhit'){if(pl.s.name==='loco'||pl.s.name==='blockhit')set(pl,'blockhit',{dur:.42});const p=info?.from;if(p){const d=Math.hypot(pl.x-p.x,pl.z-p.z)||1;moveBody(pl,(pl.x-p.x)/d*.25,(pl.z-p.z)/d*.25)}return}
  if(kind==='guardbreak'){set(pl,'guardbreak',{dur:1.05});return}
  if(kind==='knock'){if(info?.from)pl.face=Math.atan2(info.from.x-pl.x,info.from.z-pl.z);set(pl,'knock',{dur:1.9});return}
  set(pl,'hurt',{dur:.48});if(info?.from){const d=Math.hypot(pl.x-info.from.x,pl.z-info.from.z)||1;moveBody(pl,(pl.x-info.from.x)/d*.35,(pl.z-info.from.z)/d*.35)}},
 hyperPoise(){let p=6;const m=pl.s.move;if(pl.s.name==='atk'&&m?.hyper&&pl.s.t<m.dur*.8)p+=m.hyper+14;if(pl.s.name==='art'&&pl.s.hyper)p+=pl.s.hyper;if(pl.buffs.warcry>0)p+=22;return p},
 onLanded(info,e){if(!info.fromArt)pl.fp=Math.min(maxFp(),pl.fp+1.5)},
 onParry(att){if(pl.s.name==='art'&&pl.s.id==='riposte'){artHit(pl,pl.s,att);return}
  pl.s={name:'parried',t:0,dur:.5};play(pl.a,'parry',{loop:false,dur:.5,at:.35})}}}

function set(pl,name,o={}){pl.s={name,t:0,...o};return pl.s}
const clips=pl=>pl.weaponDef.clips;
function die(pl){pl.dead=true;pl.trail.on=false;pl.lock=null;set(pl,'dead',{dur:4});const W=pl.weaponDef;play(pl.a,W.caster?'dying':'gs_death',{loop:false,fade:.2});
 sfx('death');G.hooks.onPlayerDeath?.()}

/* ---------- lock-on ---------- */
export function acquireLock(pl){const camYaw=G.cam.yaw+Math.PI;let best=null,bs=1e9;
 for(const t of hostiles()){const d=Math.hypot(t.x-pl.x,t.z-pl.z);if(d>20)continue;const ang=Math.abs(angDiff(camYaw,Math.atan2(t.x-pl.x,t.z-pl.z)));
  const sc=d+ang*9;if(ang<1.4&&sc<bs){bs=sc;best=t}}
 return best}
function switchLock(pl,dir){const cur=pl.lock;if(!cur)return;const camYaw=G.cam.yaw+Math.PI;const ca=angDiff(camYaw,Math.atan2(cur.x-pl.x,cur.z-pl.z));let best=null,bd=9;
 for(const t of hostiles()){if(t===cur)continue;const d=Math.hypot(t.x-pl.x,t.z-pl.z);if(d>20)continue;const a=angDiff(camYaw,Math.atan2(t.x-pl.x,t.z-pl.z));
  const rel=(ca-a)*dir;if(rel>.02&&rel<bd){bd=rel;best=t}}
 if(best)pl.lock=best}

/* ---------- attacks ---------- */
function canAct(pl){return !pl.dead&&pl.st>0}
export function startAttack(pl,kind,idx=0,override){const W=pl.weaponDef;let move=kind==='light'?W.light[idx%W.light.length]:W[kind];if(!move)return false;if(override)move={...move,...override};
 if(kind!=='riposte'&&!canAct(pl))return false;
 const tgt=pl.lock||nearestFront(pl,3.5);if(tgt&&kind!=='riposte')pl.face=turnToward(pl.face,Math.atan2(tgt.x-pl.x,tgt.z-pl.z),.9);
 pl.st-=move.st||0;pl.stDelay=.55;const s=set(pl,'atk',{kind,idx,move,dur:move.dur,hitSet:new Set(),prev:null,cast:false,swung:false,target:tgt});
 play(pl.a,move.clip,{loop:false,dur:move.dur,fade:kind==='light'&&idx>0?.1:.14,rm:move.rm});pl.combo=idx;return s}
function nearestFront(pl,r){let best=null,bd=r;for(const t of hostiles()){const d=Math.hypot(t.x-pl.x,t.z-pl.z);if(d<bd&&Math.abs(angDiff(pl.face,Math.atan2(t.x-pl.x,t.z-pl.z)))<1.6){bd=d;best=t}}return best}
const turnToward=(f,want,max)=>f+clamp(angDiff(f,want),-max,max);
function riposteTarget(pl){for(const t of hostiles()){if(!(t.ripT>0))continue;const d=Math.hypot(t.x-pl.x,t.z-pl.z);if(d<2.6&&Math.abs(angDiff(pl.face,Math.atan2(t.x-pl.x,t.z-pl.z)))<1.1)return t}return null}
function dmgMul(pl){let k=1;if(pl.buffs.warcry>0)k*=pl.buffs.warcryK||1.2;if(eqT('token')&&pl.hp>=maxHp())k*=1.1;return k}

function attackStep(pl,s,dt,mv){const m=s.move,f=s.t/s.dur;
 // keep turning toward the target (or the stick) early in the swing
 if(f<(m.track??.3)){const want=pl.lock?Math.atan2(pl.lock.x-pl.x,pl.lock.z-pl.z):mv.mag>.2?mv.dir:null;if(want!==null)pl.face=turnToward(pl.face,want,dt*7)}
 const W=pl.weaponDef,AR=attackRating()*dmgMul(pl);
 if(m.hit){const live=f>=m.hit[0]&&f<=m.hit[1];pl.trail.on=live;
  if(live){if(!s.swung){s.swung=true;sfx(m.dmg>1.3||s.kind==='heavy'?'swing_heavy':'swing_light',{pos:pl,rate:W.mesh==='greatsword'||W.mesh==='cleaver'?.85:1.1})}
   sweep(pl,s,hostiles().concat(G.breakables||[]),(t,p)=>{if(t.breakable){t.onBreak();return}
    const heavy=s.kind!=='light'||m.dmg>=1.3;strike(t,{dmg:AR*m.dmg*(s.kind==='riposte'?1:1),poise:m.poise*(pl.buffs.warcry>0?1.25:1),from:{x:pl.x,z:pl.z},at:{x:p.x,y:p.y,z:p.z},heavy,riposte:s.kind==='riposte',burn:m.burn&&s.kind==='heavy',kind:'phys',guardBreak:s.kind==='heavy'&&W.mesh!=='longsword'})})}
  else s.prev=null;
  if(live&&pl.a.weapon){V0.copy(pl.a.blade.base);V1.copy(pl.a.blade.tip);pl.a.weapon.localToWorld(V0);pl.a.weapon.localToWorld(V1);trailPush(pl.trail,V0,V1)}}
 // casters: loose the bolt at the cast point
 if(m.cast&&!s.cast&&f>=m.cast){s.cast=true;castBolts(pl,m,AR)}
 // chaining and cancelling (inputs are buffered for half a second)
 if(m.combo!==undefined&&f>=m.combo){if(take('attack',.5)){if(canAct(pl))return startAttack(pl,'light',s.kind==='light'?s.idx+1:0)}
  if(take('heavy',.5)&&canAct(pl))return startAttack(pl,'heavy')}
 if(f>=(m.cancel??.7)){if(peek('roll',.4)&&canAct(pl)){take('roll');return startRoll(pl,mv)}
  if(s.kind!=='light'&&take('attack',.5)&&canAct(pl))return startAttack(pl,'light',0)
  if(take('heavy',.5)&&canAct(pl))return startAttack(pl,'heavy')}
 if(s.t>=s.dur){pl.trail.on=false;set(pl,'loco')}}

function castBolts(pl,m,AR){const W=pl.weaponDef,staffTip=pl.a.weapon?.userData.tip;if(staffTip)staffTip.getWorldPosition(V0);else V0.set(pl.x,pl.y+1.5,pl.z);
 const tgt=pl.lock||nearestFront(pl,22)||null;const base=tgt?Math.atan2(tgt.x-pl.x,tgt.z-pl.z):pl.face;const n=m.bolts||1,grave=W.boltColor==='grave';
 sfx('bolt',{pos:pl,rate:grave?.8:1});
 if(m.lance){shoot({x:V0.x,y:V0.y,z:V0.z,dir:base,speed:30,life:.7,size:.9,pierce:true,color:C.EMBER,targets:hostiles,
  onHit:(t,b)=>strike(t,{dmg:AR*m.dmg,poise:60,from:{x:pl.x,z:pl.z},heavy:true,riposte:true,kind:'fire'})});return}
 for(let i=0;i<n;i++){const d=base+(i-(n-1)/2)*(m.spread||0);
  shoot({x:V0.x,y:V0.y,z:V0.z,dir:d,speed:grave?15:19,life:1.6,size:grave?.6:.5,home:n===1?tgt:null,turn:2.6,pierce:W.pierce,color:grave?C.GRAVE:C.EMBER,color2:grave?C.GRAVE:C.EMBER2,targets:hostiles,
   wall:(x,z,y)=>y<groundY(x,z)+.1,onHit:(t,b)=>strike(t,{dmg:AR*m.dmg,poise:12,from:{x:b.x-b.vx*.05,z:b.z-b.vz*.05},kind:grave?'grave':'magic',chill:grave})})}}

/* ---------- roll ---------- */
function startRoll(pl,mv){if(!canAct(pl))return null;pl.st-=ST.roll;pl.stDelay=.55;pl.trail.on=false;
 if(mv.mag>.2)pl.face=mv.dir;const s=set(pl,'roll',{dur:.74});const k=.85; // the clip's own travel in this window is ~3.9 m; scaled to ~3.3 m
 play(pl.a,'roll',{loop:false,dur:.74,fade:.08,rm:k});sfx('roll',{pos:pl});return s}

/* ---------- main update ---------- */
export function updatePlayer(dt,mv){const pl=G.pl,s=pl.s;s.t+=dt;pl.sinceRoll+=dt;
 // camera-relative stick direction
 // the camera sits at yaw around the player, so "forward" on the stick is (-sin yaw, -cos yaw) on the ground
 if(mv.mag>.05){const cy=Math.cos(G.cam.yaw),sy=Math.sin(G.cam.yaw);mv.wx=mv.my*sy+mv.mx*cy;mv.wz=mv.my*cy-mv.mx*sy}else mv.wx=mv.wz=0;
 mv.dir=Math.atan2(mv.wx,mv.wz);
 // timers
 pl.iframes=Math.max(0,pl.iframes-dt);pl.parryT=Math.max(0,pl.parryT-dt);for(const k in pl.buffs)if(pl.buffs[k]>0){pl.buffs[k]-=dt;if(pl.buffs[k]<=0)G.hooks.onBuffEnd?.(k)}
 for(const k in pl.cds)pl.cds[k]=Math.max(0,pl.cds[k]-dt);
 // lock-on
 if(take('lock')){if(pl.lock)pl.lock=null;else{pl.lock=acquireLock(pl);if(!pl.lock){G.cam.recenter=.35}}}
 if(pl.lock){if(pl.lock.dead||!pl.lock.active&&!pl.lock.engaged||Math.hypot(pl.lock.x-pl.x,pl.lock.z-pl.z)>26)pl.lock=pl.dead?null:acquireLock(pl)}
 if(pl.lock){if(take('switchR'))switchLock(pl,1);if(take('switchL'))switchLock(pl,-1)}else{take('switchR');take('switchL')}
 input.locked=!!pl.lock;
 let rm=null;
 if(pl.dead){rm=stepActor(pl.a,dt,pl.face);moveBody(pl,rm.dx,rm.dz);ground(pl,dt);return}
 // ---- guard: holding raises it (while free to, or still recoiling from a blocked blow); the first instant parries ----
 const nm=s.name,canGuard=nm==='loco'||nm==='blockhit'||nm==='parried';
 if(mv.guard&&!pl.guardHeld&&canGuard&&pl.st>0){pl.parryT=.2+(pl.weaponDef.parryBonus||0)+(G.save.attrs.dex>=20?.04:0);pl.st-=ST.parry;pl.stDelay=.3}
 pl.guardHeld=mv.guard;pl.guarding=mv.guard&&canGuard;
 if(nm==='loco')loco(pl,s,dt,mv);
 else if(nm==='atk')attackStep(pl,s,dt,mv);
 else if(nm==='roll'){const f=s.t/s.dur;pl.iframes=f>.05&&f<.52?.05:0;
  if(f>.62&&take('attack',.4)&&canAct(pl)){startAttack(pl,'rolling');pl.sinceRoll=0}
  else if(f>.78&&peek('roll',.3)&&canAct(pl)){take('roll');startRoll(pl,mv)}
  else if(s.t>=s.dur){pl.sinceRoll=0;set(pl,'loco')}}
 else if(nm==='hurt'||nm==='blockhit'||nm==='parried'){if(nm==='hurt'){drive(pl.a,s,'hurt',{loop:false,dur:s.dur,fade:.06})}else if(nm==='blockhit'){drive(pl.a,s,'block_hit',{loop:false,dur:s.dur,fade:.06})}
  if(nm==='parried'&&s.t>.12&&take('attack',.6)){const t=riposteTarget(pl);if(t)startAttack(pl,'riposte');else startAttack(pl,'light',0)}
  else if(s.t>=s.dur)set(pl,'loco')}
 else if(nm==='guardbreak'){drive(pl.a,s,'block_hit',{loop:false,dur:s.dur,fade:.05});if(s.t>=s.dur)set(pl,'loco')}
 else if(nm==='knock'){drive(pl.a,s,'knock',{loop:false,dur:s.dur,fade:.08});const f=s.t/s.dur;pl.iframes=f>.3&&f<.85?.05:0;if(f>.8&&peek('roll',.3)&&canAct(pl)){take('roll');startRoll(pl,mv)}else if(s.t>=s.dur)set(pl,'loco')}
 else if(nm==='stand'){if(s.t>=(s.dur||.4))set(pl,'loco')}
 else if(nm==='heal'){drive(pl.a,s,'heal',{loop:false,dur:s.dur,fade:.15});if(!s.done&&s.t>s.dur*.55){s.done=true;const h=flaskHeal();pl.hp=Math.min(maxHp(),pl.hp+h);sfx('heal');
   glow(pl.x,pl.y+1.2,pl.z,C.EMBER,2.2,.6,[0,0,0],1.6);for(let i=0;i<10;i++)glow(pl.x+(Math.random()-.5)*.8,pl.y+.3+Math.random(),pl.z+(Math.random()-.5)*.8,C.EMBER2,.18,1,[0,1.2,0],.3);number(pl.x,pl.y+2,pl.z,'+'+h,'heal')}
  if(mv.mag>.2)moveBody(pl,mv.wx*dt*1.2,mv.wz*dt*1.2);if(s.t>=s.dur)set(pl,'loco')}
 else if(nm==='art'){if(updateArt(pl,s,dt,mv)===false)set(pl,'loco')}
 else if(nm==='rest'){drive(pl.a,s,'kneel',{fade:.4})}
 // ---- animation and root motion ----
 rm=stepActor(pl.a,dt,pl.face);if(pl.s.name!=='loco'&&(rm.dx||rm.dz))moveBody(pl,rm.dx,rm.dz);
 // stamina and focus
 if(pl.stDelay>0)pl.stDelay-=dt;else if(!pl.sprinting){const r=(pl.guarding?ST.regenGuard:ST.regen)*(pl.buffs.ward>0&&G.save.arts.ward>=2?1.5:1);pl.st=Math.min(maxSt(),pl.st+r*dt)}
 pl.fp=Math.min(maxFp(),pl.fp+dt*(eqT('bead')?1.2:.6));
 ground(pl,dt);
 // fell into the chasm
 if(pl.y<-8&&!pl.dead){pl.hp=0;die(pl)}}

function ground(pl,dt){const gy=groundY(pl.x,pl.z);pl.y=pl.y===0&&!pl.grounded?gy:lerp(pl.y,gy,Math.min(1,dt*18));pl.grounded=true;
 pl.a.root.position.set(pl.x,pl.y,pl.z);pl.a.root.rotation.y=pl.face}

function loco(pl,s,dt,mv){const W=pl.weaponDef,CL=clips(pl);
 // actions, in priority order
 const rip=riposteTarget(pl);
 if(take('attack',.4)){if(rip&&canAct(pl)){pl.face=Math.atan2(rip.x-pl.x,rip.z-pl.z);startAttack(pl,'riposte');return}
  if(canAct(pl)){startAttack(pl,pl.sprinting?'running':pl.sinceRoll<.35?'rolling':'light',0);return}}
 if(take('heavy',.4)&&canAct(pl)){startAttack(pl,pl.sprinting?'running':'heavy');return}
 if(take('flask',.4)){if(pl.flask>0){pl.flask--;set(pl,'heal',{dur:1.35});pl.sprinting=false;pl.guarding=false;return}else note('Your flask is empty. Rest at a beacon.',1600)}
 for(const k of['s1','s2'])if(take(k,.4)){const id=G.save.slots[k==='s1'?0:1];if(!id){note('No art in that slot',1400);continue}const r=startArt(pl,id,G.save.arts[id],mv);if(r){pl.sprinting=false;pl.guarding=false;return}}
 // roll fires on release if the button was tapped; holding it sprints
 const rollHeld=mv.sprintHeld;if(rollHeld){pl.rollHold=(pl.rollHold||0)+dt}else{if(pl.rollHold>0&&pl.rollHold<.28&&canAct(pl)){pl.rollHold=0;take('roll');startRoll(pl,mv);return}pl.rollHold=0}
 if(peek('roll',.4)&&!rollHeld&&canAct(pl)){take('roll');startRoll(pl,mv);return}
 // movement
 const sprint=rollHeld&&pl.rollHold>=.28&&mv.mag>.3&&pl.st>0&&!pl.guarding;pl.sprinting=sprint;
 let speed=mv.mag<.05?0:pl.guarding?SPEED.guard:sprint?SPEED.sprint:mv.mag<.55?SPEED.walk:SPEED.run;if(pl.lock&&!sprint&&speed>SPEED.lockWalk)speed=pl.lock?Math.min(speed,3.6):speed;
 if(inWater(pl.x,pl.z))speed*=.72;
 if(sprint){pl.st-=ST.sprintPerS*dt;pl.stDelay=.4}
 const dx=mv.wx*speed*dt/(mv.mag||1)*Math.min(1,mv.mag*1.6),dz=mv.wz*speed*dt/(mv.mag||1)*Math.min(1,mv.mag*1.6);
 if(speed>0)moveBody(pl,dx,dz);
 const lockFace=pl.lock&&!sprint;
 if(lockFace)pl.face=turnToward(pl.face,Math.atan2(pl.lock.x-pl.x,pl.lock.z-pl.z),dt*10);else if(speed>0)pl.face=turnToward(pl.face,mv.dir,dt*(sprint?7:11));
 // pick the clip and play it at the speed that matches the ground speed
 let clip=CL.idle,ts=1;
 if(pl.guarding&&speed===0)clip=CL.guard;
 else if(speed>0){if(lockFace){const rel=angDiff(pl.face,mv.dir);const side=Math.abs(Math.sin(rel)),fwd=Math.cos(rel);
   if(side>.75){clip=CL.strafe;ts=speed/Math.max(.5,naturalSpeed(pl.a,clip))*(Math.sin(rel)>0?1:-1)*(CL.strafe==='gs_strafe'?-1:1)}
   else{clip=speed>3?CL.run:CL.walk;ts=speed/Math.max(.5,naturalSpeed(pl.a,clip))*(fwd<0?-1:1)}}
  else{clip=sprint?'sprint':speed>2.5?CL.run:CL.walk;ts=speed/Math.max(.5,naturalSpeed(pl.a,clip))}}
 if(pl.a.curName!==clip)play(pl.a,clip,{fade:.2});pl.a.cur.timeScale=clamp(ts,-2.2,2.2);
 // footsteps every stride
 if(speed>0){pl.stepAcc+=speed*dt;const stride=sprint?1.6:speed>2.5?1.35:.8;if(pl.stepAcc>stride){pl.stepAcc=0;sfx(inWater(pl.x,pl.z)?'step_water':'step',{vol:sprint?.8:.55,pos:pl})}}}
