// Characters and animation: loading packed .glb files, cutting clips, root motion, and the actor API.
//
// Root motion: Mixamo clips carry the body's travel in the hip track. We keep the hip's height (the bounce) in the
// clip, take the horizontal travel out, and hand it to the game as a per-frame displacement. The body then moves
// exactly as far as the feet do, so nothing slides. Loops (walk/run) report their natural speed instead, and the
// game sets playback speed so the stride matches the ground speed.
import {THREE,scene} from './core.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as SU from 'three/addons/utils/SkeletonUtils.js';
import {$} from './util.js';

export async function unpack(url){const r=await fetch(url);if(!r.ok)throw new Error(url+' '+r.status);const b=new Uint8Array(await r.arrayBuffer()),dv=new DataView(b.buffer);
 let o=8,W=0;const idat=[];while(o<b.length){const len=dv.getUint32(o),ty=String.fromCharCode(b[o+4],b[o+5],b[o+6],b[o+7]);if(ty==='IHDR')W=dv.getUint32(o+8);else if(ty==='IDAT')idat.push(b.subarray(o+8,o+8+len));else if(ty==='IEND')break;o+=12+len}
 const raw=new Uint8Array(await new Response(new Blob(idat).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
 const H=raw.length/(W+1)|0,data=new Uint8Array(W*H);for(let y=0;y<H;y++)data.set(raw.subarray(y*(W+1)+1,(y+1)*(W+1)),y*W);
 const d=new DataView(data.buffer),n=d.getUint32(4,true),out={};let p=8;const td=new TextDecoder();
 for(let i=0;i<n;i++){const nl=d.getUint32(p,true),dl=d.getUint32(p+4,true);p+=8;const nm=td.decode(data.subarray(p,p+nl));p+=nl;out[nm]=data.slice(p,p+dl).buffer;p+=dl}return out}
const gltf=new GLTFLoader();
export const MODELS={},SRC={},CUSTOM=[];
const REF_HIP=1.043;
// how much each model's stock textures are pulled toward the world's muted palette
// albedo scale: near-white armour textures blow out under the desert sun and bloom; weather them down
const TONE={vanguard:.6,witch:.85,isolde:.8,knight:.8,oriel:.75,vael:.85};
const DESAT={vanguard:.3,witch:.25,knight:.3,warden:.15,ravager:.2,isolde:.3,odric:.3,calder:.35,wren:.3,varn:.25,antler:.2,brute:.3,guard:.25,acolyte:.25,vael:.15,oriel:.2};

/* ---------- clip table: name → [source clip, start s, end s, options] ----------
   rm: apply the clip's own travel (root motion); rmK scales it (for leaps that need more reach). */
export const CL={
 // locomotion
 gs_idle:['Great_Sword_Idle'],gs_walk:['Great_Sword_Walk'],gs_strafe:['Great_Sword_Strafe'],gs_run:['Standard_Run'],sprint:['Sprint'],
 walk:['Walking'],idle:['Neutral_Idle'],ss_idle:['Sword_And_Shield_Idle'],ss_walk:['Sword_And_Shield_Walk'],
 z_walk:['Zombie_Transition'],z_run:['Zombie_Running'],z_idle:['Injured_Idle'],mu_idle:['Mutant_Idle'],mu_run:['Mutant_Run'],
 // greatsword
 tc1:['Two_Hand_Sword_Combo',0,.95,{rm:1}],tc2:['Two_Hand_Sword_Combo',.9,1.85,{rm:1}],tc3:['Two_Hand_Sword_Combo',1.85,3.1,{rm:1}],
 gs_heavy:['Stable_Sword_Outward_Slash',.2,1.6,{rm:1}],gs_heavy2:['Stable_Sword_Inward_Slash',.25,1.7,{rm:1}],gs_over:['Great_Sword_Attack',0,1.17,{rm:1}],
 gs_slashA:['Great_Sword_Slash',0,1.35,{rm:1}],gs_slashB:['Great_Sword_Slash',1.35,2.4,{rm:1}],gs_slashC:['Great_Sword_Slash',2.4,3.5,{rm:1}],
 gs_spin:['Great_Sword_High_Spin_Attack',0,1.83,{rm:1}],gs_kick:['Great_Sword_Kick',.1,1.5,{rm:1}],gs_power:['Great_Sword_Power_Up',0,2.2],
 leap:['Standing_Melee_Run_Jump_Attack',.35,2.6,{rm:1}],jump_atk:['Jump_Attack',0,1.33,{rm:1}],
 // one-handed sword and shield
 os1:['One_Hand_Sword_Combo',.45,1.45,{rm:1}],os2:['One_Hand_Sword_Combo',1.45,2.45,{rm:1}],os3:['One_Hand_Sword_Combo',2.45,3.4,{rm:1}],
 ss_slash:['Sword_And_Shield_Slash',.1,1.45,{rm:1}],ss_attack:['Sword_And_Shield_Attack',.2,2.0,{rm:1}],ss_jump:['Sword_And_Shield_Jump',0,.83,{rm:1}],
 ss_block:['Sword_And_Shield_Crouch_Block_Idle'],ss_hurt:['Sword_And_Shield_Impact'],ss_power:['Sword_And_Shield_Power_Up',0,2.0],ss_cast:['Sword_And_Shield_Casting',.3,2.2],
 // evasion and defence
 roll:['Running_Dive_Roll',.2,1.45,{rm:1}],dodge:['Standing_Dodge_Forward',0,.95,{rm:1}],evade:['Aerial_Evade',.4,2.0,{rm:1}],
 block:['Blocking',.45,.55],block_hit:['Standing_Block_React_Large',0,.9],parry:['Block',.2,1.0],
 // magic
 m_bolt:['Standing_2H_Magic_Attack_01',.2,1.05],m_heavy:['Standing_2H_Magic_Attack_04',0,1.3],m_bloom:['Standing_2H_Magic_Attack_05',.2,2.3],m_lance:['Standing_2H_Magic_Attack_02',.3,1.9],
 m_cast1:['Standing_1H_Magic_Attack_02',0,1.6],m_quick:['Standing_1H_Magic_Attack_03',0,1.4],m_ward:['Standing_2H_Cast_Spell_01',0,1.21],m_channel:['Two_Hand_Spell_Casting',0,2.2],
 // reactions
 hurt:['Hit_Reaction',.3,1.3],knock:['Getting_Hit_Backwards',0,2.67,{rm:1}],getup:['Getting_Up',.6,2.6],stagger:['Zombie_Stumbling',0,1.8],
 heal:['Drinking',4.3,6.3],kneel:['Kneeling'],pray:['Praying',0,6],victory:['Victory_Idle'],
 // deaths (with their fall-back travel)
 gs_death:['Two_Handed_Sword_Death',0,2.3,{rm:1}],death_front:['Death_From_The_Front',0,3.2,{rm:1}],dying:['Dying',0,5.2,{rm:1}],ss_death:['Sword_And_Shield_Death',0,2.2,{rm:1}],
 z_death:['Zombie_Death',0,2.8,{rm:1}],z_dying:['Zombie_Dying',0,3.2,{rm:1}],mu_death:['Mutant_Dying',0,4.4,{rm:1}],
 // creatures
 // (Zombie_Attack, Jump_Attack and Getting_Up downloaded without motion: the creatures use one-handed swings instead)
 z_swipe:['Sword_And_Shield_Slash',.1,1.45,{rm:1}],z_lunge:['Standing_1H_Magic_Attack_03',0,1.4,{rm:1}],z_bite:['Zombie_Headbutt',.1,1.6,{rm:1}],z_atk1:['One_Hand_Sword_Combo',.45,1.45,{rm:1}],z_atk2:['One_Hand_Sword_Combo',1.45,2.45,{rm:1}],
 mu_leap:['Mutant_Jump_Attack',0,2.2,{rm:1}],
 // NPCs
 inspect:['Kneeling_Inspecting'],sad:['Sad_Idle'],lean:['Leaning'],examine:['Standing_Idle_03_Examine'],
};
const clipCache={};
// Cut a window out of a clip by sampling every track at 30 fps (three's subclip drops bones whose keys fall outside).
function windowClip(c,name,t0,t1){const n=Math.max(2,Math.round((t1-t0)*30)+1),tracks=[];
 for(const tr of c.tracks){const I=tr.createInterpolant(),vs=tr.getValueSize(),times=new Float32Array(n),vals=new Float32Array(n*vs);
  for(let i=0;i<n;i++){const t=t0+(t1-t0)*i/(n-1);times[i]=t-t0;vals.set(I.evaluate(t),i*vs)}
  tracks.push(new tr.constructor(tr.name,times,vals))}
 return new THREE.AnimationClip(name,t1-t0,tracks)}
// root curve in clip units, sampled at 30 fps from the clip start
function extractRoot(c){const tr=c.tracks.find(t=>t.name==='mixamorigHips.position');if(!tr)return null;const I=tr.createInterpolant(),n=Math.max(2,Math.round(c.duration*30)+1);
 const xs=new Float32Array(n),zs=new Float32Array(n);const v0=I.evaluate(0).slice();for(let i=0;i<n;i++){const v=I.evaluate(c.duration*i/(n-1));xs[i]=v[0]-v0[0];zs[i]=v[2]-v0[2]}
 return {xs,zs,n,dur:c.duration}}
function rootAt(R,t){const f=Math.max(0,Math.min(1,t/R.dur))*(R.n-1),i=Math.min(R.n-2,f|0),u=f-i;return [R.xs[i]+(R.xs[i+1]-R.xs[i])*u,R.zs[i]+(R.zs[i+1]-R.zs[i])*u]}
export function getClip(key,name){const ck=key+'/'+name;if(clipCache[ck])return clipCache[ck];
 const def=CL[name];if(!def)throw new Error('no clip '+name);const [src,t0,t1,o]=def;let c=SRC[src];if(!c)throw new Error('missing source '+src);
 c=t0!==undefined?windowClip(c,name,t0,Math.min(t1,c.duration)):c.clone();
 const root=extractRoot(c);
 const k=MODELS[key].hipK,tr=c.tracks.find(t=>t.name==='mixamorigHips.position');
 if(tr){const v=tr.values=tr.values.slice();for(let i=0;i<v.length;i+=3){v[i]=0;v[i+1]*=k;v[i+2]=0}}
 c.userData={root,rm:o?.rm||0,natural:root?Math.hypot(root.xs[root.n-1],root.zs[root.n-1])/c.duration:0};
 return clipCache[ck]=c}
// natural ground speed of a looping clip, in metres per second for this actor
export function naturalSpeed(a,name){return getClip(a.key,name).userData.natural*a.rmK}

/* ---------- loading ---------- */
function prepModel(name,s){s.updateMatrixWorld(true);const hips=s.getObjectByName('mixamorigHips'),top=s.getObjectByName('mixamorigHeadTop_End')||s.getObjectByName('mixamorigHead');
 const k=DESAT[name]??.25,v=new THREE.Vector3();
 s.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;const ms=Array.isArray(o.material)?o.material:[o.material];
  for(const m of ms){if(!m.metalnessMap)m.metalness=Math.min(m.metalness,.2);
   // Mixamo's glossiness converts to roughness .3 on every surface, which turns skin and cloth into polished metal under the sun
   if(!m.roughnessMap)m.roughness=Math.max(m.roughness,.64);m.color.multiplyScalar(TONE[name]??.92);m.envMapIntensity=.75;if(m.map)m.map.anisotropy=4;m.userData.desat=k}}});
 const hipW=hips.getWorldPosition(new THREE.Vector3()).y;
 MODELS[name]={scene:s,hipK:hips.position.y/REF_HIP,hipW,height:top.getWorldPosition(v).y+.08}}
export async function loadAnims(){const anim=await unpack('pak/anim.png');
 await Promise.all(Object.entries(anim).map(async([n,buf])=>{const g=await gltf.parseAsync(buf,'');SRC[n]=g.animations[0]}))}
export async function loadModels(names,onEach){await Promise.all(names.map(async n=>{if(MODELS[n])return;const pk=await unpack('pak/'+n+'.png');const g=await gltf.parseAsync(pk[n],'');prepModel(n,g.scene);onEach?.(n)}))}
// your own characters: pak/custom.png holds rigged models made from your pictures (tools/photo2char)
export async function loadCustom(){try{const pk=await unpack('pak/custom.png');const list=JSON.parse(new TextDecoder().decode(pk['custom.json']));
 for(const c of list){const g=await gltf.parseAsync(pk[c.id],'');const s=g.scene;
  s.traverse(o=>{if(o.isMesh){o.frustumCulled=false;o.material.color.setRGB(.54,.51,.47);o.material.userData.desat=0}});
  prepModel('c_'+c.id,s);MODELS['c_'+c.id].custom=c;CUSTOM.push(c)}}catch(e){/* none packed */}}

/* ---------- actors ---------- */
// materials are cloned per actor so hit flashes and fades affect only that body
function ownMaterials(root){const mats=[];root.traverse(o=>{if(!o.isMesh)return;const one=m=>{const c=m.clone();const k=m.userData.desat??0;
  c.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n{float l=dot(diffuseColor.rgb,vec3(.299,.587,.114));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(l)*vec3(1.02,.98,.92),'+k.toFixed(2)+');}')};
  c.customProgramCacheKey=()=>'desat'+k;mats.push(c);return c};o.material=Array.isArray(o.material)?o.material.map(one):one(o.material)});return mats}
export function makeActor(key,scale=1){const src=MODELS[key];const root=SU.clone(src.scene);root.scale.setScalar(scale);
 const a={key,root,scale,mixer:new THREE.AnimationMixer(root),acts:{},cur:null,curName:'',ref:null,height:src.height*scale,rmK:src.hipW/REF_HIP*scale,
  hand:root.getObjectByName('mixamorigRightHand'),lhand:root.getObjectByName('mixamorigLeftHand'),fore:root.getObjectByName('mixamorigRightForeArm'),lfore:root.getObjectByName('mixamorigLeftForeArm'),
  head:root.getObjectByName('mixamorigHead'),spine:root.getObjectByName('mixamorigSpine2'),lfoot:root.getObjectByName('mixamorigLeftFoot'),rfoot:root.getObjectByName('mixamorigRightFoot'),
  mats:ownMaterials(root),flash:0,rm:null};
 scene.add(root);return a}
export function hideMeshes(a,re){a.root.traverse(o=>{if(o.isMesh&&re.test(o.name))o.visible=false})}
export function play(a,name,o={}){let act=a.acts[name];if(!act)act=a.acts[name]=a.mixer.clipAction(getClip(a.key,name));
 const loop=o.loop!==false;act.reset();act.setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,Infinity);act.clampWhenFinished=!loop;
 act.timeScale=o.dur?act.getClip().duration/o.dur:(o.speed||1);if(o.at)act.time=o.at*act.getClip().duration;
 if(a.cur&&a.cur!==act){act.play();act.crossFadeFrom(a.cur,o.fade??.15,false)}else act.play();a.cur=act;a.curName=name;
 const ud=act.getClip().userData;a.rm=(!loop&&ud.root&&(o.rm??ud.rm))?{act,R:ud.root,prev:act.time,k:(o.rm??ud.rm)}:null;return act}
// one-shot clips restart whenever the state object changes; loops only switch when the clip name changes
export function drive(a,s,name,o){if(o&&o.loop===false){if(a.ref!==s){a.ref=s;play(a,name,o)}}else{a.ref=s;if(a.curName!==name)play(a,name,o)}}
// advance the animation; returns the root-motion displacement in world space for this frame
const out={dx:0,dz:0};
export function stepActor(a,dt,face){a.mixer.update(dt);out.dx=out.dz=0;
 if(a.rm&&a.rm.act===a.cur){const t=a.cur.time,[x1,z1]=rootAt(a.rm.R,t),[x0,z0]=rootAt(a.rm.R,a.rm.prev);a.rm.prev=t;
  const lx=(x1-x0)*a.rmK*a.rm.k,lz=(z1-z0)*a.rmK*a.rm.k,c=Math.cos(face),s=Math.sin(face);out.dx=lx*c+lz*s;out.dz=-lx*s+lz*c}
 if(a.flash>0){a.flash=Math.max(0,a.flash-dt*5);const f=a.flash;for(const m of a.mats)m.emissive?.setRGB(f*.9,f*.45,f*.3)}
 return out}
export function setOpacity(a,o){for(const m of a.mats){m.transparent=o<1;m.opacity=o;m.depthWrite=o>=1}}
export function removeActor(a){scene.remove(a.root);a.mixer.stopAllAction()}
export {$};
