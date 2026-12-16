const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const [ch,out,n,...clips]=process.argv.slice(2);const p=await b.newPage({viewport:{width:110*n+150,height:150*clips.length}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto(`http://localhost:8765/strip.html?c=${ch}&n=${n}&a=${clips.join(',')}`,{timeout:120000});await p.waitForFunction(()=>window.done,{timeout:500000});await p.screenshot({path:out});await b.close()})();
