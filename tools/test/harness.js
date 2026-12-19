// Shared test harness: serves the repo over a local HTTP server, maps the three.js CDN to node_modules,
// and drives frames manually so screenshots are deterministic.
const {chromium}=require('playwright');const http=require('http');const fs=require('fs');const path=require('path');
const ROOT=path.resolve(__dirname,'../..');
const TYPES={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.mp3':'audio/mpeg','.json':'application/json','.css':'text/css','.webp':'image/webp'};
function serve(){return new Promise(ok=>{const s=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(ROOT,p);
 if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':TYPES[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
 s.listen(0,()=>ok(s))})}
async function launch(o={}){const server=await serve();const port=server.address().port;
 const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
 const ctx=await browser.newContext({viewport:o.viewport||{width:1000,height:600},hasTouch:!!o.touch,isMobile:!!o.touch,deviceScaleFactor:1});
 const three=path.join(ROOT,'node_modules/three');
 await ctx.route(/cdn\.jsdelivr\.net\/npm\/three@[^/]+\/(.*)$/,async route=>{const m=route.request().url().match(/three@[^/]+\/(.*)$/);const f=path.join(three,m[1]);
  if(fs.existsSync(f))route.fulfill({path:f,contentType:'text/javascript'});else route.abort()});
 await ctx.route(/fonts\.(googleapis|gstatic)\.com/,r=>r.abort());
 const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 // the frame-rate governor would read CPU-rendered headless frames as a slow machine; tests opt back in with gov:true
 if(!o.gov)await page.addInitScript(()=>{window.__noGov=true});
 if(o.init)await page.addInitScript(o.init); // e.g. a stubbed gamepad
 if(o.manual)await page.addInitScript(()=>{let cb=[];const raf=window.requestAnimationFrame.bind(window);window.__manual=false;
  window.requestAnimationFrame=f=>{if(window.__manual){cb.push(f);return 1}return raf(f)};window.__tick=(n=1,dt=1/30)=>{for(let i=0;i<n;i++){const c=cb;cb=[];window.__fakeNow=(window.__fakeNow||performance.now())+dt*1000;c.forEach(f=>f(window.__fakeNow))}}});
 await page.goto(`http://localhost:${port}/index.html`);
 await page.waitForFunction(()=>window.__game&&window.__game.ready,null,{timeout:240000});
 return {browser,ctx,page,errors,server,port,close:async()=>{await browser.close();server.close()}}}
module.exports={launch,ROOT};
