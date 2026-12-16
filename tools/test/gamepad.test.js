// Drives the game with a simulated standard-layout controller (navigator.getGamepads is stubbed).
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1000,height:600}});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200))});
await p.addInitScript(()=>{const pad={id:'Test pad (STANDARD GAMEPAD)',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0})),vibrationActuator:{playEffect:(t,o)=>{(window.__rumbles=window.__rumbles||[]).push(o.duration);return Promise.resolve('complete')}}};
 window.__pad=pad;navigator.getGamepads=()=>[pad,null,null,null];localStorage.clear()});
await p.goto(process.env.GAME_URL||'http://localhost:8765/index.html');
await p.waitForFunction(()=>!document.getElementById('start').disabled,null,{timeout:240000});
const btn=async(i,frames=4)=>{await p.evaluate(i=>{window.__pad.buttons[i]={pressed:true,value:1}},i);await p.waitForTimeout(150);await p.evaluate(i=>{window.__pad.buttons[i]={pressed:false,value:0}},i);await p.waitForTimeout(150)};
const axes=a=>p.evaluate(a=>{window.__pad.axes=a},a);const ev=(f,a)=>p.evaluate(f,a);
// title: D-pad right twice should focus the Ashen Witch card (focus order: Vanguard, Witch, Rise), A picks it, Start begins
await btn(15);await btn(15);console.log('focused',await ev(()=>document.activeElement.textContent.slice(0,11)));await btn(0);
console.log('class',await ev(()=>window.__game.save.cls));await btn(9);await p.waitForTimeout(500);
console.log('playing',await ev(()=>document.getElementById('title').style.display==='none'),'touch buttons hidden',await ev(()=>getComputedStyle(document.getElementById('bA')).display==='none'));
// left stick forward for 1.5 s: player should move
const P0=await ev(()=>[window.__game.pl.x,window.__game.pl.z,performance.now()]);await axes([0,-1,0,0]);await p.waitForTimeout(1500);await axes([0,0,0,0]);
console.log('moved m',await ev(P0=>Math.hypot(window.__game.pl.x-P0[0],window.__game.pl.z-P0[1]).toFixed(2),P0),'fps',await ev(()=>new Promise(r=>{let n=0,t=performance.now();const f=()=>{n++;if(performance.now()-t<1000)requestAnimationFrame(f);else r(n)};requestAnimationFrame(f)})));
// right stick turns the camera
const c0=await ev(()=>{const c=window.__game.camera,g=window.__game;return Math.atan2(c.position.x-g.pl.x,c.position.z-g.pl.z)});await axes([0,0,1,0]);await p.waitForTimeout(1500);await axes([0,0,0,0]);await p.waitForTimeout(400);
console.log('camera orbit rad',Math.abs(await ev(()=>{const c=window.__game.camera,g=window.__game;return Math.atan2(c.position.x-g.pl.x,c.position.z-g.pl.z)})-c0).toFixed(2));
// L1 hold = guard
await p.evaluate(()=>{window.__pad.buttons[4]={pressed:true,value:1}});await p.waitForTimeout(300);console.log('guard',await ev(()=>window.__game.pl.blocking));await p.evaluate(()=>{window.__pad.buttons[4]={pressed:false,value:0}});await p.waitForTimeout(200);
// R1, R2, L2, Y, B, X
const seen={};for(const [i,n] of [[5,'attack'],[7,'heavy'],[6,'s1'],[3,'s2'],[1,'roll'],[2,'heal']]){await p.evaluate(()=>{const g=window.__game;g.pl.fp=100;g.pl.st=100;g.pl.state={name:'idle',p:0,t:0,dur:0}});
 await p.evaluate(i=>{window.__pad.buttons[i]={pressed:true,value:1}},i);await p.waitForTimeout(120);seen[n]=await ev(()=>window.__game.pl.state.name);await p.evaluate(i=>{window.__pad.buttons[i]={pressed:false,value:0}},i);await p.waitForTimeout(1900)}
console.log('actions',JSON.stringify(seen));
// Start pauses, B resumes
await btn(9);console.log('paused',await ev(()=>document.getElementById('pause').style.display));await btn(1);console.log('resumed',await ev(()=>document.getElementById('pause').style.display));
// talk to Odric with A, then shop opens after his line; B leaves the shop
await p.evaluate(()=>{const g=window.__game;g.pl.x=15;g.pl.z=43.2;g.pl.state={name:'idle',p:0,t:0,dur:0};g.step(2)});console.log('near',await ev(()=>document.getElementById('note').textContent+' busy:'+window.__game.pl.state.name));await btn(0);console.log('talked',await ev(()=>JSON.stringify(window.__game.save.talked)),await ev(()=>document.getElementById('subt').textContent.slice(0,30)));await p.waitForFunction(()=>document.getElementById('shop').style.display==='grid',null,{timeout:60000}).catch(()=>{});
console.log('shop',await ev(()=>document.getElementById('shop').style.display));await btn(1);console.log('shop after B',await ev(()=>document.getElementById('shop').style.display));
await p.evaluate(()=>{const g=window.__game;const e=g.enemies.find(e=>!e.dead&&e.type==='hollow');g.pl.x=e.x;g.pl.z=e.z-1.2;g.pl.face=0;e.cd=0;g.step(80)});
console.log('rumbles',await ev(()=>(window.__rumbles||[]).length));
console.log('errors',errs);await b.close()})();
