const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const [r,a,out,t,p]=process.argv.slice(2);const n=JSON.parse(r).length,m=a.split(',').length;
const pg=await b.newPage({viewport:{width:220*n,height:260*m}});pg.on('pageerror',e=>console.log('ERR',e.message));
await pg.goto(`http://localhost:8765/sword.html?c=${process.env.C||"warden"}&r=${encodeURIComponent(r)}&a=${a}&t=${t||.3}&p=${encodeURIComponent(p||'[0,0.08,0.03]')}`);await pg.waitForFunction(()=>window.done,null,{timeout:200000});await pg.screenshot({path:out});await b.close()})();
