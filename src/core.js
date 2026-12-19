// Renderer, scene, camera, post-processing, sky, lights, shared materials and the loading manager.
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {$,isTouch,fbm,clamp,lerp} from './util.js';

/* ---------- loading ---------- */
export const manager=new THREE.LoadingManager();
export const loadState={textures:false};
manager.onLoad=()=>{loadState.textures=true;loadState.onTextures?.()};
manager.onError=()=>{$('load').textContent='A texture failed to load; the game will still run.'};
manager.onProgress=(u,i,n)=>{$('load').textContent=`Loading textures and sky… ${i} of ${n}`};
const TL=new THREE.TextureLoader(manager);
export function tex(file,rep=1,srgb=false){const t=TL.load('tex/'+file);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rep,rep);t.anisotropy=8;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t}
export function pbr(name,o={}){const r=o.rep||1;const a=tex(name+'_arm.jpg',r);
 return new THREE.MeshStandardMaterial({map:tex(name+'_diff.jpg',r,true),normalMap:tex(name+'_nor_gl.jpg',r),normalScale:new THREE.Vector2(o.ns||1,o.ns||1),roughnessMap:a,aoMap:a,aoMapIntensity:.9,
  roughness:o.rough??1,metalness:o.metal||0,color:o.color||'#ffffff',side:o.side||THREE.FrontSide,...(o.extra||{})})}

/* ---------- renderer ---------- */
export const canvas=$('c');
export const renderer=new THREE.WebGLRenderer({canvas,antialias:!isTouch,powerPreference:'high-performance'});
renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.85;
renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
export const scene=new THREE.Scene();
export const camera=new THREE.PerspectiveCamera(58,1,.1,1600);

/* ---------- post: bloom, grade, vignette, grain, damage flash, letterbox ---------- */
export const composer=new EffectComposer(renderer);
composer.addPass(new RenderPass(scene,camera));
export const bloom=new UnrealBloomPass(new THREE.Vector2(256,256),.45,.55,.88);
// three's bloom pass always blurs at half the buffer and ignores its resolution once built; scale it per preset instead
let bloomShare=.5;{const own=bloom.setSize.bind(bloom);bloom.setSize=(w,h)=>own(Math.max(16,Math.round(w*bloomShare*2)),Math.max(16,Math.round(h*bloomShare*2)))}
composer.addPass(bloom);
composer.addPass(new OutputPass());
export const grade=new ShaderPass({uniforms:{tDiffuse:{value:null},uTime:{value:0},uRes:{value:new THREE.Vector2(1,1)},uHurt:{value:0},uBox:{value:0},uSat:{value:.86},uTint:{value:new THREE.Vector3(1,1,1)}},
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform sampler2D tDiffuse;uniform float uTime,uHurt,uBox,uSat;uniform vec2 uRes;uniform vec3 uTint;varying vec2 vUv;
 void main(){vec4 c=texture2D(tDiffuse,vUv);float l=dot(c.rgb,vec3(.299,.587,.114));
  c.rgb=mix(vec3(l),c.rgb,uSat);c.rgb*=mix(vec3(.93,.96,1.04),vec3(1.06,1.,.88),smoothstep(.15,.7,l))*uTint;
  c.rgb=(c.rgb-.5)*1.07+.5;vec2 d=vUv-.5;float v=dot(d,d);c.rgb*=1.-v*.85;
  c.rgb=mix(c.rgb,c.rgb*vec3(1.35,.45,.4),uHurt*smoothstep(.05,.45,v));
  float n=fract(sin(dot(vUv*uRes+fract(uTime)*91.,vec2(12.9898,78.233)))*43758.5453);c.rgb+=(n-.5)*.022;
  float bx=uBox*.11;if(vUv.y<bx||vUv.y>1.-bx)c.rgb=vec3(0.);gl_FragColor=c;}`});
composer.addPass(grade);

/* ---------- sizing: follow the canvas's real on-screen size every frame ----------
   Phones change size without a reliable resize event (rotation, fullscreen, address bar), and a stale size stretches the
   picture. Reading the displayed size each frame and re-sizing only when it changed costs nothing and can't go stale. */
/* What graphics chip is this? Browsers that expose it (Chrome, Edge, Safari) give a name such as "ANGLE (NVIDIA, GeForce RTX
   4070 ...)" or "Apple GPU". A dedicated card starts on Ultra, everything else on High (phones and tablets on Medium); the
   frame-rate governor in main.js then trims the resolution wherever that is too much. */
export const gpu=(()=>{try{const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');
 const name=String(ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER));
 const discrete=/nvidia|geforce|quadro|radeon\s*(rx|pro)|\brx\s*\d{3,4}|arc\s*a\d{3}/i.test(name);
 return {name,discrete}}catch(e){return {name:'unknown',discrete:false}}})();
export const view={w:0,h:0,portrait:false,quality:isTouch?'Medium':gpu.discrete?'Ultra':'High',scale:1,onResize:[]};
/* Graphics presets. pr: the most pixels per CSS pixel (capped by the screen's own); msaa: samples for the post-processing
   target (the renderer's own antialias does nothing once the composer draws into its own buffers); shadow: sun shadow map size
   and the half-width of the area it covers; bloom: bloom buffer size as a share of the screen; grass: share of tufts drawn.
   Ultra is for a dedicated graphics card: it renders above 1x on ordinary monitors (supersampling) and adds 4x MSAA. */
export const QUALITY={
 Ultra: {pr:2,  minPr:1.5,msaa:4,shadow:4096,reach:40,bloom:.75,grass:1, post:true, shadows:true},
 High:  {pr:2,  minPr:0,  msaa:0,shadow:2048,reach:26,bloom:.5, grass:1, post:true, shadows:true},
 Medium:{pr:1.25,minPr:0, msaa:0,shadow:1024,reach:26,bloom:.35,grass:.6,post:true, shadows:true},
 Low:   {pr:1,  minPr:0,  msaa:0,shadow:1024,reach:26,bloom:.35,grass:0, post:false,shadows:false}};
export const QUALITY_ORDER=['Ultra','High','Medium','Low'];
export const qualityOf=()=>QUALITY[view.quality]||QUALITY.High;
// the full-quality pixel ratio for this screen; view.scale (0.5 to 1, set by the frame-rate governor) shrinks it when frames run late
export const basePixelRatio=()=>{const q=qualityOf();return Math.max(q.minPr,Math.min(devicePixelRatio,q.pr))};
export function applyQuality(){const q=qualityOf();bloomShare=q.bloom;
 renderer.setPixelRatio(basePixelRatio()*view.scale);
 for(const t of [composer.renderTarget1,composer.renderTarget2])if(t.samples!==q.msaa){t.samples=q.msaa;t.dispose()}
 if(sun.shadow.mapSize.x!==q.shadow){sun.shadow.mapSize.set(q.shadow,q.shadow);sun.shadow.map?.dispose();sun.shadow.map=null}
 Object.assign(sun.shadow.camera,{left:-q.reach,right:q.reach,top:q.reach,bottom:-q.reach});sun.shadow.camera.updateProjectionMatrix();
 view.w=0;checkSize()}
// the governor's knob: changes only the resolution, so it is cheap to call often
export function setRenderScale(k){k=clamp(k,.5,1);if(Math.abs(k-view.scale)<.01)return;view.scale=k;renderer.setPixelRatio(basePixelRatio()*k);view.w=0;checkSize()}
export function checkSize(){const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;if(w===view.w&&h===view.h)return false;
 view.w=w;view.h=h;view.portrait=h>w;renderer.setSize(w,h,false);composer.setPixelRatio(renderer.getPixelRatio());composer.setSize(w,h);
 grade.uniforms.uRes.value.set(w,h);camera.aspect=w/h;camera.fov=view.portrait?70:56;camera.updateProjectionMatrix();
 document.documentElement.classList.toggle('portrait',view.portrait);view.onResize.forEach(f=>f(w,h));return true}

/* ---------- sky (HDR stored as RGBE in a PNG) ---------- */
export const sunDir=(()=>{const el=(0.5-0.4375)*Math.PI,az=(0.5996-0.5)*Math.PI*2;return new THREE.Vector3(Math.cos(el)*Math.cos(az),Math.sin(el),Math.cos(el)*Math.sin(az)).normalize()})();
const pmrem=new THREE.PMREMGenerator(renderer);
manager.itemStart('sky_rgbe.png');
fetch('sky_rgbe.png').then(r=>{if(!r.ok)throw new Error(r.status);return r.blob()}).then(b=>createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'})).then(bm=>{
 const W=bm.width,H=bm.height/2,c=document.createElement('canvas');c.width=W;c.height=H*2;const cx=c.getContext('2d',{willReadFrequently:true});cx.drawImage(bm,0,0);
 const px=cx.getImageData(0,0,W,H*2).data,o=new Uint16Array(W*H*4),toH=THREE.DataUtils.toHalfFloat,one=toH(1);
 for(let i=0,n=W*H;i<n;i++){const e=px[(n+i)*4];const f=e?Math.pow(2,e-136):0;for(let k=0;k<3;k++)o[i*4+k]=toH(Math.min(65000,(px[i*4+k]+.5)*f));o[i*4+3]=one}
 const t=new THREE.DataTexture(o,W,H,THREE.RGBAFormat,THREE.HalfFloatType);t.colorSpace=THREE.LinearSRGBColorSpace;t.flipY=true;
 t.minFilter=t.magFilter=THREE.LinearFilter;t.generateMipmaps=false;t.mapping=THREE.EquirectangularReflectionMapping;t.needsUpdate=true;
 scene.environment=pmrem.fromEquirectangular(t).texture;
 // the sun texels reach ~1e5: right for image-based lighting, but on screen bloom smears them over the whole frame.
 // Lighting is baked above, so clamp the visible sky afterwards (the sun still glows, it no longer whites out the view).
 const cap=40,fromH=THREE.DataUtils.fromHalfFloat;for(let i=0;i<o.length;i+=4)for(let k=0;k<3;k++){const v=fromH(o[i+k]);if(v>cap)o[i+k]=toH(cap)}
 t.needsUpdate=true;scene.background=t;manager.itemEnd('sky_rgbe.png')
}).catch(()=>{manager.itemError('sky_rgbe.png');manager.itemEnd('sky_rgbe.png')});

/* ---------- lights and atmosphere ---------- */
export const sun=new THREE.DirectionalLight('#ffdcb0',3.4);sun.castShadow=true;
sun.shadow.mapSize.set(isTouch?1024:2048,isTouch?1024:2048);
Object.assign(sun.shadow.camera,{left:-26,right:26,top:26,bottom:-26,near:1,far:160});sun.shadow.bias=-.0004;sun.shadow.normalBias=.04;
scene.add(sun,sun.target);
export const hemi=new THREE.HemisphereLight('#bfc6cc','#4a3e2e',.25);scene.add(hemi);
scene.fog=new THREE.FogExp2(new THREE.Color(),.0075);
// each region sets a mood; the atmosphere blends toward the region the player stands in
export const MOODS={
 hollow:{fog:[.43,.43,.40],dens:.0075,sun:'#ffdcb0',sunI:3.4,hemi:.25,bg:.75,env:.7,exp:.85,sat:.86,tint:[1,1,1],emb:[3,1.4,.4]},
 bridge:{fog:[.40,.39,.37],dens:.009,sun:'#ffd2a8',sunI:3.0,hemi:.25,bg:.65,env:.65,exp:.85,sat:.82,tint:[1,.98,.96],emb:[3,1.3,.4]},
 graves:{fog:[.24,.29,.30],dens:.021,sun:'#b8c8d6',sunI:1.3,hemi:.42,bg:.32,env:.45,exp:.95,sat:.7,tint:[.86,.98,1.04],emb:[.6,1.6,1.5]},
 keep:{fog:[.36,.2,.14],dens:.014,sun:'#ff9a66',sunI:2.4,hemi:.3,bg:.45,env:.55,exp:.9,sat:.95,tint:[1.08,.93,.84],emb:[4,1.3,.3]},
 crypt:{fog:[.12,.11,.12],dens:.03,sun:'#8a7a6a',sunI:.6,hemi:.5,bg:.15,env:.35,exp:1.05,sat:.7,tint:[.95,.95,1],emb:[3,1.4,.4]}};
const cur={fog:new THREE.Color(.43,.43,.40),dens:.0075,sun:new THREE.Color('#ffdcb0'),sunI:3.4,hemi:.25,bg:.75,env:.7,exp:.85,sat:.86,tint:new THREE.Vector3(1,1,1),emb:new THREE.Color(3,1.4,.4)};
const tmpC=new THREE.Color();
export function stepMood(id,dt){const m=MOODS[id]||MOODS.hollow,k=Math.min(1,dt*.8);
 cur.fog.lerp(tmpC.setRGB(...m.fog,THREE.LinearSRGBColorSpace),k);cur.dens=lerp(cur.dens,m.dens,k);cur.sun.lerp(tmpC.set(m.sun),k);cur.sunI=lerp(cur.sunI,m.sunI,k);cur.hemi=lerp(cur.hemi,m.hemi,k);
 cur.bg=lerp(cur.bg,m.bg,k);cur.env=lerp(cur.env,m.env,k);cur.exp=lerp(cur.exp,m.exp,k);cur.sat=lerp(cur.sat,m.sat,k);cur.tint.lerp(new THREE.Vector3(...m.tint),k);cur.emb.lerp(tmpC.setRGB(...m.emb),k);
 scene.fog.color.copy(cur.fog);scene.fog.density=cur.dens;sun.color.copy(cur.sun);sun.intensity=cur.sunI;hemi.intensity=cur.hemi;
 scene.backgroundIntensity=cur.bg;scene.environmentIntensity=cur.env;renderer.toneMappingExposure=cur.exp;grade.uniforms.uSat.value=cur.sat;grade.uniforms.uTint.value.copy(cur.tint);return cur}

/* ---------- procedural textures ---------- */
export function canvasTex(size,fn,repeat=1,srgb=true){const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d');const im=g.createImageData(size,size);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const p=fn(x/size,y/size);const i=(y*size+x)*4;im.data[i]=p[0];im.data[i+1]=p[1];im.data[i+2]=p[2];im.data[i+3]=p[3]??255}
 g.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,repeat);t.anisotropy=4;if(srgb)t.colorSpace=THREE.SRGBColorSpace;return t}
export const crackTex=canvasTex(256,(u,v)=>{const n=fbm(u*5,v*5,5,5);const r=Math.abs(n-.5);const k=r<.018?255:r<.035?90:0;return[k,k*.45,k*.12]},1);
export const glowTex=canvasTex(64,(u,v)=>{const d=Math.hypot(u-.5,v-.5)*2;const a=Math.max(0,1-d)**2;return[255,190,110,a*255]},1);
export const softTex=canvasTex(64,(u,v)=>{const d=Math.hypot(u-.5,v-.5)*2;const a=Math.max(0,1-d*d);return[255,255,255,a*255]},1);

/* ---------- triplanar helper: no stretched textures on steep or rounded faces ---------- */
export const BUMP_GLSL=`vec3 bumpN(vec3 n,float h,float k,float fd){vec3 sp=-vViewPosition;vec3 sx=dFdx(sp),sy=dFdy(sp);vec3 r1=cross(sy,n),r2=cross(n,sx);float det=dot(sx,r1)*fd;
 vec3 g=sign(det)*(dFdx(h)*k*r1+dFdy(h)*k*r2);return normalize(abs(det)*n-g);}`;
export function triplanar(mat,sc){mat.onBeforeCompile=sh=>{
 sh.vertexShader='varying vec3 vTP,vTN;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\nvec4 tpw=modelMatrix*vec4(position,1.);\n#ifdef USE_INSTANCING\ntpw=modelMatrix*instanceMatrix*vec4(position,1.);\n#endif\nvTP=tpw.xyz*${sc.toFixed(3)};vTN=normalize(mat3(modelMatrix)*normal);`);
 const T=(s,c)=>`(texture2D(${s},vTP.zy)${c}*tw.x+texture2D(${s},vTP.xz)${c}*tw.y+texture2D(${s},vTP.xy)${c}*tw.z)`;
 sh.fragmentShader='varying vec3 vTP,vTN;\n'+sh.fragmentShader.replace('void main() {','void main() {\nvec3 tw=pow(abs(normalize(vTN)),vec3(4.));tw/=tw.x+tw.y+tw.z;')
  .replace('#include <map_fragment>',`vec4 tcol=${T('map','')};diffuseColor*=tcol;float tao=${T('aoMap','.r')};`)
  .replace('#include <roughnessmap_fragment>',`float roughnessFactor=roughness*${T('roughnessMap','.g')};`)
  .replace('#include <aomap_fragment>',`reflectedLight.indirectDiffuse*=mix(1.,tao,.9);reflectedLight.directDiffuse*=mix(1.,tao,.4);`)
  .replace('#include <normal_fragment_maps>','')};mat.customProgramCacheKey=()=>'tri'+sc;return mat}

/* ---------- materials (Poly Haven scanned PBR sets, CC0) ---------- */
const DS=THREE.DoubleSide;
export const M={
 stone:triplanar(pbr('castle_wall_varriation',{color:'#d2cabd'}),.4),
 stoneDark:triplanar(pbr('castle_wall_varriation',{color:'#8f8a84'}),.4),
 burnt:triplanar(pbr('castle_wall_varriation',{color:'#6a5248',extra:{emissive:new THREE.Color('#ff4a10'),emissiveIntensity:.0}}),.4),
 rock:triplanar(pbr('aerial_rocks_02',{color:'#cfc6b8',ns:1.4}),.32),
 steel:pbr('metal_plate_02',{rep:1.5,metal:.92,rough:.55,color:'#c4c4c6'}),
 darkSteel:pbr('metal_plate_02',{rep:1.5,metal:.9,rough:.8,color:'#5a5754'}),
 rust:pbr('metal_plate_02',{rep:1.5,metal:.45,rough:1,color:'#7d5236'}),
 leather:pbr('brown_leather',{rep:2,color:'#8a7a6a'}),
 cloth:pbr('hessian_230',{rep:3,color:'#7a2e24',side:DS}),
 rag:pbr('hessian_230',{rep:3,color:'#9a9080',side:DS}),
 banner:pbr('hessian_230',{rep:2,color:'#5e1d16',side:DS}),
 wood:pbr('medieval_wood',{color:'#b0a090'}),
 bark:pbr('bark_brown_02',{color:'#a89c90',ns:1.3}),
 barkDark:pbr('bark_brown_02',{color:'#4d4540',ns:1.3}),
 gold:new THREE.MeshStandardMaterial({color:'#c9a15a',metalness:1,roughness:.3}),
 ember:pbr('metal_plate_02',{rep:1.2,metal:.85,rough:.9,color:'#45403c',extra:{emissive:new THREE.Color('#ff5a14'),emissiveIntensity:3,emissiveMap:crackTex}}),
 lava:new THREE.MeshBasicMaterial({color:new THREE.Color(4,1.2,.25)}),
};
export {THREE};
