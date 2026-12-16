const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
for(const cls of['vanguard','witch']){
const p=await b.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200))});
await p.goto(process.env.GAME_URL||'http://localhost:8765/index.html');await p.evaluate(()=>localStorage.clear());await p.reload();
await p.waitForFunction(()=>!document.getElementById('start').disabled,null,{timeout:240000});await p.tap(`.cl[data-c=${cls}]`);await p.tap('#start');
const ev=(f,a)=>p.evaluate(f,a);
console.log(cls,'hero',await ev(()=>window.__game.hero.key));
console.log('fall',await ev(()=>{const g=window.__game;g.pl.x=-3;g.pl.z=109;g.step(90);return JSON.stringify({dead:g.pl.dead,y:g.pl.y.toFixed(1)})}));
console.log('respawn',await ev(()=>{const g=window.__game;g.step(130);return JSON.stringify({dead:g.pl.dead,x:g.pl.x.toFixed(1),z:g.pl.z.toFixed(1),drop:!!g.save.drop})}));
// skills vs hollows near z=38: count damage dealt
console.log('skills',await ev(()=>{const g=window.__game;const out={};g.pl.hp=1e6;
  for(const k of['attack','heavy','s1','s2']){const alive=g.enemies.filter(e=>!e.dead&&e.type==='hollow');const e=alive[0];if(!e){out[k]='no target';continue}
   g.pl.x=e.x;g.pl.z=e.z-2.2;g.pl.face=0;e.face=Math.PI;g.step(1);g.pl.state={name:'idle',p:0,t:0,dur:0};g.pl.fp=100;g.pl.st=100;g.pl.lock=e;
   const before=g.enemies.reduce((a,e)=>a+Math.max(0,e.hp),0);g.act(k);let fx=0;for(let i=0;i<70;i++){g.step(1);fx=Math.max(fx,g.FX.length)}
   out[k]=Math.round(before-g.enemies.reduce((a,e)=>a+Math.max(0,e.hp),0))+' dmg, fx '+fx+(g.pl.brand>0?' brand':'')}return JSON.stringify(out)}));
console.log('boss',await ev(()=>{const g=window.__game;g.pl.hp=100;g.pl.x=0;g.pl.z=165;g.pl.y=0;g.step(400);return JSON.stringify({hp:Math.round(g.pl.hp),dead:g.pl.dead,active:g.boss.active})}));
console.log('kill boss',await ev(()=>{const g=window.__game;g.step(140);g.pl.x=0;g.pl.z=165;g.pl.hp=1e6;g.boss.active=false;g.step(5);g.boss.hp=40;let n=0;
  for(let i=0;i<80&&!g.boss.dead;i++){g.pl.face=Math.atan2(g.boss.x-g.pl.x,g.boss.z-g.pl.z);g.pl.x=g.boss.x-Math.sin(g.pl.face)*2.2;g.pl.z=g.boss.z-Math.cos(g.pl.face)*2.2;g.pl.state={name:'idle',p:0,t:0,dur:0};g.pl.lock=g.boss;
   g.act('attack');g.step(25);n++}g.step(200);
  return JSON.stringify({bossDead:g.boss.dead,saved:g.save.bossDead,embers:g.save.embers,swings:n,bossVisible:g.boss.a.root.visible})}));
await p.screenshot({path:`win_${cls}.png`});
console.log('errors',errs);await p.close()}
await b.close()})();
