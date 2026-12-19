// Boot, game flow and the frame loop.
import {THREE,scene,camera,renderer,composer,grade,sun,sunDir,manager,stepMood,checkSize,view,canvas,glowTex,setRenderScale,qualityOf,QUALITY_ORDER,gpu} from './core.js';
import {G,note,toast,updateTimers,clearTimers} from './state.js';
import {$,isTouch,angDiff,clamp,lerp} from './util.js';
import {groundY,regionAt,BEACONS,CRYPT} from './world.js';
import {buildTerrain,lavaU} from './terrain.js';
import {buildProps,windU,fogWalls} from './props.js';
import {initLightSprites,updateLights} from './lights.js';
import {loadAnims,loadModels,loadCustom,CUSTOM,MODELS,play,removeActor,makeActor,getClip,CL,naturalSpeed} from './assets.js';
import {input,take,pollPad,readMove,restStick,clearPresses,GP,press} from './input.js';
import {initAudio,sfx,say,setAmbience,setMusic,listener,stopVoice} from './audio.js';
import {updateFX,updateShots,clearShots,clearZones,glow,burst,C,number} from './fx.js';
import {createPlayer,updatePlayer,equip,refill} from './player.js';
import {updateMagic,clearMagic,onFoeDeath,startSpell,SPELL_FX} from './magic.js';
import {SPELLS,SCHOOLS} from './spells.js';
import {updateArtVisuals,onBuffEnd} from './arts.js';
import {spawnAll,updateEnemies,resetEnemies,ARCH} from './enemies.js';
import {spawnBosses,updateBosses,resetActiveBoss,resetBoss} from './bosses.js';
import {spawnNPCs,spawnItems,refreshItems,updateWorldItems,setupBreakables,nearestInteract,interact,NPCS} from './npcs.js';
import {CLASSES,loadSave,newSave,persist,maxHp,eqT} from './progression.js';
import {updateHUD,setPrompt,openRest,openPause,openShop,closePanel,menuOpen,menuNav,regionTitle,bossCard,settings,applySettings,saveSettings,helpHTML,buildClassPicker} from './ui.js';
import {WEAPONS} from './weapons.js';

/* ---------- world ---------- */
buildTerrain();buildProps();initLightSprites();
// share of grass tufts drawn (0 hides it); instances are placed in random order, so drawing the first n thins it evenly
G.hooks.grass=k=>scene.traverse(o=>{if(o.isInstancedMesh&&o.userData.grass){o.userData.full??=o.count;o.count=Math.round(o.userData.full*k);o.visible=k>0}});
// drifting embers in the air around the player
const EMB=isTouch?140:260,embGeo=new THREE.BufferGeometry(),embPos=new Float32Array(EMB*3),embVel=new Float32Array(EMB);
for(let i=0;i<EMB;i++){embPos[i*3]=(Math.random()-.5)*60;embPos[i*3+1]=Math.random()*16;embPos[i*3+2]=(Math.random()-.5)*60;embVel[i]=.3+Math.random()*.8}
embGeo.setAttribute('position',new THREE.BufferAttribute(embPos,3));
const embMat=new THREE.PointsMaterial({color:new THREE.Color(3,1.4,.4),size:.09,transparent:true,opacity:.8,blending:THREE.AdditiveBlending,depthWrite:false});
const embers=new THREE.Points(embGeo,embMat);embers.frustumCulled=false;scene.add(embers);
// the ember pile left where you fell
let dropMesh=null;
function updateDrop(){if(dropMesh){scene.remove(dropMesh);dropMesh=null}const d=G.save?.drop;if(!d)return;
 dropMesh=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:'#7fe0ff',blending:THREE.AdditiveBlending,transparent:true,depthWrite:false}));
 dropMesh.scale.set(1.4,1.4,1);dropMesh.position.set(d.x,groundY(d.x,d.z)+.6,d.z);scene.add(dropMesh)}

/* ---------- title screen ---------- */
let saved=loadSave(),chosen=saved?.cls||'vanguard',look=saved?.look||'';
buildClassPicker(CLASSES[chosen]?chosen:'vanguard',c=>{chosen=c});
function buildLooks(){const L=$('looks');if(!CUSTOM.length)return;L.style.display='flex';
 for(const c of CUSTOM){const b=document.createElement('button');b.className='look';b.dataset.l=c.id;b.setAttribute('role','radio');b.textContent=c.name;L.append(b)}
 const sel=v=>{look=v;for(const b of L.querySelectorAll('.look'))b.setAttribute('aria-checked',b.dataset.l===v)};for(const b of L.querySelectorAll('.look'))b.onclick=()=>sel(b.dataset.l);sel(look)}
$('help').innerHTML=helpHTML();
if(saved){$('cont').style.display='';$('cont').textContent=`Continue · ${CLASSES[saved.cls].name}, level ${saved.level}`}

/* ---------- loading: textures, sky, animations and every character ---------- */
const ENEMY_MODELS=['hollow1','hollow2','hollow3','ravager','knight','brute','guard','acolyte'],BOSS_MODELS=['warden','antler','vael','oriel'],NPC_MODELS=NPCS.map(n=>n.id);
let loaded=0;const total=3+ENEMY_MODELS.length+BOSS_MODELS.length+NPC_MODELS.length;const tick=()=>{loaded++;$('load').textContent=`Loading… ${Math.round(loaded/total*100)}%`};
const ready=Promise.all([new Promise(ok=>{if(manager.itemsLoaded>=manager.itemsTotal&&manager.itemsTotal>0)ok();manager.onLoad=ok;setTimeout(ok,20000)}).then(tick),
 loadAnims().then(tick),loadCustom().then(tick),loadModels(['vanguard','witch',...ENEMY_MODELS,...BOSS_MODELS,...NPC_MODELS],tick)]);
ready.then(()=>{buildLooks();$('start').disabled=false;$('start').textContent=saved?'New journey':'Begin';$('cont').disabled=false;$('load').textContent='';G.ready=true;window.__game.ready=true})
 .catch(e=>{$('load').textContent='Could not load the game: '+e.message;console.error(e)});
$('start').onclick=()=>{if(saved&&!$('start').dataset.sure){$('start').dataset.sure=1;$('start').textContent='Start over? Press again';return}begin(newSave(chosen,look),true)};
$('cont').onclick=()=>{if(saved){saved.look=look;if(saved.cls!==chosen){/* keep the save's class */}begin(saved,false)}};

function begin(save,fresh){initAudio();gov.warm=3;G.save=save;persist();applySettings();
 $('title').style.display='none';$('hud').style.display='block';if(isTouch)$('pad').style.display='block';
 createPlayer();spawnAll();spawnBosses();spawnNPCs();spawnItems();refreshItems();setupBreakables();updateDrop();
 G.hooks.onBuffEnd=k=>onBuffEnd(G.pl,k);
 respawn(true);G.playing=true;input.playing=true;restStick();G.region=null;
 if(fresh){G.pl.face=Math.PI*.8;say('intro',()=>{if(G.pl&&Math.hypot(G.pl.x-4.6,G.pl.z-8.5)<12&&!G.save.npc.talked.isolde)note('Someone kneels by the fire',2400)})}
 else note('Welcome back',1600)}

/* ---------- death, respawn, rest, travel ---------- */
let deathT=0;
G.hooks.onPlayerDeath=()=>{const s=G.save,pl=G.pl;stopVoice();toast('You Fell',true,3400);s.deaths++;
 // your embers stay where you fell; reach them before you fall again or they're gone
 if(s.embers>0){const b=BEACONS.find(x=>x.id===s.beacon);const safe=pl.y<-6;s.drop={x:safe?b.x+2:pl.x,z:safe?b.z+2:pl.z,n:s.embers};s.embers=0}else s.drop=null;
 persist();updateDrop();deathT=4};
function respawn(first){const s=G.save,pl=G.pl,b=BEACONS.find(x=>x.id===s.beacon)||BEACONS[0];
 resetActiveBoss();resetEnemies();clearShots();clearZones();clearTimers();clearMagic();setMusic(null);
 pl.x=b.x+1.6;pl.z=b.z+1.6;pl.y=groundY(pl.x,pl.z);pl.face=Math.atan2(b.x-pl.x,b.z-pl.z)+Math.PI;pl.dead=false;pl.lock=null;pl.buffs={};pl.cds={};pl.iframes=0;pl.burnT=pl.chillT=pl.veilT=0;pl.s={name:'loco',t:0};
 pl.a.curName='';refill();G.cam.yaw=pl.face+Math.PI;G.cam.pitch=.3;camPos.set(pl.x+Math.sin(G.cam.yaw)*6,pl.y+3,pl.z+Math.cos(G.cam.yaw)*6);camLook.set(pl.x,pl.y+1.4,pl.z);
 if(!first)toast('',false,10);G.hurtFlash=0}
G.hooks.rest=b=>{const pl=G.pl;pl.s={name:'rest',t:0};pl.lock=null;refill();resetEnemies();clearShots();clearMagic();pl.burnT=pl.chillT=0;for(const k in G.bosses)if(!G.bosses[k].engaged)resetBoss(G.bosses[k]);
 sfx('heal');openRest({onClose:()=>{pl.s={name:'stand',t:0,dur:.35};play(pl.a,pl.weaponDef.clips.idle,{fade:.4})}})};
G.hooks.travel=id=>{const s=G.save;s.beacon=id;persist();fade(()=>{respawn();G.hooks.rest(BEACONS.find(b=>b.id===id))})};
G.hooks.shop=()=>openShop();
G.hooks.equip=(id,off)=>equip(id,off);
function fade(mid){const f=$('fade');f.style.opacity=1;setTimeout(()=>{mid();setTimeout(()=>f.style.opacity=0,200)},450)}
// kills pay embers (the currency you also level with)
G.hooks.onKill=e=>{onFoeDeath(e);const n=Math.round((e.A?.emb||0)*(e.K||1)*(e.embK||1)*(eqT('charm')?1.25:1));if(!n)return;G.save.embers+=n;number(e.x,e.y+e.h+.3,e.z,'+'+n,'embers');
 for(let i=0;i<6;i++)glow(e.x+(Math.random()-.5)*.6,e.y+.8+Math.random(),e.z+(Math.random()-.5)*.6,C.EMBER,.25,1.1,[(G.pl.x-e.x)*.6,1.5,(G.pl.z-e.z)*.6],.3);persist()};
G.hooks.bossIntro=b=>bossCard(b);
G.hooks.onBossDead=b=>{refreshItems();if(b.id==='warden')setTimeout(()=>say('victory'),7000)};

/* ---------- camera ---------- */
const camPos=new THREE.Vector3(0,8,-10),camLook=new THREE.Vector3(),tmp=new THREE.Vector3(),tmp2=new THREE.Vector3();
function updateCamera(dt,mv){const pl=G.pl,c=G.cam;
 if(mv){const k=settings.sens;c.yaw-=mv.cam.dx*k;c.pitch=clamp(c.pitch+mv.cam.dy*k*(settings.invertY?-1:1),-.35,1.05)}
 const tgt=tmp.set(pl.x,pl.y+1.5,pl.z),L=pl.lock;
 if(L&&!pl.dead){const want=Math.atan2(pl.x-L.x,pl.z-L.z);c.yaw+=angDiff(c.yaw,want)*Math.min(1,dt*5);const dd=Math.hypot(L.x-pl.x,L.z-pl.z);
  const wantP=clamp(.18+(L.h-1.8)*.08+(dd<3?.1:0),.1,.55);c.pitch+=(wantP-c.pitch)*Math.min(1,dt*2)}
 if(c.recenter>0){c.recenter-=dt;c.yaw+=angDiff(c.yaw,pl.face+Math.PI)*Math.min(1,dt*9)}
 // a gentle drift behind the player while running (not while the player steers the camera)
 else if(!L&&mv&&mv.mag>.3&&Math.abs(mv.cam.dx)<1e-4&&pl.s.name==='loco'&&!isTouch)c.yaw+=angDiff(c.yaw,pl.face+Math.PI)*Math.min(1,dt*.6)*Math.abs(Math.sin(angDiff(c.yaw,pl.face+Math.PI)))*.6;
 const big=G.activeBoss&&!G.activeBoss.dead?G.activeBoss.D.scale*.8:0;const dist=(view.portrait?6.4:5.4)+big+(pl.s.name==='rest'?-1.5:0),cp=Math.cos(c.pitch);
 const want=tmp2.set(tgt.x+Math.sin(c.yaw)*cp*dist,tgt.y+Math.sin(c.pitch)*dist,tgt.z+Math.cos(c.yaw)*cp*dist);
 // don't sink into the ground (or the crypt walls' floor)
 for(let i=1;i<=4;i++){const u=i/4,x=lerp(tgt.x,want.x,u),z=lerp(tgt.z,want.z,u),y=lerp(tgt.y,want.y,u),g=groundY(x,z)+.45;if(y<g)want.y+=(g-y)/u*.5}
 want.y=Math.max(want.y,groundY(want.x,want.z)+.5);
 camPos.lerp(want,Math.min(1,dt*12));camLook.lerp(tgt,Math.min(1,dt*14));camera.position.copy(camPos);
 if(G.shake>0&&settings.shake){camera.position.x+=(Math.random()-.5)*G.shake*.5;camera.position.y+=(Math.random()-.5)*G.shake*.5;camera.position.z+=(Math.random()-.5)*G.shake*.5}G.shake=Math.max(0,G.shake-dt*1.6);
 if(L&&!pl.dead){tmp.set(L.x,Math.min(L.y+L.h*.55,pl.y+2.6),L.z);camera.lookAt(camLook.clone().lerp(tmp,.35))}else camera.lookAt(camLook);
 listener.x=camera.position.x;listener.z=camera.position.z;listener.yaw=c.yaw+Math.PI}

/* ---------- pause, menus ---------- */
function togglePause(){if(menuOpen()){closePanel();return}if(!G.playing)return;openPause()}

/* ---------- the frame ---------- */
/* ---------- frame-rate governor ----------
   Measures real frame times in half-second windows. Below ~50 fps it lowers the render resolution (down to half), and raises
   it again in small steps once frames come in on time. If even half resolution can't hold 40 fps for several seconds, it steps
   the graphics preset down once and says so. Paused while the tab is hidden, during long stalls (loading, tab switches), and
   under the test harness's fixed time step. */
export const gov={warm:3,t:0,n:0,fps:60,good:0,floorT:0,wait:0,backoff:4,lastUp:false,settle:0,enabled:true,
 sample(raw){if(this.warm>0)this.warm-=raw;if(document.hidden||raw>.25||window.__fakeDt){this.t=this.n=0;return}this.t+=raw;this.n++;if(this.t<.5)return;
  const avg=this.t/this.n;this.fps=1/avg;this.t=this.n=0;showFps();
  if(!window.__noGov&&G.playing&&!G.paused&&this.warm<=0)this.decide(avg)},
 decide(avg){if(!settings.autoRes||!this.enabled)return;this.wait=Math.max(0,this.wait-.5);
  // the window right after a change still holds the resize itself; judge the one after it
  if(this.settle){this.settle--;return}
  if(avg>1/50){this.good=0;this.wait=Math.max(this.wait,this.backoff);if(view.scale>.5){this.settle=1;setRenderScale(view.scale*Math.max(.8,Math.sqrt((1/55)/avg)));
    // a step up that had to be taken back means that resolution is the limit: wait longer before trying it again
    if(this.lastUp)this.backoff=Math.min(60,this.backoff*2);this.lastUp=false;this.wait=this.backoff}
   else if(avg>1/40&&(this.floorT+=.5)>=6){this.floorT=0;const i=QUALITY_ORDER.indexOf(settings.quality);
    if(i>=0&&i<QUALITY_ORDER.length-1){settings.quality=QUALITY_ORDER[i+1];view.scale=.8;this.settle=1;applySettings();saveSettings();note(`Graphics set to ${settings.quality} to keep the game smooth`)}}}
  else{this.floorT=0;if(avg<1/57&&++this.good>=3&&!this.wait&&view.scale<1){setRenderScale(view.scale+.05);this.good=0;this.lastUp=true;this.settle=1}}}};
function showFps(){if(!settings.fps)return;const el=$('fps');el.textContent=`${Math.round(gov.fps)} fps · ${settings.quality} · ${Math.round(view.scale*100)}% res`}

const clock=new THREE.Clock();let fps=60,lastRegion=null,stepT=0;
function frame(){requestAnimationFrame(frame);const raw=clock.getDelta();let dt=Math.min(raw,.05);if(window.__fakeDt)dt=window.__fakeDt;fps=lerp(fps,1/Math.max(dt,1e-3),.05);gov.sample(raw);
 checkSize();pollPad(menuNav);
 if(take('pause'))togglePause();if(take('menu')&&G.playing)menuOpen()?closePanel():openPause({tab:'equip'});
 G.T+=dt;windU.uTime.value=G.T;lavaU.uTime.value=G.T;grade.uniforms.uTime.value=G.T;
 if(G.playing&&!G.paused)step(dt);else if(!G.playing){G.cam.yaw+=dt*.04;const p=G.pl;titleCam(dt)}
 else if(G.paused&&G.pl)updateCamera(dt,null);
 if(G.camOverride){const o=G.camOverride;camera.position.set(...o.p);camera.lookAt(...o.t)} // test hook
 // atmosphere follows the region you stand in
 const pl=G.pl;const px=pl?pl.x:2.5,pz=pl?pl.z:9;const region=pl?regionAt(px,pz):'hollow';const m=stepMood(region,dt);embMat.color.copy(m.emb);
 if(pl&&G.playing&&region!==lastRegion){if(lastRegion!==null&&region!=='bridge'||!G.save.seenRegions[region])regionTitle(region);lastRegion=region;G.region=region;
  setAmbience(region==='graves'?'marsh':region==='keep'?'fire':'wind');if(!G.activeBoss)setMusic(region==='keep'?'music_keep':region==='crypt'?null:'music_explore')}
 sun.position.set(px+sunDir.x*60,(pl?pl.y:0)+sunDir.y*60,pz+sunDir.z*60);sun.target.position.set(px,pl?pl.y:0,pz);
 updateLights(px,pz,G.T);
 for(let i=0;i<EMB;i++){embPos[i*3+1]+=embVel[i]*dt;embPos[i*3]+=Math.sin(G.T+i)*dt*.3;if(embPos[i*3+1]>16)embPos[i*3+1]=0}embers.position.set(Math.round(px/30)*30,pl?pl.y:0,Math.round(pz/30)*30);embGeo.attributes.position.needsUpdate=true;
 if(dropMesh)dropMesh.material.opacity=.7+Math.sin(G.T*4)*.3;
 for(const k in fogWalls){const f=fogWalls[k];if(f.mesh.material.opacity!==undefined&&!k.endsWith('rubble'))f.mesh.material.opacity=.25+Math.sin(G.T*2+k.length)*.08}
 grade.uniforms.uHurt.value=G.hurtFlash||0;G.hurtFlash=Math.max(0,(G.hurtFlash||0)-dt*1.2);if(pl&&!pl.dead&&pl.hp<maxHp()*.25)grade.uniforms.uHurt.value=Math.max(grade.uniforms.uHurt.value,.35+Math.sin(G.T*4)*.1);
 grade.uniforms.uBox.value+=((G.letterbox||0)-grade.uniforms.uBox.value)*Math.min(1,dt*4);
 if(!qualityOf().post)renderer.render(scene,camera);else composer.render(dt)}

function titleCam(dt){const t=tmp.set(2.5,groundY(2.5,9)+1.6,9);camera.position.set(t.x+Math.sin(G.cam.yaw)*9,t.y+3,t.z+Math.cos(G.cam.yaw)*9);camera.lookAt(t)}

function step(rdt){const pl=G.pl;
 // hitstop freezes the world for a few frames on heavy impacts; a boss's death runs in slow motion
 let dt=rdt;if(G.hitstop>0){G.hitstop-=rdt;dt=rdt*.05}if(G.slowmo>0){G.slowmo-=rdt;dt*=.35}
 const mv=readMove(rdt);
 if(pl.dead){deathT-=rdt;if(deathT<=0){fade(()=>{respawn();updateDrop()})};deathT=deathT<=0?99:deathT}
 // interacting
 const it=nearestInteract();setPrompt(it);if(take('interact')&&it)interact(it);
 // the embers you dropped
 const d=G.save.drop;if(d&&!pl.dead&&Math.hypot(pl.x-d.x,pl.z-d.z)<1.6){G.save.embers+=d.n;note(`Recovered ${d.n} embers`);sfx('pickup');G.save.drop=null;persist();updateDrop()}
 updatePlayer(dt,mv);updateEnemies(dt);updateBosses(dt);updateShots(dt);updateMagic(dt);updateTimers(dt);updateFX(dt);updateWorldItems(G.T,dt);updateArtVisuals(pl,G.T);
 // an active boss fight ends if you leave or die; the boss resets when you respawn
 updateCamera(rdt,mv);updateHUD(rdt)}

/* ---------- start ---------- */
checkSize();applySettings();requestAnimationFrame(frame);

/* ---------- test hooks ---------- */
window.__game={ready:false,G,SPELLS,SCHOOLS,SPELL_FX,startSpell,clearMagic,equip,MODELS,CL,getClip,naturalSpeed,press,input,ARCH,WEAPONS,BEACONS,
 begin:(cls='vanguard',look='')=>begin(newSave(cls,look),false),
 get pl(){return G.pl},get fps(){return fps},
 step:(n,dt=1/30)=>{for(let i=0;i<n;i++)step(dt)},
 tp:(x,z)=>{const p=G.pl;p.x=x;p.z=z;p.y=groundY(x,z);camPos.set(x+3,p.y+3,z+3)},
 camera,renderer,scene,composer,view,gov,gpu,settings,applySettings,play,makeActor,stepActor:null,refreshItems,updateDrop,respawn,openRest,openPause,closePanel};
