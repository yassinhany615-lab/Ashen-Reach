// Runs every test suite in turn and reports a summary. Exit code 1 if any suite fails.
const {spawnSync}=require('child_process');const path=require('path');
const SUITES=['combat','world','progression','magic','classes','ui','audio','input','idle','graphics'];let bad=[];
for(const s of SUITES){const t0=Date.now();const r=spawnSync(process.execPath,[path.join(__dirname,s+'.test.js')],{encoding:'utf8'});
 const out=(r.stdout||'')+(r.stderr||'');const fails=out.split('\n').filter(l=>/^FAIL/.test(l));const sum=(out.match(/\d+\/\d+ passed/)||['no summary'])[0];
 console.log(`${r.status===0?'ok  ':'FAIL'}  ${s.padEnd(12)} ${sum}  (${((Date.now()-t0)/1000).toFixed(0)} s)`);fails.forEach(l=>console.log('      '+l));if(r.status!==0)bad.push(s)}
console.log(bad.length?`failed: ${bad.join(', ')}`:'all suites passed');process.exit(bad.length?1:0);
