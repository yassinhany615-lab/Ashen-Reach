// Idle test: with nothing touched, nothing moves. Covers inputs that can go stale and drive the player or camera on their own:
// a controller the browser does not map as "standard" (triggers rest at -1), a worn stick resting off-centre,
// keys still held when the window loses focus, and the touch stick when the app goes to the background.
// Run: node tools/test/idle.test.js   (needs Playwright + Chromium; see tools/test/harness.js)
const {launch}=require('./harness.js');
const results=[];const ok=(name,cond,detail='')=>{results.push([cond?'PASS':'FAIL',name,detail]);};
const W=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const h=await launch({viewport:{width:844,height:390},touch:true,init:()=>{
  // a DualSense as some browsers report it without the standard mapping: LX LY L2 RX RY R2 (+ a d-pad hat axis resting at 1.29)
  const pad={id:'054c-0ce6-Wireless Controller',index:0,connected:true,mapping:'',axes:[0,0,-1,0,0,-1,1.2857],buttons:Array.from({length:18},()=>({pressed:false,value:0})),timestamp:0};
  window.__pad=pad;navigator.getGamepads=()=>[pad,null,null,null]}});
 const {page,errors}=h;const E=(f,a)=>page.evaluate(f,a);
 await E(async()=>{const g=window.__game,G=g.G;localStorage.clear();g.begin('vanguard');for(const e of G.enemies){e.x+=500;e.home={x:e.x,z:e.z}}window.__I=await import('/src/input.js')});
 const read=()=>E(()=>{const I=window.__I;I.pollPad();const m=I.readMove(1/30);return {mx:+m.mx.toFixed(3),my:+m.my.toFixed(3),cdx:+m.cam.dx.toFixed(4),cdy:+m.cam.dy.toFixed(4)}});
 const still=m=>m.mx===0&&m.my===0&&m.cdx===0&&m.cdy===0;
 // 1 non-standard pad at rest
 let m;for(let i=0;i<3;i++)m=await read();
 ok('non-standard controller at rest: no movement, no camera turn',still(m),JSON.stringify(m));
 await E(()=>{window.__pad.axes[1]=-1});m=await read();ok('non-standard controller: left stick still walks',m.my<-.5,JSON.stringify(m));
 await E(()=>{window.__pad.axes[1]=0;window.__pad.axes[3]=1});m=await read();ok('non-standard controller: right stick still turns the camera',m.cdx>0&&m.mx===0&&m.my===0,JSON.stringify(m));
 await E(()=>{window.__pad.axes[3]=0;window.__pad.axes[5]=1});m=await read();ok('non-standard controller: pulling R2 does not move or turn',m.mx===0&&m.my===0&&m.cdx===0&&m.cdy===0,JSON.stringify(m));
 await E(()=>{window.__pad.axes[5]=-1});m=await read();ok('non-standard controller: R2 released, still nothing',still(m),JSON.stringify(m));
 // 2 a worn stick resting slightly off-centre (standard mapping)
 await E(()=>{Object.assign(window.__pad,{mapping:'standard',axes:[.17,.12,.15,-.14]})});m=await read();
 ok('standard controller with a worn stick resting off-centre: no movement or camera turn',still(m),JSON.stringify(m));
 await E(()=>{window.__pad.axes=[0,-1,0,0]});m=await read();ok('standard controller: full stick still walks at full speed',m.my<=-.99,JSON.stringify(m));
 await E(()=>{window.__pad.axes=[0,0,0,0];window.__pad.connected=false});m=await read();
 // 3 keys held when the window loses focus
 await E(()=>{dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW'}));dispatchEvent(new KeyboardEvent('keydown',{code:'ArrowLeft'}))});m=await read();
 const held=m.my<0;await E(()=>dispatchEvent(new Event('blur')));m=await read();
 ok('keys held when the window loses focus are released',held&&still(m),JSON.stringify(m));
 // 4 touch stick held while the app goes to the background (no pointerup ever arrives)
 const cdp=await page.context().newCDPSession(page);const touch=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y])=>({x,y}))});
 await E(()=>{window.__game.G.paused=false});await W(300);
 await touch('touchStart',[[120,280]]);for(let i=1;i<=6;i++){await touch('touchMove',[[120,280-i*10]]);await W(16)}
 const before=await E(()=>window.__I.input.my);
 await E(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});
 const after=await E(()=>window.__I.input.my);
 ok('touch stick held when the app goes to the background is released',before<-.5&&after===0,`before ${before.toFixed(2)}, after ${after}`);
 await E(()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true})});
 await touch('touchEnd',[]);
 // 5 the player stands still over 3 s of game time with nothing touched
 const s=await E(()=>{const g=window.__game,G=g.G,pl=G.pl;g.tp(-3,22);pl.s={name:'loco',t:0};for(let i=0;i<10;i++)g.step(1/30);const x0=pl.x,z0=pl.z,f0=pl.face,y0=G.cam.yaw;
  for(let i=0;i<90;i++){window.__I.pollPad();g.step(1/30)}return {d:Math.hypot(pl.x-x0,pl.z-z0),f:Math.abs(pl.face-f0),y:Math.abs(G.cam.yaw-y0)}});
 ok('nothing touched for 3 s: the player does not move or turn, the camera does not turn',s.d<.001&&s.f<.001&&s.y<.001,JSON.stringify(s));
 // 6 every animation keeps the feet on the ground at some point (a clip whose feet never come down floats the body)
 const scan=await E(async()=>{const A=await import('/src/assets.js');const g=window.__game;const bad=[];let n=0;
  for(const key of['hollow1','vanguard']){const a=A.makeActor(key);const R=a.root;const feet=['mixamorigLeftToeBase','mixamorigRightToeBase','mixamorigLeftFoot','mixamorigRightFoot'].map(x=>R.getObjectByName(x)).filter(Boolean);
   for(const name of Object.keys(g.CL)){let act;try{act=A.play(a,name,{loop:true,fade:0})}catch(e){continue}n++;const dur=act.getClip().duration;let lo=1e9;
    for(let i=0;i<=12;i++){act.time=dur*i/12;a.mixer.update(0);R.updateMatrixWorld(true);lo=Math.min(lo,...feet.map(b=>b.getWorldPosition(new b.position.constructor()).y))}
    if(lo>.25||lo<-.3)bad.push(key+'/'+name+' '+lo.toFixed(2))}}
  return {n,bad}});
 ok(`every animation touches the ground (${scan.n} clip/body pairs)`,scan.bad.length===0,scan.bad.join(', '));
 // 7 idle enemies stand on the ground
 const fl=await E(async()=>{const g=window.__game,G=g.G,W=await import('/src/world.js');const bad=[];
  for(const e of G.enemies){e.home={x:e.spawn.x,z:e.spawn.z};e.x=e.spawn.x;e.z=e.spawn.z;g.tp(e.home.x+40*Math.sin(1),e.home.z+40*Math.cos(1));G.pl.iframes=999;for(let i=0;i<6;i++)g.step(1/30);if(!e.a.root.visible||e.s.name==='dead')continue;e.a.root.updateMatrixWorld(true);
   const m=Math.min(...['mixamorigLeftToeBase','mixamorigRightToeBase'].map(n=>e.a.root.getObjectByName(n)).filter(Boolean).map(b=>b.getWorldPosition(new b.position.constructor()).y))-W.groundY(e.x,e.z);
   if(Math.abs(m)>.3)bad.push(e.type+' '+e.a.curName+' '+m.toFixed(2))}return bad});
 ok('idle enemies stand on the ground, none float',fl.length===0,fl.slice(0,5).join(', '));
 const real=errors.filter(e=>!/Failed to load resource/.test(e));ok('no page errors',real.length===0,real.slice(0,3).join(' | '));
 for(const [r,n,d] of results)console.log(r.padEnd(5),n,d?' '+d:'');
 const f=results.filter(r=>r[0]==='FAIL').length;console.log(`\n${results.length-f}/${results.length} passed`);await h.close();process.exit(f?1:0)})();
