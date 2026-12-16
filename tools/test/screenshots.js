const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const p=await b.newPage({viewport:{width:1000,height:600}});const errs=[];p.on('pageerror',e=>errs.push('PE '+e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,300))});
await p.goto(process.env.GAME_URL||'http://localhost:8765/index.html');await p.waitForFunction(()=>!document.getElementById('start').disabled,null,{timeout:240000});
await p.click('#start');await p.evaluate(()=>{document.getElementById('sub').style.display='none';document.getElementById('note').style.display='none'});
const go=async(x,z,face,camf,pitch,steps=10)=>p.evaluate(([x,z,face,camf,pitch,steps])=>{const g=window.__game;g.pl.x=x;g.pl.z=z;g.pl.face=face;g.setCam(camf,pitch);g.step(steps)},[x,z,face,camf,pitch,steps]);
const snap=async n=>{await p.waitForTimeout(900);await p.screenshot({path:`w_${n}.png`})};
const step=n=>p.evaluate(n=>window.__game.step(n),n);const act=k=>p.evaluate(k=>window.__game.act(k),k);
// vanguard front close-up
await go(-6,18,0,Math.PI,.1,30);await snap('van_front');
await act('attack');await step(9);await snap('van_atk');
await step(30);await act('s1');await step(14);await snap('van_spin');
await step(40);await act('s2');await step(20);await snap('van_brand');
// odric and camp
await go(14.4,42.6,0.9,0.9+Math.PI*.75,.12,20);await snap('odric');
// ravagers
await go(33,64,0,0,.18,5);await step(25);await snap('ravager');
// knights
await go(2,120,0,0,.15,5);await step(40);await snap('knight');
// witch
await p.evaluate(()=>window.__game.setClass('witch'));await go(1.5,30,0,Math.PI*.8,.12,30);await snap('witch_front');
await go(1.5,30,0,0,.2,5);await act('attack');await step(14);await snap('witch_bolt');
await step(30);await act('s1');await step(32);await snap('witch_bloom');
await step(40);await act('s2');await step(28);await snap('witch_lance');
// boss
await p.evaluate(()=>window.__game.setClass('vanguard'));await go(0,158,0,1.1,.12,5);await step(75);await snap('boss1');await step(25);await snap('boss2');await step(25);await snap('boss3');
console.log(errs.slice(0,10));await b.close()})();
