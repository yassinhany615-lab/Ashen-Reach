// Visual effects: glows, shock rings, sparks, blade trails, danger zones, damage numbers, projectiles.
import {THREE,scene,camera,glowTex,softTex} from './core.js';
import {groundY} from './world.js';
import {clamp,sstep} from './util.js';

const add=THREE.AdditiveBlending;
export const C={EMBER:new THREE.Color(5,1.9,.5),EMBER2:new THREE.Color(3,.9,.25),ASH:new THREE.Color(1.6,1.2,.9),TRAIL:new THREE.Color(1.5,1.4,1.25),
 TELE:new THREE.Color(3.5,3.2,2.6),DANGER:new THREE.Color(4,.5,.2),GRAVE:new THREE.Color(.8,3,2.6),WARD:new THREE.Color(1.6,2.2,4),BLOOD:new THREE.Color(.9,.12,.08),SPARK:new THREE.Color(4,2.6,1.2),
 ICE:new THREE.Color(1.5,3,4.6),ARC:new THREE.Color(1.4,2.2,4.6),GRAV:new THREE.Color(2.3,1,4.2),SHADE:new THREE.Color(.35,.08,.55),SHADE2:new THREE.Color(1.3,.35,2),
 HOLY:new THREE.Color(4,3.4,2),BOLT:new THREE.Color(3,3.4,5),BLOODG:new THREE.Color(3,.25,.18)};
const FX=[];
// pooled additive sprites
const pool=[];
function sprite(color,blend=add){let m=pool.pop();if(!m){m=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,transparent:true,depthWrite:false}));scene.add(m)}
 m.material.color.copy(color);if(m.material.blending!==blend){m.material.blending=blend;m.material.needsUpdate=true}m.material.opacity=1;m.visible=true;return m}
export function glow(x,y,z,color,size,life,v=[0,0,0],grow=1,o={}){const m=sprite(color,o.normal?THREE.NormalBlending:add);m.position.set(x,y,z);m.scale.setScalar(size);
 FX.push({m,life,t:0,v,size,grow,grav:o.grav||0,kind:'s'});return m}
const ringGeo=new THREE.RingGeometry(.86,1,56);
export function ring(x,y,z,r,color,life,w=1){const m=new THREE.Mesh(ringGeo,new THREE.MeshBasicMaterial({color,blending:add,transparent:true,depthWrite:false,side:2}));
 m.rotation.x=-Math.PI/2;m.position.set(x,y,z);scene.add(m);FX.push({m,life,t:0,ring:r,w,kind:'r'});return m}
export function burst(x,y,z,k=1,col=C.EMBER,col2=C.EMBER2){glow(x,y,z,col,1.6*k,.35,[0,0,0],2.2);for(let i=0;i<8*k;i++){const a=Math.random()*6.28,s=2+Math.random()*3;glow(x,y,z,col2,.22,.5+Math.random()*.3,[Math.cos(a)*s,1+Math.random()*3,Math.sin(a)*s],.3,{grav:6})}}
// directional impact: a flash plus sparks thrown along the blade's travel
export function impact(x,y,z,dx,dz,heavy,blocked,flesh=true){const n=Math.hypot(dx,dz)||1;dx/=n;dz/=n;
 glow(x,y,z,blocked?C.ASH:C.SPARK,blocked?.9:heavy?1.8:1.2,.14,[0,0,0],1.7);
 const k=blocked?10:heavy?14:8;for(let i=0;i<k;i++){const s=3+Math.random()*6,sp=(Math.random()-.5)*1.6;glow(x,y,z,blocked?C.SPARK:flesh&&i%2?C.BLOOD:C.EMBER2,.12+Math.random()*.1,.25+Math.random()*.3,
  [(dx+sp*dz)*s,1+Math.random()*3,(dz-sp*dx)*s],.4,{grav:14,normal:flesh&&i%2&&!blocked})}}
export function updateFX(dt){for(let i=FX.length-1;i>=0;i--){const f=FX[i];f.t+=dt;const q=f.t/f.life;
 if(q>=1){if(f.kind==='s'){f.m.visible=false;pool.push(f.m)}else{scene.remove(f.m);f.m.material.dispose?.();if(f.geo)f.m.geometry.dispose()}FX.splice(i,1);continue}
 if(f.kind==='r'){f.m.scale.setScalar(.2+f.ring*sstep(0,1,Math.min(1,q*2.2)));f.m.material.opacity=(1-q)*f.w}
 else if(f.kind==='s'){f.v[1]-=f.grav*dt;f.m.position.x+=f.v[0]*dt;f.m.position.y+=f.v[1]*dt;f.m.position.z+=f.v[2]*dt;f.m.scale.setScalar(f.size*(1+(f.grow-1)*q));f.m.material.opacity=1-q*q}
 else if(f.kind==='n'){f.m.position.y+=dt*.9;f.m.material.opacity=q<.7?1:1-(q-.7)/.3}}
 updateTrails(dt);updateZones(dt);updateNumbers()}

/* ---------- blade trails: a ribbon through the last few blade positions ---------- */
const TRAILS=[];
export function makeTrail(color=C.TRAIL,n=10){const pos=new Float32Array(n*2*3),alpha=new Float32Array(n*2);const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('alpha',new THREE.BufferAttribute(alpha,1));const idx=[];for(let i=0;i<n-1;i++){const a=i*2;idx.push(a,a+1,a+2,a+1,a+3,a+2)}g.setIndex(idx);
 const m=new THREE.ShaderMaterial({uniforms:{uColor:{value:color.clone()}},vertexShader:'attribute float alpha;varying float vA;void main(){vA=alpha;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform vec3 uColor;varying float vA;void main(){gl_FragColor=vec4(uColor*vA,vA);}',transparent:true,blending:add,depthWrite:false,side:THREE.DoubleSide});
 const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;scene.add(mesh);const t={mesh,n,pts:[],on:false,fade:0,color:m.uniforms.uColor.value};TRAILS.push(t);return t}
export function trailPush(t,b,tip){t.pts.unshift([b.x,b.y,b.z,tip.x,tip.y,tip.z]);if(t.pts.length>t.n)t.pts.pop();t.fade=1}
function updateTrails(dt){for(const t of TRAILS){if(!t.on){t.fade=Math.max(0,t.fade-dt*6);if(t.fade<=0){t.pts.length=0}}
 const P=t.mesh.geometry.attributes.position,A=t.mesh.geometry.attributes.alpha;
 for(let i=0;i<t.n;i++){const p=t.pts[Math.min(i,t.pts.length-1)];if(!p){A.setX(i*2,0);A.setX(i*2+1,0);continue}P.setXYZ(i*2,p[0],p[1],p[2]);P.setXYZ(i*2+1,p[3],p[4],p[5]);
  const a=(1-i/(t.n-1))*t.fade*(i<t.pts.length?1:0);A.setX(i*2,a*.15);A.setX(i*2+1,a*.85)}P.needsUpdate=true;A.needsUpdate=true}}

/* ---------- danger zones: ground decals that warn where a big attack will land ---------- */
const zoneGeo=new THREE.CircleGeometry(1,48);const ZONES=[];
export function zone(x,z,r,life,color=C.DANGER,o={}){const m=new THREE.Mesh(o.rect?new THREE.PlaneGeometry(o.w,o.l):zoneGeo,new THREE.ShaderMaterial({uniforms:{uC:{value:color},uT:{value:0},uRect:{value:o.rect?1:0}},transparent:true,depthWrite:false,blending:add,
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'uniform vec3 uC;uniform float uT,uRect;varying vec2 vUv;void main(){float d=uRect>.5?max(abs(vUv.x-.5)*2.,abs(vUv.y-.5)*2.):length(vUv-.5)*2.;float fill=step(d,uT)*.22;float edge=smoothstep(.93,.99,d)*(1.-step(1.,d));float inside=1.-step(1.,d);vec3 n=uC/max(max(uC.r,uC.g),max(uC.b,.001));vec3 col=(n*fill*.55+uC*edge*.5)*inside;gl_FragColor=vec4(col,(fill+edge*.9)*inside);}'}));
 m.rotation.x=-Math.PI/2;if(o.rect){m.rotation.z=-(o.ry||0)}m.position.set(x,groundY(x,z)+.06,z);if(!o.rect)m.scale.setScalar(r);scene.add(m);const zz={m,life,t:0,o};ZONES.push(zz);return zz}
function updateZones(dt){for(let i=ZONES.length-1;i>=0;i--){const z=ZONES[i];z.t+=dt;z.m.material.uniforms.uT.value=Math.min(1,z.t/z.life);if(z.t>=z.life+.15||z.kill){scene.remove(z.m);z.m.material.dispose();if(z.o.rect)z.m.geometry.dispose();ZONES.splice(i,1)}}}
export function clearZones(){for(const z of ZONES)z.kill=true}

/* ---------- floating damage numbers (HTML, positioned each frame) ---------- */
const NUMS=[];const layer=document.getElementById('nums');const V=new THREE.Vector3();
export function number(x,y,z,v,kind=''){if(!layer)return;const el=document.createElement('div');el.className='num '+kind;el.textContent=v;layer.append(el);NUMS.push({el,x,y,z,t:performance.now(),dx:(Math.random()-.5)*30})}
function updateNumbers(){const now=performance.now();for(let i=NUMS.length-1;i>=0;i--){const n=NUMS[i],age=(now-n.t)/900;if(age>1){n.el.remove();NUMS.splice(i,1);continue}
 V.set(n.x,n.y+age*.8,n.z).project(camera);if(V.z>1){n.el.style.opacity=0;continue}const W=innerWidth,H=innerHeight;
 n.el.style.transform=`translate(${(V.x*.5+.5)*W+n.dx*age}px,${(-V.y*.5+.5)*H}px) translate(-50%,-50%) scale(${1+.3*(1-Math.min(1,age*4))})`;n.el.style.opacity=age<.7?1:1-(age-.7)/.3}}

/* ---------- projectiles (bolts, orbs) for either side ---------- */
export const shots=[];
// o: {x,y,z,dir,speed,dmg,life,team,home,turn,color,size,pierce,onHit(target,shot),targets()}
export function shoot(o){const core=glow(o.x,o.y,o.z,o.color||C.EMBER,o.size||.55,99);const s={...o,core,vx:Math.sin(o.dir)*o.speed,vz:Math.cos(o.dir)*o.speed,vy:o.vy||0,hit:new Set(),trail:0};shots.push(s);return s}
export function updateShots(dt){for(let i=shots.length-1;i>=0;i--){const b=shots[i];b.life-=dt;
 if(b.home&&!b.home.dead){const want=Math.atan2(b.home.x-b.x,b.home.z-b.z),cur=Math.atan2(b.vx,b.vz),sp=Math.hypot(b.vx,b.vz),n=cur+clamp(((want-cur+Math.PI*3)%(Math.PI*2))-Math.PI,-dt*b.turn,dt*b.turn);b.vx=Math.sin(n)*sp;b.vz=Math.cos(n)*sp;
  const ty=(b.home.y??groundY(b.home.x,b.home.z))+1.1;b.vy+=(ty-b.y)*dt*3;b.vy*=.92}
 b.x+=b.vx*dt;b.z+=b.vz*dt;b.y+=b.vy*dt;const gy=groundY(b.x,b.z);if(b.y<gy+.3)b.y=gy+.3;b.core.position.set(b.x,b.y,b.z);
 b.trail-=dt;if(b.trail<=0){b.trail=.03;glow(b.x,b.y,b.z,b.color2||C.EMBER2,(b.size||.55)*.55,.35,[(Math.random()-.5)*.6,.4+Math.random()*.4,(Math.random()-.5)*.6],.4)}
 let done=false;for(const t of b.targets()){if(b.hit.has(t)||t.dead)continue;const ty=t.y??groundY(t.x,t.z);if(Math.hypot(t.x-b.x,t.z-b.z)<(t.r||.5)+.35&&b.y>ty-.2&&b.y<ty+(t.h||1.8)+.3){b.hit.add(t);b.onHit(t,b);if(!b.pierce){done=true;break}}}
 if(b.wall&&b.wall(b.x,b.z,b.y))done=true;
 if(done||b.life<=0){burst(b.x,b.y,b.z,done?1:.6,b.color||C.EMBER,b.color2||C.EMBER2);b.core.visible=false;pool.push(b.core);shots.splice(i,1)}}}
export function clearShots(){for(const b of shots){b.core.visible=false;pool.push(b.core)}shots.length=0}
