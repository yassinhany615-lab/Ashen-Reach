// The map: terrain height, regions, collision, beacons, pickups, gates. Pure data and queries, no meshes
// (props.js and terrain.js build what you see from these).
import {clamp,lerp,sstep,fbm,vn} from './util.js';

/* ---------- layout ----------
   Ashfall Hollow (start) → stone bridge over the chasm → the Warden's arena → (after the Warden) the Sunken Graves.
   A canyon west of the Hollow leads to the Cinder Keep, open from the start but much harder.
   A hidden crypt lies behind an illusory wall in the ruined chapel. */
export const pathX=z=>z<92?Math.sin(z*.045)*7+Math.sin(z*.013)*4:0;
export const ARENAS={
 warden:{x:0,z:172,r:22,gate:{x:0,z:149.5,w:7},exit:{x:0,z:194.5,w:7}},
 antler:{x:0,z:308,r:24,gate:{x:0,z:283.5,w:8}},
 vael:{x:-150,z:104,r:19,gate:{x:-150,z:84.5,w:7}},
 oriel:{x:-40,z:76,r:10,gate:null},
};
export const BRIDGE={x0:-2.3,x1:2.3,z0:96,z1:124};
export const CRYPT={x:-40,z:76,r:11,floor:-7};
export const WATER_Y=-1.05;
// walkable areas (axis-aligned boxes); everything outside rises into cliffs
const AREAS=[[-52,52,-15,198],[-7,7,186,216],[-62,62,208,330],[-96,-48,17,37],[-184,-86,-10,128]];
function boxSD(x,z,[x0,x1,z0,z1]){const dx=Math.max(x0-x,0,x-x1),dz=Math.max(z0-z,0,z-z1);return Math.hypot(dx,dz)}
function outside(x,z){let d=1e9;for(const a of AREAS)d=Math.min(d,boxSD(x,z,a));return d}

export function regionAt(x,z){
 if(Math.hypot(x-CRYPT.x,z-CRYPT.z)<CRYPT.r+1.5&&z>63)return 'crypt';
 if(x<-62)return 'keep';if(z>200)return 'graves';if(z>94)return 'bridge';return 'hollow'}
export const REGION_NAMES={hollow:'Ashfall Hollow',bridge:'The Warden\'s Bridge',graves:'The Sunken Graves',keep:'The Cinder Keep',crypt:'The Hollow Crypt'};

export function terrainH(x,z){
 const out=outside(x,z);
 let h=(fbm(x*.018+3,z*.018+7)-.5)*18+(fbm(x*.09,z*.09,3)-.5)*2.2;
 // flatten walkable ground near paths and arenas
 let m=1;
 if(z<150)m=Math.min(m,sstep(3.5,17,Math.abs(x-pathX(z))));
 for(const k of['warden','antler','vael']){const A=ARENAS[k];m=Math.min(m,sstep(A.r+1,A.r+9,Math.hypot(x-A.x,z-A.z)))}
 if(z>122&&z<150)m=Math.min(m,sstep(5,14,Math.abs(x)));
 if(z>186&&z<216)m=Math.min(m,sstep(3,10,Math.abs(x)));
 h=lerp(fbm(x*.3,z*.3,2)*.35,h,m);
 // the marsh: a low basin with pools
 if(z>206){const g=sstep(206,222,z)*(1-sstep(-8,4,-(62-Math.abs(x))));const pools=fbm(x*.05+9,z*.05,4);
  let marsh=-.9+(fbm(x*.12,z*.12,3)-.5)*.8-sstep(.48,.62,pools)*.9;
  const ad=Math.hypot(x-ARENAS.antler.x,z-ARENAS.antler.z);marsh=lerp(-.6,marsh,sstep(ARENAS.antler.r-4,ARENAS.antler.r+3,ad)); // the boss arena is firm ground
  h=lerp(h,marsh,g)}
 // the keep: a raised, cracked plateau
 if(x<-70){const g=sstep(-70,-92,x);const pl=3+(fbm(x*.04,z*.04,4)-.5)*3+(fbm(x*.2,z*.2,2)-.5)*.6;h=lerp(h,pl,g);
  const A=ARENAS.vael,ad=Math.hypot(x-A.x,z-A.z);if(ad<A.r+6)h=lerp(h,3.2,1-sstep(A.r,A.r+6,ad))}
 // canyon floor between the Hollow and the keep
 if(x<-50&&x>-96&&z>17&&z<37){const c=1-sstep(4,9,Math.abs(z-27));const fl=lerp(terrainH0(-50,27),3,sstep(-52,-92,x));h=lerp(h,fl,c)}
 // cliffs outside the walkable areas
 if(out>0)h+=out*out*.07+out*.4;
 // the hidden crypt: a walled pit behind the chapel
 const cd=Math.hypot(x-CRYPT.x,z-CRYPT.z);if(cd<CRYPT.r+3&&z>61){const f=1-sstep(CRYPT.r-1,CRYPT.r+2,cd);h=lerp(h,CRYPT.floor,f)}
 if(x>-43.5&&x<-36.5&&z>61&&z<68){const t=clamp((z-61.5)/6,0,1);h=lerp(terrainH0(-40,61),CRYPT.floor,t)} // the stair down
 // the chasm under the bridge
 // (only east of the keep: the keep plateau and Vael's arena sit on the same latitude)
 const ch=sstep(96,101,z)*(1-sstep(119,124,z))*sstep(-76,-66,x);
 return lerp(h,-48+fbm(x*.1,z*.1)*8,ch)}
// base height without the special carve-outs (used to anchor ramps)
function terrainH0(x,z){let h=(fbm(x*.018+3,z*.018+7)-.5)*18+(fbm(x*.09,z*.09,3)-.5)*2.2;let m=sstep(3.5,17,Math.abs(x-pathX(z)));return lerp(fbm(x*.3,z*.3,2)*.35,h,m)}
export const onBridge=(x,z)=>x>BRIDGE.x0&&x<BRIDGE.x1&&z>BRIDGE.z0&&z<BRIDGE.z1;
export const groundY=(x,z)=>onBridge(x,z)?Math.max(.05,terrainH(x,z)):terrainH(x,z);
export const inWater=(x,z)=>z>206&&terrainH(x,z)<WATER_Y-.05;

/* ---------- colliders: circles and wall segments ---------- */
export const circles=[],walls=[];
export const addCircle=(x,z,r)=>circles.push({x,z,r});
export const addWall=(ax,az,bx,bz,r=.5,tag)=>{const w={ax,az,bx,bz,r,tag,on:true};walls.push(w);return w};
// push a body of radius r out of every collider; returns true if it touched something
export function collide(p,r){let hit=false;
 for(const c of circles){const dx=p.x-c.x,dz=p.z-c.z;if(Math.abs(dx)>c.r+r||Math.abs(dz)>c.r+r)continue;const d=Math.hypot(dx,dz),m=c.r+r;if(d<m&&d>1e-4){p.x=c.x+dx/d*m;p.z=c.z+dz/d*m;hit=true}}
 for(const w of walls){if(!w.on)continue;const ex=w.bx-w.ax,ez=w.bz-w.az,l=ex*ex+ez*ez;const t=clamp(((p.x-w.ax)*ex+(p.z-w.az)*ez)/l,0,1);
  const cx=w.ax+ex*t,cz=w.az+ez*t,dx=p.x-cx,dz=p.z-cz,d=Math.hypot(dx,dz),m=w.r+r;if(d<m&&d>1e-4){p.x=cx+dx/d*m;p.z=cz+dz/d*m;hit=true}}
 // hard map bounds
 p.x=clamp(p.x,-190,70);p.z=clamp(p.z,-18,334);return hit}
// a ring of wall segments (arenas, the crypt) with an optional opening facing `gapA`
export function wallRing(cx,cz,r,n,gaps=[],gapW=.35,tag){for(let i=0;i<n;i++){const a0=i/n*Math.PI*2,a1=(i+1)/n*Math.PI*2,am=(a0+a1)/2;
 if(gaps.some(g=>Math.abs(Math.atan2(Math.sin(am-g),Math.cos(am-g)))<gapW))continue;addWall(cx+Math.cos(a0)*r,cz+Math.sin(a0)*r,cx+Math.cos(a1)*r,cz+Math.sin(a1)*r,.5,tag)}}

/* ---------- beacons (rest points; travel between lit ones) ---------- */
export const BEACONS=[
 {id:'hollow',x:2.5,z:6,name:'Ashfall Hollow'},
 {id:'approach',x:-3,z:134,name:'Warden\'s Approach'},
 {id:'canyon',x:-84,z:27,name:'Scorched Pass'},
 {id:'keep',x:-138,z:44,name:'Cinder Keep Yard'},
 {id:'graves',x:3,z:220,name:'Graves Landing'},
 {id:'mire',x:-8,z:272,name:'Drowned Chapel'},
];

/* ---------- pickups: items lying in the world (glowing) ---------- */
export const PICKUPS=[
 {id:'p_shard1',x:-46,z:60,item:'shard',n:1,hint:'in the chapel'},
 {id:'p_flask1',x:38,z:82,item:'flaskShard',n:1},
 {id:'p_emb1',x:-18,z:30,item:'embers',n:120},
 {id:'p_shard2',x:44,z:12,item:'shard',n:1},
 {id:'p_tear1',x:-30,z:140,item:'tear',n:1},
 {id:'p_shard3',x:9,z:186,item:'shard',n:2},
 {id:'p_longsword',x:-28,z:-6,item:'weapon',w:'longsword',hint:'a knight\'s grave by the cliff'},
 {id:'p_emb2',x:-120,z:10,item:'embers',n:400},
 {id:'p_shard4',x:-170,z:30,item:'shard',n:2},
 {id:'p_flask2',x:-160,z:120,item:'flaskShard',n:1},
 {id:'p_tear2',x:-104,z:96,item:'tear',n:1},
 {id:'p_shard5',x:52,z:250,item:'shard',n:2},
 {id:'p_emb3',x:-50,z:300,item:'embers',n:900},
 {id:'p_flask3',x:40,z:318,item:'flaskShard',n:1},
 {id:'p_core1',x:-44,z:84,item:'core',n:1,hint:'the crypt'},
 {id:'p_ward',x:-176,z:118,item:'art',art:'ward'},
 {id:'p_shard6',x:-24,z:240,item:'shard',n:2},
 // spell scrolls, gear and talismans: off the main road, in side rooms and behind the illusory wall
 {id:'p_sp_hex',x:30,z:60,item:'spell',spell:'hex'},
 {id:'p_sp_mirrorveil',x:-96,z:40,item:'spell',spell:'mirrorveil'},
 {id:'p_t_swift',x:-80,z:18,item:'talisman',t:'swift'},
 {id:'p_sp_arcanevolley',x:-12,z:140,item:'spell',spell:'arcanevolley'},
 {id:'p_sp_gravitywell',x:-40,z:82,item:'spell',spell:'gravitywell',hint:'the crypt'},
 {id:'p_sp_crimsonrite',x:-38,z:76,item:'spell',spell:'crimsonrite',hint:'behind the crypt\'s false wall'},
 {id:'p_t_fang',x:-48,z:80,item:'talisman',t:'fang'},
 {id:'p_sp_collapse',x:-146,z:54,item:'spell',spell:'collapse'},
 {id:'p_sp_hemorrhage',x:-128,z:30,item:'spell',spell:'hemorrhage'},
 {id:'p_hemoblade',x:-158,z:36,item:'weapon',w:'hemoblade'},
 {id:'p_oathplate',x:-146,z:70,item:'armor',armor:'oathplate'},
 {id:'p_sp_eventhorizon',x:-166,z:120,item:'spell',spell:'eventhorizon'},
 {id:'p_sp_sanctuary',x:-10,z:210,item:'spell',spell:'sanctuary'},
 {id:'p_sp_stormcall',x:20,z:232,item:'spell',spell:'stormcall'},
 {id:'p_sexton',x:-30,z:228,item:'weapon',w:'sextonstaff'},
 {id:'p_sp_staticblade',x:46,z:250,item:'spell',spell:'staticblade'},
 {id:'p_sp_soulsiphon',x:-20,z:284,item:'spell',spell:'soulsiphon'},
 {id:'p_sp_glacialwall',x:34,z:310,item:'spell',spell:'glacialwall'},
 {id:'p_rimeblade',x:-36,z:296,item:'weapon',w:'rimeblade'},
 {id:'p_rimeplate',x:26,z:296,item:'armor',armor:'rimeplate'},
];
/* ---------- illusory walls: struck, they crumble away ---------- */
export const SECRET_WALLS=[{id:'crypt',x:-40,z:61.2,w:4,h:3.4,ry:0}];
/* ---------- moving a body over the ground ----------
   Steps up to maxStep per metre of slope are walkable; steeper ground (cliffs) blocks, trying each axis on its own
   so bodies slide along cliff faces instead of sticking. Then colliders push the body out. */
export function moveBody(b,dx,dz,maxSlope=1.15){if(!dx&&!dz){collide(b,b.r);return}
 const y0=groundY(b.x,b.z),ok=(x,z)=>{const d=Math.hypot(x-b.x,z-b.z)||1e-6;return (groundY(x,z)-y0)/d<maxSlope};
 if(ok(b.x+dx,b.z+dz)){b.x+=dx;b.z+=dz}else if(ok(b.x+dx,b.z)){b.x+=dx}else if(ok(b.x,b.z+dz)){b.z+=dz}
 collide(b,b.r)}
