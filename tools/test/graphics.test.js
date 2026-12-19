// Graphics test: the four presets set what they claim (resolution, anti-aliasing, shadows, bloom, grass, post-processing),
// and the frame-rate governor lowers the resolution when frames run late, raises it again when they don't, steps the preset
// down only when half resolution is still too slow, and leaves everything alone while paused.
// Headless Chromium renders on the CPU, so real frame rates mean nothing here: the governor is fed frame times directly.
// Run: node tools/test/graphics.test.js   (needs Playwright + Chromium; see tools/test/harness.js)
const {launch}=require('./harness.js');
const results=[];const ok=(name,cond,detail='')=>{results.push([cond?'PASS':'FAIL',name,detail]);};
(async()=>{
 const h=await launch({viewport:{width:1280,height:720},touch:false,gov:true});
 const {page,errors}=h;const E=(f,a)=>page.evaluate(f,a);
 await E(()=>{const g=window.__game;localStorage.clear();g.begin('vanguard');g.gov.warm=0;window.__fakeDt=0});
 const set=q=>E(q=>{const g=window.__game;g.settings.quality=q;g.view.scale=1;g.applySettings();
  const R=g.renderer,C=g.composer,s=g.scene;let grass=0,full=0,vis=0;
  s.traverse(o=>{if(o.isInstancedMesh&&o.userData.grass){grass+=o.visible?o.count:0;full+=o.userData.full}});
  const b=C.passes.find(p=>p.renderTargetBright);const w=R.domElement.width;
  return {pr:R.getPixelRatio(),msaa:C.renderTarget1.samples,shadowMap:R.shadowMap.enabled,shadow:g.G&&window.__game.scene.children.find(o=>o.isDirectionalLight).shadow.mapSize.x,
   reach:window.__game.scene.children.find(o=>o.isDirectionalLight).shadow.camera.right,bloomW:b.renderTargetBright.width,bufW:w,grass,full}},q);
 const U=await set('Ultra'),Hh=await set('High'),M=await set('Medium'),L=await set('Low');
 ok('Ultra renders above 1x on a 1x screen (supersampling)',U.pr===1.5,JSON.stringify({pr:U.pr}));
 ok('Ultra adds 4x MSAA to the post-processing target',U.msaa===4,`samples ${U.msaa}`);
 ok('Ultra: 4096 shadow map covering a wider area',U.shadow===4096&&U.reach===40,`${U.shadow} ±${U.reach}`);
 ok('Ultra: bloom at 3/4 of the buffer',Math.abs(U.bloomW-Math.round(U.bufW*.75))<=2,`${U.bloomW} of ${U.bufW}`);
 ok('High: native resolution, no MSAA, 2048 shadows, bloom at half',Hh.pr===1&&Hh.msaa===0&&Hh.shadow===2048&&Hh.reach===26&&Math.abs(Hh.bloomW-Hh.bufW/2)<=2,JSON.stringify(Hh));
 ok('Medium: 1024 shadows, 60% of the grass, smaller bloom',M.shadow===1024&&Math.abs(M.grass-Math.round(M.full*.6))<=3&&M.bloomW<Hh.bloomW,JSON.stringify({sh:M.shadow,grass:M.grass,full:M.full,bloom:M.bloomW}));
 ok('High draws all the grass',Hh.grass===Hh.full&&Hh.full>1000,`${Hh.grass}/${Hh.full}`);
 ok('Low: no shadows, no grass',!L.shadowMap&&L.grass===0,JSON.stringify({sh:L.shadowMap,grass:L.grass}));
 // the menu cycles through all four and back
 const cyc=await E(async()=>{const g=window.__game;g.settings.quality='Ultra';g.applySettings();g.openPause({tab:'settings'});const seen=[];
  for(let i=0;i<4;i++){const b=document.querySelector('#panel [data-a="qual"]');if(!b)return ['no button'];b.click();seen.push(window.__game.settings.quality)}g.closePanel();return seen});
 ok('the Graphics button cycles Ultra → High → Medium → Low → Ultra',cyc.join()==='High,Medium,Low,Ultra',cyc.join());
 // a frame rendered on every preset without errors
 const drew=await E(async()=>{const g=window.__game,out=[];for(const q of ['Ultra','High','Medium','Low']){g.settings.quality=q;g.applySettings();
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const gl=g.renderer.getContext();out.push(q+':'+gl.getError())}return out});
 ok('every preset draws a frame with no WebGL error',drew.every(s=>s.endsWith(':0')),drew.join(' '));
 // governor: slow frames lower the resolution
 const gv=await E(()=>{const g=window.__game,v=g.view,gov=g.gov;g.settings.quality='High';g.settings.autoRes=true;g.applySettings();gov.wait=0;gov.backoff=4;gov.lastUp=false;gov.floorT=0;gov.settle=0;
  const feed=(fps,secs)=>{for(let i=0;i<secs*2;i++)gov.decide(1/fps)};const r={};
  feed(35,1);r.afterSlow=v.scale;
  feed(35,4);r.floor=v.scale;r.qualAtFloor=g.settings.quality;
  feed(60,2);r.heldDuringWait=v.scale;
  feed(60,10);r.recovered=v.scale;
  // half resolution still too slow: the preset steps down once, and says so
  v.scale=.5;gov.floorT=0;gov.settle=0;feed(30,6.5);r.stepped=g.settings.quality;r.saved=JSON.parse(localStorage.getItem('ashen-reach-settings')).quality;r.note=document.getElementById('note').textContent;
  // paused or adaptive resolution off: nothing changes
  g.settings.quality='High';g.applySettings();v.scale=1;g.G.paused=true;gov.warm=0;window.__fakeDt=0;
  const pr0=g.renderer.getPixelRatio();for(let i=0;i<120;i++)gov.sample(1/20);r.pausedScale=v.scale;g.G.paused=false;
  g.settings.autoRes=false;feed(20,3);r.offScale=v.scale;g.settings.autoRes=true;
  // while playing, real frame samples reach the governor
  gov.wait=0;gov.settle=0;for(let i=0;i<40;i++)gov.sample(1/30);r.liveScale=v.scale;r.livePr=g.renderer.getPixelRatio();
  return r});
 ok('slow frames (35 fps) lower the resolution one step a second, not every window',gv.afterSlow===.8,`scale ${gv.afterSlow}`);
 ok('it bottoms out at half resolution without changing the preset early',gv.floor===.5&&gv.qualAtFloor==='High',`scale ${gv.floor}, ${gv.qualAtFloor}`);
 ok('after slow frames, it waits before raising again',gv.heldDuringWait===.5,`scale ${gv.heldDuringWait}`);
 ok('steady 60 fps raises the resolution again',gv.recovered>gv.floor,`scale ${gv.recovered}`);
 ok('half resolution at 30 fps for 6 s steps the preset down once, saves it and tells the player',gv.stepped==='Medium'&&gv.saved==='Medium'&&/Medium/.test(gv.note),`${gv.stepped} saved ${gv.saved} note "${gv.note}"`);
 ok('paused: frame times are ignored',gv.pausedScale===1,`scale ${gv.pausedScale}`);
 ok('adaptive resolution off: the governor does nothing',gv.offScale===1,`scale ${gv.offScale}`);
 ok('live samples at 30 fps lower the pixel ratio',gv.liveScale<1&&gv.livePr<1,`scale ${gv.liveScale} pr ${gv.livePr}`);
 // frame-rate counter
 const fc=await E(async()=>{const g=window.__game;g.settings.fps=true;g.applySettings();for(let i=0;i<40;i++)g.gov.sample(1/60);const el=document.getElementById('fps');
  const r={shown:getComputedStyle(el).display!=='none',text:el.textContent};g.settings.fps=false;g.applySettings();r.hidden=getComputedStyle(el).display==='none';return r});
 ok('frame-rate counter shows fps, preset and resolution, and hides again',fc.shown&&/\d+ fps · \w+ · \d+% res/.test(fc.text)&&fc.hidden,JSON.stringify(fc));
 // the harness default keeps the governor off, so other suites are unaffected
 const gpu=await E(()=>window.__game.gpu);ok('graphics chip detected (name reported)',typeof gpu.name==='string'&&gpu.name.length>0,gpu.name);
 const real=errors.filter(e=>!/Failed to load resource/.test(e));ok('no page errors',real.length===0,real.slice(0,3).join(' | '));
 for(const [r,n,d] of results)console.log(r.padEnd(5),n,d?' '+d:'');
 const f=results.filter(r=>r[0]==='FAIL').length;console.log(`\n${results.length-f}/${results.length} passed`);await h.close();process.exit(f?1:0)})();
