// Input from touch, keyboard + mouse and game controllers, merged into one set of actions.
// Presses are time-stamped so the player controller can buffer them; held buttons (guard, sprint) are read directly.
import {$,isTouch,clamp} from './util.js';
import {canvas} from './core.js';

export const input={mx:0,my:0,camDX:0,camDY:0,pressed:{},held:{},switchT:0,mode:isTouch?'touch':'keys'};
const now=()=>performance.now()/1000;
export function press(a){input.pressed[a]=now()}
export function take(a,win=.35){const t=input.pressed[a];if(t&&now()-t<win){delete input.pressed[a];return true}return false}
export function peek(a,win=.35){const t=input.pressed[a];return !!t&&now()-t<win}
export function clearPresses(){input.pressed={}}

/* ---------- keyboard + mouse ---------- */
const keys={};export const keyState=keys;
const KEYMAP={KeyJ:'attack',KeyK:'heavy',Space:'roll',KeyF:'flask',KeyQ:'lock',KeyE:'interact',Escape:'pause',Digit1:'s1',Digit2:'s2',KeyU:'s1',KeyI:'s2',Tab:'switchR',KeyR:'switchR',KeyM:'menu',KeyC:'menu',KeyZ:'cycleSpell',KeyX:'cycleArt'};
const HELDKEY={Digit1:'kS1',KeyU:'kS1',Digit2:'kS2',KeyI:'kS2'};
addEventListener('keydown',e=>{if(e.repeat){if(KEYMAP[e.code])e.preventDefault();return}keys[e.code]=true;input.mode='keys';const m=KEYMAP[e.code];if(m){press(m);e.preventDefault()}
 if(HELDKEY[e.code])input.held[HELDKEY[e.code]]=true;if(e.code==='Space')input.held.roll=true;if(e.code==='KeyL'||e.code==='ShiftLeft'&&false)input.held.guard=true});
addEventListener('keyup',e=>{keys[e.code]=false;if(HELDKEY[e.code])input.held[HELDKEY[e.code]]=false;if(e.code==='Space')input.held.roll=false;if(e.code==='KeyL')input.held.guard=false});
// mouse: click the game to capture the pointer; then the mouse turns the camera, left button attacks, right button heavy, middle locks on
let mouseCaptured=false;
canvas.addEventListener('mousedown',e=>{if(!input.playing)return;if(!mouseCaptured&&!isTouch){canvas.requestPointerLock?.();return}
 if(e.button===0)press('attack');if(e.button===2)press('heavy');if(e.button===1)press('lock')});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
document.addEventListener('pointerlockchange',()=>{mouseCaptured=document.pointerLockElement===canvas;$('mousehint')&&($('mousehint').style.display=mouseCaptured||isTouch||!input.playing?'none':'block')});
addEventListener('mousemove',e=>{if(mouseCaptured){input.camDX+=e.movementX*.7;input.camDY+=e.movementY*.7}});
addEventListener('wheel',e=>{if(mouseCaptured&&Math.abs(e.deltaY)>30)press(e.deltaY>0?'switchR':'switchL')},{passive:true});
export function releaseMouse(){if(mouseCaptured)document.exitPointerLock?.()}

/* ---------- touch: left side moves (floating stick), right side turns the camera, buttons fight ---------- */
const stick=$('stick'),knob=$('knob');let joy=null,look=null;
export function restStick(){if(!isTouch||document.body.classList.contains('gp'))return;const r=view();stick.classList.add('rest');stick.style.display='block';
 stick.style.left=(r.sl+Math.max(80,r.w*.12))+'px';stick.style.top=(r.h-r.sb-Math.max(90,r.h*.2))+'px';knob.style.transform=''}
const view=()=>{const cs=getComputedStyle(document.documentElement);return {w:innerWidth,h:innerHeight,sl:parseFloat(cs.getPropertyValue('--sal'))||0,sb:parseFloat(cs.getPropertyValue('--sab'))||0}};
canvas.addEventListener('pointerdown',e=>{if(!input.playing||e.pointerType==='mouse')return;input.mode='touch';
 if(e.clientX<innerWidth*.42&&!joy){joy={id:e.pointerId,x:e.clientX,y:e.clientY};stick.classList.remove('rest');stick.style.display='block';stick.style.left=e.clientX+'px';stick.style.top=e.clientY+'px';knob.style.transform=''}
 else if(!look){look={id:e.pointerId,x:e.clientX,y:e.clientY,t:now(),sx:e.clientX}}canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{if(joy&&e.pointerId===joy.id){let dx=e.clientX-joy.x,dy=e.clientY-joy.y;const l=Math.hypot(dx,dy),mx=50;if(l>mx){dx*=mx/l;dy*=mx/l}input.mx=dx/mx;input.my=dy/mx;knob.style.transform=`translate(${dx}px,${dy}px)`}
 else if(look&&e.pointerId===look.id){input.camDX+=(e.clientX-look.x)*1.15;input.camDY+=(e.clientY-look.y)*1.15;look.x=e.clientX;look.y=e.clientY}});
const endP=e=>{if(joy&&e.pointerId===joy.id){joy=null;input.mx=input.my=0;restStick()}
 if(look&&e.pointerId===look.id){const dx=e.clientX-look.sx,dt=now()-look.t;if(input.locked&&dt<.3&&Math.abs(dx)>50)press(dx>0?'switchR':'switchL');look=null}};
canvas.addEventListener('pointerup',endP);canvas.addEventListener('pointercancel',endP);
addEventListener('resize',()=>{if(!joy)restStick()});
// focus lost or app backgrounded: key-ups and pointer-ups that happen elsewhere never arrive, so release everything held
export function releaseAll(){for(const k in keys)keys[k]=false;for(const k in input.held)input.held[k]=false;joy=null;look=null;input.mx=input.my=0;input.camDX=input.camDY=0;if(input.playing)restStick()}
addEventListener('blur',releaseAll);document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseAll()});
canvas.addEventListener('lostpointercapture',e=>{if(joy&&e.pointerId===joy.id){joy=null;input.mx=input.my=0;restStick()}if(look&&e.pointerId===look.id)look=null});
// on-screen buttons
const BTN={bA:'attack',bH:'heavy',bR:'roll',bB:'guard',bF:'flask',bL:'lock',bI:'interact',bS1:'s1',bS2:'s2',bCyS:'cycleSpell',bCyA:'cycleArt'};
const HELDBTN={bS1:'tS1',bS2:'tS2'};
for(const[id,act]of Object.entries(BTN)){const b=$(id);if(!b)continue;
 b.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();input.mode='touch';if(act==='guard'||act==='roll')input.held[act]=true;if(HELDBTN[id])input.held[HELDBTN[id]]=true;press(act);b.classList.add('on')});
 for(const ev of['pointerup','pointerleave','pointercancel'])b.addEventListener(ev,()=>{if(act==='guard'||act==='roll')input.held[act]=false;if(HELDBTN[id])input.held[HELDBTN[id]]=false;b.classList.remove('on')})}
$('menuBtn')?.addEventListener('click',()=>press('pause'));

/* ---------- game controller (standard mapping, labelled for the PS5 DualSense) ----------
   R1 light · R2 heavy · ○ roll (hold to sprint) · L1 guard (hold; tap to parry) · L2 spell (hold to charge or channel) · △ art · □ flask · ✕ interact · D-pad up/down cycle spell/art
   R3 lock on · right stick flick switches target · Options pause · touchpad/Create opens the menu */
export const GP={on:false,mx:0,my:0,rx:0,ry:0,prev:[],pad:null,blocked:false,seen:false,flick:0};
const GPMAP={5:'attack',7:'heavy',1:'roll',2:'flask',6:'s1',3:'s2',0:'interact',10:'lock',11:'lock',9:'pause',8:'menu',16:'menu',17:'menu',12:'cycleSpell',13:'cycleArt'};
// radial dead zone per stick: worn sticks often rest at 0.1-0.2 off centre, and an axial dead zone lets that through as drift
const DZ=.22;const stickOf=(x,y)=>{const l=Math.hypot(x,y);if(l<DZ)return [0,0];const k=Math.min(1,(l-DZ)/(1-DZ))/l;return [x*k,y*k]};
// which axes are the sticks. Standard mapping: 0-3. Otherwise (e.g. a DualSense some browsers do not map) triggers and the
// d-pad hat are axes too, resting at -1 or above 1, so they would turn the camera or walk on their own. Axes are read
// at rest the first time a pad is seen; any that rest away from centre are not sticks, and the rest pair up in order.
const LAYOUT=new Map();
function stickAxes(g){if(g.mapping==='standard')return [0,1,2,3];const key=g.index+'|'+g.id;let L=LAYOUT.get(key);
 if(!L){const sticks=[];g.axes.forEach((v,i)=>{if(Math.abs(v||0)<.5)sticks.push(i)});L=[sticks[0],sticks[1],sticks[2],sticks[3]];LAYOUT.set(key,L)}return L}
export function pollPad(menuNav){let pads=[];try{pads=navigator.getGamepads?[...navigator.getGamepads()]:[]}catch(e){if(!GP.blocked){GP.blocked=true;const h=document.createElement('div');h.textContent='This viewer blocks game controllers. Touch and keyboard still work.';h.style.color='#d9b46a';$('help')?.append(h)}return}
 const g=pads.find(p=>p&&p.connected&&p.mapping==='standard')||pads.find(p=>p&&p.connected);GP.pad=g||null;
 if(!g){if(GP.on){GP.on=false;document.body.classList.remove('gp')}GP.mx=GP.my=GP.rx=GP.ry=0;GP.prev=[];return}
 const b=g.buttons.map(x=>!!x&&(x.pressed||x.value>.5)),ax=g.axes;
 const A=stickAxes(g),at=i=>i===undefined?0:(ax[i]||0);[GP.mx,GP.my]=stickOf(at(A[0]),at(A[1]));[GP.rx,GP.ry]=stickOf(at(A[2]),at(A[3]));
 if(!GP.on&&(b.some(Boolean)||GP.mx||GP.my)){GP.on=true;input.mode='pad';document.body.classList.add('gp');if(!GP.seen){GP.seen=true;window.__note?.('Controller connected',2200)}}
 const pr=i=>b[i]&&!GP.prev[i];
 if(menuNav&&menuNav(pr,b)){GP.prev=b;return}
 for(const[i,a]of Object.entries(GPMAP))if(pr(+i))press(a);
 input.held.gpGuard=!!b[4];input.held.gpRoll=!!b[1];input.held.gpS1=!!b[6];input.held.gpS2=!!b[3];
 // a quick flick of the right stick while locked on switches target
 if(input.locked){if(Math.abs(GP.rx)>.8&&GP.flick===0){press((GP.rx>0)?'switchR':'switchL');GP.flick=1}else if(Math.abs(GP.rx)<.3)GP.flick=0}
 GP.prev=b}
export function rumble(ms,k){try{GP.on&&GP.pad?.vibrationActuator?.playEffect('dual-rumble',{duration:ms,strongMagnitude:k,weakMagnitude:Math.min(1,k*1.4)})}catch(e){}}
addEventListener('gamepaddisconnected',()=>{LAYOUT.clear();GP.on=false;document.body.classList.remove('gp');window.__note?.('Controller disconnected',2200)});
addEventListener('pointerdown',e=>{if(GP.on&&e.pointerType!=='mouse'){GP.on=false;document.body.classList.remove('gp');restStick()}},true);

// the merged movement vector and camera deltas for this frame
// is a cast button still held (charge and channel spells)
export const castHeld=n=>!!(input.held['kS'+n]||input.held['tS'+n]||input.held['gpS'+n]||input.held['s'+n]);
export function readMove(dt){const kx=(keys.KeyD?1:0)-(keys.KeyA?1:0),ky=(keys.KeyS?1:0)-(keys.KeyW?1:0);
 let mx=input.mx+kx+GP.mx,my=input.my+ky+GP.my;const ml=Math.hypot(mx,my);if(ml>1){mx/=ml;my/=ml}
 const walkKey=keys.AltLeft||keys.ControlLeft;if(walkKey&&ml>0){mx*=.45;my*=.45}
 const cam={dx:input.camDX*.0055+GP.rx*dt*3+((keys.ArrowRight?1:0)-(keys.ArrowLeft?1:0))*dt*2.4,dy:input.camDY*.0042+GP.ry*dt*2+((keys.ArrowDown?1:0)-(keys.ArrowUp?1:0))*dt*1.6};input.camDX=input.camDY=0;
 return {mx,my,mag:Math.min(1,Math.hypot(mx,my)),cam,guard:!!(input.held.guard||keys.KeyL||input.held.gpGuard||keys.ShiftRight),sprintHeld:!!(input.held.roll||input.held.gpRoll||keys.ShiftLeft)}}
