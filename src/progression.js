// Progression: the save file, attributes and derived stats, leveling, weapon upgrades, arts (skills) and their ranks,
// talismans, items picked up in the world. Data and rules only; menus live in ui.js, art execution in arts.js.
import {G,note} from './state.js';
import {WEAPONS} from './weapons.js';

export const CLASSES={
 vanguard:{name:'Vanguard',model:'vanguard',attrs:{vig:12,end:11,str:14,dex:10,arc:8},weapon:'greatsword',arts:['cleave','warcry'],
  blurb:'Greatsword. Wide, heavy arcs that stagger. Starts with Whirling Cleave and War Cry.'},
 witch:{name:'Ashen Witch',model:'witch',attrs:{vig:10,end:10,str:8,dex:10,arc:15},weapon:'staff',arts:['lance','ward'],
  blurb:'Ember staff. Seeking bolts from range. Starts with Cinder Lance and Ashen Ward.'},
};
export const ATTRS={vig:['Vigour','Health'],end:['Endurance','Stamina'],str:['Strength','Heavy weapons'],dex:['Dexterity','Light weapons, parries'],arc:['Arcana','Focus, staves, arts']};

/* ---------- arts (skills) ----------
   Ranks change what the art does, not only its numbers: rank 2 and 3 each add a behaviour. */
export const ARTS={
 cleave:{name:'Whirling Cleave',cat:'Offence',fp:18,cd:6,icon:'⟲',
  ranks:['Spin with the blade, cutting everything around you twice.','The second turn throws a ring of embers outward.','Embers set the cut foes burning.']},
 sunder:{name:'Leaping Sunder',cat:'Offence',fp:26,cd:10,icon:'⤓',
  ranks:['Leap at your target and split the ground where you land.','The landing shockwave reaches further and breaks guards.','The split ground burns for a few seconds.']},
 lance:{name:'Cinder Lance',cat:'Offence',fp:22,cd:5,icon:'➶',
  ranks:['Hurl a line of fire that pierces every foe in its path.','The lance leaves foes burning.','The lance detonates where it ends.']},
 bloom:{name:'Gravebloom',cat:'Offence',fp:30,cd:12,icon:'✿',
  ranks:['Grave-light erupts in three blooms around your target, chilling (slowing) what it hits.','Five blooms.','Blooms pull foes toward their centre before bursting.']},
 ward:{name:'Ashen Ward',cat:'Defence',fp:20,cd:18,icon:'◈',
  ranks:['A ward of ash takes half of every blow for 7 seconds.','Stamina recovers faster while the ward holds.','When the ward ends it bursts, pushing foes back.']},
 riposte:{name:'Riposte Stance',cat:'Defence',fp:14,cd:8,icon:'⚔',
  ranks:['Brace for 1.2 s: the next melee blow is turned aside and answered with a counter-cut.','The stance lasts longer and the counter staggers.','A successful counter refunds the focus spent.']},
 ashstep:{name:'Ashstep',cat:'Utility',fp:10,cd:3,icon:'≫',
  ranks:['Vanish and reappear several metres ahead, untouchable in between.','Leave a cinder in your place that bursts a moment later.','Ashstep recharges faster and refunds stamina.']},
 warcry:{name:'War Cry',cat:'Utility',fp:16,cd:25,icon:'✸',
  ranks:['Roar: +20% damage and stronger poise for 14 s.','The roar staggers lesser foes nearby.','The roar also restores some health.']},
};
export const TALISMANS={
 wren:{name:'Wren\'s Ring',desc:'+12% maximum health. Her mother\'s.'},
 bead:{name:'Ember Bead',desc:'Focus recovers twice as fast.'},
 charm:{name:'Gravedigger\'s Charm',desc:'+25% embers from the dead.'},
 token:{name:'Sellsword\'s Token',desc:'+10% damage while your health is full.'},
};

const DEF=()=>({v:2,cls:null,look:'',level:1,attrs:null,embers:0,drop:null,beacon:'hollow',lit:{hollow:1},weapons:{},weapon:null,arts:{},slots:[null,null],
 talismans:{},tslots:[null,null],shards:0,cores:0,flaskMax:3,tears:0,picked:{},bosses:{},opened:{},npc:{wren:0,talked:{}},bought:{},seenRegions:{},deaths:0});
const KEY='ashen-reach';

export function newSave(cls,look){const s=DEF(),C=CLASSES[cls];s.cls=cls;s.look=look||'';s.attrs={...C.attrs};s.weapons[C.weapon]=0;s.weapon=C.weapon;
 for(const a of C.arts)s.arts[a]=1;s.slots=[...C.arts];return s}
// version 1 saves (the original single-encounter build) are carried over
function migrate(o){if(o.v===2)return Object.assign(DEF(),o);
 const cls=o.cls||'vanguard',s=newSave(cls,o.look);s.embers=o.embers||0;s.flaskMax=o.maxFlask||3;s.npc.talked=o.talked||{};
 if(o.wren===2){s.npc.wren=2;s.talismans.wren=1;s.tslots[0]='wren'}else s.npc.wren=o.wren||0;s.picked.lantern=!!o.lantern;
 if(o.oath){s.arts.riposte=1;s.npc.calder=1}if(o.whet)s.shards+=2;
 if(o.bossDead){s.bosses.warden=1;s.weapons.cleaver=0;s.cores+=1;s.arts.sunder=1;s.lit.approach=1}return s}
export function loadSave(){try{const o=JSON.parse(localStorage.getItem(KEY)||'null');return o&&o.cls?migrate(o):null}catch(e){return null}}
export function persist(){try{if(G.save)localStorage.setItem(KEY,JSON.stringify(G.save))}catch(e){}}
export function wipeSave(){try{localStorage.removeItem(KEY)}catch(e){}}

/* ---------- derived numbers ---------- */
export function maxHp(s=G.save){return Math.round((80+s.attrs.vig*6)*(eqT('wren',s)?1.12:1))}
export function maxSt(s=G.save){return 60+s.attrs.end*3}
export function maxFp(s=G.save){return 40+s.attrs.arc*4}
export function flaskHeal(s=G.save){return Math.round(maxHp(s)*(.4+.07*s.tears))}
export function eqT(id,s=G.save){return s.tslots.includes(id)}
// attack rating: base × upgrade × attribute scaling
export function attackRating(id=G.save.weapon,s=G.save){const W=WEAPONS[id],up=s.weapons[id]||0;let k=1;for(const[a,c]of Object.entries(W.scale))k+=c*Math.max(0,s.attrs[a]-10)/30;
 const req=Object.entries(W.req||{}).some(([a,v])=>s.attrs[a]<v);return Math.round(W.ar*(1+.1*up)*k*(req?.6:1))}
export function meetsReq(id,s=G.save){return Object.entries(WEAPONS[id].req||{}).every(([a,v])=>s.attrs[a]>=v)}
// art power uses the better of the weapon's rating and arcana, so either build can use any art
export function artPower(s=G.save){return Math.max(attrPower(s),attackRating(s.weapon,s))}
function attrPower(s){return Math.round(30*(1+Math.max(0,s.attrs.arc-8)/18))}
export function levelCost(lv=G.save.level){return Math.round(70*1.13**(lv-1)+lv*8)}
export const UPGRADE=[{sh:1,em:150},{sh:1,em:300},{sh:2,em:500},{sh:2,em:800},{sh:3,em:1200}];
export const ART_UP=[null,{cores:1},{cores:2}];

export function levelUp(attr){const s=G.save,c=levelCost();if(s.embers<c||s.attrs[attr]>=40)return false;s.embers-=c;s.level++;s.attrs[attr]++;persist();return true}
export function upgradeWeapon(id){const s=G.save,lv=s.weapons[id]||0,u=UPGRADE[lv];if(!u||s.shards<u.sh||s.embers<u.em)return false;s.shards-=u.sh;s.embers-=u.em;s.weapons[id]=lv+1;persist();return true}
export function upgradeArt(id){const s=G.save,r=s.arts[id],u=ART_UP[r];if(!r||!u||s.cores<u.cores)return false;s.cores-=u.cores;s.arts[id]=r+1;persist();return true}
export function grantArt(id,silent){const s=G.save;if(s.arts[id])return;s.arts[id]=1;const free=s.slots.indexOf(null);if(free>=0)s.slots[free]=id;persist();if(!silent)note('New art: '+ARTS[id].name+'  (assign it at a beacon or in the menu)',4200)}
export function grantWeapon(id,silent){const s=G.save;if(s.weapons[id]!==undefined)return;s.weapons[id]=0;persist();if(!silent)note('New weapon: '+WEAPONS[id].name+(meetsReq(id)?'':'  (needs more '+Object.keys(WEAPONS[id].req).join('/').toUpperCase()+')'),4200)}
export function grantTalisman(id){const s=G.save;if(s.talismans[id])return;s.talismans[id]=1;const free=s.tslots.indexOf(null);if(free>=0)s.tslots[free]=id;persist();note('Talisman: '+TALISMANS[id].name+' — '+TALISMANS[id].desc,4200)}
// an item lying in the world
export function grantItem(p){const s=G.save;
 switch(p.item){case 'shard':s.shards+=p.n;note(`Smithing Shard ×${p.n}  (upgrade weapons at a beacon)`);break;
  case 'core':s.cores+=p.n;note('Ember Core  (deepen an art at a beacon)');break;
  case 'flaskShard':s.flaskMax=Math.min(8,s.flaskMax+1);note('Flask Shard: one more flask charge');if(G.pl)G.pl.flask++;break;
  case 'tear':s.tears++;note('Sacred Tear: your flask heals more');break;
  case 'embers':s.embers+=p.n;note(`${p.n} embers`);break;
  case 'weapon':grantWeapon(p.w);break;
  case 'art':grantArt(p.art);break;
  case 'talisman':grantTalisman(p.t);break}
 persist()}
