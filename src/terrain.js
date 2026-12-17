// Terrain meshes (two chunks sharing one height function) and the marsh water.
import {THREE,scene,tex,BUMP_GLSL} from './core.js';
import {terrainH,pathX,ARENAS,WATER_Y,regionAt} from './world.js';
import {clamp,lerp,sstep,fbm,vn,isTouch} from './util.js';

const GL=['grass_ground','dry_ground_rocks','cliff_side'];
const gD=GL.map(n=>tex(n+'_diff.jpg',1,true)),gN=GL.map(n=>tex(n+'_nor_gl.jpg')),gA=GL.map(n=>tex(n+'_arm.jpg'));
export const lavaU={uTime:{value:0}};
function material(){const m=new THREE.MeshStandardMaterial({vertexColors:true,map:gD[0],normalMap:gN[0],normalScale:new THREE.Vector2(1.2,1.2),roughness:1});
 m.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,{tD1:{value:gD[1]},tD2:{value:gD[2]},tN1:{value:gN[1]},tN2:{value:gN[2]},tA0:{value:gA[0]},tA1:{value:gA[1]},tA2:{value:gA[2]},uTime:lavaU.uTime});
  sh.vertexShader='attribute vec3 splat;attribute float lava;\nvarying vec3 vSplat,vTP,vTN;varying float vLava;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvSplat=splat;vTP=position*.065;vTN=normal;vLava=lava;');
  sh.fragmentShader='uniform sampler2D tD1,tD2,tN1,tN2,tA0,tA1,tA2;uniform float uTime;\nvarying vec3 vSplat,vTP,vTN;varying float vLava;\n'+sh.fragmentShader.replace('void main() {',BUMP_GLSL+'\nvoid main() {')
  .replace('#include <map_fragment>',`
   vec2 tuv=vMapUv;
   vec4 c0=mix(texture2D(map,tuv),texture2D(map,tuv*.27+.31),.4);
   vec4 c1=mix(texture2D(tD1,tuv),texture2D(tD1,tuv*.33+.7),.3);
   vec3 tw=pow(abs(normalize(vTN)),vec3(4.));tw/=tw.x+tw.y+tw.z;
   vec4 c2=texture2D(tD2,vTP.zy)*tw.x+texture2D(tD2,vTP.xz)*tw.y+texture2D(tD2,vTP.xy)*tw.z;
   c2=mix(c2,texture2D(tD2,vTP.xz*.29+.2)*tw.y+texture2D(tD2,vTP.zy*.31+.5)*tw.x+texture2D(tD2,vTP.xy*.3+.7)*tw.z,.35);
   float a0=texture2D(tA0,tuv).r,a1=texture2D(tA1,tuv).r,a2=texture2D(tA2,vTP.zy).r*tw.x+texture2D(tA2,vTP.xz).r*tw.y+texture2D(tA2,vTP.xy).r*tw.z;
   vec3 hw=pow(vSplat*vec3(a0,a1,a2)+1e-3,vec3(5.));hw/=hw.x+hw.y+hw.z;
   diffuseColor*=c0*hw.x+c1*hw.y+c2*hw.z;
   float tAO=a0*hw.x+a1*hw.y+a2*hw.z;`)
  .replace('#include <roughnessmap_fragment>','float roughnessFactor=roughness*mix(.86,1.,hw.x);')
  .replace('#include <normal_fragment_maps>',`
   float flatR=tw.y*tw.y;
   vec3 mapN=(texture2D(normalMap,tuv).xyz*hw.x+texture2D(tN1,tuv).xyz*hw.y+mix(vec3(.5,.5,1.),texture2D(tN2,vTP.xz).xyz,flatR)*hw.z)*2.-1.;
   mapN.xy*=normalScale;normal=normalize(tbn*mapN);
   normal=bumpN(normal,dot(c2.rgb,vec3(.33))*hw.z*(1.-flatR),.6,faceDirection);`)
  .replace('#include <aomap_fragment>','reflectedLight.indirectDiffuse*=mix(1.,tAO,.85);reflectedLight.directDiffuse*=mix(1.,tAO,.35);')
  .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(4.,1.15,.22)*smoothstep(.42,.1,abs(vLava))*(.65+.35*sin(uTime*1.7+vTP.x*9.+vTP.z*7.));')};
 return m}
export const terrainMat=material();

function chunk(x0,x1,z0,z1,step){const nx=Math.round((x1-x0)/step),nz=Math.round((z1-z0)/step);
 const g=new THREE.PlaneGeometry(x1-x0,z1-z0,nx,nz);g.rotateX(-Math.PI/2);g.translate((x0+x1)/2,0,(z0+z1)/2);
 const p=g.attributes.position,col=new Float32Array(p.count*3),spl=new Float32Array(p.count*3),lava=new Float32Array(p.count),uv=g.attributes.uv;
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),h=terrainH(x,z);p.setY(i,h);
  const e=.6,sl=Math.hypot(terrainH(x+e,z)-terrainH(x-e,z),terrainH(x,z+e)-terrainH(x,z-e))/(2*e);
  const n=fbm(x*.04,z*.04,3),n2=vn(x*.35,z*.35),reg=regionAt(x,z);
  let wR=clamp(sstep(.45,1.0,sl)+(h<-5&&reg!=='crypt'?sstep(-5,-14,h):0),0,1);
  let wP=z<150?1-sstep(1.3,3.4+n2*1.2,Math.abs(x-pathX(z))):0;
  for(const k of['warden','antler','vael']){const A=ARENAS[k];if(Math.hypot(x-A.x,z-A.z)<A.r)wP=Math.max(wP,.55+n2*.4)}
  wP=Math.max(wP,sstep(.62,.8,n)*.6);
  if(reg==='keep'||reg==='crypt')wP=Math.max(wP,.7);if(reg==='graves')wP=Math.max(wP*.6,sstep(.55,.75,n)*.5);
  spl[i*3]=(1-wP)*(1-wR);spl[i*3+1]=wP*(1-wR);spl[i*3+2]=wR;
  // region tint: golden hollow, green-grey marsh, ash-black keep, cold crypt
  let k=.78+n*.36,dark=h<-8&&reg!=='crypt'?lerp(1,.35,sstep(-8,-30,h)):1,tr=1.02,tg=.97,tb=.88;
  const gw=sstep(200,216,z),kw=sstep(-68,-84,x);
  tr=lerp(tr,.62,gw);tg=lerp(tg,.7,gw);tb=lerp(tb,.64,gw);tr=lerp(tr,.5,kw);tg=lerp(tg,.42,kw);tb=lerp(tb,.38,kw);
  if(reg==='crypt'){tr=.55;tg=.55;tb=.58}
  col[i*3]=k*dark*tr;col[i*3+1]=k*dark*tg;col[i*3+2]=k*dark*tb;
  // lava veins in the keep plateau
  if(kw>0){const L=(a,b)=>fbm(a*.07+4,b*.07-2,4),f=L(x,z),q=.5,gr=Math.hypot(L(x+q,z)-L(x-q,z),L(x,z+q)-L(x,z-q))/(2*q);
   // distance (in metres) to the f=.5 contour, so a vein keeps its width where the noise flattens out
   // signed distance interpolates cleanly across triangles; the shader draws the thin vein per pixel
   const sd=(f-.5)/Math.max(gr,.004),mk=kw*(1-wR);lava[i]=mk>.5?clamp(sd,-3,3):(sd<0?-3:3)}else lava[i]=3;
  uv.setXY(i,x/4,z/4)}
 g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setAttribute('splat',new THREE.BufferAttribute(spl,3));g.setAttribute('lava',new THREE.BufferAttribute(lava,1));g.computeVertexNormals();
 const m=new THREE.Mesh(g,terrainMat);m.receiveShadow=true;scene.add(m);return m}

const STEP=isTouch?1.5:1.25;
export function buildTerrain(){
 // one grid start shared by both chunks so their edge vertices line up
 chunk(-76,76,-22,-22+Math.round(360/STEP)*STEP,STEP);
 chunk(-196,-76,-22,-22+Math.round(156/STEP)*STEP,STEP);
 // marsh water: one dark, glossy sheet; the pools are wherever the ground dips under it
 const wg=new THREE.PlaneGeometry(130,128,1,1);wg.rotateX(-Math.PI/2);
 const wm=new THREE.MeshStandardMaterial({color:'#16231f',roughness:.08,metalness:.1,transparent:true,opacity:.86,envMapIntensity:1.2});
 const w=new THREE.Mesh(wg,wm);w.position.set(0,WATER_Y,270);w.receiveShadow=true;scene.add(w);return w}
