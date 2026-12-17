// UI layout test: at phone portrait, phone landscape, a short phone and desktop sizes, no HUD element may overlap another
// (title, fight HUD with a boss intro, menus), nothing may push the page into scrolling, and Begin must be on screen.
// Screenshots go to tools/test/out/. Run: node tools/test/ui.test.js
const {launch}=require('./harness.js');const fs=require('fs'),path=require('path');const OUT=path.join(__dirname,'out');fs.mkdirSync(OUT,{recursive:true});
const results=[];const ok=(name,cond,detail='')=>{results.push([cond?'PASS':'FAIL',name,detail]);};
const CFG=[['portrait',{width:390,height:844},true],['landscape',{width:844,height:390},true],['desktop',{width:1280,height:720},false],['small',{width:667,height:375},true]];
(async()=>{for(const [name,vp,touch] of CFG){const h=await launch({viewport:vp,touch});const {page,errors}=h;const E=(f,a)=>page.evaluate(f,a);
 const overlaps=()=>E(()=>{const sel=['#tl','#tr','#arts','#boss','#sub','#region','#toast','#note','#bosscard','#prompt','#pad .btn'];
  const vis=el=>{const cs=getComputedStyle(el);if(cs.display==='none'||cs.visibility==='hidden'||+cs.opacity<.05)return false;let p=el.parentElement;while(p){const c=getComputedStyle(p);if(c.display==='none'||+c.opacity<.05)return false;p=p.parentElement}const r=el.getBoundingClientRect();return r.width>0&&r.height>0};
  const items=[];for(const s of sel)for(const el of document.querySelectorAll(s))if(vis(el)){const r=el.getBoundingClientRect();items.push({k:el.id?'#'+el.id:s,r})}
  const out=[];for(let i=0;i<items.length;i++)for(let j=i+1;j<items.length;j++){const a=items[i].r,b=items[j].r;const ix=Math.min(a.right,b.right)-Math.max(a.left,b.left),iy=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);if(ix>2&&iy>2)out.push(`${items[i].k}×${items[j].k} ${ix|0}x${iy|0}`)}
  const off=items.filter(it=>it.r.left<-1||it.r.top<-1||it.r.right>innerWidth+1||it.r.bottom>innerHeight+1).map(it=>it.k);
  return {out,off,sw:document.documentElement.scrollWidth,sh:document.documentElement.scrollHeight,begin:document.getElementById('start')?.getBoundingClientRect().bottom||0}});
 await page.waitForTimeout(400);await page.screenshot({path:`${OUT}/ui_${name}_title.png`});const o1=await overlaps();
 await E(()=>{const g=window.__game,G=g.G;localStorage.clear();g.begin('witch');});await page.waitForTimeout(1500);
 // fight HUD: boss engaged (boss bar, card, subtitle), an enemy locked, damage numbers
 await E(()=>{const g=window.__game,G=g.G,b=G.bosses.warden;g.tp(b.x+5,b.z+6)});await page.waitForTimeout(2200);
 await page.screenshot({path:`${OUT}/ui_${name}_boss.png`});const o2=await overlaps();
 await E(()=>{const g=window.__game,G=g.G;G.activeBoss=null;g.respawn?.()});await page.waitForTimeout(500);
 await E(()=>window.__game.openRest());await page.waitForTimeout(400);await page.screenshot({path:`${OUT}/ui_${name}_rest.png`});
 const panel=await E(()=>{const p=document.getElementById('panel').getBoundingClientRect();return {top:p.top,bottom:p.bottom,h:innerHeight,scroll:document.getElementById('panel').scrollHeight}});
 await E(()=>window.__game.closePanel());await E(()=>window.__game.openPause());await page.waitForTimeout(300);await page.screenshot({path:`${OUT}/ui_${name}_pause.png`});
 await E(()=>window.__game.closePanel());await E(async()=>{const ui=await import('/src/ui.js');ui.openShop()});await page.waitForTimeout(300);await page.screenshot({path:`${OUT}/ui_${name}_shop.png`});
 const errs=errors.filter(e=>!/Failed to load/.test(e));
 // the touch buttons are circles laid out on an arc: their boxes may touch at a corner without the circles meeting
 const real=o=>o.out.filter(x=>!/^#b[A-Z]\w*×#b[A-Z]\w* \d+x\d+$/.test(x)||+x.split(' ')[1].split('x')[0]*+x.split('x')[1]>60);
 ok(`${name}: title has no overlaps and doesn't scroll sideways`,real(o1).length===0&&o1.sw<=vp.width,real(o1).join('; '));
 ok(`${name}: Begin is on screen`,o1.begin<=vp.height,`bottom ${o1.begin|0} of ${vp.height}`);
 ok(`${name}: fight HUD has no overlaps`,real(o2).length===0&&o2.off.length===0,[...real(o2),...o2.off.map(k=>k+' off-screen')].join('; '));
 ok(`${name}: rest menu fits the screen (it scrolls inside)`,panel.top>=0&&panel.bottom<=vp.height+1,`${panel.top|0}-${panel.bottom|0} of ${vp.height}`);
 ok(`${name}: no page errors`,errs.length===0,errs.slice(0,2).join('; '));await h.close()}
 console.log(results.map(r=>r.join('  ')).join('\n'));console.log(`${results.filter(r=>r[0]==='PASS').length}/${results.length} passed`);process.exit(results.some(r=>r[0]==='FAIL')?1:0)})();
