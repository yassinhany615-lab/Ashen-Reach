// Progression: the save file, attributes and derived stats, leveling, weapon upgrades, arts (skills) and their ranks,
// talismans, items picked up in the world. Data and rules only; menus live in ui.js, art execution in arts.js.
import {G,note} from './state.js';
import {WEAPONS,OFFHANDS,STAFF_CAT} from './weapons.js';
import {SPELLS,SCHOOLS} from './spells.js';

/* ---------- attributes ----------
   Eight, each with a job no other does:
   Vigour health · Mind focus and spell slots · Endurance stamina and equip load · Strength heavy weapons, gravity ·
   Dexterity light weapons, casting speed, parries · Intelligence sorceries · Faith incantations, healing ·
   Arcana blood and shadow, and how fast bleed and frost build */
export const ATTRS={vig:['Vigour','Health'],mnd:['Mind','Focus, spell slots'],end:['Endurance','Stamina, equip load'],str:['Strength','Heavy weapons, equip weight'],
 dex:['Dexterity','Light weapons, casting speed'],int:['Intelligence','Sorceries'],fai:['Faith','Incantations, healing'],arc:['Arcana','Blood and shadow, bleed and frost buildup']};

/* ---------- classes ----------
   A starting direction, not a cage: attributes, equipment and spells can be changed and found later. All start at level 1
   with 84 points spread differently. */
export const CLASSES={
 vanguard:{name:'Vanguard',model:'vanguard',role:'Heavy melee',attrs:{vig:13,mnd:8,end:12,str:15,dex:11,int:8,fai:8,arc:9},weapon:'greatsword',offhand:null,armor:'sellsword',arts:['cleave','warcry'],spells:[],
  blurb:'A greatsword and nothing else. Wide, heavy arcs that stagger and break guards.',strong:'Stagger, reach, guard breaks',weak:'Slow; no magic; leaves openings'},
 knight:{name:'Knight',model:'knight',tint:'#d8dde6',role:'Defensive melee',attrs:{vig:14,mnd:8,end:13,str:13,dex:12,int:8,fai:8,arc:8},weapon:'longsword',offhand:'kite',armor:'oathplate',arts:['riposte'],spells:[],
  blurb:'Longsword, kite shield and plate. Blocks almost anything, parries and punishes.',strong:'Guard, poise, forgiving',weak:'Heavy roll; low damage; no magic'},
 witch:{name:'Ashen Witch',model:'witch',role:'Sorcerer',attrs:{vig:10,mnd:14,end:9,str:8,dex:10,int:16,fai:8,arc:9},weapon:'staff',offhand:null,armor:'robes',arts:['lance','ward'],spells:['glintdart','rimeshard'],
  blurb:'Ember staff and glintstone sorcery. Seeking darts, piercing ice, burning lances from range.',strong:'Range, burst, frost control',weak:'Fragile; focus runs out'},
 pyromancer:{name:'Pyromancer',model:'odric',tint:'#d8b8a0',role:'Fire caster',attrs:{vig:11,mnd:12,end:10,str:11,dex:9,int:8,fai:14,arc:9},weapon:'hatchet',offhand:'pyreseal',armor:'robes',arts:['ashstep'],spells:['flametoss','embermine'],
  blurb:'A burning hatchet and a pyre seal. Fireballs, buried snares and burning ground.',strong:'Area damage, burning, traps',weak:'Fire-hardened foes; close-range risk'},
 paladin:{name:'Paladin',model:'calder',tint:'#f0e2c0',role:'Holy warrior',attrs:{vig:13,mnd:11,end:11,str:13,dex:8,int:8,fai:13,arc:7},weapon:'mace',offhand:'sacredseal',armor:'sellsword',arts:['warcry'],spells:['mending','radiantspear'],
  blurb:'Mace and sacred seal. Heals itself, sears the undead, staggers with every blow.',strong:'Sustain, anti-undead, stagger',weak:'Slow; modest range'},
 assassin:{name:'Assassin',model:'wren',tint:'#9aa0a8',role:'Swift striker',attrs:{vig:10,mnd:10,end:12,str:8,dex:16,int:10,fai:7,arc:11},weapon:'dagger',offhand:'umbralwand',armor:'leathers',arts:['ashstep'],spells:['shadowstep','umbrallash'],
  blurb:'A serrated knife and a shadow wand. Blink behind, cut fast, bleed them, murderous ripostes.',strong:'Speed, crits, bleed, mobility',weak:'Short reach; dies quickly'},
 bloodreaver:{name:'Blood Reaver',model:'varn',tint:'#c09090',role:'Blood berserker',attrs:{vig:13,mnd:10,end:11,str:12,dex:11,int:7,fai:8,arc:12},weapon:'hemoblade',offhand:'bloodseal',armor:'leathers',arts:['cleave'],spells:['bloodlash','crimsonpact'],
  blurb:'A greatblade that bleeds what it cuts, and magic paid for in your own blood.',strong:'Huge bleed, lifesteal, frenzy',weak:'Spends its own health; risky'},
 spellblade:{name:'Spellblade',model:'isolde',tint:'#b8c4e0',role:'Hybrid sword-mage',attrs:{vig:11,mnd:11,end:10,str:9,dex:13,int:14,fai:7,arc:9},weapon:'saber',offhand:'glintwand',armor:'leathers',arts:['ashstep'],spells:['spectraledge','glintdart'],
  blurb:'A glintstone saber in one hand, a wand in the other. Enchanted cuts and darts between them.',strong:'Flexible; melee and range',weak:'Master of neither'},
 rimewarden:{name:'Rimewarden',model:'guard',tint:'#a8c8f0',role:'Frost control',attrs:{vig:13,mnd:10,end:12,str:13,dex:9,int:12,fai:7,arc:8},weapon:'rimeblade',offhand:'glintwand',armor:'rimeplate',arts:['riposte'],spells:['frostnova','rimeshard'],
  blurb:'An ice greatsword and frost sorcery. Novas, piercing shards and frostbite: the fight goes where you let it.',strong:'Control, frostbite, sturdy',weak:'Slow; frost-hardened foes'},
 stormcaller:{name:'Stormcaller',model:'acolyte',tint:'#c8c8a0',role:'Lightning skirmisher',attrs:{vig:10,mnd:12,end:11,str:8,dex:14,int:7,fai:14,arc:8},weapon:'thunderhook',offhand:'stormseal',armor:'leathers',arts:['ashstep'],spells:['arcbolt','thunderstep'],
  blurb:'A humming hook-blade and a storm seal. Chain lightning and dashes through the enemy line.',strong:'Mobility, chains, beats armour',weak:'Low health and poise'},
 gravekeeper:{name:'Gravekeeper',model:'witch',tint:'#9888b0',role:'Shadow summoner',attrs:{vig:11,mnd:13,end:9,str:8,dex:8,int:13,fai:8,arc:14},weapon:'sextonstaff',offhand:null,armor:'robes',arts:['bloom'],spells:['gravecall','hex'],
  blurb:'A sexton\'s crook. Raises the dead to fight for it, and curses what they fight.',strong:'Summons draw foes off you; curses',weak:'Weak alone; slow bolts'},
};

/* ---------- armour ----------
   Absorption (share of each damage kind removed), poise, weight. The total weight against your equip load decides how you
   roll: light (<30%) fast and far, medium (<70%), heavy (<100%) short with brief invulnerability, overloaded worse. */
export const ARMOR={
 rags:{name:'Pilgrim\'s Rags',desc:'Barely armour.',w:1.5,abs:{phys:.04},poise:0},
 robes:{name:'Ashen Robes',desc:'Woven with ash-thread. Light; resists magic and fire a little; focus returns faster.',w:3,abs:{phys:.08,magic:.15,fire:.1,frost:.05},poise:2,fpRegen:.25},
 leathers:{name:'Shadow Leathers',desc:'Dark, quiet leather. Light; some shadow resistance.',w:5,abs:{phys:.13,shadow:.12,blood:.08},poise:6},
 sellsword:{name:'Sellsword Mail',desc:'Mail and padding. Balanced.',w:9,abs:{phys:.2,fire:.08,lightning:.05},poise:14},
 rimeplate:{name:'Rimeguard Plate',desc:'Plate rimed with old frost. Strong against cold; weaker against fire.',w:13,abs:{phys:.25,frost:.35,fire:-.05,magic:.08},poise:22},
 oathplate:{name:'Oathplate',desc:'Full plate. Heavy; high absorption and poise; lightning runs through it.',w:16,abs:{phys:.3,fire:.12,frost:.12,lightning:-.08,magic:.1,holy:.1},poise:30},
 cinderhide:{name:'Cinderhide',desc:'Brute-leather from the keep. Shrugs off fire.',w:8,abs:{phys:.16,fire:.35,blood:.1},poise:12},
 palecloak:{name:'Pale Oath Cloak',desc:'Oriel\'s mantle. Light, with strong holy and shadow resistance.',w:4,abs:{phys:.1,holy:.25,shadow:.25,magic:.12},poise:4},
};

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
 lens:{name:'Glintstone Lens',desc:'Arcane and frost spells +15%.'},
 coal:{name:'Pyre Coal',desc:'Fire spells and burning +15%.'},
 halo:{name:'Pale Halo',desc:'Holy spells +15%, healing +20%.'},
 stormband:{name:'Stormband',desc:'Lightning spells +15%; Thunderstep goes further.'},
 fang:{name:'Leech Fang',desc:'Blood spells cost half the health.'},
 swift:{name:'Swiftcast Ring',desc:'Spells are cast 15% faster.'},
 memory:{name:'Hollow Memory',desc:'One more spell slot.'},
 clay:{name:'Clay Bead',desc:'+25% equip load.'},
 bell:{name:'Shade Bell',desc:'Shadow spells +15%; summoned shades last 50% longer.'},
 iron:{name:'Iron Vow',desc:'+20 poise; guarding costs 15% less stamina.'},
};
const DEF=()=>({v:3,cls:null,look:'',level:1,attrs:null,embers:0,drop:null,beacon:'hollow',lit:{hollow:1},weapons:{},weapon:null,arts:{},slots:[null,null],
 offhands:{},offhand:null,armors:{},armor:'rags',spells:{},attuned:[],spellSel:0,artSel:0,
 talismans:{},tslots:[null,null],shards:0,cores:0,flaskMax:3,tears:0,picked:{},bosses:{},opened:{},npc:{wren:0,talked:{}},bought:{},seenRegions:{},deaths:0});
const KEY='ashen-reach';

export function newSave(cls,look){const s=DEF(),C=CLASSES[cls]||CLASSES.vanguard;s.cls=CLASSES[cls]?cls:'vanguard';s.look=look||'';s.attrs={...C.attrs};s.weapons[C.weapon]=0;s.weapon=C.weapon;
 if(C.offhand){s.offhands[C.offhand]=0;s.offhand=C.offhand}s.armors[C.armor]=1;s.armor=C.armor;
 for(const a of C.arts)s.arts[a]=1;s.slots=[C.arts[0]||null,C.arts[1]||null];for(const sp of C.spells){s.spells[sp]=1;s.attuned.push(sp)}return s}
// v1: the original single-encounter build · v2: before magic schools (five attributes, the shield part of the longsword)
function migrate(o){if(o.v===3)return Object.assign(DEF(),o);
 if(o.v===2){const s=Object.assign(DEF(),o);s.v=3;const a=s.attrs,old=a.arc||8;
  // Arcana used to be the one magic stat: it becomes Intelligence, and feeds Mind
  a.int=old;a.mnd=Math.max(8,Math.round(8+(old-8)*.6));a.fai=8;a.arc=9;
  if(s.weapons.longsword!==undefined){s.offhands.kite=0;if(s.weapon==='longsword')s.offhand='kite'}
  const C=CLASSES[s.cls]||CLASSES.vanguard;s.armors[C.armor]=1;s.armor=C.armor;for(const sp of C.spells){s.spells[sp]=1;s.attuned.push(sp)}return s}
 const cls=o.cls||'vanguard',s=newSave(cls,o.look);s.embers=o.embers||0;s.flaskMax=o.maxFlask||3;s.npc.talked=o.talked||{};
 if(o.wren===2){s.npc.wren=2;s.talismans.wren=1;s.tslots[0]='wren'}else s.npc.wren=o.wren||0;s.picked.lantern=!!o.lantern;
 if(o.oath){s.arts.riposte=1;s.npc.calder=1}if(o.whet)s.shards+=2;
 if(o.bossDead){s.bosses.warden=1;s.weapons.cleaver=0;s.cores+=1;s.arts.sunder=1;s.lit.approach=1}return s}
export function loadSave(){try{const o=JSON.parse(localStorage.getItem(KEY)||'null');return o&&o.cls?migrate(o):null}catch(e){return null}}
export function persist(){try{if(G.save)localStorage.setItem(KEY,JSON.stringify(G.save))}catch(e){}}
export function wipeSave(){try{localStorage.removeItem(KEY)}catch(e){}}

/* ---------- derived numbers ---------- */
const A_=(s,k)=>s.attrs[k]??8;
export function maxHp(s=G.save){return Math.round((80+A_(s,'vig')*6)*(eqT('wren',s)?1.12:1))}
export function maxSt(s=G.save){return 60+A_(s,'end')*3}
export function maxFp(s=G.save){return 30+A_(s,'mnd')*5}
export function spellSlots(s=G.save){return Math.min(7,1+Math.floor(A_(s,'mnd')/6)+(eqT('memory',s)?1:0))}
export function equipLoad(s=G.save){return (25+A_(s,'end')*1.2)*(eqT('clay',s)?1.25:1)}
export function gearWeight(s=G.save){return (WEAPONS[s.weapon]?.w||0)+(s.offhand?OFFHANDS[s.offhand]?.w||0:0)+(ARMOR[s.armor]?.w||0)}
export function loadRatio(s=G.save){return gearWeight(s)/equipLoad(s)}
export function rollClass(s=G.save){const r=loadRatio(s);return r<.3?'light':r<.7?'medium':r<1?'heavy':'over'}
export function castSpeed(s=G.save){return Math.min(1.35,1+Math.max(0,A_(s,'dex')-10)*.01)*(eqT('swift',s)?1.15:1)}
export function armorPoise(s=G.save){return (ARMOR[s.armor]?.poise||0)+(eqT('iron',s)?20:0)}
export function absorb(kind='phys',s=G.save){return ARMOR[s.armor]?.abs?.[kind]??0}
export function flaskHeal(s=G.save){return Math.round(maxHp(s)*(.4+.07*s.tears))}
export function eqT(id,s=G.save){return s.tslots.includes(id)}
const scaleK=(scale,s)=>{let k=1;for(const[a,c]of Object.entries(scale||{}))k+=c*Math.max(0,A_(s,a)-10)/30;return k};
const reqMet=(req,s)=>Object.entries(req||{}).every(([a,v])=>A_(s,a)>=v);
// attack rating: base × upgrade × attribute scaling; a weapon with an element puts part of it into that kind
export function attackRating(id=G.save.weapon,s=G.save){const W=WEAPONS[id],up=s.weapons[id]||0;return Math.round(W.ar*(1+.1*up)*scaleK(W.scale,s)*(reqMet(W.req,s)?1:.6))}
export function weaponParts(id=G.save.weapon,s=G.save){const W=WEAPONS[id],ar=attackRating(id,s);if(!W.elem)return [['phys',ar]];
 const e=W.elem,ek=1+Math.max(0,A_(s,e.stat)-10)*.025;return [['phys',ar*(1-e.part)],[e.kind,ar*e.part*ek]]}
export function meetsReq(id,s=G.save){return reqMet(WEAPONS[id]?.req||OFFHANDS[id]?.req,s)}
// art power uses the better of the weapon's rating and the best casting stat, so any build can use any art
export function artPower(s=G.save){return Math.max(attrPower(s),attackRating(s.weapon,s))}
function attrPower(s){return Math.round(30*(1+Math.max(0,Math.max(A_(s,'int'),A_(s,'fai'),A_(s,'arc'))-8)/18))}

/* ---------- casting ---------- */
// the catalyst that casts spells of a family: the main-hand staff (sorceries) or the off-hand wand / seal
export function catalyst(family,s=G.save){const W=WEAPONS[s.weapon];
 if(W?.caster&&STAFF_CAT[s.weapon]?.family===family)return {id:s.weapon,name:W.name,ar:W.ar,scale:W.scale,up:s.weapons[s.weapon]||0,boost:STAFF_CAT[s.weapon].boost};
 const O=s.offhand&&OFFHANDS[s.offhand];if(O&&O.kind==='catalyst'&&O.family===family)return {id:s.offhand,name:O.name,ar:O.ar,scale:O.scale,up:s.offhands[s.offhand]||0,boost:O.boost};
 return null}
export const hasCatalyst=(s=G.save)=>!!(catalyst('sorcery',s)||catalyst('incantation',s));
const TBOOST={lens:['magic','frost'],coal:['fire'],halo:['holy'],stormband:['lightning'],bell:['shadow']};
// spell power for a spell: catalyst rating × the school's attribute × catalyst and talisman bonuses
export function spellPower(id,s=G.save){const S=SPELLS[id],sc=SCHOOLS[S.school],c=catalyst(sc.family,s);if(!c)return 0;
 let p=c.ar*(1+.1*c.up)*scaleK(c.scale,s)*(1+Math.max(0,A_(s,sc.stat)-10)*.012);
 if(S.school==='gravity')p*=1+Math.max(0,A_(s,'str')-10)*.008;
 p*=c.boost?.[sc.kind]||1;for(const[t,ks]of Object.entries(TBOOST))if(eqT(t,s)&&ks.includes(sc.kind))p*=1.15;return Math.round(p)}
export function healPower(s=G.save){const c=catalyst('incantation',s);return (1+Math.max(0,A_(s,'fai')-10)*.02)*(c?.boost?.heal||1)*(eqT('halo',s)?1.2:1)}
// why a spell can't be cast right now ('' if it can)
export function spellBlock(id,s=G.save){const S=SPELLS[id];if(!S)return 'Unknown spell';const sc=SCHOOLS[S.school];
 if(!catalyst(sc.family,s))return sc.family==='sorcery'?'Needs a staff or wand':'Needs a sacred seal';
 const miss=Object.entries(S.req||{}).filter(([a,v])=>A_(s,a)<v);if(miss.length)return 'Needs '+miss.map(([a,v])=>ATTRS[a][0]+' '+v).join(', ');return ''}
export const statusBuild=(s=G.save)=>1+Math.max(0,A_(s,'arc')-10)*.02;
export function levelCost(lv=G.save.level){return Math.round(70*1.13**(lv-1)+lv*8)}
export const UPGRADE=[{sh:1,em:150},{sh:1,em:300},{sh:2,em:500},{sh:2,em:800},{sh:3,em:1200}];
export const ART_UP=[null,{cores:1},{cores:2}];

export function levelUp(attr){const s=G.save,c=levelCost();if(s.embers<c||(s.attrs[attr]??8)>=40)return false;s.embers-=c;s.level++;s.attrs[attr]=(s.attrs[attr]??8)+1;persist();return true}
export function upgradeWeapon(id){const s=G.save,lv=s.weapons[id]||0,u=UPGRADE[lv];if(!u||s.shards<u.sh||s.embers<u.em)return false;s.shards-=u.sh;s.embers-=u.em;s.weapons[id]=lv+1;persist();return true}
export function upgradeArt(id){const s=G.save,r=s.arts[id],u=ART_UP[r];if(!r||!u||s.cores<u.cores)return false;s.cores-=u.cores;s.arts[id]=r+1;persist();return true}
export function grantArt(id,silent){const s=G.save;if(s.arts[id])return;s.arts[id]=1;const free=s.slots.indexOf(null);if(free>=0)s.slots[free]=id;persist();if(!silent)note('New art: '+ARTS[id].name+'  (assign it at a beacon or in the menu)',4200)}
export function grantWeapon(id,silent){const s=G.save;if(s.weapons[id]!==undefined)return;s.weapons[id]=0;persist();if(!silent)note('New weapon: '+WEAPONS[id].name+(meetsReq(id)?'':'  (needs more '+Object.keys(WEAPONS[id].req).join('/').toUpperCase()+')'),4200)}
export function grantTalisman(id){const s=G.save;if(s.talismans[id])return;s.talismans[id]=1;const free=s.tslots.indexOf(null);if(free>=0)s.tslots[free]=id;persist();note('Talisman: '+TALISMANS[id].name+' — '+TALISMANS[id].desc,4200)}
export function grantSpell(id,silent){const s=G.save;if(s.spells[id])return;s.spells[id]=1;if(s.attuned.length<spellSlots(s))s.attuned.push(id);persist();
 if(!silent)note('New spell: '+SPELLS[id].name+' ('+SCHOOLS[SPELLS[id].school].name+')  — attune it at a beacon',4400)}
export function grantOffhand(id,silent){const s=G.save;if(s.offhands[id]!==undefined)return;s.offhands[id]=0;persist();if(!silent)note('New off-hand: '+OFFHANDS[id].name,4000)}
export function grantArmor(id,silent){const s=G.save;if(s.armors[id])return;s.armors[id]=1;persist();if(!silent)note('New armour: '+ARMOR[id].name,4000)}
export function upgradeSpell(id){const s=G.save;if(s.spells[id]!==1||!SPELLS[id].emp||s.cores<1)return false;s.cores-=1;s.spells[id]=2;persist();return true}
export function upgradeOffhand(id){const s=G.save,lv=s.offhands[id]??-1,u=UPGRADE[lv];if(lv<0||OFFHANDS[id].kind!=='catalyst'||!u||s.shards<u.sh||s.embers<u.em)return false;s.shards-=u.sh;s.embers-=u.em;s.offhands[id]=lv+1;persist();return true}
// an item lying in the world
export function grantItem(p){const s=G.save;
 switch(p.item){case 'shard':s.shards+=p.n;note(`Smithing Shard ×${p.n}  (upgrade weapons at a beacon)`);break;
  case 'core':s.cores+=p.n;note('Ember Core  (deepen an art or empower a spell at a beacon)');break;
  case 'flaskShard':s.flaskMax=Math.min(8,s.flaskMax+1);note('Flask Shard: one more flask charge');if(G.pl)G.pl.flask++;break;
  case 'tear':s.tears++;note('Sacred Tear: your flask heals more');break;
  case 'embers':s.embers+=p.n;note(`${p.n} embers`);break;
  case 'weapon':grantWeapon(p.w);break;
  case 'art':grantArt(p.art);break;
  case 'talisman':grantTalisman(p.t);break
  case 'spell':grantSpell(p.spell);break
  case 'offhand':grantOffhand(p.o);break
  case 'armor':grantArmor(p.armor);break}
 persist()}
