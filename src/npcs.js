// People, voice lines, quests, items in the world, beacons, the illusory wall, and the "nearest thing to interact
// with" logic.
import {THREE,scene,glowTex} from './core.js';
import {G,note,toast} from './state.js';
import {makeActor,play,stepActor} from './assets.js';
import {LINES,say,sfx} from './audio.js';
import {groundY,addCircle,BEACONS,PICKUPS,SECRET_WALLS,terrainH} from './world.js';
import {secretMeshes,beaconMeshes} from './props.js';
import {grantItem,grantArt,grantTalisman,persist,ARMOR,TALISMANS} from './progression.js';
import {WEAPONS,OFFHANDS} from './weapons.js';
import {SPELLS,SCHOOLS} from './spells.js';
import {burst,glow,C} from './fx.js';

/* ---------- voice lines (voice/*.mp3; a line without a file still shows its subtitle) ---------- */
Object.assign(LINES,{
 intro:{who:'',file:'voice/narrator_intro.mp3',text:'The bell at Harrow Ford rang for three days after the crown broke. Then it stopped… and the dead got up and started walking north. They buried you at the ford, with the others. The ground didn\'t keep you either.'},
 isolde:{who:'Isolde',file:'voice/isolde.mp3',text:'Easy. Don\'t stand up too fast — the first time, your legs forget how. That fire\'s yours now. When you fall, that\'s where you\'ll wake. The Warden holds the bridge road. Everyone I\'ve sent that way, I\'ve buried twice.'},
 odric:{who:'Odric',file:'voice/odric.mp3',text:'Easy, easy. I\'ve nothing worth killing me for — but plenty worth buying. Flask charges. Whetstones. Prices went up when the dead started walking. Ravagers on the east ridge. Go round… if you\'re the sort who listens.'},
 calder:{who:'Ser Calder',file:'voice/calder.mp3',text:'I swore to hold this bridge. Held it so long I\'ve forgotten which side I was holding it from. Take the oath. Somebody should carry it who can still stand.'},
 wren_ask:{who:'Wren',file:'voice/wren_ask.mp3',text:'Stay back — please. I\'m not one of them. I had a lantern. Dropped it at the chapel when they came up out of the ground. Without it I\'ll never find the ford in the dark. I\'d go myself. I can\'t.'},
 wren_thanks:{who:'Wren',file:'voice/wren_thanks.mp3',text:'You went back for it. Nobody goes back for anything anymore. Here — it was my mother\'s. She\'d want it on someone who\'s still walking.'},
 varn:{who:'Varn',file:'voice/varn.mp3',text:'Going to see the Warden. Don\'t tell me, I can see it on you. I\'ve dug a row for your sort. Fourteen, so far. I keep the last one open. Saves time.'},
 varn_after:{who:'Varn',file:'voice/varn_after.mp3',text:'You came back. Shame — I\'d dug it nice and square. Here. Digger\'s luck. Makes the dead pay what they owe.'},
 warden_intro:{who:'Haldric, the Hollow Warden',file:'voice/warden_intro.mp3',text:'You smell of the ford. Lie back down. I\'ll make it quick… as I did for the others.'},
 warden_death:{who:'Haldric, the Hollow Warden',file:'voice/warden_death.mp3',text:'Then you hold it. See how long you last.'},
 antler_intro:{who:'',file:'voice/antler_intro.mp3',text:'Under the graves, something old still feeds. The drowned have a name for it. They only say it once.'},
 antler_death:{who:'',file:'voice/antler_death.mp3',text:'The marsh goes quiet. For the first time in years, nothing beneath it is hungry.'},
 vael_intro:{who:'Vael, Choir of Cinders',file:'voice/vael_intro.mp3',text:'Another moth at the window. Come in, little thing. The choir sings better with fuel.'},
 vael_death:{who:'Vael, Choir of Cinders',file:'voice/vael_death.mp3',text:'The song goes on… without me. It always did.'},
 oriel_intro:{who:'Oriel, the Pale Oath',file:'voice/oriel_intro.mp3',text:'You broke the wall to reach me. Then you know what an oath is worth. Draw.'},
 oriel_death:{who:'Oriel, the Pale Oath',file:'voice/oriel_death.mp3',text:'Kept it… to the last. Take the blade. Leave the oath.'},
 victory:{who:'',file:'voice/narrator_victory.mp3',text:'The bridge road is open. And somewhere to the north… the bell at Harrow Ford has started ringing again.'},
});

/* ---------- people ---------- */
export const NPCS=[{id:'isolde',name:'Isolde',x:4.6,z:8.5,face:-2.3,clip:'kneel'},{id:'odric',name:'Odric',x:16.2,z:44,face:1.2,clip:'lean'},
 {id:'calder',name:'Ser Calder',x:2.9,z:92,face:-1.2,clip:'sad'},{id:'wren',name:'Wren',x:-9,z:30,face:1.6,clip:'sad'},{id:'varn',name:'Varn',x:6.5,z:140,face:-1.9,clip:'inspect'}];
for(const n of NPCS)addCircle(n.x,n.z,.5);
export function spawnNPCs(){for(const n of NPCS){n.a=makeActor(n.id);n.a.root.position.set(n.x,groundY(n.x,n.z),n.z);n.a.root.rotation.y=n.face;play(n.a,n.clip).time=Math.random()*3}}

/* ---------- items lying in the world: a soft glow you walk up to ---------- */
const items=[];
function itemSprite(x,z,color){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false}));s.scale.setScalar(.9);s.position.set(x,groundY(x,z)+.5,z);scene.add(s);return s}
export function spawnItems(){for(const p of PICKUPS){const m=itemSprite(p.x,p.z,p.item==='spell'?'#9fc4ff':p.item==='weapon'||p.item==='art'||p.item==='armor'||p.item==='offhand'?'#ffd690':p.item==='talisman'?'#ffe6a0':p.item==='core'?'#ff8a3a':'#e8e0c8');items.push({p,m})}
 // Wren's lantern by the chapel
 const lan=new THREE.Group();const g=new THREE.Mesh(new THREE.SphereGeometry(.12,10,8),new THREE.MeshBasicMaterial({color:'#ffd08a'}));
 const cage=new THREE.Mesh(new THREE.CylinderGeometry(.13,.15,.3,6,1,true),new THREE.MeshStandardMaterial({color:'#2b2622',metalness:.7,roughness:.5,wireframe:true}));lan.add(g,cage);
 lan.position.set(-41,terrainH(-41,53)+.2,53);scene.add(lan);items.push({p:{id:'lantern',x:-41,z:53,item:'lantern'},m:lan})}
export function refreshItems(){const s=G.save;for(const it of items){const got=s.picked[it.p.id];it.on=!got&&(it.p.item!=='lantern'||s.npc.wren===1);it.m.visible=it.on}
 const sw=secretMeshes.crypt;if(sw){const open=!!s.opened.crypt;sw.mesh.visible=!open;sw.wall.on=!open}
 for(const b of beaconMeshes){const lit=!!s.lit[b.id];b.sprite.material.opacity=lit?.9:.25;b.light.boost=lit?1:.25}}
export function updateWorldItems(T,dt){const P=G.pl;for(const it of items){
  // distance cull: each glow is a draw call wherever it is on the map
  it.m.visible=!!it.on&&(!P||Math.hypot(it.p.x-P.x,it.p.z-P.z)<70);if(!it.m.visible)continue;it.m.position.y=groundY(it.p.x,it.p.z)+.5+Math.sin(T*2+it.p.x)*.08;if(it.m.isSprite)it.m.material.opacity=.7+Math.sin(T*3+it.p.z)*.25}
 for(const n of NPCS){if(!n.a)continue;const far=Math.hypot(n.x-G.pl.x,n.z-G.pl.z)>60;n.a.root.visible=!far;if(!far)stepActor(n.a,dt,n.a.root.rotation.y)}}

/* ---------- the illusory wall (strike it to reveal the crypt) ---------- */
export function setupBreakables(){G.breakables=[];for(const s of SECRET_WALLS){const b={breakable:true,x:s.x,z:s.z,y:groundY(s.x,s.z),r:s.w/2,h:s.h,dead:false,
  onBreak(){if(b.dead)return;b.dead=true;G.save.opened[s.id]=1;persist();refreshItems();sfx('crumble',{pos:b});burst(s.x,b.y+1.5,s.z,2.5,C.ASH,C.ASH);toast('An illusory wall',false,2200);G.breakables=G.breakables.filter(x=>x!==b)}};
  if(!G.save.opened[s.id])G.breakables.push(b)}}

/* ---------- interactions ---------- */
export function nearestInteract(){const pl=G.pl;if(!pl||pl.dead||pl.s.name!=='loco')return null;let best=null,bd=2.6;
 for(const n of NPCS){const d=Math.hypot(n.x-pl.x,n.z-pl.z);if(d<bd){bd=d;best={kind:'npc',n,label:n.id==='odric'?'Talk · Trade':'Talk'}}}
 for(const b of BEACONS){const d=Math.hypot(b.x-pl.x,b.z-pl.z);if(d<bd){bd=d;best={kind:'beacon',b,label:G.save.lit[b.id]?'Rest':'Light beacon'}}}
 for(const it of items){if(!it.m.visible)continue;const d=Math.hypot(it.p.x-pl.x,it.p.z-pl.z);if(d<Math.min(bd,2)){bd=d;best={kind:'item',it,label:it.p.item==='lantern'?'Take lantern':'Pick up'}}}
 return best}
export function interact(it){const s=G.save,pl=G.pl;if(!it)return;
 if(it.kind==='beacon'){const b=it.b;if(!s.lit[b.id]){s.lit[b.id]=1;sfx('beacon');toast('Beacon Lit',false,2200);refreshItems()}s.beacon=b.id;persist();G.hooks.rest?.(b);return}
 if(it.kind==='item'){const p=it.it.p;s.picked[p.id]=1;sfx('pickup');glow(p.x,groundY(p.x,p.z)+.6,p.z,C.EMBER,1.4,.4,[0,0,0],1.8);
  if(p.item==='lantern')note('Wren\'s lantern. She waits by the road.');else grantItem(p);persist();refreshItems();return}
 const n=it.n;n.a.root.rotation.y=Math.atan2(pl.x-n.x,pl.z-n.z);const T=s.npc.talked;
 switch(n.id){
  case 'wren':if(s.npc.wren===0){say('wren_ask');s.npc.wren=1}else if(s.npc.wren===1&&s.picked.lantern){say('wren_thanks');s.npc.wren=2;grantTalisman('wren')}
   else if(s.npc.wren===2)note('Wren is trimming the lantern wick.');else say('wren_ask');refreshItems();break;
  case 'odric':if(!T.odric){T.odric=1;say('odric',()=>G.hooks.shop?.())}else G.hooks.shop?.();break;
  case 'calder':say('calder');if(!s.npc.calder){s.npc.calder=1;setTimeout(()=>grantArt('riposte'),2500)}break;
  case 'varn':if(s.bosses.warden&&!s.npc.varn){s.npc.varn=1;say('varn_after');setTimeout(()=>grantTalisman('charm'),2500)}else say(s.bosses.warden?'varn_after':'varn');break;
  default:say(n.id)}
 T[n.id]=1;persist()}

/* ---------- Odric's wares ---------- */
// Odric's stock: goods, then arms, spells and trinkets. Each entry: price, how many he has, and what it gives.
const sp=(spell,price)=>({id:'sp_'+spell,kind:'Spell',give:{item:'spell',spell},price,max:1,spell});
const off=(o,price)=>({id:'o_'+o,kind:'Off hand',give:{item:'offhand',o},price,max:1,off:o});
const wp=(w,price)=>({id:'w_'+w,kind:'Weapon',give:{item:'weapon',w},price,max:1,wp:w});
const ar=(armor,price)=>({id:'a_'+armor,kind:'Armour',give:{item:'armor',armor},price,max:1,armor});
const tl=(t,price)=>({id:'t_'+t,kind:'Talisman',give:{item:'talisman',t},price,max:1,tal:t});
export const SHOP=[{id:'flaskShard',kind:'Goods',name:'Flask Shard',desc:'+1 flask charge',price:600,max:2},{id:'shard',kind:'Goods',name:'Smithing Shard',desc:'Upgrades a weapon or catalyst',price:350,max:6},
 {id:'tear',kind:'Goods',name:'Sacred Tear',desc:'Your flask heals more',price:900,max:1},{id:'core',kind:'Goods',name:'Ember Core',desc:'Deepens an art or empowers a spell',price:1400,max:2},
 wp('dagger',500),wp('saber',700),wp('mace',650),wp('hatchet',550),wp('thunderhook',750),wp('longsword',600),
 off('buckler',400),off('kite',700),off('glintwand',500),off('pyreseal',500),off('sacredseal',600),off('stormseal',700),off('bloodseal',800),
 ar('robes',300),ar('leathers',450),ar('sellsword',650),
 sp('glintdart',400),sp('rimeshard',450),sp('repulse',700),sp('umbrallash',500),sp('flametoss',400),sp('cinderbreath',900),sp('mending',500),sp('radiantspear',550),sp('arcbolt',450),sp('thunderstep',700),sp('bloodlash',500),sp('frostnova',800),
 {id:'token',kind:'Talisman',name:'Sellsword\'s Token',desc:'Talisman: +10% damage at full health',price:1200,max:1},
 tl('lens',1100),tl('coal',1100),tl('halo',1100),tl('stormband',1100),tl('bell',1200),tl('clay',900),tl('iron',1300)];
for(const it of SHOP){if(it.spell){const S=SPELLS[it.spell];it.name=S.name;it.desc=`${SCHOOLS[S.school].name} ${SCHOOLS[S.school].family}, tier ${S.tier}. ${S.desc}`}
 else if(it.off){it.name=OFFHANDS[it.off].name;it.desc=OFFHANDS[it.off].desc}else if(it.wp){it.name=WEAPONS[it.wp].name;it.desc=WEAPONS[it.wp].desc}
 else if(it.armor){it.name=ARMOR[it.armor].name;it.desc=ARMOR[it.armor].desc}else if(it.tal){it.name=TALISMANS[it.tal].name;it.desc=TALISMANS[it.tal].desc}}
// an entry is sold out when bought up, or when it is gear or a spell you already own
export function owned(it,s=G.save){return it.spell?!!s.spells[it.spell]:it.off?s.offhands[it.off]!==undefined:it.wp?s.weapons[it.wp]!==undefined:it.armor?!!s.armors[it.armor]:it.tal?!!s.talismans[it.tal]:it.id==='token'?!!s.talismans.token:false}
export function buy(id){const s=G.save,it=SHOP.find(x=>x.id===id);const n=s.bought[id]||0;if(!it||n>=it.max||owned(it)||s.embers<it.price)return false;s.embers-=it.price;s.bought[id]=n+1;
 if(id==='token')grantTalisman('token');else if(it.give)grantItem(it.give);else grantItem({item:id,n:1});persist();return true}
