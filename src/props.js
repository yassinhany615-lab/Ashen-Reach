// Everything you see standing on the terrain, region by region. Builds meshes and registers colliders.
import {THREE,scene,M,glowTex,canvasTex} from './core.js';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {terrainH,pathX,ARENAS,BRIDGE,CRYPT,BEACONS,SECRET_WALLS,addCircle,addWall,wallRing,regionAt,WATER_Y} from './world.js';
import {fbm,vn,seeded,isTouch,angDiff} from './util.js';

const rand=seeded(1337);
export const windU={uTime:{value:0}};
export const lightSources=[]; // {x,y,z,color,intensity,range,flicker} — the nearest few get a real light (see lights.js)
export const fogWalls={};     // arena gates
export const secretMeshes={}; // illusory walls
export const beaconMeshes=[];

/* ---------- small builders ---------- */
function worldUV(g,s=2.5){const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;for(let i=0;i<p.count;i++){const ax=Math.abs(n.getX(i)),ay=Math.abs(n.getY(i)),az=Math.abs(n.getZ(i)),x=p.getX(i),y=p.getY(i),z=p.getZ(i);
 if(ay>=ax&&ay>=az)uv.setXY(i,x/s,z/s);else if(ax>=az)uv.setXY(i,z/s,y/s);else uv.setXY(i,x/s,y/s)}uv.needsUpdate=true;return g}
function scaleUV(g,su,sv){const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*su,uv.getY(i)*sv);return g}
export const box=(w,h,d,mat,x,y,z,ry=0,cast=true)=>{const b=new THREE.Mesh(worldUV(new THREE.BoxGeometry(w,h,d)),mat);b.position.set(x,y,z);b.rotation.y=ry;b.castShadow=cast;b.receiveShadow=true;b.userData.batch=true;scene.add(b);return b};
export const cyl=(r1,r2,h,mat,x,y,z,seg=10)=>{const c=new THREE.Mesh(scaleUV(new THREE.CylinderGeometry(r1,r2,h,seg),Math.max(1,Math.round(r1*2.5)),h/2.5),mat);c.position.set(x,y,z);c.castShadow=c.receiveShadow=true;c.userData.batch=true;scene.add(c);return c};
function column(x,z,h,mat=M.stone){const y=terrainH(x,z);cyl(.55,.65,h,mat,x,y+h/2,z,12);box(1.5,.35,1.5,mat,x,y+.17,z);if(h>4)box(1.4,.3,1.4,mat,x,y+h+.15,z);addCircle(x,z,.75)}
// a straight wall from a to b with a collider; `broken` knocks random notches out of the top
function wallLine(ax,az,bx,bz,h,mat=M.stone,th=.9,broken=0){const len=Math.hypot(bx-ax,bz-az),ry=Math.atan2(bx-ax,bz-az)+Math.PI/2,n=Math.max(1,Math.round(len/3));
 for(let i=0;i<n;i++){const t=(i+.5)/n,x=ax+(bx-ax)*t,z=az+(bz-az)*t,y=terrainH(x,z),hh=h*(broken?(1-broken*rand()):1);box(len/n+.05,hh,th,mat,x,y+hh/2-.3,z,ry)}
 addWall(ax,az,bx,bz,th/2+.1)}

/* ---------- rocks ---------- */
function rockGeo(seed){let g=new THREE.IcosahedronGeometry(1,isTouch?3:4);g.deleteAttribute('normal');g=mergeVertices(g);const p=g.attributes.position;
 for(let i=0;i<p.count;i++){const v=new THREE.Vector3().fromBufferAttribute(p,i);const n=fbm(v.x*1.1+seed,v.z*1.1+v.y*1.3,5);const c=Math.abs(vn(v.x*3+seed,v.y*3)-.5)*.25;v.multiplyScalar(.7+n*.7-c);v.y*=.68;if(v.y<-.2)v.y=-.2+(v.y+.2)*.3;p.setXYZ(i,v.x,v.y,v.z)}
 g.computeVertexNormals();return g}
// Instances are bucketed into 64 m cells, one InstancedMesh per cell: a single mesh spanning the whole map can never be
// frustum-culled (its bounds cover everything), so every tree and tuft was drawn twice a frame, shadows included.
function scatter(geos,mat,count,place,o={}){const per=Math.ceil(count/geos.length);const m=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new THREE.Vector3(),CELL=128;
 geos.forEach((g,gi)=>{const cells=new Map();let n=0;
  for(let t=0;t<per*10&&n<per;t++){const r=place();if(!r)continue;q.setFromEuler(new THREE.Euler(r.rx||0,r.ry??rand()*6.28,r.rz||0));s.set(...(r.s||[1,1,1]));
   m.compose(new THREE.Vector3(r.x,r.y,r.z),q,s);const k=Math.floor(r.x/CELL)+','+Math.floor(r.z/CELL);let c=cells.get(k);if(!c)cells.set(k,c=[]);c.push([m.clone(),r.color]);n++;if(r.col)addCircle(r.x,r.z,r.col)}
  for(const list of cells.values()){const im=new THREE.InstancedMesh(g,mat,list.length);list.forEach(([mm,col],i)=>{im.setMatrixAt(i,mm);if(col)im.setColorAt(i,col)});
   im.castShadow=o.cast!==false;im.receiveShadow=true;im.computeBoundingSphere();scene.add(im)}})}
const clear=(x,z,extra=0)=>{for(const k in ARENAS){const A=ARENAS[k];if(Math.hypot(x-A.x,z-A.z)<A.r+2+extra)return false}
 for(const b of BEACONS)if(Math.hypot(x-b.x,z-b.z)<4)return false;if(Math.hypot(x-CRYPT.x,z-CRYPT.z)<CRYPT.r+4)return false;return true};

/* ---------- trees ---------- */
function branch(parts,r,len,r0,base,dir,depth,seed){const g=new THREE.CylinderGeometry(r0*.55,r0,len,depth>1?8:5,4);g.translate(0,len/2,0);
 {const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);p.setX(i,p.getX(i)+Math.sin(y*1.7+seed)*.06*len);p.setZ(i,p.getZ(i)+Math.cos(y*1.3+seed)*.05*len)}}
 scaleUV(g,Math.max(1,r0*8),len*1.2);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir));g.translate(base.x,base.y,base.z);parts.push(g);
 if(depth<=0)return;const kids=depth>1?3:2;
 for(let k=0;k<kids;k++){const t=.45+r()*.5;const b=base.clone().addScaledVector(dir,len*t);const nd=dir.clone().add(new THREE.Vector3((r()-.5)*1.6,.25+r()*.5,(r()-.5)*1.6)).normalize();
  branch(parts,r,len*(.45+r()*.25),r0*.5,b,nd,depth-1,seed+k*3.1)}}
function treeGeo(seed,tall=1){const parts=[];let st=seed;const r=()=>{st=(st*9301+49297)%233280;return st/233280};
 branch(parts,r,4.6*tall,.34,new THREE.Vector3(0,-.3,0),new THREE.Vector3((r()-.5)*.25,1,(r()-.5)*.25).normalize(),isTouch?2:3,seed);
 const g=mergeGeometries(parts.map(p=>p.index?p.toNonIndexed():p));g.computeVertexNormals();return g}
// drowned pines: a straight trunk with short drooping limbs
function pineGeo(seed){const parts=[];let st=seed;const r=()=>{st=(st*9301+49297)%233280;return st/233280};const H=7+r()*3;
 const t=new THREE.CylinderGeometry(.08,.3,H,7,6);t.translate(0,H/2-.3,0);scaleUV(t,2,H/2);parts.push(t);
 for(let i=0;i<(isTouch?7:11);i++){const y=1.8+i*(H-2)/11,a=r()*6.28,l=(1-i/12)*1.6+.4;const b=new THREE.CylinderGeometry(.015,.06,l,4);b.translate(0,l/2,0);
  b.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),new THREE.Vector3(Math.cos(a),-.35,Math.sin(a)).normalize()));b.translate(0,y,0);parts.push(b)}
 const g=mergeGeometries(parts.map(p=>p.index?p.toNonIndexed():p));g.computeVertexNormals();return g}
function windify(mat,amt){mat.onBeforeCompile=sh=>{sh.uniforms.uTime=windU.uTime;sh.vertexShader='uniform float uTime;\n'+sh.vertexShader.replace('#include <begin_vertex>',
 `#include <begin_vertex>
 vec4 ip=instanceMatrix[3];float sw=sin(uTime*1.6+ip.x*.31+ip.z*.17)*${amt}+sin(uTime*3.7+ip.z*.7)*${amt*.3};
 transformed.x+=sw*max(position.y,0.);transformed.z+=sw*.5*max(position.y,0.);`)};return mat}

/* ---------- grass and reeds ---------- */
function tuftTex(c0,c1,c2){const c=document.createElement('canvas');c.width=64;c.height=128;const g=c.getContext('2d');
 for(let i=0;i<40;i++){const x=6+Math.random()*52,h=40+Math.random()*84,bend=(Math.random()-.5)*30;const gr=g.createLinearGradient(0,128,0,128-h);
  gr.addColorStop(0,c0);gr.addColorStop(.6,c1);gr.addColorStop(1,c2);g.strokeStyle=gr;g.lineWidth=.7+Math.random()*1.1;g.beginPath();g.moveTo(x,128);g.quadraticCurveTo(x+bend*.3,128-h*.5,x+bend,128-h);g.stroke()}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t}
function tufts(N,texture,color,place,scale=1){const parts=[0,1,2].map(i=>{const p=new THREE.PlaneGeometry(.55*scale,.48*scale);p.translate(0,.24*scale,0);p.rotateY(i*Math.PI/3);return p});
 const g=mergeGeometries(parts);{const nr=g.attributes.normal;for(let i=0;i<nr.count;i++)nr.setXYZ(i,0,1,0)}
 const mat=windify(new THREE.MeshStandardMaterial({map:texture,alphaTest:.4,side:THREE.DoubleSide,roughness:1,color}),.3);
 {const ob=mat.onBeforeCompile;mat.onBeforeCompile=sh=>{ob(sh);sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);nonPerturbedNormal=normal;')}}
 const im=new THREE.InstancedMesh(g,mat,N);const m=new THREE.Matrix4(),q=new THREE.Quaternion(),s=new THREE.Vector3();let n=0;
 for(let t=0;t<N*5&&n<N;t++){const r=place();if(!r)continue;q.setFromAxisAngle(new THREE.Vector3(0,1,0),rand()*6.28);s.set(1,.6+rand()*.9,1).multiplyScalar(.8+rand()*.7);m.compose(new THREE.Vector3(r.x,r.y-.05,r.z),q,s);
  const k=.75+rand()*.4;im.setColorAt(n,new THREE.Color(k,k*(.95+rand()*.08),k*.9));im.setMatrixAt(n++,m)}
 im.count=n;im.receiveShadow=true;im.userData.grass=true;scene.add(im)}

/* ---------- gravestones ---------- */
function stoneGeo(kind){if(kind===0){const s=new THREE.Shape();s.moveTo(-.3,0);s.lineTo(-.3,.7);s.absarc(0,.7,.3,Math.PI,0,true);s.lineTo(.3,0);
  const g=new THREE.ExtrudeGeometry(s,{depth:.12,bevelEnabled:true,bevelThickness:.02,bevelSize:.02,bevelSegments:1,curveSegments:8});g.translate(0,0,-.06);return g}
 if(kind===1){const a=new THREE.BoxGeometry(.12,1.1,.1);a.translate(0,.55,0);const b=new THREE.BoxGeometry(.6,.12,.1);b.translate(0,.78,0);return mergeGeometries([a,b])}
 const g=new THREE.BoxGeometry(.5,.55,.18);g.translate(0,.27,0);return g}

/* ================= build ================= */
export function buildProps(){
 const inRegion=(x,z,r)=>regionAt(x,z)===r;
 /* rocks everywhere off the paths */
 const rocks=[rockGeo(1),rockGeo(7),rockGeo(13)];
 scatter(rocks,M.rock,isTouch?200:320,()=>{const reg=rand();let x,z;
  if(reg<.45){x=(rand()-.5)*110;z=-10+rand()*205;if(Math.abs(x-pathX(z))<5||(z>94&&z<126))return null}
  else if(reg<.7){x=(rand()-.5)*120;z=212+rand()*115}else{x=-182+rand()*95;z=-8+rand()*134}
  if(!clear(x,z))return null;const sc=.35+rand()**2.2*2.8;return {x,y:terrainH(x,z)-sc*.1,z,rx:rand()*.4,rz:rand()*.4,s:[sc*(1+rand()*.6),sc*(.7+rand()*.4),sc*(1+rand()*.5)],col:sc>.9?sc*1.1:0}});
 /* dead trees in the Hollow, burnt trees in the keep, drowned pines in the marsh */
 scatter([treeGeo(3),treeGeo(11),treeGeo(29)],M.bark,isTouch?120:180,()=>{const x=(rand()-.5)*112,z=-12+rand()*210;
  if(Math.abs(x-pathX(z))<6||(z>92&&z<128)||!clear(x,z,2)||Math.hypot(x+40,z-55)<12||Math.hypot(x-18,z-45)<7)return null;const sc=.8+rand()*.7;return {x,y:terrainH(x,z),z,rx:(rand()-.5)*.1,rz:(rand()-.5)*.14,s:[sc,sc,sc],col:.4*sc}});
 scatter([treeGeo(41,.8),treeGeo(57,.7)],M.barkDark,isTouch?40:70,()=>{const x=-182+rand()*95,z=-8+rand()*134;if(!clear(x,z,2))return null;const sc=.7+rand()*.6;return {x,y:terrainH(x,z),z,rx:(rand()-.5)*.2,rz:(rand()-.5)*.2,s:[sc,sc,sc],col:.35*sc}});
 scatter([pineGeo(5),pineGeo(17),pineGeo(23)],M.barkDark,isTouch?70:110,()=>{const x=(rand()-.5)*124,z=212+rand()*116;if(!clear(x,z,2)||Math.abs(x)<4)return null;const sc=.8+rand()*.5;return {x,y:terrainH(x,z)-.2,z,rx:(rand()-.5)*.15,rz:(rand()-.5)*.15,s:[sc,sc,sc],col:.3}});
 /* grass in the Hollow, reeds in the marsh, sparse ash grass in the keep */
 tufts(isTouch?3500:7000,tuftTex('#3a3a22','#77714b','#a49870'),'#b4ab8c',()=>{const z=-10+rand()*205,x=pathX(z)+(rand()-.5)*70;if(Math.abs(x-pathX(z))<2.6||(z>94&&z<126)||!clear(x,z,-4))return null;const y=terrainH(x,z);if(y<-3)return null;return {x,y,z}});
 tufts(isTouch?2000:4000,tuftTex('#1e261c','#4f5a3e','#7d7a58'),'#8f9a7e',()=>{const x=(rand()-.5)*124,z=210+rand()*118;if(!clear(x,z,-4))return null;const y=terrainH(x,z);return y<WATER_Y-.35?null:{x,y,z}},1.6);
 tufts(isTouch?700:1400,tuftTex('#1a1410','#3a2e26','#5e4a3a'),'#6a5a4c',()=>{const x=-182+rand()*95,z=-8+rand()*134;if(!clear(x,z,-4))return null;return {x,y:terrainH(x,z),z}},.8);

 /* ---------- Ashfall Hollow ---------- */
 // ruined chapel; its north wall has an illusory section that hides the stair to the crypt
 {const cx=-40,cz=55,y=terrainH(cx,cz);
  box(4,4.5,.8,M.stone,cx-4,y+1.8,cz+6);box(4,4.5,.8,M.stone,cx+4,y+1.8,cz+6);box(4,1.1,.8,M.stone,cx,y+4.0,cz+6);
  addWall(cx-6,cz+6,cx-2,cz+6,.5);addWall(cx+2,cz+6,cx+6,cz+6,.5);
  box(.8,3.2,10,M.stone,cx-6,y+1.2,cz+1);box(.8,5.5,6,M.stone,cx+6,y+2.2,cz+3);addWall(cx-6,cz-4,cx-6,cz+6,.5);addWall(cx+6,cz,cx+6,cz+6,.5);
  box(4,2,.8,M.stone,cx+3,y+.6,cz-4);for(const [dx,dz]of[[-3,-4.5],[3.5,-1],[-1,7]])box(1.2,.6,1+rand(),M.stone,cx+dx,y+.2,cz+dz,rand());
  column(cx-3.5,cz-6,5);column(cx+3.5,cz-6,2.2);
  for(const s of SECRET_WALLS){const m=box(s.w,s.h,.8,M.stone,s.x,terrainH(s.x,s.z)+s.h/2-.2,s.z,s.ry);secretMeshes[s.id]={mesh:m,wall:addWall(s.x-s.w/2,s.z,s.x+s.w/2,s.z,.5,'secret:'+s.id)}}}
 // the crypt: a walled pit, reached only through the chapel
 {const C=CRYPT;for(let i=0;i<16;i++){const a=i/16*Math.PI*2;if(Math.abs(angDiff(a,-Math.PI/2))<.4)continue;const x=C.x+Math.cos(a)*(C.r+1.2),z=C.z+Math.sin(a)*(C.r+1.2);
   const y=Math.max(terrainH(x,z),C.floor);box(4.6,9,1,M.stoneDark,x,C.floor+4,z,-a+Math.PI/2)}
  wallRing(C.x,C.z,C.r+.6,16,[-Math.PI/2],.4);addWall(-43.6,61,-43.6,68,.4);addWall(-36.4,61,-36.4,68,.4);
  for(let i=0;i<6;i++){const a=i/6*Math.PI*2+.3;column(C.x+Math.cos(a)*(C.r-1.5),C.z+Math.sin(a)*(C.r-1.5),3+rand()*3,M.stoneDark)}
  for(let i=0;i<4;i++)lightSources.push({x:C.x+Math.cos(i*1.6)*7,y:C.floor+2.2,z:C.z+Math.sin(i*1.6)*7,color:'#7fb0ff',intensity:5,range:10,flicker:.15,sprite:true})}
 // Odric's camp
 {const x=18,z=45,y=terrainH(x,z);lightSources.push({x,y:y+1,z,color:'#ff8a3a',intensity:8,range:14,flicker:1,sprite:false});
  for(let i=0;i<7;i++){const a=i/7*6.28;box(.3,.25,.35,M.stone,x+Math.cos(a)*.7,y+.1,z+Math.sin(a)*.7,a)}
  for(let i=0;i<4;i++){const l=cyl(.08,.08,1.4,M.wood,x,y+.2,z);l.rotation.z=Math.PI/2;l.rotation.y=i*.8}
  const tent=new THREE.Mesh(new THREE.ConeGeometry(2.4,3,4,1,true),M.rag);tent.position.set(x+3.5,y+1.4,z+2.5);tent.rotation.y=.6;tent.castShadow=true;scene.add(tent);addCircle(x+3.5,z+2.5,1.8);
  box(1,.8,.8,M.wood,x-2,y+.4,z+1.2,.4);box(.7,.6,.7,M.wood,x-2.4,y+1.05,z+1.1,.9);addCircle(x-2,z+1.2,.8)}
 // a knight's grave by the western cliff (a weapon lies there)
 {const x=-28,z=-6,y=terrainH(x,z);box(1.2,.3,2.2,M.stone,x,y+.1,z+1.2);for(let i=0;i<5;i++){const a=i/5*6.28;cyl(.12,.14,.9,M.stoneDark,x+Math.cos(a)*2.2,y+.45,z+1.2+Math.sin(a)*2.2,6)}}
 // the bridge
 {for(let z=BRIDGE.z0;z<BRIDGE.z1;z+=2.02){box(4.6,.7,2,M.stone,0,-.35,z+1);if(!(z>108&&z<110))box(.45,.9,2,M.stone,-2.1,.45,z+1);box(.45,.9,2,M.stone,2.1,.45,z+1)}
  for(const z of[100,110,120])box(3.4,50,3,M.stone,0,-25.8,z,0);
  for(const z of[94,126])for(const x of[-2.6,2.6]){cyl(.45,.55,3.4,M.stone,x,terrainH(x,z)+1.7,z,8);addCircle(x,z,.55)}}
 // arenas: a ring of columns with gates
 for(const [k,A] of Object.entries(ARENAS)){if(k==='oriel')continue;const mat=k==='vael'?M.burnt:k==='antler'?M.stoneDark:M.stone;
  const gateA=Math.atan2(A.gate.z-A.z,A.gate.x-A.x),exitA=A.exit?Math.atan2(A.exit.z-A.z,A.exit.x-A.x):null;
  for(let i=0;i<16;i++){const a=i/16*Math.PI*2;if(Math.abs(angDiff(a,gateA))<.3||(exitA!==null&&Math.abs(angDiff(a,exitA))<.3))continue;column(A.x+Math.cos(a)*(A.r+1.5),A.z+Math.sin(a)*(A.r+1.5),i%3?6:2.5+i%2,mat)}
  for(const G of[A.gate,A.exit].filter(Boolean)){const ga=Math.atan2(G.z-A.z,G.x-A.x),px=-Math.sin(ga),pz=Math.cos(ga);
   column(G.x+px*3.6,G.z+pz*3.6,7,mat);column(G.x-px*3.6,G.z-pz*3.6,7,mat);box(9,1.1,1.4,mat,G.x,terrainH(G.x,G.z)+7.5,G.z,-ga+Math.PI/2);
   const fw=new THREE.Mesh(new THREE.PlaneGeometry(G.w,6),new THREE.MeshBasicMaterial({color:'#e8d3a8',transparent:true,opacity:.35,depthWrite:false,side:THREE.DoubleSide}));
   fw.position.set(G.x,terrainH(G.x,G.z)+3,G.z);fw.rotation.y=-ga+Math.PI/2;scene.add(fw);
   const wall=addWall(G.x+px*G.w/2,G.z+pz*G.w/2,G.x-px*G.w/2,G.z-pz*G.w/2,.4,'fog:'+k+(G===A.exit?':exit':''));wall.on=false;fogWalls[k+(G===A.exit?':exit':'')]={mesh:fw,wall}}
  wallRing(A.x,A.z,A.r+1.5,24,exitA===null?[gateA]:[gateA,exitA],.28,'arena:'+k)}
 // the north passage out of the Warden's arena is sealed by rubble until the Warden falls
 {const G=ARENAS.warden.exit;const r=box(7,4,2,M.rock,G.x,terrainH(G.x,G.z)+1.6,G.z+1.5);fogWalls['warden:rubble']={mesh:r,wall:addWall(G.x-3.5,G.z+1.5,G.x+3.5,G.z+1.5,1)}}

 /* ---------- Sunken Graves ---------- */
 {const geos=[stoneGeo(0),stoneGeo(1),stoneGeo(2)];
  scatter(geos,M.stoneDark,isTouch?220:360,()=>{const cx=(rand()-.5)*110,cz=215+rand()*110;if(!clear(cx,cz,1)||Math.abs(cx)<3)return null;const y=terrainH(cx,cz);if(y<WATER_Y-.4)return null;
   return {x:cx,y:y-.08,z:cz,rx:(rand()-.5)*.35,rz:(rand()-.5)*.35,ry:rand()*.6-.3+(rand()<.5?0:Math.PI),s:[.9+rand()*.4,.8+rand()*.5,1]}});
  // mausoleums
  for(const [x,z,ry] of[[-30,236,.3],[34,262,-.4],[-44,288,.2],[26,300,-.1]]){const y=terrainH(x,z);
   const g=new THREE.Group();g.position.set(x,y,z);g.rotation.y=ry;scene.add(g);
   const add=(w,h,d,mx,my,mz,mat=M.stoneDark)=>{const b=new THREE.Mesh(worldUV(new THREE.BoxGeometry(w,h,d)),mat);b.position.set(mx,my,mz);b.castShadow=b.receiveShadow=true;g.add(b)};
   add(5,.5,6,0,.0,0);add(.6,3.2,6,-2.2,1.6,0);add(.6,3.2,6,2.2,1.6,0);add(5,3.2,.6,0,1.6,2.7);add(5.6,.5,6.6,0,3.4,0);add(4,.6,5,0,3.9,0);
   for(const s of[-1,1])add(.5,3,.5,s*1.4,1.5,-3,M.stone);
   const c=Math.cos(ry),s=Math.sin(ry);const W=(ax,az,bx,bz)=>addWall(x+ax*c+az*s,z-ax*s+az*c,x+bx*c+bz*s,z-bx*s+bz*c,.4);W(-2.2,-3,-2.2,3);W(2.2,-3,2.2,3);W(-2.2,2.7,2.2,2.7)}
  // drowned chapel ruins around the last beacon
  {const x=-8,z=268;wallLine(x-7,z+5,x+5,z+5,3.5,M.stoneDark,.8,.5);wallLine(x-7,z-4,x-7,z+5,2.6,M.stoneDark,.8,.6);for(const dx of[-4,2])column(x+dx,z-5,4,M.stoneDark)}
  // will-o'-wisps
  for(let i=0;i<14;i++){const x=(rand()-.5)*110,z=220+rand()*100;lightSources.push({x,y:terrainH(x,z)+1.2+rand(),z,color:'#7fe8d8',intensity:2.2,range:6,flicker:.3,sprite:true,wisp:true})}}

 /* ---------- Cinder Keep ---------- */
 {// outer curtain wall with a gate facing the canyon, towers at the corners
  const K=[[-90,-6],[-182,-6],[-182,126],[-90,126]];
  wallLine(-90,-6,-90,20,6,M.burnt,1.4,.25);wallLine(-90,34,-90,126,6,M.burnt,1.4,.25);
  wallLine(-90,126,-182,126,6,M.burnt,1.4,.3);wallLine(-182,126,-182,-6,6,M.burnt,1.4,.3);wallLine(-182,-6,-90,-6,6,M.burnt,1.4,.3);
  for(const [x,z] of K){const y=terrainH(x,z);cyl(3,3.4,12,M.burnt,x,y+5.5,z,12);addCircle(x,z,3.4)}
  for(const z of[20,34]){const y=terrainH(-90,z);cyl(2.2,2.5,10,M.burnt,-90,y+4.5,z,10);addCircle(-90,z,2.5)}
  // inner ruins: broken halls in the yard
  wallLine(-110,50,-130,50,4,M.burnt,1,.5);wallLine(-130,50,-130,70,4,M.burnt,1,.6);wallLine(-160,40,-160,70,5,M.burnt,1,.5);wallLine(-170,20,-140,20,3,M.burnt,1,.6);
  wallLine(-118,90,-130,100,4,M.burnt,1,.4);wallLine(-112,10,-112,32,3,M.burnt,1,.7);
  // braziers along the road to the inner keep
  for(const [x,z] of[[-98,24],[-98,30],[-118,40],[-128,58],[-142,74],[-158,74],[-140,96],[-160,96]]){const y=terrainH(x,z);cyl(.35,.2,1.1,M.darkSteel,x,y+.55,z,8);addCircle(x,z,.4);
   lightSources.push({x,y:y+1.5,z,color:'#ff7a30',intensity:6,range:12,flicker:1.2,sprite:true,fire:true})}
  // banners
  for(const [x,z] of[[-91,16],[-91,38],[-131,60],[-159,55]]){const y=terrainH(x,z);const b=new THREE.Mesh(new THREE.PlaneGeometry(1.4,3.6,1,6),M.banner);b.position.set(x+.9,y+4,z);b.rotation.y=Math.PI/2;b.castShadow=true;scene.add(b)}}

 /* ---------- beacons ---------- */
 for(const b of BEACONS){const y=terrainH(b.x,b.z);b.y=y;cyl(.6,.9,.9,M.stone,b.x,y+.45,b.z,8);addCircle(b.x,b.z,.8);
  const g=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:'#ffae55',blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,opacity:.25}));g.scale.set(2.4,2.4,1);g.position.set(b.x,y+1.4,b.z);scene.add(g);
  b.sprite=g;const ls={x:b.x,y:y+1.6,z:b.z,color:'#ffae55',intensity:6,range:10,flicker:.4,sprite:false,beacon:b.id};lightSources.push(ls);b.light=ls;beaconMeshes.push(b)}
 batchStatic()}

/* ---------- static batching ----------
 Hundreds of box/cylinder pieces (walls, pillars, steps) were one draw call each, twice with shadows.
 Merge them per material, per shadow flag and per 40 m cell: a few dozen calls, and each cell still frustum-culls.
 Pieces the game later hides or moves (fog gates, rubble, illusory walls) are left alone. */
export const batchStats={before:0,after:0};
function batchStatic(){const keep=new Set([...Object.values(fogWalls).map(f=>f.mesh),...Object.values(secretMeshes).map(s=>s.mesh)]);
 const groups=new Map(),CELL=40;
 for(const o of [...scene.children]){if(!o.isMesh||!o.userData.batch||keep.has(o)||Array.isArray(o.material))continue;
  const k=o.material.uuid+'|'+(o.castShadow?1:0)+'|'+Math.floor(o.position.x/CELL)+','+Math.floor(o.position.z/CELL);
  let g=groups.get(k);if(!g)groups.set(k,g={mat:o.material,cast:o.castShadow,list:[]});g.list.push(o)}
 for(const g of groups.values()){batchStats.before+=g.list.length;if(g.list.length<2){batchStats.after+=g.list.length;continue}
  const geos=g.list.map(o=>{o.updateMatrixWorld(true);const q=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();q.applyMatrix4(o.matrixWorld);
   for(const n of Object.keys(q.attributes))if(!['position','normal','uv'].includes(n))q.deleteAttribute(n);return q});
  const merged=mergeGeometries(geos,false);if(!merged){batchStats.after+=g.list.length;continue}
  merged.computeBoundingSphere();merged.computeBoundingBox();const m=new THREE.Mesh(merged,g.mat);m.castShadow=g.cast;m.receiveShadow=true;m.matrixAutoUpdate=false;m.updateMatrix();
  for(const o of g.list){scene.remove(o);o.geometry.dispose()}for(const q of geos)q.dispose();scene.add(m);batchStats.after++}}

