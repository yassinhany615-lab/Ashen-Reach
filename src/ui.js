// Interface: the HUD (bars, embers and level progress, flask, arts with cooldowns, boss bar, lock reticle, prompts,
// region titles), and the menus (rest, level up, equipment, arts, travel, shop, pause, settings). Menus are plain DOM;
// a controller moves focus with the D-pad, ✕ selects and ○ goes back.
import {THREE,camera,view,applyQuality,renderer,sun,grade,QUALITY,QUALITY_ORDER,qualityOf} from './core.js';
import {G,note} from './state.js';
import {$,isTouch} from './util.js';
import {CLASSES,ATTRS,ARTS,ARMOR,TALISMANS,maxHp,maxSt,maxFp,flaskHeal,attackRating,artPower,levelCost,levelUp,UPGRADE,ART_UP,upgradeWeapon,upgradeArt,meetsReq,persist,wipeSave,
 spellSlots,equipLoad,gearWeight,loadRatio,rollClass,castSpeed,armorPoise,absorb,spellPower,spellBlock,hasCatalyst,upgradeSpell,upgradeOffhand,weaponParts} from './progression.js';
import {WEAPONS,OFFHANDS} from './weapons.js';
import {SPELLS,SCHOOLS} from './spells.js';
import {selectedSpell,hpCost} from './magic.js';
import {selectedArt} from './player.js';
import {BEACONS,REGION_NAMES} from './world.js';
import {SHOP,buy,owned} from './npcs.js';
import {audioState,setMusicVolume,stopVoice,sfx} from './audio.js';
import {GP,clearPresses,releaseMouse} from './input.js';
import {cooldownOf} from './arts.js';

const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const DEFAULTS=()=>({quality:view.quality,autoRes:true,fps:false,voice:true,music:.55,sens:1,invertY:false,shake:true});
export const settings=(()=>{try{const s=Object.assign(DEFAULTS(),JSON.parse(localStorage.getItem('ashen-reach-settings')||'{}'));if(!QUALITY[s.quality])s.quality=view.quality;return s}catch(e){return DEFAULTS()}})();
export function saveSettings(){try{localStorage.setItem('ashen-reach-settings',JSON.stringify(settings))}catch(e){}}
export function applySettings(){view.quality=settings.quality;if(!settings.autoRes)view.scale=1;applyQuality();const q=qualityOf();renderer.shadowMap.enabled=q.shadows;sun.castShadow=q.shadows;
 audioState.voice=settings.voice;setMusicVolume(settings.music);G.hooks.grass?.(q.grass);$('fps').style.display=settings.fps?'block':'none'}

/* ---------- notes, toasts, region titles ---------- */
let noteT=0,toastT=0,titleT=0;
G.hooks.note=(t,ms=2600)=>{const n=$('note');n.textContent=t;n.style.opacity=1;clearTimeout(noteT);noteT=setTimeout(()=>n.style.opacity=0,ms)};
// centre-column items give their space back once faded, so the column doesn't keep empty gaps
const fadeOut=(n,after)=>{n.style.opacity=0;return setTimeout(()=>{if(n.style.opacity==='0')n.innerHTML=''},after)};
let clrT=0,clrR=0,clrB=0;
G.hooks.toast=(t,red,ms=2600)=>{const n=$('toast');clearTimeout(clrT);n.textContent=t;n.classList.toggle('red',!!red);n.style.opacity=1;clearTimeout(toastT);toastT=setTimeout(()=>{clrT=fadeOut(n,900)},ms)};
export function regionTitle(id){if(G.letterbox)return; // a boss card is showing: don't stack the region name on it
 const n=$('region');n.innerHTML=`<small>${G.save.seenRegions[id]?'':'Discovered'}</small>${esc(REGION_NAMES[id])}`;clearTimeout(clrR);n.style.opacity=1;clearTimeout(titleT);titleT=setTimeout(()=>{clrR=fadeOut(n,1300)},3200);
 if(!G.save.seenRegions[id]){G.save.seenRegions[id]=1;persist()}}
// boss introductions: a title card and black bars
export function bossCard(b){const n=$('bosscard'),r=$('region');clearTimeout(titleT);r.style.opacity=0;r.innerHTML='';clearTimeout(clrB);n.innerHTML=`<small>${b.id==='oriel'?'Hidden':'Boss'}</small>${esc(b.D.name)}`;n.style.opacity=1;G.letterbox=1;setTimeout(()=>{clrB=fadeOut(n,1300);G.letterbox=0},3000)}

/* ---------- HUD ---------- */
const V=new THREE.Vector3();let lastEm=-1,lastLvl=-1;
export function updateHUD(dt){const pl=G.pl,s=G.save;if(!pl)return;
 const mh=maxHp(),ms=maxSt(),mf=maxFp();
 // bars widen a little as the pools grow (soulslike convention), within limits
 $('hp').style.setProperty('--w',Math.min(1,.55+mh/900));$('st').style.setProperty('--w',Math.min(1,.45+ms/600));$('fp').style.setProperty('--w',Math.min(1,.4+mf/500));
 $('hpi').style.transform=`scaleX(${Math.max(0,pl.hp/mh)})`;$('sti').style.transform=`scaleX(${Math.max(0,pl.st/ms)})`;$('fpi').style.transform=`scaleX(${Math.max(0,pl.fp/mf)})`;
 // the trailing "damage taken" ghost on the health bar
 pl.hpGhost=pl.hpGhost===undefined?pl.hp:pl.hpGhost>pl.hp?Math.max(pl.hp,pl.hpGhost-mh*dt*.35):pl.hp;$('hpg').style.transform=`scaleX(${Math.max(0,pl.hpGhost/mh)})`;
 $('hpn').textContent=Math.ceil(pl.hp)+' / '+mh;
 $('fl').textContent=pl.flask;$('flk').classList.toggle('empty',pl.flask<=0);
 if(s.embers!==lastEm||s.level!==lastLvl){lastEm=s.embers;lastLvl=s.level;const c=levelCost();$('em').textContent=s.embers;$('lv').textContent=s.level;
  $('xpi').style.transform=`scaleX(${Math.min(1,s.embers/c)})`;$('xp').classList.toggle('ready',s.embers>=c);$('xpn').textContent=s.embers>=c?'Level up at a beacon':`${c-s.embers} to level ${s.level+1}`}
 // buffs
 const B=[];for(const[k,ic,cls]of BUFFS)if(pl.buffs[k]>0)B.push(`<span class="buff ${cls}">${ic} ${Math.ceil(pl.buffs[k])}</span>`);if(pl.burnT>0)B.push('<span class="buff fire">🜂</span>');if(pl.chillT>0)B.push('<span class="buff frost">❄</span>');
 const bh=B.join('');if($('buffs').innerHTML!==bh)$('buffs').innerHTML=bh;
 // arts with cooldowns
 // with a catalyst and a spell attuned, slot 1 is the chosen spell and slot 2 the chosen art; otherwise the two art slots
 const sp=hasCatalyst()&&selectedSpell(),SL=s.attuned.filter(Boolean),AL=s.slots.filter(Boolean);document.body.classList.toggle('caster',!!sp);
 for(let i=0;i<2;i++){const el=$('art'+i),btn=$('bS'+(i+1));let icon,name,frac=0,ready=true,col='',cost='',more='';
  if(i===0&&sp){const S=SPELLS[sp],cd=pl.cds['sp_'+sp]||0;icon=S.icon;name=S.name;frac=S.cd?cd/S.cd:0;ready=cd<=0&&pl.fp>=S.fp&&!spellBlock(sp);col=SCHOOLS[S.school].css;cost=S.fp+(S.hp?' · ♥':'');more=SL.length>1?(SL.indexOf(sp)+1)+'/'+SL.length:''}
  else{const id=sp?selectedArt():s.slots[i];if(!id){el.style.display='none';if(btn){btn.firstChild.textContent='—';btn.classList.add('low')}continue}
   const A=ARTS[id],cd=pl.cds[id]||0,tot=cooldownOf(id,s.arts[id]);icon=A.icon;name=A.name;frac=tot?cd/tot:0;ready=cd<=0&&pl.fp>=A.fp;cost=A.fp;more=sp&&AL.length>1?(AL.indexOf(id)+1)+'/'+AL.length:''}
  el.style.display='';el.querySelector('i').textContent=icon;el.querySelector('b').textContent=name;el.querySelector('em').textContent=cost+(more?'  '+more:'');el.style.setProperty('--cd',frac);el.style.setProperty('--sc',col||'var(--gold)');el.classList.toggle('low',!ready);
  if(btn){btn.firstChild.textContent=icon+' '+name.split(' ').pop();btn.style.setProperty('--cd',frac);btn.style.setProperty('--sc',col||'');btn.classList.toggle('low',!ready)}}
 $('bCyS')&&($('bCyS').style.display=sp&&SL.length>1?'':'none');$('bCyA')&&($('bCyA').style.display=sp&&AL.length>1?'':'none');
 // boss bar
 const b=G.activeBoss;$('boss').style.display=b&&!b.dead?'block':'none';document.body.classList.toggle('bossOn',!!(b&&!b.dead));if(b&&!b.dead){$('bossn').textContent=b.D.name;$('bhp').style.transform=`scaleX(${b.hp/b.maxHp})`;
  b.hpGhost=b.hpGhost===undefined||b.hpGhost<b.hp?b.hp:Math.max(b.hp,b.hpGhost-b.maxHp*dt*.15);$('bhg').style.transform=`scaleX(${b.hpGhost/b.maxHp})`}
 // lock reticle
 const L=pl.lock,ret=$('lock');if(L&&!L.dead){V.set(L.x,L.y+L.h*.62,L.z).project(camera);if(V.z<1){ret.style.display='block';ret.style.transform=`translate(${(V.x*.5+.5)*view.w}px,${(-V.y*.5+.5)*view.h}px)`;ret.classList.toggle('open',L.ripT>0)}else ret.style.display='none'}else ret.style.display='none';
 // small health bars over hurt enemies near the player
 enemyBars()}
const bars=[];function enemyBars(){const pl=G.pl,list=[];for(const e of G.enemies){if(e.dead||!e.a.root.visible||e.hp>=e.maxHp&&e!==pl.lock)continue;const d=Math.hypot(e.x-pl.x,e.z-pl.z);if(d<16)list.push(e)}
 while(bars.length<list.length){const el=document.createElement('div');el.className='ebar';el.innerHTML='<i></i>';$('ebars').append(el);bars.push(el)}
 for(let i=0;i<bars.length;i++){const el=bars[i],e=list[i];if(!e){el.style.display='none';continue}V.set(e.x,e.y+e.h+.25,e.z).project(camera);if(V.z>1){el.style.display='none';continue}
  el.style.display='block';el.style.transform=`translate(${(V.x*.5+.5)*view.w}px,${(-V.y*.5+.5)*view.h}px)`;el.firstChild.style.transform=`scaleX(${e.hp/e.maxHp})`;el.classList.toggle('open',e.ripT>0)}}
export function setPrompt(it){const b=$('bI'),k=$('prompt');if(!it){b.style.display='none';k.style.display='none';return}
 if(isTouch&&!GP.on){b.style.display='grid';b.textContent=it.label}else{k.style.display='block';k.innerHTML=`<kbd>${GP.on?'✕':'E'}</kbd> ${esc(it.label)}`}}

/* ---------- panels ---------- */
let panel=null;
export const menuOpen=()=>!!panel;
function open(id,html,opts={}){panel={id,opts};const p=$('panel');p.innerHTML=html;$('ov').style.display='grid';G.paused=true;releaseMouse();clearPresses();focusFirst();document.body.classList.add('menu')}
export function closePanel(){if(!panel)return;const o=panel.opts;panel=null;$('ov').style.display='none';G.paused=false;clearPresses();document.body.classList.remove('menu');o.onClose?.()}
function rerender(){if(!panel)return;const f=document.activeElement?.dataset?.k;MENUS[panel.id]?.(panel.opts,true);const el=f&&$('panel').querySelector(`[data-k="${f}"]`);(el||null)?.focus();if(!el)focusFirst()}
function focusFirst(){const b=$('panel').querySelector('button:not(:disabled)');b?.focus({preventScroll:true})}
const tabs=(cur,list)=>`<div class="tabs">${list.map(([k,n])=>`<button data-tab="${k}" data-k="tab-${k}" class="${cur===k?'on':''}">${n}</button>`).join('')}</div>`;
$('panel').addEventListener('click',e=>{const b=e.target.closest('button');if(!b||b.disabled||!panel)return;sfx('pickup',{vol:.25,rate:1.6});
 if(b.dataset.tab){panel.opts.tab=b.dataset.tab;rerender();return}const a=b.dataset.a;if(a&&ACTS[a])ACTS[a](b.dataset.v,b);});

const BUFFS=[['warcry','✸',''],['ward','◈','ward'],['edge','⚔','arcane'],['static','↯','lightning'],['pact','♥','blood'],['winter','❅','frost'],['regen','✚','holy'],['ambush','⇝','shadow']];
const stat=(n,v,cls='')=>`<div class="st ${cls}"><span>${n}</span><b>${v}</b></div>`;
const MENUS={
 rest(o){const t=o.tab||'level',s=G.save,where=BEACONS.find(b=>b.id===s.beacon)?.name||'';
  let h=`<h2 class="fell">${esc(where)}</h2><small class="sub">You rest. Health and flasks are restored. The dead return to their posts.</small>`+tabs(t,[['level','Level Up'],['equip','Equipment'],['spells','Spells'],['arts','Arts'],['travel','Travel']]);
  h+=t==='level'?levelHTML():t==='equip'?equipHTML(true):t==='spells'?spellsHTML(true):t==='arts'?artsHTML(true):travelHTML();
  h+=`<div class="row end"><button data-a="leave" data-k="leave">Stand up</button></div>`;open('rest',h,o)},
 pause(o){const t=o.tab||'status';let h=`<h2 class="fell">Paused</h2>`+tabs(t,[['status','Status'],['equip','Equipment'],['spells','Spells'],['arts','Arts'],['settings','Settings'],['help','Controls']]);
  h+=t==='status'?statusHTML():t==='equip'?equipHTML(false):t==='spells'?spellsHTML(false):t==='arts'?artsHTML(false):t==='settings'?settingsHTML():helpHTML();
  h+=`<div class="row end"><button data-a="resume" data-k="resume">Resume</button></div>`;open('pause',h,o)},
 shop(o){const s=G.save;let h=`<h2 class="fell">Odric's Wares</h2><small class="sub">He sells to the dead. He just charges them more. · Embers: <b>${s.embers}</b></small>`;
  let kind='';for(const it of SHOP){const n=s.bought[it.id]||0,have=owned(it),left=have?0:it.max-n;if(it.kind!==kind){kind=it.kind;h+=`<h3>${esc(kind==='Goods'?'Goods':kind+'s')}</h3>`}
   h+=`<div class="row"><span>${esc(it.name)}${it.spell?` <em class="cat" style="color:${SCHOOLS[SPELLS[it.spell].school].css}">${SPELLS[it.spell].icon}</em>`:''}<br><small>${esc(it.desc)} · ${have?'owned':left>0?left+' left':'sold out'}</small></span><button data-a="buy" data-v="${it.id}" data-k="buy-${it.id}" ${left<=0||s.embers<it.price?'disabled':''}>${it.price} embers</button></div>`}
  h+=`<div class="row end"><button data-a="leaveShop" data-k="leave">Leave</button></div>`;open('shop',h,o)},
};
const ROLLN={light:'Light roll',medium:'Medium roll',heavy:'Heavy roll',over:'Overloaded'};
const KINDS=[['phys','Physical'],['magic','Arcane'],['frost','Frost'],['fire','Fire'],['lightning','Lightning'],['holy','Holy'],['shadow','Shadow'],['blood','Blood']];
const bestSpellPower=()=>Math.round(Math.max(0,...Object.keys(G.save.spells).map(id=>spellPower(id))));
const reqText=req=>Object.entries(req||{}).map(([a,v])=>ATTRS[a][0].slice(0,3).toUpperCase()+' '+v).join(', ');
function statusHTML(){const s=G.save,W=WEAPONS[s.weapon],C0=CLASSES[s.cls];const parts=weaponParts().map(([k,v])=>`${Math.round(v)} ${KINDS.find(x=>x[0]===k)?.[1].toLowerCase()||k}`).join(' + ');
 return `<small class="sub">${esc(C0?.name||'')} · ${esc(C0?.role||'')}</small><div class="grid2">${stat('Level',s.level)}${stat('Embers',s.embers)}${stat('Health',maxHp())}${stat('Stamina',maxSt())}${stat('Focus',maxFp())}${stat('Flask',`${s.flaskMax} × ${flaskHeal()} hp`)}
 ${stat('Weapon',`${esc(W.name)} +${s.weapons[s.weapon]}`)}${stat('Attack',`${attackRating()}<small> (${parts})</small>`)}${stat('Spell power',hasCatalyst()?bestSpellPower():'—')}${stat('Art power',artPower())}
 ${stat('Equip load',`${gearWeight().toFixed(1)} / ${equipLoad().toFixed(0)}`)}${stat('Roll',ROLLN[rollClass()])}${stat('Poise',armorPoise())}${stat('Cast speed',Math.round(castSpeed()*100)+'%')}${stat('Spell slots',spellSlots())}${stat('Shards · Cores',`${s.shards} · ${s.cores}`)}</div>
 <h3>Attributes</h3><div class="grid2">${Object.entries(ATTRS).map(([k,[n,d]])=>stat(n,s.attrs[k])).join('')}</div>
 <h3>Damage absorbed</h3><div class="grid2">${KINDS.map(([k,n])=>stat(n,Math.round(absorb(k)*100)+'%')).join('')}</div>
 <small class="sub">Bosses felled: ${Object.keys(s.bosses).length} of 4 · Beacons lit: ${Object.keys(s.lit).length} of ${BEACONS.length} · Spells known: ${Object.keys(s.spells).length} of ${Object.keys(SPELLS).length}</small>`}
// what one more point in an attribute changes, measured rather than guessed
function preview(k){const s=G.save,m=()=>({Health:maxHp(),Stamina:maxSt(),Focus:maxFp(),'Spell slots':spellSlots(),'Equip load':Math.round(equipLoad()),Attack:attackRating(),'Spell power':bestSpellPower(),'Cast speed':Math.round(castSpeed()*100)+'%','Art power':artPower()});
 const a=m();s.attrs[k]++;const b=m();s.attrs[k]--;const ch=Object.keys(a).filter(n=>a[n]!==b[n]).map(n=>`${n} ${a[n]}→${b[n]}`);
 if(k==='arc')ch.push('bleed and frost buildup +2%');return ch.join(' · ')||'no change for your current gear'}
function levelHTML(){const s=G.save,c=levelCost();let h=`<div class="row"><span>Level <b>${s.level}</b> · next costs <b>${c}</b> embers<br><small>You have ${s.embers}. Each attribute goes up to 40.</small></span></div>`;
 for(const [k,[n,d]] of Object.entries(ATTRS)){
  h+=`<div class="row"><span>${n} <b>${s.attrs[k]}</b><br><small>${d} · ${preview(k)}</small></span><button data-a="lvl" data-v="${k}" data-k="lvl-${k}" ${s.embers<c||s.attrs[k]>=40?'disabled':''}>+1</button></div>`}
 return h}
function equipHTML(atBeacon){const s=G.save,W0=WEAPONS[s.weapon];
 let h=`<small class="sub">Load <b>${gearWeight().toFixed(1)} / ${equipLoad().toFixed(0)}</b> · ${ROLLN[rollClass()]}${rollClass()==='light'?' (farther, longer invulnerability)':rollClass()==='heavy'?' (short, costly)':rollClass()==='over'?' (barely a stumble — carry less)':''}</small><h3>Weapons</h3>`;
 for(const [id,up] of Object.entries(s.weapons)){const W=WEAPONS[id],eq=s.weapon===id,u=UPGRADE[up],ok=meetsReq(id);
  h+=`<div class="row"><span>${esc(W.name)} <b>+${up}</b>${eq?' <em>equipped</em>':''} <em class="cat">${esc(W.cat||'')} · ${W.hands===2?'two hands':'one hand'} · ${W.w}</em><br><small>${esc(W.desc)} · Attack ${attackRating(id)}${ok?'':` · <span class="warn">needs ${reqText(W.req)}</span>`}</small></span><span class="btns">
  ${eq?'':`<button data-a="equip" data-v="${id}" data-k="eq-${id}">Equip</button>`}
  ${atBeacon&&u?`<button data-a="upW" data-v="${id}" data-k="up-${id}" ${s.shards<u.sh||s.embers<u.em?'disabled':''}>+${up+1}: ${u.sh} shard${u.sh>1?'s':''}, ${u.em}</button>`:''}</span></div>`}
 h+=`<h3>Off hand <small>${W0.hands===2?'(your weapon takes both hands)':''}</small></h3>`;const offs=Object.keys(s.offhands);if(!offs.length)h+='<small class="sub">Nothing yet. Shields, wands and seals are sold and found.</small>';
 for(const id of offs){const O=OFFHANDS[id],eq=s.offhand===id,up=s.offhands[id]||0,u=O.kind==='catalyst'?UPGRADE[up]:null,ok=meetsReq(id);
  h+=`<div class="row"><span>${esc(O.name)}${O.kind==='catalyst'?` <b>+${up}</b>`:''}${eq?' <em>equipped</em>':''} <em class="cat">${O.kind==='shield'?'Shield':O.family==='sorcery'?'Wand · sorceries':'Seal · incantations'} · ${O.w}</em><br><small>${esc(O.desc)}${O.kind==='shield'?` · blocks ${Math.round(O.guard.absorb*100)}%`:''}${ok?'':` · <span class="warn">needs ${reqText(O.req)}</span>`}</small></span><span class="btns">
  <button data-a="off" data-v="${id}" data-k="off-${id}" ${W0.hands===2?'disabled':''}>${eq?'Remove':'Equip'}</button>
  ${atBeacon&&u?`<button data-a="upO" data-v="${id}" data-k="upo-${id}" ${s.shards<u.sh||s.embers<u.em?'disabled':''}>+${up+1}: ${u.sh} shard${u.sh>1?'s':''}, ${u.em}</button>`:''}</span></div>`}
 h+='<h3>Armour</h3>';
 for(const id of Object.keys(s.armors)){const A=ARMOR[id],eq=s.armor===id;const ab=Object.entries(A.abs).map(([k,v])=>`${KINDS.find(x=>x[0]===k)?.[1]||k} ${v>0?'':''}${Math.round(v*100)}%`).join(', ');
  h+=`<div class="row"><span>${esc(A.name)}${eq?' <em>worn</em>':''} <em class="cat">weight ${A.w} · poise ${A.poise}</em><br><small>${esc(A.desc)} · ${ab}</small></span>${eq?'':`<button data-a="armor" data-v="${id}" data-k="ar-${id}">Wear</button>`}</div>`}
 if(!atBeacon)h+='<small class="sub">Weapons and catalysts are upgraded at beacons, with Smithing Shards and embers.</small>';
 h+='<h3>Talismans <small>(two worn)</small></h3>';const owned=Object.keys(s.talismans);if(!owned.length)h+='<small class="sub">None yet.</small>';
 for(const id of owned){const T=TALISMANS[id],on=s.tslots.includes(id);h+=`<div class="row"><span>${esc(T.name)}${on?' <em>worn</em>':''}<br><small>${esc(T.desc)}</small></span><button data-a="tal" data-v="${id}" data-k="tal-${id}">${on?'Remove':'Wear'}</button></div>`}
 return h}
function spellsHTML(atBeacon){const s=G.save,n=spellSlots(),known=Object.keys(s.spells);
 let h=`<small class="sub">Attuned <b>${s.attuned.length} / ${n}</b> (Mind raises the count). ${atBeacon?'Attune spells here at the beacon.':'Spells are attuned at beacons.'} ${isTouch?'Cast with the first ✦ button; the small ▲ button cycles.':GP.on?'Cast with L2; D-pad up cycles.':'Cast with 1; Z cycles.'} Hold to charge or channel. Ember Cores empower: <b>${s.cores}</b>.</small>`;
 if(!hasCatalyst())h+='<small class="sub warn">You hold no catalyst. Sorceries need a staff or wand; incantations a seal.</small>';
 if(!known.length)return h+'<small class="sub">You know no spells yet. Scrolls lie hidden in the world; Odric sells a few; the great dead give up theirs.</small>';
 const bySchool={};for(const id of known)(bySchool[SPELLS[id].school]??=[]).push(id);
 for(const[sc,ids]of Object.entries(bySchool)){const S0=SCHOOLS[sc];h+=`<h3 style="color:${S0.css}">${S0.icon} ${S0.name} <small>${S0.family==='sorcery'?'sorcery':'incantation'} · ${ATTRS[S0.stat][0]}</small></h3>`;
  for(const id of ids.sort((a,b)=>SPELLS[a].tier-SPELLS[b].tier)){const S=SPELLS[id],r=s.spells[id],on=s.attuned.includes(id),why=spellBlock(id);
   const cost=[S.fp?S.fp+' focus':'',S.hp?Math.round(hpCost(id))+' health':'',S.channel?S.channel.fpPerS+'/s held':'',S.charge?'charge by holding':'',S.cd?S.cd+' s recovery':''].filter(Boolean).join(' · ');
   h+=`<div class="row art"><span><i class="ic" style="color:${S0.css}">${S.icon}</i> ${esc(S.name)} <em class="cat">tier ${S.tier}${r>=2?' · empowered':''}</em><br><small>${esc(S.desc)}</small>${S.emp?`<br><small class="${r>=2?'':'next'}">Empowered: ${esc(S.emp)}</small>`:''}<br><small>${cost}${S.mult?' · power '+Math.round(spellPower(id)*S.mult):''}${why?` · <span class="warn">${esc(why)}</span>`:''}</small></span><span class="btns">
   ${atBeacon?`<button data-a="attune" data-v="${id}" data-k="at-${id}" class="${on?'on':''}" ${!on&&s.attuned.length>=n?'disabled':''}>${on?'Attuned':'Attune'}</button>`:on?'<em>attuned</em>':''}
   ${atBeacon&&S.emp&&r<2?`<button data-a="upS" data-v="${id}" data-k="us-${id}" ${s.cores<1?'disabled':''}>Empower: 1 core</button>`:''}</span></div>`}}
 return h}
function artsHTML(atBeacon){const s=G.save;let h=`<small class="sub">Two arts are ready at a time (${hasCatalyst()&&s.attuned.length?(isTouch?'the second ✦ button; ▼ cycles':GP.on?'△; D-pad down cycles':'2; X cycles'):isTouch?'the ✦ buttons':GP.on?'L2 and △':'1 and 2'}). Ember Cores deepen an art: <b>${s.cores}</b> held.</small>`;
 for(const [id,r] of Object.entries(s.arts)){const A=ARTS[id],slot=s.slots.indexOf(id),u=ART_UP[r];
  h+=`<div class="row art"><span><i class="ic">${A.icon}</i> ${esc(A.name)} <b>rank ${r}</b> <em class="cat">${A.cat}</em><br><small>${A.ranks.slice(0,r).map(esc).join(' ')} ${r<3?`<span class="next">Next: ${esc(A.ranks[r])}</span>`:''}</small><br><small>${A.fp} focus · ${cooldownOf(id,r)} s recovery</small></span><span class="btns">
  <button data-a="slot" data-v="${id}:0" data-k="s0-${id}" class="${slot===0?'on':''}">Slot 1</button><button data-a="slot" data-v="${id}:1" data-k="s1-${id}" class="${slot===1?'on':''}">Slot 2</button>
  ${atBeacon&&u?`<button data-a="upA" data-v="${id}" data-k="ua-${id}" ${s.cores<u.cores?'disabled':''}>Deepen: ${u.cores} core${u.cores>1?'s':''}</button>`:''}</span></div>`}
 return h}
function travelHTML(){const s=G.save;let h='<small class="sub">Travel to any beacon you have lit.</small>';
 for(const b of BEACONS){const lit=s.lit[b.id];h+=`<div class="row"><span>${lit?esc(b.name):'<span class="dim">Unlit beacon</span>'}${s.beacon===b.id?' <em>here</em>':''}</span>${lit&&s.beacon!==b.id?`<button data-a="travel" data-v="${b.id}" data-k="tr-${b.id}">Travel</button>`:''}</div>`}return h}
const QUAL_NOTE={Ultra:'For a dedicated graphics card: sharper image, 4× anti-aliasing, wider sharper shadows',High:'Full detail',Medium:'Lighter shadows, bloom and grass, lower resolution',Low:'No shadows, grass or post-processing'};
function settingsHTML(){const S=settings;return `<div class="row"><span>Graphics<br><small>${QUAL_NOTE[S.quality]}</small></span><button data-a="qual" data-k="qual">${S.quality}</button></div>
 <div class="row"><span>Adaptive resolution<br><small>Lowers the resolution when frames run late, to hold the frame rate</small></span><button data-a="autoRes" data-k="autoRes">${S.autoRes?'On':'Off'}</button></div>
 <div class="row"><span>Frame-rate counter</span><button data-a="fps" data-k="fps">${S.fps?'On':'Off'}</button></div>
 <div class="row"><span>Voices</span><button data-a="voice" data-k="voice">${S.voice?'On':'Off'}</button></div>
 <div class="row"><span>Music</span><button data-a="music" data-k="music">${Math.round(S.music*100)}%</button></div>
 <div class="row"><span>Camera speed</span><button data-a="sens" data-k="sens">${S.sens.toFixed(1)}×</button></div>
 <div class="row"><span>Invert camera up/down</span><button data-a="inv" data-k="inv">${S.invertY?'On':'Off'}</button></div>
 <div class="row"><span>Screen shake</span><button data-a="shake" data-k="shake">${S.shake?'On':'Off'}</button></div>
 <div class="row"><span>Start over<br><small>Deletes your progress</small></span><button data-a="reset" data-k="reset" class="danger">Reset save</button></div>`}
export function helpHTML(){return `<div class="help"><p><b>Touch</b> · left thumb moves (the stick follows your thumb), right thumb turns the camera. Tap ⟲ to roll, hold it to sprint. Hold ⛨ to guard; raising it just as a blow lands parries. Swipe across the screen while locked on to switch target. With a catalyst, the first ✦ casts your spell (hold it to charge or channel) and ▲ / ▼ cycle spells and arts.</p>
 <p><b>Keyboard</b> · WASD move · mouse or arrows camera (click to capture the mouse) · J or left click attack · K or right click heavy · Space roll (hold: sprint) · L or right Shift guard · F flask · Q or middle click lock on (Tab switches) · 1 / 2 arts — with a catalyst, 1 casts the chosen spell (hold to charge or channel) and 2 uses the chosen art · Z / X cycle spell / art · E interact · Esc menu</p>
 <p><b>PS5 controller</b> · R1 attack · R2 heavy · ○ roll (hold: sprint) · L1 guard · L2 / △ arts — with a catalyst, L2 casts (hold to charge or channel) · D-pad up / down cycle spell / art · □ flask · ✕ interact · R3 lock on (flick the right stick to switch) · Options menu</p>
 <p><b>Fighting</b> · Attacks, rolls and guarding use stamina (green). Light attacks chain; heavy attacks break guards and stagger. Break an enemy's poise and it reels open: strike it then for a riposte. A red glint means the blow cannot be blocked or parried — roll through it. Arts and spells use focus (blue), which returns slowly and when your blows land; blood spells also cost health.</p>
 <p><b>Damage</b> · Blows and spells deal physical, arcane, frost, fire, lightning, holy, shadow or blood damage. Foes resist some and fear others: the undead burn under holy light, plate conducts lightning. Bleed and frost build up; when the gauge fills, bleed bursts and frost freezes (more damage taken for a while). What you carry decides how you roll.</p></div>`}

const ACTS={
 leave(){closePanel()},resume(){closePanel()},leaveShop(){closePanel()},
 lvl(k){if(levelUp(k)){sfx('levelup');G.pl.hp=maxHp();G.pl.st=maxSt();G.pl.fp=maxFp();rerender()}},
 equip(id){G.hooks.equip?.(id);rerender()},
 off(id){const s=G.save;G.hooks.equip?.(s.weapon,s.offhand===id?null:id);rerender()},
 upO(id){if(upgradeOffhand(id)){sfx('levelup',{rate:1.3});rerender()}},
 armor(id){G.save.armor=id;persist();G.pl.hp=Math.min(G.pl.hp,maxHp());rerender()},
 attune(id){const s=G.save,i=s.attuned.indexOf(id);if(i>=0)s.attuned.splice(i,1);else if(s.attuned.length<spellSlots())s.attuned.push(id);s.spellSel=0;persist();rerender()},
 upS(id){if(upgradeSpell(id)){sfx('levelup',{rate:1.1});rerender()}},
 upW(id){if(upgradeWeapon(id)){sfx('levelup',{rate:1.3});rerender()}},
 upA(id){if(upgradeArt(id)){sfx('levelup',{rate:1.2});rerender()}},
 slot(v){const [id,i]=v.split(':'),s=G.save;const j=+i,o=s.slots.indexOf(id);if(o>=0)s.slots[o]=null;if(o!==j){const prev=s.slots[j];s.slots[j]=id;if(o>=0&&prev)s.slots[o]=prev}persist();rerender()},
 tal(id){const s=G.save,i=s.tslots.indexOf(id);if(i>=0)s.tslots[i]=null;else{const f=s.tslots.indexOf(null);if(f>=0)s.tslots[f]=id;else{s.tslots[1]=id}}G.pl.hp=Math.min(G.pl.hp,maxHp());persist();rerender()},
 travel(id){closePanel();G.hooks.travel?.(id)},
 buy(id){if(buy(id)){sfx('pickup');rerender()}},
 qual(){settings.quality=QUALITY_ORDER[(QUALITY_ORDER.indexOf(settings.quality)+1)%QUALITY_ORDER.length];view.scale=1;applySettings();saveSettings();rerender()},
 autoRes(){settings.autoRes=!settings.autoRes;applySettings();saveSettings();rerender()},
 fps(){settings.fps=!settings.fps;applySettings();saveSettings();rerender()},
 voice(){settings.voice=!settings.voice;if(!settings.voice)stopVoice();applySettings();saveSettings();rerender()},
 music(){settings.music=settings.music>=.99?0:Math.round((settings.music+.25)*100)/100;if(settings.music>1)settings.music=1;applySettings();saveSettings();rerender()},
 sens(){settings.sens=settings.sens>=1.95?.5:Math.round((settings.sens+.25)*100)/100;saveSettings();rerender()},
 inv(){settings.invertY=!settings.invertY;saveSettings();rerender()},
 shake(){settings.shake=!settings.shake;saveSettings();rerender()},
 reset(v,b){if(b.dataset.sure){wipeSave();location.reload()}else{b.dataset.sure=1;b.textContent='Press again to erase'}},
};
export const openRest=(o={})=>MENUS.rest(o),openPause=(o={})=>MENUS.pause(o),openShop=(o={})=>MENUS.shop(o);

// controller navigation inside menus; returns true while a menu has the controller
export function menuNav(pr){const ov=$('ov').style.display==='grid'?$('panel'):$('title').style.display!=='none'?$('title'):null;if(!ov)return false;
 const list=[...ov.querySelectorAll('button:not(:disabled)')].filter(b=>b.offsetParent);if(!list.length)return true;let i=list.indexOf(document.activeElement);
 const move=k=>{i=i<0?0:(i+k+list.length)%list.length;list[i].focus();list[i].scrollIntoView({block:'nearest'})};
 // the tab row moves sideways; everything else up/down (left/right also step)
 if(pr(12))move(-1);if(pr(13))move(1);if(pr(14)){const t=ov.querySelector('.tabs button.on');if(t&&t.previousElementSibling){t.previousElementSibling.click();return true}move(-1)}
 if(pr(15)){const t=ov.querySelector('.tabs button.on');if(t&&t.nextElementSibling){t.nextElementSibling.click();return true}move(1)}
 if(pr(0)){if(i<0)move(0);else list[i].click()}
 if((pr(1)||pr(9))&&panel)closePanel();return true}

/* ---------- class selection on the title screen ---------- */
export function buildClassPicker(cur,onPick){const box=$('cls');
 box.innerHTML=Object.entries(CLASSES).map(([id,C])=>`<button class="cl" data-c="${id}" role="radio" aria-checked="${id===cur}"><b>${esc(C.name)}</b><small>${esc(C.role)}</small></button>`).join('');
 for(const b of box.querySelectorAll('.cl')){b.onclick=()=>pick(b.dataset.c);b.onfocus=()=>{if(GP.on)pick(b.dataset.c)}}
 function pick(id){for(const b of box.querySelectorAll('.cl'))b.setAttribute('aria-checked',b.dataset.c===id);$('clsinfo').innerHTML=classInfoHTML(id);onPick(id)}
 pick(cur)}
function classInfoHTML(id){const C=CLASSES[id],W=WEAPONS[C.weapon],O=C.offhand&&OFFHANDS[C.offhand],A=ARMOR[C.armor];
 const bars=Object.entries(ATTRS).map(([k,[n]])=>`<div><span>${n}</span><i><u style="width:${Math.round(C.attrs[k]/20*100)}%"></u></i><b>${C.attrs[k]}</b></div>`).join('');
 const spells=C.spells.map(x=>`<span style="color:${SCHOOLS[SPELLS[x].school].css}">${SPELLS[x].icon} ${esc(SPELLS[x].name)}</span>`).join(' · ');
 return `<h3>${esc(C.name)} <small>${esc(C.role)}</small></h3>
 <div><p>${esc(C.blurb)}</p>
 <p><span class="k">Arms</span> ${esc(W.name)}${O?' · '+esc(O.name):''} · ${esc(A.name)}</p>
 <p><span class="k">Arts</span> ${C.arts.map(a=>esc(ARTS[a].name)).join(' · ')||'—'}${spells?`<br><span class="k">Spells</span> ${spells}`:''}</p>
 <p><span class="good">＋ ${esc(C.strong)}</span><br><span class="bad">－ ${esc(C.weak)}</span></p></div>
 <div class="ab">${bars}</div>`}
