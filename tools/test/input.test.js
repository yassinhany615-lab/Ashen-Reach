// Input test: keyboard, a standard (PS5-layout) controller and touch each move the player, attack, guard or roll,
// and open the menu — driven through the real event paths in the running frame loop.
// Run: node tools/test/input.test.js   (needs Playwright + Chromium; see tools/test/harness.js)
const {launch}=require('./harness.js');
const results=[];const ok=(name,cond,detail='')=>{results.push([cond?'PASS':'FAIL',name,detail]);};
const W=t=>new Promise(r=>setTimeout(r,t));

async function setup(o){const h=await launch(o);const {page}=h;
 await page.evaluate(()=>{const g=window.__game,G=g.G;localStorage.clear();g.begin('vanguard');for(const e of G.enemies){e.x+=500;e.home={x:e.x,z:e.z}}});
 await W(2500);
 const S=()=>page.evaluate(()=>{const p=window.__game.G.pl;return {x:p.x,z:p.z,s:p.s.name,guard:!!p.guarding,panel:document.getElementById('ov').style.display==='grid'}});
 const spot=()=>page.evaluate(()=>{const g=window.__game,G=g.G;g.closePanel?.();g.tp(-3,22);G.pl.s={name:'loco',t:0};G.pl.st=999});
 const watch=async(ms,f)=>{const seen=new Set();const t0=Date.now();while(Date.now()-t0<ms){const s=await S();seen.add(s.s);if(f&&f(s))return {seen:[...seen],hit:true};await W(40)}return {seen:[...seen],hit:false}};
 return {h,page,S,spot,watch}}

(async()=>{
 // ---------- keyboard ----------
 {const {h,page,S,spot,watch}=await setup({viewport:{width:960,height:540}});
  await spot();await W(400);let a=await S();await page.keyboard.down('KeyW');await page.evaluate(()=>window.__t0=window.__game.G.T);await page.waitForFunction(()=>window.__game.G.T-window.__t0>=1,null,{timeout:120000,polling:100});await page.keyboard.up('KeyW');let b=await S();
  ok('keyboard: W walks the player (1 s of game time)',Math.hypot(b.x-a.x,b.z-a.z)>1.5,`${Math.hypot(b.x-a.x,b.z-a.z).toFixed(2)} m`);
  await spot();await W(300);await page.keyboard.press('KeyJ');let r=await watch(800,s=>s.s==='atk');ok('keyboard: J attacks',r.hit,r.seen.join(','));
  await spot();await W(300);await page.keyboard.press('Space');r=await watch(800,s=>s.s==='roll');ok('keyboard: Space rolls',r.hit,r.seen.join(','));
  await spot();await W(300);await page.keyboard.down('KeyL');r=await watch(800,s=>s.guard);await page.keyboard.up('KeyL');ok('keyboard: L guards',r.hit);
  await spot();await W(300);await page.keyboard.press('Escape');r=await watch(800,s=>s.panel);ok('keyboard: Esc opens the pause menu',r.hit);
  await h.close()}

 // ---------- controller ----------
 {const {h,page,S,spot,watch}=await setup({viewport:{width:960,height:540},init:()=>{
   const pad={id:'Test pad (STANDARD GAMEPAD)',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0})),timestamp:0};
   window.__pad=pad;navigator.getGamepads=()=>[pad,null,null,null]}});
  const btn=(i,v)=>page.evaluate(([i,v])=>{window.__pad.buttons[i]={pressed:v,value:v?1:0}},[i,v]);
  const tapB=async i=>{await btn(i,true);await W(120);await btn(i,false)};
  await spot();await W(400);let a=await S();await page.evaluate(()=>{window.__pad.axes[1]=-1});await page.evaluate(()=>window.__t0=window.__game.G.T);await page.waitForFunction(()=>window.__game.G.T-window.__t0>=1,null,{timeout:120000,polling:100});await page.evaluate(()=>{window.__pad.axes[1]=0});let b=await S();
  ok('controller: left stick walks the player (1 s of game time)',Math.hypot(b.x-a.x,b.z-a.z)>1.5,`${Math.hypot(b.x-a.x,b.z-a.z).toFixed(2)} m`);
  await spot();await W(300);await tapB(5);let r=await watch(800,s=>s.s==='atk');ok('controller: R1 attacks',r.hit,r.seen.join(','));
  await spot();await W(300);await tapB(7);r=await watch(800,s=>s.s==='atk');ok('controller: R2 heavy-attacks',r.hit,r.seen.join(','));
  await spot();await W(300);await tapB(1);r=await watch(900,s=>s.s==='roll');ok('controller: Circle rolls',r.hit,r.seen.join(','));
  await spot();await W(300);await btn(4,true);r=await watch(800,s=>s.guard);await btn(4,false);ok('controller: L1 guards',r.hit);
  await spot();await W(300);await tapB(9);r=await watch(800,s=>s.panel);ok('controller: Options opens the pause menu',r.hit);
  // D-pad down then Cross moves through the menu without errors; Options again closes it
  await tapB(13);await W(150);await tapB(9);r=await watch(800,s=>!s.panel);ok('controller: Options closes the menu again',r.hit);
  await h.close()}

 // ---------- touch ----------
 {const {h,page,S,spot,watch}=await setup({viewport:{width:844,height:390},touch:true});
  const cdp=await page.context().newCDPSession(page);
  const touch=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x,y,id}))});
  await spot();await W(400);let a=await S();
  await touch('touchStart',[[120,280]]);for(let i=1;i<=6;i++){await touch('touchMove',[[120,280-i*10]]);await W(16)}await page.evaluate(()=>window.__t0=window.__game.G.T);await page.waitForFunction(()=>window.__game.G.T-window.__t0>=1,null,{timeout:120000,polling:100});await touch('touchEnd',[]);let b=await S();
  ok('touch: the left-thumb stick walks the player (1 s of game time)',Math.hypot(b.x-a.x,b.z-a.z)>1.5,`${Math.hypot(b.x-a.x,b.z-a.z).toFixed(2)} m`);
  const tapEl=async id=>{const r=await page.evaluate(id=>{const q=document.getElementById(id).getBoundingClientRect();return [q.x+q.width/2,q.y+q.height/2]},id);await touch('touchStart',[r]);await W(90);await touch('touchEnd',[])};
  await spot();await W(300);await tapEl('bA');let r=await watch(800,s=>s.s==='atk');ok('touch: Strike attacks',r.hit,r.seen.join(','));
  await spot();await W(300);await tapEl('bR');r=await watch(900,s=>s.s==='roll');ok('touch: the roll button rolls',r.hit,r.seen.join(','));
  await spot();await W(300);const g=await page.evaluate(()=>{const q=document.getElementById('bB').getBoundingClientRect();return [q.x+q.width/2,q.y+q.height/2]});
  await touch('touchStart',[g]);r=await watch(800,s=>s.guard);await touch('touchEnd',[]);ok('touch: holding the shield button guards',r.hit);
  // a camera drag on the right turns the view
  const y0=await page.evaluate(()=>window.__game.G.cam.yaw);await touch('touchStart',[[600,200]]);for(let i=1;i<=8;i++){await touch('touchMove',[[600-i*15,200]]);await W(16)}await touch('touchEnd',[]);await W(200);
  const y1=await page.evaluate(()=>window.__game.G.cam.yaw);ok('touch: dragging on the right turns the camera',Math.abs(y1-y0)>.2,`yaw ${y0.toFixed(2)} → ${y1.toFixed(2)}`);
  await h.close()}

 console.log(results.map(r=>r.join('  ')).join('\n'));
 console.log(`${results.filter(r=>r[0]==='PASS').length}/${results.length} passed`);process.exit(results.some(r=>r[0]==='FAIL')?1:0)})();
