// Audio test: every recorded effect and ambience decodes, music streams and loops, the overlap cap holds,
// and every voice line in the script has a file. Run: node tools/test/audio.test.js
const {launch}=require('./harness.js');const fs=require('fs'),path=require('path');
const results=[];const ok=(name,cond,detail='')=>{results.push([cond?'PASS':'FAIL',name,detail]);};
(async()=>{const h=await launch({viewport:{width:800,height:450}});const {page,errors}=h;const E=(f,a)=>page.evaluate(f,a);
 const bad=[];page.on('response',r=>{if(/\/(sfx|voice)\//.test(r.url())&&r.status()>=400)bad.push(r.url().split('/').slice(-2).join('/')+' '+r.status())});
 await E(()=>{const g=window.__game;localStorage.clear();g.begin('vanguard');g.G.paused=true});
 await page.mouse.click(400,225);await page.waitForTimeout(6000);
 const A=await E(async()=>(await import('/src/audio.js')).audioDebug());
 const want=['swing_light','swing_heavy','hit_flesh','hit_heavy','hit_armor','block','parry','roll','step','step_water','roar_beast','roar_boss','cast','explode','heal','levelup','beacon','death','groan','pickup','crumble','bolt','gate','grab','growl','wind','marsh','fire'];
 const miss=want.filter(k=>!A.decoded.includes(k));
 ok('the audio context runs',A.state==='running',A.state);
 ok('every recorded effect and ambience decodes',miss.length===0,miss.length?'missing: '+miss.join(', '):`${want.length} files`);
 ok('region ambience is playing',!!A.amb,A.amb);
 // music: streamed, starts, keeps playing
 const mus=await E(async()=>{const au=await import('/src/audio.js');const made=[];const O=window.Audio;window.Audio=function(...a){const el=new O(...a);made.push(el);return el};
  au.setMusic('music_boss');let el;for(let i=0;i<20;i++){await new Promise(r=>setTimeout(r,500));el=made[0];if(el&&el.currentTime>.5)break}window.Audio=O;
  return {made:made.length,playing:el&&!el.paused,t:el?.currentTime||0,loop:el?.loop,dur:el?.duration,music:au.audioDebug().music}});
 ok('boss music streams and plays (looped)',mus.made===1&&mus.playing&&mus.t>.5&&mus.loop,JSON.stringify(mus));
 // overlap cap: 20 hits in one frame leave at most 4 copies live
 const cap=await E(async()=>{const au=await import('/src/audio.js');for(let i=0;i<20;i++)au.sfx('hit_flesh',{});const n1=au.audioDebug().live.hit_flesh;await new Promise(r=>setTimeout(r,60));for(let i=0;i<20;i++)au.sfx('hit_flesh',{});return [n1,au.audioDebug().live.hit_flesh]});
 ok('a burst of the same sound is capped',cap[0]===1&&cap[1]<=4,`live copies ${cap.join(' → ')}`);
 // every scripted line has a voice file on disk
 const lines=await E(async()=>{const n=await import('/src/npcs.js');const L=(await import('/src/audio.js')).LINES;return Object.entries(L).map(([k,v])=>[k,v.file])});
 const noFile=lines.filter(([k,f])=>!f||!fs.existsSync(path.join(__dirname,'../..',f))).map(([k])=>k);
 ok('every voice line has its audio file',noFile.length===0,noFile.length?noFile.join(', '):`${lines.length} lines`);
 ok('no audio file failed to load',bad.length===0,bad.join('; '));
 console.log(results.map(r=>r.join('  ')).join('\n'));
 const real=errors.filter(e=>!/Failed to load resource/.test(e));console.log('page errors:',real.length?real.slice(0,10):'none');
 console.log(`${results.filter(r=>r[0]==='PASS').length}/${results.length} passed`);await h.close();process.exit(results.some(r=>r[0]==='FAIL')||real.length?1:0)})();
