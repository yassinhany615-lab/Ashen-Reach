// Auto-rigs a static character mesh (feet down, facing +Z, arms out in a T-pose) to the Mixamo skeleton,
// so every Mixamo animation used by the game plays on it. No Mixamo upload needed.
// Usage: node rig.mjs <mesh.glb> <skeleton.json | reference-mixamo-character.glb> <out.glb> [height-in-metres=1.7]
// The skeleton only supplies the bone hierarchy and rest rotations (the standard 65-joint Mixamo layout).
import {Document,NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import * as THREE from 'three';
const [meshPath,refPath,outPath,hArg]=process.argv.slice(2);const TARGET=+(hArg||1.7);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);

/* ---- reference skeleton ---- */
import fs from 'fs';let RJ;const parent={};
if(refPath.endsWith('.json')){RJ=JSON.parse(fs.readFileSync(refPath,'utf8')).joints.map(j=>{parent[j.name]=j.parent;return{getName:()=>j.name,getTranslation:()=>j.t,getRotation:()=>j.r}})}
else{const ref=await io.read(refPath);RJ=ref.getRoot().listSkins()[0].listJoints().filter(j=>!/Bow|eye$/i.test(j.getName()));
 for(const n of ref.getRoot().listNodes())for(const c of n.listChildren())parent[c.getName()]=n.getName()}
const O={},root=new THREE.Object3D();
for(const j of RJ){const o=new THREE.Object3D();o.name=j.getName();o.position.fromArray(j.getTranslation());o.quaternion.fromArray(j.getRotation());O[o.name]=o}
for(const j of RJ){const p=parent[j.getName()];(O[p]||root).add(O[j.getName()])}
const B=n=>O['mixamorig:'+n],W=n=>{root.updateMatrixWorld(true);return B(n).getWorldPosition(new THREE.Vector3())};
const refTop=W('HeadTop_End').y,s=TARGET/refTop;for(const o of Object.values(O))o.position.multiplyScalar(s);

/* ---- mesh: scale to target height, feet on the ground, centred ---- */
const md=await io.read(meshPath);const mp=md.getRoot().listMeshes()[0].listPrimitives()[0];
const P=Float32Array.from(mp.getAttribute('POSITION').getArray()),nv=P.length/3;
const col=mp.getAttribute('COLOR_0'),uv=mp.getAttribute('TEXCOORD_0'),tex=mp.getMaterial()?.getBaseColorTexture(),I=Uint32Array.from(mp.getIndices().getArray());
let lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(let i=0;i<nv;i++)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],P[i*3+k]);hi[k]=Math.max(hi[k],P[i*3+k])}
const ms=TARGET/(hi[1]-lo[1]);
// centre x on the arm span midpoint; put the feet on the ground
const cx=(lo[0]+hi[0])/2;
for(let i=0;i<nv;i++){P[i*3]=(P[i*3]-cx)*ms;P[i*3+1]=(P[i*3+1]-lo[1])*ms;P[i*3+2]*=ms}
// depth: in a T-pose the outstretched arms lie on the skeleton's arm line, so line them up.
// (Averages over the body or legs are unreliable: a cloak, skirt or pack drags them backwards.)
{let zs=0,zn=0;for(let i=0;i<nv;i++)if(Math.abs(P[i*3])>.3*TARGET){zs+=P[i*3+2];zn++}
 const dz=(zn?zs/zn:0)-W('LeftForeArm').z;for(let i=0;i<nv;i++)P[i*3+2]-=dz}

/* ---- fit arm length to the mesh's arm span ---- */
let tipL=0,tipR=0;for(let i=0;i<nv;i++){tipL=Math.max(tipL,P[i*3]);tipR=Math.min(tipR,P[i*3])}
for(const [side,tip] of [['Left',tipL],['Right',tipR]]){const sx=W(side+'Arm').x,rx=W(side+'HandMiddle4').x;const k=(tip*.985-sx)/(rx-sx);
 B(side+'Arm').traverse(o=>{if(o!==B(side+'Arm'))o.position.multiplyScalar(k)})}
root.updateMatrixWorld(true);
// arm pose check: where the mesh's hands are versus the skeleton's
let yL=0,nL=0;for(let i=0;i<nv;i++)if(P[i*3]>tipL*.9){yL+=P[i*3+1];nL++}
const handY=W('LeftHand').y,armDrop=(W('LeftArm').y-yL/nL)/(tipL-W('LeftArm').x);
console.log('height',TARGET,'arm span',(tipL-tipR).toFixed(2),'mesh hand y',(yL/nL).toFixed(2),'skeleton hand y',handY.toFixed(2),Math.abs(armDrop)>.25?'WARNING: arms are not in a T-pose, expect bad shoulders':'pose ok');

/* ---- skin weights ---- */
const SEG={Hips:'Spine',Spine:'Spine1',Spine1:'Spine2',Spine2:'Neck',Neck:'Head',Head:'HeadTop_End'};
for(const s of['Left','Right'])Object.assign(SEG,{[s+'Shoulder']:s+'Arm',[s+'Arm']:s+'ForeArm',[s+'ForeArm']:s+'Hand',[s+'Hand']:s+'HandMiddle1',[s+'HandMiddle1']:s+'HandMiddle2',[s+'HandMiddle2']:s+'HandMiddle3',[s+'HandMiddle3']:s+'HandMiddle4',[s+'UpLeg']:s+'Leg',[s+'Leg']:s+'Foot',[s+'Foot']:s+'ToeBase',[s+'ToeBase']:s+'Toe_End'});
const names=RJ.map(j=>j.getName()),bi=Object.fromEntries(names.map((n,i)=>[n.replace('mixamorig:',''),i]));
const seg=Object.entries(SEG).map(([a,b])=>({b:bi[a],a:W(a),e:W(b)}));const segOf=Object.fromEntries(Object.keys(SEG).map((n,i)=>[n,i]));
const legY=W('LeftUpLeg').y,shX=Math.abs(W('LeftArm').x)*.92,s1Y=W('Spine1').y;
const torso=['Hips','Spine','Spine1','Spine2','Neck','Head','LeftShoulder','RightShoulder','LeftUpLeg','RightUpLeg','LeftArm','RightArm'].map(n=>segOf[n]);
const region=new Uint8Array(nv),cand=[torso];
for(const s of['Left','Right']){cand.push(['Spine2',s+'Shoulder',s+'Arm',s+'ForeArm',s+'Hand',s+'HandMiddle1',s+'HandMiddle2',s+'HandMiddle3'].map(n=>segOf[n]));cand.push(['Hips',s+'UpLeg',s+'Leg',s+'Foot',s+'ToeBase'].map(n=>segOf[n]))}
// regions: 0 torso, 1 left arm, 2 left leg, 3 right arm, 4 right leg (Mixamo "Left" is +X)
const NS=seg.length,Wt=new Float32Array(nv*NS),v=new THREE.Vector3(),ab=new THREE.Vector3(),av=new THREE.Vector3();
const segDist=(k,p)=>{const S=seg[k];ab.subVectors(S.e,S.a);av.subVectors(p,S.a);const t=Math.max(0,Math.min(1,av.dot(ab)/ab.lengthSq()));return av.sub(ab.multiplyScalar(t)).length()};
const limbD=(p,names)=>Math.min(...names.map(n=>segDist(segOf[n],p)));
const legR=.11*TARGET,armR=.085*TARGET; // further than this from the limb's bone line = loose cloth (cloak, skirt), not limb
cand.push(['Hips','LeftUpLeg','RightUpLeg'].map(n=>segOf[n])); // region 5: loose cloth below the hips
for(let i=0;i<nv;i++){v.set(P[i*3],P[i*3+1],P[i*3+2]);const side=v.x>=0?0:2,S=side?'Right':'Left';
 let r=0;
 if(v.y<legY)r=limbD(v,[S+'UpLeg',S+'Leg',S+'Foot',S+'ToeBase'])<legR?2+side:5;
 else if(Math.abs(v.x)>shX&&v.y>s1Y&&limbD(v,[S+'Arm',S+'ForeArm',S+'Hand',S+'HandMiddle1',S+'HandMiddle2',S+'HandMiddle3'])<armR)r=1+side;
 region[i]=r;
 if(r===5){// cloth hangs from the pelvis and is only nudged by the thighs, so a cloak doesn't split between the legs
  Wt[i*NS+segOf.Hips]=.6;Wt[i*NS+segOf.LeftUpLeg]=.2;Wt[i*NS+segOf.RightUpLeg]=.2;continue}
 for(const k of cand[r]){const S=seg[k];ab.subVectors(S.e,S.a);av.subVectors(v,S.a);const t=Math.max(0,Math.min(1,av.dot(ab)/ab.lengthSq()));
  const d=av.sub(ab.multiplyScalar(t)).length();Wt[i*NS+k]=1/Math.pow(d*d+1e-4,2)}
 let sum=0;for(let k=0;k<NS;k++)sum+=Wt[i*NS+k];for(let k=0;k<NS;k++)Wt[i*NS+k]/=sum}
// smooth weights over the surface so joints bend instead of creasing; never across the gap between the legs
const nb=Array.from({length:nv},()=>new Set());for(let f=0;f<I.length;f+=3)for(let a=0;a<3;a++)for(let b=0;b<3;b++)if(a!==b)nb[I[f+a]].add(I[f+b]);
// vertices duplicated along UV seams share a position: link them so they get identical weights (no cracks)
const key=i=>P[i*3].toFixed(5)+','+P[i*3+1].toFixed(5)+','+P[i*3+2].toFixed(5),same=new Map();for(let i=0;i<nv;i++){const k=key(i);if(!same.has(k))same.set(k,[]);same.get(k).push(i)}
for(const g of same.values())if(g.length>1)for(const a of g)for(const b of g)if(a!==b)nb[a].add(b);
const ok=(a,b)=>region[a]===region[b]||region[a]===0||region[b]===0||region[a]===5||region[b]===5;
for(let it=0;it<6;it++){const T=Wt.slice();for(let i=0;i<nv;i++){let n=0;const acc=new Float32Array(NS);for(const j of nb[i])if(ok(i,j)){n++;for(let k=0;k<NS;k++)acc[k]+=T[j*NS+k]}
  if(n)for(let k=0;k<NS;k++)Wt[i*NS+k]=.5*T[i*NS+k]+.5*acc[k]/n}}
for(const g of same.values())if(g.length>1)for(let k=0;k<NS;k++){let a=0;for(const i of g)a+=Wt[i*NS+k];a/=g.length;for(const i of g)Wt[i*NS+k]=a}
const JO=new Uint16Array(nv*4),WO=new Float32Array(nv*4);
for(let i=0;i<nv;i++){const top=[...Array(NS).keys()].sort((a,b)=>Wt[i*NS+b]-Wt[i*NS+a]).slice(0,4);let sum=0;for(const k of top)sum+=Wt[i*NS+k];
 top.forEach((k,m)=>{JO[i*4+m]=seg[k].b;WO[i*4+m]=Wt[i*NS+k]/sum})}

/* ---- normals ---- */
const NRM=new Float32Array(nv*3),e1=new THREE.Vector3(),e2=new THREE.Vector3(),fnm=new THREE.Vector3();
for(let f=0;f<I.length;f+=3){const [a,b,c]=[I[f],I[f+1],I[f+2]];e1.set(P[b*3]-P[a*3],P[b*3+1]-P[a*3+1],P[b*3+2]-P[a*3+2]);e2.set(P[c*3]-P[a*3],P[c*3+1]-P[a*3+1],P[c*3+2]-P[a*3+2]);fnm.crossVectors(e1,e2);
 for(const x of[a,b,c]){NRM[x*3]+=fnm.x;NRM[x*3+1]+=fnm.y;NRM[x*3+2]+=fnm.z}}
for(const g of same.values())if(g.length>1){let x=0,y=0,z=0;for(const i of g){x+=NRM[i*3];y+=NRM[i*3+1];z+=NRM[i*3+2]}for(const i of g){NRM[i*3]=x;NRM[i*3+1]=y;NRM[i*3+2]=z}}
for(let i=0;i<nv;i++){const l=Math.hypot(NRM[i*3],NRM[i*3+1],NRM[i*3+2])||1;NRM[i*3]/=l;NRM[i*3+1]/=l;NRM[i*3+2]/=l}

/* ---- write glTF ---- */
const doc=new Document();const buf=doc.createBuffer();const scene=doc.createScene();const N={};
for(const n of names){const o=O[n];N[n]=doc.createNode(n).setTranslation(o.position.toArray()).setRotation(o.quaternion.toArray())}
for(const n of names){const p=parent[n];if(N[p])N[p].addChild(N[n]);else scene.addChild(N[n])}
const ibm=new Float32Array(names.length*16);names.forEach((n,i)=>new THREE.Matrix4().copy(O[n].matrixWorld).invert().toArray(ibm,i*16));
const skin=doc.createSkin('skin').setSkeleton(N['mixamorig:Hips']).setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buf));names.forEach(n=>skin.addJoint(N[n]));
const A=(arr,type)=>doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
const prim=doc.createPrimitive().setAttribute('POSITION',A(P,'VEC3')).setAttribute('NORMAL',A(NRM,'VEC3')).setAttribute('JOINTS_0',A(JO,'VEC4')).setAttribute('WEIGHTS_0',A(WO,'VEC4')).setIndices(A(I,'SCALAR'))
 .setMaterial(doc.createMaterial('body').setMetallicFactor(0).setRoughnessFactor(.8).setBaseColorFactor([.62,.62,.62,1])); // diffuse level of the game's stock characters
if(col)prim.setAttribute('COLOR_0',A(col.getArray().slice(),col.getType()).setNormalized(col.getNormalized()));
if(uv&&tex){prim.setAttribute('TEXCOORD_0',A(Float32Array.from(uv.getArray()),'VEC2'));
 prim.getMaterial().setBaseColorTexture(doc.createTexture('body').setImage(tex.getImage()).setMimeType(tex.getMimeType()))}
scene.addChild(doc.createNode('body').setMesh(doc.createMesh('body').addPrimitive(prim)).setSkin(skin));
// WebP texture: roughly a quarter of the PNG size
try{const {textureCompress}=await import('@gltf-transform/functions');const sharp=(await import('sharp')).default;await doc.transform(textureCompress({encoder:sharp,targetFormat:'webp',quality:85}))}catch(e){console.log('texture left as PNG:',e.message)}
await io.write(outPath,doc);console.log('wrote',outPath,nv,'vertices',names.length,'joints')
