// Interface: the HUD (bars, embers and level progress, flask, arts with cooldowns, boss bar, lock reticle, prompts,
// region titles), and the menus (rest, level up, equipment, arts, travel, shop, pause, settings). Menus are plain DOM;
// a controller moves focus with the D-pad, ✕ selects and ○ goes back.
import {THREE,camera,view,applyQuality,renderer,sun,grade} from './core.js';
import {G,note} from './state.js';
import {$,isTouch} from './util.js';
import {CLASSES,ATTRS,ARTS,TALISMANS,maxHp,maxSt,maxFp,flaskHeal,attackRating,artPower,levelCost,levelUp,UPGRADE,ART_UP,upgradeWeapon,upgradeArt,meetsReq,persist,wipeSave} from './progression.js';
import {WEAPONS} from './weapons.js';
import {BEACONS,REGION_NAMES} from './world.js';
import {SHOP,buy} from './npcs.js';
import {audioState,setMusicVolume,stopVoice,sfx} from './audio.js';
import {GP,clearPresses,releaseMouse} from './input.js';
import {cooldownOf} from './arts.js';

const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const settings=(()=>{try{return Object.assign({quality:view.quality,voice:true,music:.55,sens:1,invertY:false,shake:true},JSON.parse(localStorage.getItem('ashen-reach-settings')||'{}'))}catch(e){return {quality:view.quality,voice:true,music:.55,sens:1,invertY:false,shake:true}}})();
export function saveSettings(){try{localStorage.setItem('ashen-reach-settings',JSON.stringify(settings))}catch(e){}}
export function applySettings(){view.quality=settings.quality;applyQuality();renderer.shadowMap.enabled=settings.quality!=='Low';sun.castShadow=settings.quality!=='Low';
 audioState.voice=settings.voice;setMusicVolume(settings.music);G.hooks.grass?.(settings.quality!=='Low')}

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
 const B=[];if(pl.buffs.warcry>0)B.push(`<span class="buff">✸ ${Math.ceil(pl.buffs.warcry)}</span>`);if(pl.buffs.ward>0)B.push(`<span class="buff ward">◈ ${Math.ceil(pl.buffs.ward)}</span>`);
 const bh=B.join('');if($('buffs').innerHTML!==bh)$('buffs').innerHTML=bh;
 // arts with cooldowns
 for(let i=0;i<2;i++){const id=s.slots[i],el=$('art'+i),btn=$('bS'+(i+1));if(!id){el.style.display='none';if(btn){btn.firstChild.textContent='—';btn.classList.add('low')}continue}
  const A=ARTS[id],cd=pl.cds[id]||0,tot=cooldownOf(id,s.arts[id]),ready=cd<=0&&pl.fp>=A.fp,frac=tot?cd/tot:0;el.style.display='';
  el.querySelector('i').textContent=A.icon;el.querySelector('b').textContent=A.name;el.style.setProperty('--cd',frac);el.classList.toggle('low',!ready);
  if(btn){btn.firstChild.textContent=A.icon+' '+A.name.split(' ').pop();btn.style.setProperty('--cd',frac);btn.classList.toggle('low',!ready)}}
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

const stat=(n,v,cls='')=>`<div class="st ${cls}"><span>${n}</span><b>${v}</b></div>`;
const MENUS={
 rest(o){const t=o.tab||'level',s=G.save,where=BEACONS.find(b=>b.id===s.beacon)?.name||'';
  let h=`<h2 class="fell">${esc(where)}</h2><small class="sub">You rest. Health and flasks are restored. The dead return to their posts.</small>`+tabs(t,[['level','Level Up'],['equip','Equipment'],['arts','Arts'],['travel','Travel']]);
  h+=t==='level'?levelHTML():t==='equip'?equipHTML(true):t==='arts'?artsHTML(true):travelHTML();
  h+=`<div class="row end"><button data-a="leave" data-k="leave">Stand up</button></div>`;open('rest',h,o)},
 pause(o){const t=o.tab||'status';let h=`<h2 class="fell">Paused</h2>`+tabs(t,[['status','Status'],['equip','Equipment'],['arts','Arts'],['settings','Settings'],['help','Controls']]);
  h+=t==='status'?statusHTML():t==='equip'?equipHTML(false):t==='arts'?artsHTML(false):t==='settings'?settingsHTML():helpHTML();
  h+=`<div class="row end"><button data-a="resume" data-k="resume">Resume</button></div>`;open('pause',h,o)},
 shop(o){const s=G.save;let h=`<h2 class="fell">Odric's Wares</h2><small class="sub">He sells to the dead. He just charges them more. · Embers: <b>${s.embers}</b></small>`;
  for(const it of SHOP){const n=s.bought[it.id]||0,left=it.max-n;h+=`<div class="row"><span>${esc(it.name)}<br><small>${esc(it.desc)} · ${left>0?left+' left':'sold out'}</small></span><button data-a="buy" data-v="${it.id}" data-k="buy-${it.id}" ${left<=0||s.embers<it.price?'disabled':''}>${it.price} embers</button></div>`}
  h+=`<div class="row end"><button data-a="leaveShop" data-k="leave">Leave</button></div>`;open('shop',h,o)},
};
function statusHTML(){const s=G.save,W=WEAPONS[s.weapon];return `<div class="grid2">${stat('Level',s.level)}${stat('Embers',s.embers)}${stat('Health',maxHp())}${stat('Stamina',maxSt())}${stat('Focus',maxFp())}${stat('Flask',`${s.flaskMax} × ${flaskHeal()} hp`)}
 ${stat('Weapon',`${esc(W.name)} +${s.weapons[s.weapon]}`)}${stat('Attack',attackRating())}${stat('Art power',artPower())}${stat('Shards · Cores',`${s.shards} · ${s.cores}`)}</div>
 <div class="grid2">${Object.entries(ATTRS).map(([k,[n,d]])=>stat(n,s.attrs[k])).join('')}</div>
 <small class="sub">Bosses felled: ${Object.keys(s.bosses).length} of 4 · Beacons lit: ${Object.keys(s.lit).length} of ${BEACONS.length}</small>`}
function levelHTML(){const s=G.save,c=levelCost();let h=`<div class="row"><span>Level <b>${s.level}</b> · next costs <b>${c}</b> embers<br><small>You have ${s.embers}</small></span></div>`;
 for(const [k,[n,d]] of Object.entries(ATTRS)){const preview=k==='vig'?`Health ${maxHp()}→${Math.round((80+(s.attrs.vig+1)*6)*(s.tslots.includes('wren')?1.12:1))}`:k==='end'?`Stamina ${maxSt()}→${maxSt()+3}`:k==='arc'?`Focus ${maxFp()}→${maxFp()+4}`:`Attack ${attackRating()}→${(()=>{s.attrs[k]++;const v=attackRating();s.attrs[k]--;return v})()}`;
  h+=`<div class="row"><span>${n} <b>${s.attrs[k]}</b><br><small>${d} · ${preview}</small></span><button data-a="lvl" data-v="${k}" data-k="lvl-${k}" ${s.embers<c?'disabled':''}>+1</button></div>`}
 return h}
function equipHTML(atBeacon){const s=G.save;let h='<h3>Weapons</h3>';
 for(const [id,up] of Object.entries(s.weapons)){const W=WEAPONS[id],eq=s.weapon===id,u=UPGRADE[up],ok=meetsReq(id);
  h+=`<div class="row"><span>${esc(W.name)} <b>+${up}</b>${eq?' <em>equipped</em>':''}<br><small>${esc(W.desc)} · Attack ${attackRating(id)}${ok?'':' · needs '+Object.entries(W.req).map(([a,v])=>a.toUpperCase()+' '+v).join(', ')}</small></span><span class="btns">
  ${eq?'':`<button data-a="equip" data-v="${id}" data-k="eq-${id}">Equip</button>`}
  ${atBeacon&&u?`<button data-a="upW" data-v="${id}" data-k="up-${id}" ${s.shards<u.sh||s.embers<u.em?'disabled':''}>+${up+1}: ${u.sh} shard${u.sh>1?'s':''}, ${u.em}</button>`:''}</span></div>`}
 if(!atBeacon)h+='<small class="sub">Weapons are upgraded at beacons, with Smithing Shards and embers.</small>';
 h+='<h3>Talismans <small>(two worn)</small></h3>';const owned=Object.keys(s.talismans);if(!owned.length)h+='<small class="sub">None yet.</small>';
 for(const id of owned){const T=TALISMANS[id],on=s.tslots.includes(id);h+=`<div class="row"><span>${esc(T.name)}${on?' <em>worn</em>':''}<br><small>${esc(T.desc)}</small></span><button data-a="tal" data-v="${id}" data-k="tal-${id}">${on?'Remove':'Wear'}</button></div>`}
 return h}
function artsHTML(atBeacon){const s=G.save;let h=`<small class="sub">Two arts are ready at a time (${isTouch?'the ✦ buttons':GP.on?'L2 and △':'1 and 2'}). Ember Cores deepen an art: <b>${s.cores}</b> held.</small>`;
 for(const [id,r] of Object.entries(s.arts)){const A=ARTS[id],slot=s.slots.indexOf(id),u=ART_UP[r];
  h+=`<div class="row art"><span><i class="ic">${A.icon}</i> ${esc(A.name)} <b>rank ${r}</b> <em class="cat">${A.cat}</em><br><small>${A.ranks.slice(0,r).map(esc).join(' ')} ${r<3?`<span class="next">Next: ${esc(A.ranks[r])}</span>`:''}</small><br><small>${A.fp} focus · ${cooldownOf(id,r)} s recovery</small></span><span class="btns">
  <button data-a="slot" data-v="${id}:0" data-k="s0-${id}" class="${slot===0?'on':''}">Slot 1</button><button data-a="slot" data-v="${id}:1" data-k="s1-${id}" class="${slot===1?'on':''}">Slot 2</button>
  ${atBeacon&&u?`<button data-a="upA" data-v="${id}" data-k="ua-${id}" ${s.cores<u.cores?'disabled':''}>Deepen: ${u.cores} core${u.cores>1?'s':''}</button>`:''}</span></div>`}
 return h}
function travelHTML(){const s=G.save;let h='<small class="sub">Travel to any beacon you have lit.</small>';
 for(const b of BEACONS){const lit=s.lit[b.id];h+=`<div class="row"><span>${lit?esc(b.name):'<span class="dim">Unlit beacon</span>'}${s.beacon===b.id?' <em>here</em>':''}</span>${lit&&s.beacon!==b.id?`<button data-a="travel" data-v="${b.id}" data-k="tr-${b.id}">Travel</button>`:''}</div>`}return h}
function settingsHTML(){const S=settings;return `<div class="row"><span>Graphics</span><button data-a="qual" data-k="qual">${S.quality}</button></div>
 <div class="row"><span>Voices</span><button data-a="voice" data-k="voice">${S.voice?'On':'Off'}</button></div>
 <div class="row"><span>Music</span><button data-a="music" data-k="music">${Math.round(S.music*100)}%</button></div>
 <div class="row"><span>Camera speed</span><button data-a="sens" data-k="sens">${S.sens.toFixed(1)}×</button></div>
 <div class="row"><span>Invert camera up/down</span><button data-a="inv" data-k="inv">${S.invertY?'On':'Off'}</button></div>
 <div class="row"><span>Screen shake</span><button data-a="shake" data-k="shake">${S.shake?'On':'Off'}</button></div>
 <div class="row"><span>Start over<br><small>Deletes your progress</small></span><button data-a="reset" data-k="reset" class="danger">Reset save</button></div>`}
export function helpHTML(){return `<div class="help"><p><b>Touch</b> · left thumb moves (the stick follows your thumb), right thumb turns the camera. Tap ⟲ to roll, hold it to sprint. Hold ⛨ to guard; raising it just as a blow lands parries. Swipe across the screen while locked on to switch target.</p>
 <p><b>Keyboard</b> · WASD move · mouse or arrows camera (click to capture the mouse) · J or left click attack · K or right click heavy · Space roll (hold: sprint) · L or right Shift guard · F flask · Q or middle click lock on (Tab switches) · 1 / 2 arts · E interact · Esc menu</p>
 <p><b>PS5 controller</b> · R1 attack · R2 heavy · ○ roll (hold: sprint) · L1 guard · L2 / △ arts · □ flask · ✕ interact · R3 lock on (flick the right stick to switch) · Options menu</p>
 <p><b>Fighting</b> · Attacks, rolls and guarding use stamina (green). Light attacks chain; heavy attacks break guards and stagger. Break an enemy's poise and it reels open: strike it then for a riposte. A red glint means the blow cannot be blocked or parried — roll through it. Arts use focus (blue), which returns slowly and when your blows land.</p></div>`}

const ACTS={
 leave(){closePanel()},resume(){closePanel()},leaveShop(){closePanel()},
 lvl(k){if(levelUp(k)){sfx('levelup');G.pl.hp=maxHp();G.pl.st=maxSt();G.pl.fp=maxFp();rerender()}},
 equip(id){G.hooks.equip?.(id);rerender()},
 upW(id){if(upgradeWeapon(id)){sfx('levelup',{rate:1.3});rerender()}},
 upA(id){if(upgradeArt(id)){sfx('levelup',{rate:1.2});rerender()}},
 slot(v){const [id,i]=v.split(':'),s=G.save;const j=+i,o=s.slots.indexOf(id);if(o>=0)s.slots[o]=null;if(o!==j){const prev=s.slots[j];s.slots[j]=id;if(o>=0&&prev)s.slots[o]=prev}persist();rerender()},
 tal(id){const s=G.save,i=s.tslots.indexOf(id);if(i>=0)s.tslots[i]=null;else{const f=s.tslots.indexOf(null);if(f>=0)s.tslots[f]=id;else{s.tslots[1]=id}}G.pl.hp=Math.min(G.pl.hp,maxHp());persist();rerender()},
 travel(id){closePanel();G.hooks.travel?.(id)},
 buy(id){if(buy(id)){sfx('pickup');rerender()}},
 qual(){settings.quality=settings.quality==='High'?'Medium':settings.quality==='Medium'?'Low':'High';applySettings();saveSettings();rerender()},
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
