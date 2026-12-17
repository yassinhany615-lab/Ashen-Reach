// Weapons: procedural meshes, movesets (data), and the blade line used for hit detection.
import {THREE,M,glowTex} from './core.js';

/* ---------- meshes (blades run along +Y from the grip) ---------- */
function bladeGeo(len,w,tipLen,th=.022,chip=0){const s=new THREE.Shape();s.moveTo(-w/2,0);
 const steps=8;for(let i=1;i<=steps;i++){const y=(len-tipLen)*i/steps;s.lineTo(-w/2+(chip&&i%3===1?w*.12:0),y)}s.lineTo(0,len);s.lineTo(w/2,len-tipLen);
 for(let i=steps-1;i>=0;i--){const y=(len-tipLen)*i/steps;s.lineTo(w/2-(chip&&i%4===2?w*.1:0),y)}s.lineTo(-w/2,0);
 const g=new THREE.ExtrudeGeometry(s,{depth:th,bevelEnabled:true,bevelThickness:th*.45,bevelSize:th*.6,bevelSegments:1,curveSegments:2});g.translate(0,0,-th/2);g.computeVertexNormals();return g}
const mesh=(g,m,y=0)=>{const o=new THREE.Mesh(g,m);o.position.y=y;o.castShadow=true;return o};
function hilt(gr,gw,gripLen,guardMat=M.darkSteel){gr.add(mesh(new THREE.BoxGeometry(gw,.05,.07),guardMat,.11));
 gr.add(mesh(new THREE.CylinderGeometry(.024,.026,gripLen,8),M.leather,.08-gripLen/2));gr.add(mesh(new THREE.SphereGeometry(.042,8,6),guardMat,.06-gripLen))}
const MESH={
 greatsword(){const g=new THREE.Group();g.add(mesh(bladeGeo(1.42,.115,.2),M.steel,.13));hilt(g,.4,.32);return g},
 longsword(){const g=new THREE.Group();g.add(mesh(bladeGeo(.92,.07,.14,.016),M.steel,.12));hilt(g,.26,.2);return g},
 oathkeeper(){const g=new THREE.Group();const m=M.steel.clone();m.color.set('#e8e4dc');m.roughness=.35;g.add(mesh(bladeGeo(1.02,.075,.16,.016),m,.12));hilt(g,.32,.22,M.gold);return g},
 cleaver(){const g=new THREE.Group();g.add(mesh(bladeGeo(1.55,.24,.32,.03,1),M.ember,.14));hilt(g,.46,.36);return g},
 staff(){const g=new THREE.Group();g.add(mesh(new THREE.CylinderGeometry(.022,.03,1.55,7),M.wood,.35));
  g.add(mesh(new THREE.TorusGeometry(.07,.016,6,10),M.darkSteel,1.12));const c=new THREE.Mesh(new THREE.OctahedronGeometry(.06),new THREE.MeshBasicMaterial({color:new THREE.Color(4,1.6,.4)}));c.position.y=1.14;g.add(c);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:'#ff9a40',blending:THREE.AdditiveBlending,transparent:true,depthWrite:false}));s.scale.setScalar(.45);s.position.y=1.14;g.add(s);g.userData.tip=c;return g},
 gravestaff(){const g=new THREE.Group();g.add(mesh(new THREE.CylinderGeometry(.02,.03,1.6,6),M.barkDark,.35));
  for(let i=0;i<3;i++){const p=mesh(new THREE.ConeGeometry(.02,.22,4),M.barkDark,1.15);p.rotation.z=(i-1)*.5;g.add(p)}
  const c=new THREE.Mesh(new THREE.IcosahedronGeometry(.065),new THREE.MeshBasicMaterial({color:new THREE.Color(.8,3,2.6)}));c.position.y=1.14;g.add(c);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:'#7fe8d8',blending:THREE.AdditiveBlending,transparent:true,depthWrite:false}));s.scale.setScalar(.5);s.position.y=1.14;g.add(s);g.userData.tip=c;return g},
 shield(){const g=new THREE.Group();const s=new THREE.Shape();s.moveTo(0,-.42);s.quadraticCurveTo(.3,-.2,.27,.3);s.lineTo(-.27,.3);s.quadraticCurveTo(-.3,-.2,0,-.42);
  const b=new THREE.Mesh(new THREE.ExtrudeGeometry(s,{depth:.04,bevelEnabled:true,bevelThickness:.015,bevelSize:.02,bevelSegments:1}),M.wood);b.castShadow=true;g.add(b);
  const rim=new THREE.Mesh(new THREE.ExtrudeGeometry(s,{depth:.012,bevelEnabled:false}),M.darkSteel);rim.scale.set(1.08,1.06,1);rim.position.z=-.01;g.add(rim);
  const boss=new THREE.Mesh(new THREE.SphereGeometry(.06,10,6,0,Math.PI*2,0,Math.PI/2),M.steel);boss.rotation.x=Math.PI/2;boss.position.set(0,0,.06);g.add(boss);return g}};

/* ---------- movesets ----------
   Fractions of the move's duration: hit [start,end] = blade is live; combo = next light attack can chain from here;
   cancel = a roll can interrupt from here; track = the body still turns toward the target until here.
   dmg is a multiplier of the weapon's attack rating; poise is the stagger damage dealt; hyper is extra poise while swinging. */
const GS_CLIPS={idle:'gs_idle',walk:'gs_walk',run:'gs_run',strafe:'gs_strafe',guard:'block'};
const SS_CLIPS={idle:'ss_idle',walk:'ss_walk',run:'gs_run',strafe:'gs_strafe',guard:'ss_block'};
const ST_CLIPS={idle:'idle',walk:'walk',run:'gs_run',strafe:'gs_strafe',guard:'block'};
export const WEAPONS={
 greatsword:{name:'Ashbrand Greatsword',desc:'A heavy two-handed blade. Slow, wide arcs that break guards and stagger.',mesh:'greatsword',ar:38,scale:{str:.9,dex:.4},req:{str:12},guard:{absorb:.7,stab:1.25},clips:GS_CLIPS,
  light:[{clip:'tc1',dur:.82,st:16,dmg:1,poise:22,hit:[.46,.8],combo:.74,cancel:.78,track:.38},{clip:'tc2',dur:.86,st:17,dmg:1.05,poise:22,hit:[.34,.68],combo:.66,cancel:.7,track:.26},
   {clip:'tc3',dur:1.05,st:22,dmg:1.35,poise:34,hit:[.2,.48],combo:.75,cancel:.62,track:.16,hyper:20}],
  heavy:{clip:'gs_heavy',dur:1.25,st:30,dmg:1.9,poise:55,hit:[.38,.6],cancel:.72,track:.34,hyper:30},
  running:{clip:'gs_over',dur:1.05,st:22,dmg:1.4,poise:40,hit:[.28,.5],cancel:.7,track:.25,hyper:20},
  rolling:{clip:'tc2',dur:.8,st:16,dmg:1,poise:22,hit:[.34,.68],cancel:.7,track:.3},
  riposte:{clip:'gs_heavy2',dur:1.3,dmg:4.2,poise:0,hit:[.52,.74],cancel:.8,track:.4}},
 longsword:{name:'Knight\'s Longsword & Kite Shield',desc:'Quick cuts and a shield that turns almost any blow. Rewards dexterity and patience.',mesh:'longsword',shield:true,ar:28,scale:{str:.35,dex:.85},req:{dex:10},guard:{absorb:.96,stab:.65},clips:SS_CLIPS,
  light:[{clip:'os1',dur:.62,st:11,dmg:1,poise:12,hit:[.46,.7],combo:.7,cancel:.72,track:.3},{clip:'os2',dur:.62,st:11,dmg:1,poise:12,hit:[.44,.76],combo:.7,cancel:.72,track:.25},
   {clip:'os3',dur:.7,st:13,dmg:1.25,poise:18,hit:[.42,.74],combo:.76,cancel:.74,track:.2}],
  heavy:{clip:'ss_slash',dur:1.0,st:22,dmg:1.6,poise:30,hit:[.28,.5],cancel:.68,track:.3,hyper:12},
  running:{clip:'ss_jump',dur:.8,st:16,dmg:1.3,poise:24,hit:[.55,.95],cancel:.9,track:.3},
  rolling:{clip:'os2',dur:.6,st:11,dmg:1,poise:12,hit:[.44,.76],cancel:.6,track:.25},
  riposte:{clip:'gs_heavy2',dur:1.3,dmg:4.6,poise:0,hit:[.52,.74],cancel:.8,track:.4}},
 cleaver:{name:'Warden\'s Cleaver',desc:'Haldric\'s ember-cracked blade. Enormous stagger; its heavy blow leaves the ground burning.',mesh:'cleaver',ar:52,scale:{str:1.15,arc:.3},req:{str:16},guard:{absorb:.75,stab:1.1},clips:GS_CLIPS,
  light:[{clip:'gs_slashA',dur:1.05,st:22,dmg:1,poise:40,hit:[.46,.68],combo:.7,cancel:.74,track:.3,hyper:25},{clip:'gs_slashB',dur:.9,st:22,dmg:1.05,poise:40,hit:[.24,.5],combo:.68,cancel:.7,track:.2,hyper:25},
   {clip:'gs_slashC',dur:1.0,st:26,dmg:1.3,poise:50,hit:[.08,.38],combo:.8,cancel:.7,track:.2,hyper:30}],
  heavy:{clip:'gs_over',dur:1.3,st:36,dmg:2.2,poise:80,hit:[.28,.5],cancel:.75,track:.3,hyper:40,burn:true},
  running:{clip:'leap',dur:1.6,st:30,dmg:1.8,poise:60,hit:[.54,.68],cancel:.8,track:.35,hyper:30,rm:1.2},
  rolling:{clip:'gs_slashB',dur:.9,st:22,dmg:1,poise:40,hit:[.24,.5],cancel:.7,track:.25},
  riposte:{clip:'gs_heavy2',dur:1.3,dmg:4.6,poise:0,hit:[.52,.74],cancel:.8,track:.4}},
 oathkeeper:{name:'Oathkeeper',desc:'Oriel\'s pale blade. Fast, precise, and its parries come easier.',mesh:'oathkeeper',ar:36,scale:{str:.3,dex:1.1},req:{dex:16},guard:{absorb:.75,stab:.9},parryBonus:.08,clips:GS_CLIPS,
  light:[{clip:'os1',dur:.56,st:11,dmg:1,poise:14,hit:[.46,.7],combo:.7,cancel:.72,track:.3},{clip:'os2',dur:.56,st:11,dmg:1,poise:14,hit:[.44,.76],combo:.7,cancel:.72,track:.25},
   {clip:'os3',dur:.62,st:13,dmg:1.2,poise:20,hit:[.42,.74],combo:.76,cancel:.74,track:.2},{clip:'tc2',dur:.75,st:15,dmg:1.4,poise:24,hit:[.34,.68],combo:.72,cancel:.62,track:.15}],
  heavy:{clip:'gs_heavy',dur:1.05,st:24,dmg:1.8,poise:34,hit:[.38,.6],cancel:.68,track:.3,hyper:15},
  running:{clip:'ss_jump',dur:.75,st:15,dmg:1.3,poise:22,hit:[.55,.95],cancel:.9,track:.3},
  rolling:{clip:'os2',dur:.56,st:11,dmg:1,poise:14,hit:[.44,.76],cancel:.56,track:.25},
  riposte:{clip:'gs_heavy2',dur:1.2,dmg:5,poise:0,hit:[.52,.74],cancel:.8,track:.4}},
 staff:{name:'Ember Staff',desc:'A catalyst. Light attacks loose a seeking ember bolt; heavy attacks a fan of three.',mesh:'staff',caster:true,ar:30,scale:{arc:1.1},req:{arc:12},guard:{absorb:.5,stab:1.5},clips:ST_CLIPS,
  light:[{clip:'m_bolt',dur:.66,st:12,dmg:1,cast:.3,bolts:1,combo:.6,cancel:.62,track:.6}],
  heavy:{clip:'m_heavy',dur:1.1,st:24,dmg:.8,cast:.65,bolts:3,spread:.22,cancel:.75,track:.55},
  running:{clip:'m_quick',dur:.9,st:14,dmg:1.1,cast:.3,bolts:1,cancel:.65,track:.45},
  rolling:{clip:'m_bolt',dur:.66,st:12,dmg:1,cast:.3,bolts:1,cancel:.55,track:.6},
  riposte:{clip:'m_lance',dur:1.3,dmg:4,cast:.58,lance:true,cancel:.85,track:.4}},
 gravestaff:{name:'Drowned Staff',desc:'Pulled from the antlered thing\'s nest. Its bolts are slower, pierce through every body in a line, and chill.',mesh:'gravestaff',caster:true,ar:38,scale:{arc:1.3},req:{arc:18},guard:{absorb:.5,stab:1.5},clips:ST_CLIPS,pierce:true,boltColor:'grave',
  light:[{clip:'m_bolt',dur:.7,st:13,dmg:1,cast:.3,bolts:1,combo:.6,cancel:.62,track:.6}],
  heavy:{clip:'m_heavy',dur:1.15,st:26,dmg:.8,cast:.65,bolts:3,spread:.18,cancel:.75,track:.55},
  running:{clip:'m_quick',dur:.9,st:15,dmg:1.1,cast:.3,bolts:1,cancel:.65,track:.45},
  rolling:{clip:'m_bolt',dur:.7,st:13,dmg:1,cast:.3,bolts:1,cancel:.55,track:.6},
  riposte:{clip:'m_lance',dur:1.3,dmg:4,cast:.58,lance:true,cancel:.85,track:.4}},
};
// attach a weapon to an actor's right hand (and a shield to the left forearm); returns the blade line in hand space
export const SWORD={p:[0,.08,.03],r:[0,0,-Math.PI/2]};
export function equipWeapon(a,id){if(a.weapon){a.weapon.parent?.remove(a.weapon);a.weapon=null}if(a.shield){a.shield.parent?.remove(a.shield);a.shield=null}
 const W=WEAPONS[id];const m=MESH[W.mesh]();a.hand.add(m);m.position.set(...SWORD.p);m.rotation.set(...SWORD.r);a.weapon=m;
 const len={greatsword:1.75,longsword:1.18,oathkeeper:1.3,cleaver:1.9,staff:1.2,gravestaff:1.2}[W.mesh];a.blade={base:new THREE.Vector3(0,.15,0),tip:new THREE.Vector3(0,len,0),r:W.mesh==='cleaver'?.14:.09};
 if(W.shield&&a.lfore&&a.lhand){const s=MESH.shield();a.lfore.add(s);
  // measured: forearm bone local +Y runs to the hand, -X points up when guarding, -Z faces outward
  const ws=new THREE.Vector3();a.lfore.getWorldScale(ws);const k=1/(ws.x||1);
  s.matrix.makeBasis(new THREE.Vector3(0,-1,0),new THREE.Vector3(-1,0,0),new THREE.Vector3(0,0,-1));s.quaternion.setFromRotationMatrix(s.matrix);
  s.position.set(-.04*k,a.lhand.position.length()*.55,-.07*k);s.scale.setScalar(k);a.shield=s}return m}
export function enemyWeapon(a,kind,scale=1){const m=MESH[kind]();m.scale.setScalar(scale);a.hand.add(m);m.position.set(...SWORD.p);m.rotation.set(...SWORD.r);a.weapon=m;
 const len={greatsword:1.75,longsword:1.18,cleaver:1.9,oathkeeper:1.3,staff:1.2,gravestaff:1.2}[kind];a.blade={base:new THREE.Vector3(0,.15,0),tip:new THREE.Vector3(0,len,0),r:.1}; // local units: the mesh scale applies through matrixWorld
 m.traverse(o=>{if(o.isMesh&&o.material===M.steel){o.material=M.darkSteel}});return m}
// world-space blade endpoints (into p0/p1)
export function bladeLine(a,p0,p1){if(!a.weapon)return false;a.weapon.updateWorldMatrix(true,false);p0.copy(a.blade.base).applyMatrix4(a.weapon.matrixWorld);p1.copy(a.blade.tip).applyMatrix4(a.weapon.matrixWorld);return true}
export {MESH};
