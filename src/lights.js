// A fixed pool of point lights assigned each frame to the nearest light sources (fires, beacons, wisps).
// Keeping the light count constant avoids shader recompiles; far sources still glow through their sprites.
import {THREE,scene,glowTex} from './core.js';
import {lightSources} from './props.js';
const POOL=4;
export const pool=[...Array(POOL)].map(()=>{const l=new THREE.PointLight('#fff',0,10,1.7);scene.add(l);return l});
const sprites=[];
export function initLightSprites(){for(const s of lightSources){if(!s.sprite)continue;
 const m=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:s.color,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,opacity:s.wisp?.8:.55}));
 m.scale.setScalar(s.wisp?.6:s.fire?1.6:1.2);m.position.set(s.x,s.y,s.z);scene.add(m);s.mesh=m;sprites.push(s)}}
const order=[];
export function updateLights(px,pz,T){order.length=0;for(const s of lightSources){if(s.off)continue;s.d=(s.x-px)**2+(s.z-pz)**2;order.push(s)}
 order.sort((a,b)=>a.d-b.d);
 for(let i=0;i<POOL;i++){const l=pool[i],s=order[i];if(!s||s.d>60*60){l.intensity=0;continue}
  const fl=1+Math.sin(T*13+i)*.12*s.flicker+Math.sin(T*7.3+i*2)*.14*s.flicker;l.color.set(s.color);l.distance=s.range;l.position.set(s.x,s.y,s.z);
  l.intensity=s.intensity*fl*(s.boost||1)*Math.min(1,(3600-s.d)/900)}
 for(const s of sprites){if(s.wisp){s.mesh.position.y=s.y+Math.sin(T*1.3+s.x)*.3;s.mesh.position.x=s.x+Math.sin(T*.4+s.z)*.6}
  if(s.fire)s.mesh.material.opacity=.45+Math.sin(T*11+s.x)*.1}}
