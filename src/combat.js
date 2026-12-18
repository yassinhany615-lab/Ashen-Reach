// Combat rules shared by the player, enemies and bosses: hit detection, damage, guard and parry, poise and stagger.
//
// Hit detection: a melee move is live only inside its hit window. While live, the weapon's blade (or a claw: forearm to
// hand, extended) is swept from last frame's position to this frame's, and tested against each target's capsule.
// Each target can be hit once per swing. Area attacks (slams, novas) use circles/rectangles that were shown on the
// ground beforehand (fx.zone).
import {THREE} from './core.js';
import {G,note} from './state.js';
import {angDiff,clamp,segToVertical} from './util.js';
import {bladeLine} from './weapons.js';
import {impact,glow,burst,number,ring,C} from './fx.js';
import {sfx} from './audio.js';
import {eqT} from './progression.js';
import {rumble} from './input.js';
import {groundY,collide} from './world.js';

const P0=new THREE.Vector3(),P1=new THREE.Vector3(),Q0=new THREE.Vector3(),Q1=new THREE.Vector3(),T0=new THREE.Vector3(),T1=new THREE.Vector3();

export function hitstop(t){G.hitstop=Math.max(G.hitstop,t)}
export function shake(k){G.shake=Math.max(G.shake,k)}

// world-space line of the attacking limb: the weapon if one is held, otherwise forearm→hand stretched to fingertips
export function limbLine(a,p0,p1,which='r'){if(which==='r'&&a.weapon)return bladeLine(a,p0,p1);
 const f=which==='l'?a.lfore:a.fore,h=which==='l'?a.lhand:a.hand;if(!f||!h)return false;f.getWorldPosition(p0);h.getWorldPosition(p1);
 p1.sub(p0).multiplyScalar(1.55).add(p0);return true}

// Sweep the attacker's limb since last frame; calls onHit(target, point) once per target per swing.
// s: the attack state ({hitSet, prev}), reach: extra radius added to the limb's own
export function sweep(att,s,targets,onHit,{which='r',reach=0}={}){if(!limbLine(att.a,P0,P1,which))return;
 if(!s.prev){s.prev=[P0.clone(),P1.clone()];return}
 const r=(att.a.blade&&which==='r'&&att.a.weapon?att.a.blade.r:.16)+reach;
 for(const t of targets){if(t.dead||s.hitSet.has(t)||t===att)continue;const ty=t.y,bodyR=t.r||.45;
  // quick reject
  if(Math.hypot(t.x-P1.x,t.z-P1.z)>bodyR+r+3.2&&Math.hypot(t.x-P0.x,t.z-P0.z)>bodyR+r+3.2)continue;
  for(let k=0;k<=3;k++){const u=k/3;Q0.lerpVectors(s.prev[0],P0,u);Q1.lerpVectors(s.prev[1],P1,u);
   const h=segToVertical(Q0,Q1,t.x,ty+.15,ty+(t.h||1.7),t.z);if(h.d<bodyR+r){s.hitSet.add(t);T0.lerpVectors(Q0,Q1,h.t);onHit(t,T0);break}}}
 s.prev[0].copy(P0);s.prev[1].copy(P1)}

// a cone in front of the attacker (for bodies without a usable limb, and as the AI's range check)
export function inArc(att,t,range,half){const d=Math.hypot(t.x-att.x,t.z-att.z);if(d>range+(t.r||.45))return false;
 return Math.abs(angDiff(att.face,Math.atan2(t.x-att.x,t.z-att.z)))<half}

/* ---------- player takes a hit ----------
   info: {dmg, poise, from:{x,z}, att, melee, heavy, knock, unblockable, kind:'phys'|'fire'|'magic'|'grave', at:{x,y,z}} */
export function hitPlayer(info){const pl=G.pl;if(!pl||pl.dead)return 'none';if(info.att?.curseT>0&&!info.cursedK){info={...info,dmg:info.dmg*.8,cursedK:1}}
 if(pl.veilT>0&&!info.dot){pl.onVeil?.(info);return 'dodged'}
 if(pl.iframes>0){if(!pl.dodgeNoted){pl.dodgeNoted=true}return 'dodged'}
 const toAtt=Math.atan2(info.from.x-pl.x,info.from.z-pl.z),facing=Math.abs(angDiff(pl.face,toAtt))<1.35;
 const at=info.at||{x:pl.x,y:pl.y+1.2,z:pl.z},dx=pl.x-info.from.x,dz=pl.z-info.from.z;
 // parry: the first moments of raising the guard turn a melee blow aside and leave the attacker open
 if(pl.parryT>0&&facing&&info.melee&&!info.unblockable&&info.att?.parryable!==false){pl.parryT=0;sfx('parry',{pos:pl});glow(at.x,at.y,at.z,C.TELE,2.4,.25,[0,0,0],2);ring(pl.x,pl.y+.1,pl.z,2.6,C.TELE,.4);
  hitstop(.16);shake(.25);rumble(140,.5);pl.onParry?.(info.att);info.att?.onParried?.();return 'parried'}
 if(pl.guarding&&facing&&!info.unblockable){const W={guard:pl.guardDef||pl.weaponDef.guard};const cost=(info.dmg*.9+(info.poise||0)*.6)*W.guard.stab*(eqT('iron')?.85:1);pl.st-=cost;pl.stDelay=.9;
  impact(at.x,at.y,at.z,dx,dz,info.heavy,true,false);sfx('block',{pos:pl});
  if(pl.st<0){pl.st=0;pl.hurt('guardbreak');pl.takeDamage(info.dmg*(1-W.guard.absorb)*2.2,info);shake(.35);rumble(250,.8);hitstop(.08);note('Guard broken');return 'broken'}
  pl.takeDamage(info.dmg*(1-W.guard.absorb),info);pl.hurt('blockhit',info);shake(.12);rumble(90,.35);hitstop(.05);return 'blocked'}
 // a clean hit
 impact(at.x,at.y,at.z,dx,dz,info.heavy,false,true);sfx(info.heavy?'hit_heavy':'hit_flesh',{pos:pl});
 pl.takeDamage(info.dmg,info);if(info.burn)pl.burnT=Math.max(pl.burnT||0,3);if(info.chill)pl.chillT=Math.max(pl.chillT||0,3);if(pl.dead)return 'hit';
 const hyper=pl.hyperPoise();if(info.knock)pl.hurt('knock',info);else if((info.poise||0)>hyper)pl.hurt('hurt',info);
 shake(info.heavy?.45:.25);rumble(info.heavy?320:200,info.heavy?.9:.6);hitstop(info.heavy?.08:.04);return 'hit'}

/* ---------- an enemy or boss takes a hit ----------
   info: {dmg, poise, from:{x,z}, heavy, kind, at, riposte, burn, chill, guardBreak} */
export function hitFoe(e,info){if(e.dead||e.invuln)return 'none';
 const dx=e.x-info.from.x,dz=e.z-info.from.z,dl=Math.hypot(dx,dz)||1;const at=info.at||{x:e.x,y:e.y+e.h*.6,z:e.z};
 // shields turn light blows from the front (not spell blasts from below or above)
 if(e.guarding&&!info.riposte&&!info.guardBreak&&!(info.area&&info.fromSpell)&&Math.abs(angDiff(e.face,Math.atan2(-dx,-dz)))<1.1){
  e.guardHP-=(info.poise||10)*(info.heavy?1.6:1);impact(at.x,at.y,at.z,dx,dz,false,true,false);sfx('block',{pos:e});
  if(e.guardHP<=0){e.guardHP=e.maxGuard;e.guarding=false;const gd=Math.round(info.dmg*.5);e.hp-=gd;number(at.x,at.y+.3,at.z,gd,'heavy');if(e.hp<=0){e.hp=0;e.die(info);return 'kill'}e.onStagger?.(1.6);note('Guard broken');hitstop(.08)}else{e.onBlocked?.();hitstop(.04);
   e.hp-=info.dmg*.12;number(at.x,at.y+.3,at.z,Math.round(info.dmg*.12),'chip')}return 'blocked'}
 let dmg=Math.max(1,Math.round(foeDamage(e,info)));e.hp-=dmg;e.a.flash=info.heavy?1.4:1;e.lastHitKind=info.kind;
 number(at.x,at.y+.3,at.z,dmg,info.riposte?'crit':info.heavy?'heavy':elemClass(info));
 impact(at.x,at.y,at.z,dx,dz,info.heavy,false,e.flesh!==false);sfx(e.armored?'hit_armor':info.heavy?'hit_heavy':'hit_flesh',{pos:e,rate:e.big?.8:1});
 if(info.burn)e.burnT=Math.max(e.burnT||0,4);if(info.chill)e.chillT=Math.max(e.chillT||0,3);if(info.curse)curse(e,info.curse);
 if(info.bleed)build(e,'bleed',info.bleed);if(info.frost)build(e,'frost',info.frost);
 hitstop(info.riposte?.18:info.heavy?.09:.05);shake(info.riposte?.4:info.heavy?.22:.1);rumble(info.heavy?150:70,info.heavy?.55:.3);
 G.pl?.onLanded?.(info,e);
 if(e.hp<=0){e.hp=0;e.die(info);return 'kill'}
 // poise: break it and the body staggers open for a riposte; otherwise strong-enough blows still make it flinch
 if(!info.riposte){e.poise-=(info.poise||0);e.poiseT=e.poiseRegenDelay||3;
  if(e.poise<=0){e.poise=e.maxPoise;e.onStagger?.(e.staggerTime||1.6)}
  else if(!e.hyper&&(info.poise||0)>=(e.flinchAt??8))e.onFlinch?.(info);
  // knockback scaled by how much of the body's poise the blow took
  const k=clamp((info.poise||0)/Math.max(20,e.maxPoise),0,1)*(e.hyper?.2:1)*(e.big?.3:1);if(k>0){const p={x:e.x+dx/dl*k*.8,z:e.z+dz/dl*k*.8};collide(p,e.r);e.x=p.x;e.z=p.z}}
 return 'hit'}

// one function the player's attacks call for any target
export function strike(t,info){return t.isAlly?hitAlly(t,info):t.team==='pl'?hitPlayer(info):hitFoe(t,info)}

// circular area blow (slams, novas); returns targets hit
export function areaBlow(x,z,r,targets,info,{y0=-1,y1=2.5}={}){const hit=[];for(const t of targets){if(t.dead)continue;const d=Math.hypot(t.x-x,t.z-z);if(d>r+(t.r||.45))continue;
 const ty=t.y-groundY(x,z);if(ty<y0||ty>y1)continue;const at={x:t.x,y:t.y+1,z:t.z};strike(t,{...info,from:{x,z},at,area:true});hit.push(t)}return hit}
// rectangle blow (sweeps, lances) along direction ry from (x,z): length l, half-width w
export function lineBlow(x,z,ry,l,w,targets,info){const fx=Math.sin(ry),fz=Math.cos(ry),hit=[];for(const t of targets){if(t.dead)continue;const rx=t.x-x,rz=t.z-z;
 const along=rx*fx+rz*fz,side=Math.abs(rx*fz-rz*fx);if(along<-.5||along>l||side>w+(t.r||.45))continue;strike(t,{...info,from:{x,z},at:{x:t.x,y:t.y+1,z:t.z}});hit.push(t)}return hit}

/* ---------- damage kinds, resistances and status effects ----------
   kinds: phys · magic (arcane) · frost · gravity · shadow · fire · holy · lightning · blood
   e.res[kind] multiplies damage of that kind (absent = 1); a hit can carry parts: [[kind,amount],...].
   Buildups (bleed, frost) fill to 100 and then proc: bleed bursts for a share of max health; frostbite bursts, slows and
   leaves the body brittle (+20% damage taken). Curse: +25% damage taken, −20% damage dealt. */
export const KIND_NAMES={phys:'Physical',magic:'Arcane',frost:'Frost',gravity:'Gravity',shadow:'Shadow',fire:'Fire',holy:'Holy',lightning:'Lightning',blood:'Blood'};
export function foeDamage(e,info){const parts=info.parts||[[info.kind||'phys',info.dmg]];let d=0;for(const[k,v]of parts)d+=v*(e.res?.[k]??1);
 if(e.curseT>0)d*=1.25;if(e.brittleT>0)d*=1.2;return d*(info.mul||1)}
const elemClass=info=>{const k=info.parts?info.parts.reduce((a,b)=>b[1]>a[1]?b:a)[0]:info.kind;return k&&k!=='phys'&&k!=='gravity'?'el-'+k:''};
export function curse(e,t){const first=!(e.curseT>0);e.curseT=Math.max(e.curseT||0,t);if(first){glow(e.x,e.y+e.h*.8,e.z,C.SHADE,1.4,.6,[0,.4,0],1.6,{normal:true})}}
export function build(e,which,n){if(e.dead)return;const r=(e.resB?.[which]??1)*(G.save?statusBuildK():1);if(r<=0)return;const k=which+'B';e[k]=Math.min(100,(e[k]||0)+n*r);e[which+'Hold']=2.5;
 if(e[k]>=100){e[k]=0;const big=e.big;
  if(which==='bleed'){const d=Math.round(e.maxHp*(big?.07:.15)+18);e.hp-=d;number(e.x,e.y+e.h,e.z,d,'bleed');burst(e.x,e.y+e.h*.6,e.z,1.3,C.BLOOD,C.BLOOD);sfx('hit_heavy',{pos:e,rate:.7});hitstop(.06)}
  else{const d=Math.round(e.maxHp*(big?.06:.12)+14);e.hp-=d;number(e.x,e.y+e.h,e.z,d,'frost');burst(e.x,e.y+e.h*.6,e.z,1.3,C.ICE,C.ICE);ring(e.x,e.y+.2,e.z,1.6,C.ICE,.5);
   e.brittleT=8;e.chillT=Math.max(e.chillT||0,6);if(!big)e.onStagger?.(1)}
  G.hooks.onProc?.(e,which);if(e.hp<=0&&!e.dead){e.hp=0;e.die({from:{x:e.x,z:e.z},kind:which})}}}
let statusBuildK=()=>1;export function setBuildK(f){statusBuildK=f}

// burn ticks, chill, curse, brittleness, and buildups draining away
export function statusTick(e,dt){if(e.burnT>0){e.burnT-=dt;e.burnAcc=(e.burnAcc||0)+dt;if(e.burnAcc>.5){e.burnAcc=0;const d=Math.max(1,Math.round((e.maxHp*.012+2)*(e.res?.fire??1)*(e.burnK||1)));e.hp-=d;
  glow(e.x+(Math.random()-.5)*.5,e.y+.5+Math.random()*e.h*.6,e.z+(Math.random()-.5)*.5,C.EMBER,.6,.5,[0,1.2,0],.4);number(e.x,e.y+e.h,e.z,d,'burn');if(e.hp<=0&&!e.dead){e.hp=0;e.die({from:{x:e.x,z:e.z}})}}}
 if(e.chillT>0){e.chillT-=dt;if(Math.random()<dt*3)glow(e.x+(Math.random()-.5)*.6,e.y+Math.random()*e.h,e.z+(Math.random()-.5)*.6,C.ICE,.25,.6,[0,.3,0],.5)}
 if(e.curseT>0){e.curseT-=dt;if(Math.random()<dt*4)glow(e.x+(Math.random()-.5)*.5,e.y+e.h*(.3+Math.random()*.7),e.z+(Math.random()-.5)*.5,C.SHADE,.35,.7,[0,.5,0],.6,{normal:true})}
 if(e.brittleT>0)e.brittleT-=dt;
 for(const w of['bleed','frost']){if(e[w+'Hold']>0)e[w+'Hold']-=dt;else if(e[w+'B']>0)e[w+'B']=Math.max(0,e[w+'B']-dt*10)}}

/* ---------- summoned allies take hits ---------- */
export function hitAlly(t,info){if(t.dead)return 'none';const d=Math.max(1,Math.round(info.dmg));t.hp-=d;t.a.flash=1;number(t.x,t.y+t.h,t.z,d,'chip');
 impact(info.at?.x??t.x,info.at?.y??t.y+1,info.at?.z??t.z,t.x-info.from.x,t.z-info.from.z,info.heavy,false,false);if(t.hp<=0)t.die();return 'hit'}
// what an enemy's blow does depends on who it lands on
export function hitTarget(t,info){return t.isAlly?hitAlly(t,info):hitPlayer(info)}
