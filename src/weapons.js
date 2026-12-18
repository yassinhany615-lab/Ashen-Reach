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
 mace(){const g=new THREE.Group();g.add(mesh(new THREE.CylinderGeometry(.02,.024,.62,8),M.wood,.31));const h=mesh(new THREE.CylinderGeometry(.06,.06,.16,8),M.darkSteel,.66);g.add(h);
  for(let i=0;i<6;i++){const f=mesh(new THREE.BoxGeometry(.02,.15,.07),M.steel,.66);const a=i/6*Math.PI*2;f.position.x=Math.sin(a)*.07;f.position.z=Math.cos(a)*.07;f.rotation.y=a;g.add(f)}
  g.add(mesh(new THREE.ConeGeometry(.035,.08,8),M.gold,.78));hilt(g,.08,.16,M.gold);return g},
 hatchet(){const g=new THREE.Group();g.add(mesh(new THREE.CylinderGeometry(.018,.024,.7,7),M.wood,.33));const sh=new THREE.Shape();sh.moveTo(0,0);sh.lineTo(.2,-.06);sh.quadraticCurveTo(.26,.08,.2,.2);sh.lineTo(0,.12);sh.lineTo(0,0);
  const b=mesh(new THREE.ExtrudeGeometry(sh,{depth:.016,bevelEnabled:true,bevelThickness:.006,bevelSize:.008,bevelSegments:1}),M.ember,.52);b.position.x=.01;g.add(b);return g},
 dagger(){const g=new THREE.Group();g.add(mesh(bladeGeo(.4,.05,.1,.012),M.steel,.1));hilt(g,.14,.12);return g},
 hemoblade(){const g=new THREE.Group();const m=M.steel.clone();m.color.set('#7a2a26');m.roughness=.4;g.add(mesh(bladeGeo(1.25,.1,.22,.02,1),m,.13));hilt(g,.34,.3,M.darkSteel);g.userData.tint='#ff2a1a';return g},
 saber(){const g=new THREE.Group();const m=M.steel.clone();m.color.set('#b8c8e8');m.roughness=.25;m.emissive=new THREE.Color('#3050ff');m.emissiveIntensity=.35;g.add(mesh(bladeGeo(.92,.055,.2,.014),m,.12));hilt(g,.2,.2,M.gold);return g},
 thunderhook(){const g=new THREE.Group();const m=M.steel.clone();m.color.set('#d8d0b0');m.emissive=new THREE.Color('#ffd860');m.emissiveIntensity=.4;g.add(mesh(bladeGeo(.7,.06,.16,.014,1),m,.11));hilt(g,.18,.16,M.darkSteel);return g},
 rimeblade(){const g=new THREE.Group();const m=new THREE.MeshStandardMaterial({color:'#bfe4ff',metalness:.3,roughness:.12,emissive:new THREE.Color('#2a7cff'),emissiveIntensity:.45,transparent:true,opacity:.92});
  g.add(mesh(bladeGeo(1.38,.12,.24,.026,1),m,.13));hilt(g,.4,.32,M.darkSteel);return g},
 sextonstaff(){const g=new THREE.Group();g.add(mesh(new THREE.CylinderGeometry(.02,.028,1.6,6),M.barkDark,.35));const hook=mesh(new THREE.TorusGeometry(.12,.016,6,10,Math.PI*1.2),M.darkSteel,1.12);hook.rotation.z=.4;g.add(hook);
  const c=new THREE.Mesh(new THREE.OctahedronGeometry(.055),new THREE.MeshBasicMaterial({color:new THREE.Color(1.6,.5,3)}));c.position.set(.1,1.02,0);g.add(c);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:'#b070ff',blending:THREE.AdditiveBlending,transparent:true,depthWrite:false}));s.scale.setScalar(.42);s.position.copy(c.position);g.add(s);g.userData.tip=c;return g},
 // off-hand catalysts: a sacred seal (a disc with a glowing sigil) and a wand
 seal(color='#ffd27a'){const g=new THREE.Group();const d=mesh(new THREE.CylinderGeometry(.075,.075,.016,16),M.gold,0);d.rotation.x=Math.PI/2;g.add(d);
  const r=new THREE.Mesh(new THREE.TorusGeometry(.05,.008,6,16),new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(3)}));r.position.z=.012;g.add(r);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false,opacity:.7}));s.scale.setScalar(.3);s.position.z=.02;g.add(s);g.userData.tip=r;return g},
 wand(color='#8ab4ff'){const g=new THREE.Group();g.add(mesh(new THREE.CylinderGeometry(.012,.016,.42,6),M.barkDark,.12));
  const c=new THREE.Mesh(new THREE.OctahedronGeometry(.032),new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(3)}));c.position.y=.35;g.add(c);
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color,blending:THREE.AdditiveBlending,transparent:true,depthWrite:false}));s.scale.setScalar(.26);s.position.y=.35;g.add(s);g.userData.tip=c;return g},
 buckler(){const g=new THREE.Group();const b=mesh(new THREE.CylinderGeometry(.22,.22,.035,18),M.wood,0);b.rotation.x=Math.PI/2;g.add(b);const rim=mesh(new THREE.TorusGeometry(.22,.014,6,20),M.darkSteel,0);g.add(rim);
  const boss=new THREE.Mesh(new THREE.SphereGeometry(.06,10,6,0,Math.PI*2,0,Math.PI/2),M.steel);boss.rotation.x=Math.PI/2;boss.position.z=.02;g.add(boss);return g},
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
  running:{clip:'leap',dur:1.5,st:24,dmg:1.45,poise:42,hit:[.54,.68],cancel:.8,track:.3,hyper:22,rm:1.1},
  rolling:{clip:'tc2',dur:.8,st:16,dmg:1,poise:22,hit:[.34,.68],cancel:.7,track:.3},
  riposte:{clip:'gs_heavy2',dur:1.3,dmg:4.2,poise:0,hit:[.52,.74],cancel:.8,track:.4},w:10,hands:2,cat:'Greatsword'},
 longsword:{name:'Knight\'s Longsword',desc:'Quick, honest cuts. Pairs with a shield or a catalyst in the off hand.',mesh:'longsword',ar:28,scale:{str:.35,dex:.85},req:{dex:10},guard:{absorb:.96,stab:.65},clips:SS_CLIPS,
  light:[{clip:'os1',dur:.62,st:11,dmg:1,poise:12,hit:[.46,.7],combo:.7,cancel:.72,track:.3},{clip:'os2',dur:.62,st:11,dmg:1,poise:12,hit:[.44,.76],combo:.7,cancel:.72,track:.25},
   {clip:'os3',dur:.7,st:13,dmg:1.25,poise:18,hit:[.42,.74],combo:.76,cancel:.74,track:.2}],
  heavy:{clip:'ss_slash',dur:1.0,st:22,dmg:1.6,poise:30,hit:[.28,.5],cancel:.68,track:.3,hyper:12},
  running:{clip:'ss_jump',dur:.8,st:16,dmg:1.3,poise:24,hit:[.55,.95],cancel:.9,track:.3},
  rolling:{clip:'os2',dur:.6,st:11,dmg:1,poise:12,hit:[.44,.76],cancel:.6,track:.25},
  riposte:{clip:'gs_heavy2',dur:1.3,dmg:4.6,poise:0,hit:[.52,.74],cancel:.8,track:.4},w:5,hands:1,cat:'Straight sword'},
 cleaver:{name:'Warden\'s Cleaver',desc:'Haldric\'s ember-cracked blade. Enormous stagger; its heavy blow leaves the ground burning.',mesh:'cleaver',ar:52,scale:{str:1.15,fai:.3},elem:{kind:'fire',part:.15,stat:'fai'},req:{str:16},guard:{absorb:.75,stab:1.1},clips:GS_CLIPS,
  light:[{clip:'gs_slashA',dur:1.05,st:22,dmg:1,poise:40,hit:[.46,.68],combo:.7,cancel:.74,track:.3,hyper:25},{clip:'gs_slashB',dur:.9,st:22,dmg:1.05,poise:40,hit:[.24,.5],combo:.68,cancel:.7,track:.2,hyper:25},
   {clip:'gs_slashC',dur:1.0,st:26,dmg:1.3,poise:50,hit:[.08,.38],combo:.8,cancel:.7,track:.2,hyper:30}],
  heavy:{clip:'jump_atk',dur:1.3,st:36,dmg:2.2,poise:80,hit:[.06,.42],cancel:.75,track:.3,hyper:40,burn:true},
  running:{clip:'leap',dur:1.6,st:30,dmg:1.8,poise:60,hit:[.54,.68],cancel:.8,track:.35,hyper:30,rm:1.2},
  rolling:{clip:'gs_slashB',dur:.9,st:22,dmg:1,poise:40,hit:[.24,.5],cancel:.7,track:.25},
  riposte:{clip:'gs_heavy2',dur:1.3,dmg:4.6,poise:0,hit:[.52,.74],cancel:.8,track:.4},w:14,hands:2,cat:'Colossal sword'},
 oathkeeper:{name:'Oathkeeper',desc:'Oriel\'s pale blade. Fast, precise, and its parries come easier.',mesh:'oathkeeper',ar:36,scale:{str:.3,dex:1.1},req:{dex:16},guard:{absorb:.75,stab:.9},parryBonus:.08,clips:GS_CLIPS,
  light:[{clip:'os1',dur:.56,st:11,dmg:1,poise:14,hit:[.46,.7],combo:.7,cancel:.72,track:.3},{clip:'os2',dur:.56,st:11,dmg:1,poise:14,hit:[.44,.76],combo:.7,cancel:.72,track:.25},
   {clip:'os3',dur:.62,st:13,dmg:1.2,poise:20,hit:[.42,.74],combo:.76,cancel:.74,track:.2},{clip:'tc2',dur:.75,st:15,dmg:1.4,poise:24,hit:[.34,.68],combo:.72,cancel:.62,track:.15}],
  heavy:{clip:'gs_heavy',dur:1.05,st:24,dmg:1.8,poise:34,hit:[.38,.6],cancel:.68,track:.3,hyper:15},
  running:{clip:'ss_jump',dur:.75,st:15,dmg:1.3,poise:22,hit:[.55,.95],cancel:.9,track:.3},
  rolling:{clip:'os2',dur:.56,st:11,dmg:1,poise:14,hit:[.44,.76],cancel:.56,track:.25},
  riposte:{clip:'gs_heavy2',dur:1.2,dmg:5,poise:0,hit:[.52,.74],cancel:.8,track:.4},w:6,hands:1,cat:'Straight sword'},
 staff:{name:'Ember Staff',desc:'A catalyst. Light attacks loose a seeking ember bolt; heavy attacks a fan of three.',mesh:'staff',caster:true,ar:30,scale:{int:1.1},req:{int:12},guard:{absorb:.5,stab:1.5},clips:ST_CLIPS,
  light:[{clip:'m_bolt',dur:.66,st:12,dmg:1,cast:.3,bolts:1,combo:.6,cancel:.62,track:.6}],
  heavy:{clip:'m_heavy',dur:1.1,st:24,dmg:.8,cast:.65,bolts:3,spread:.22,cancel:.75,track:.55},
  running:{clip:'m_quick',dur:.9,st:14,dmg:1.1,cast:.3,bolts:1,cancel:.65,track:.45},
  rolling:{clip:'m_bolt',dur:.66,st:12,dmg:1,cast:.3,bolts:1,cancel:.55,track:.6},
  riposte:{clip:'m_lance',dur:1.3,dmg:4,cast:.58,lance:true,cancel:.85,track:.4},w:3,hands:2,cat:'Staff'},
 gravestaff:{name:'Drowned Staff',desc:'Pulled from the antlered thing\'s nest. Its bolts are slower, pierce through every body in a line, and chill.',mesh:'gravestaff',caster:true,ar:38,scale:{int:.9,arc:.45},req:{int:16},guard:{absorb:.5,stab:1.5},clips:ST_CLIPS,pierce:true,boltColor:'grave',
  light:[{clip:'m_bolt',dur:.7,st:13,dmg:1,cast:.3,bolts:1,combo:.6,cancel:.62,track:.6}],
  heavy:{clip:'m_heavy',dur:1.15,st:26,dmg:.8,cast:.65,bolts:3,spread:.18,cancel:.75,track:.55},
  running:{clip:'m_quick',dur:.9,st:15,dmg:1.1,cast:.3,bolts:1,cancel:.65,track:.45},
  rolling:{clip:'m_bolt',dur:.7,st:13,dmg:1,cast:.3,bolts:1,cancel:.55,track:.6},
  riposte:{clip:'m_lance',dur:1.3,dmg:4,cast:.58,lance:true,cancel:.85,track:.4},w:4,hands:2,cat:'Staff'},
 // ---- one-handed weapons (use the sword-and-shield stance; an off-hand shield or catalyst goes with them) ----
 mace:{name:'Pilgrim\'s Mace',cat:'Hammer',desc:'Flanged and blessed. Slow for a one-hander, but every blow carries holy weight and staggers.',mesh:'mace',ar:30,scale:{str:.75,fai:.35},req:{str:11},elem:{kind:'holy',part:.25,stat:'fai'},guard:{absorb:.55,stab:1.2},clips:SS_CLIPS,
  light:[{clip:'os1',dur:.74,st:14,dmg:1,poise:22,hit:[.46,.7],combo:.72,cancel:.74,track:.3},{clip:'os2',dur:.74,st:14,dmg:1.05,poise:22,hit:[.44,.76],combo:.72,cancel:.74,track:.25},
   {clip:'gs_heavy2',dur:.95,st:18,dmg:1.35,poise:34,hit:[.48,.7],combo:.8,cancel:.78,track:.3,hyper:14}],
  heavy:{clip:'gs_heavy',dur:1.15,st:26,dmg:1.8,poise:48,hit:[.38,.6],cancel:.72,track:.34,hyper:24},
  running:{clip:'ss_jump',dur:.85,st:18,dmg:1.4,poise:34,hit:[.55,.95],cancel:.9,track:.3},rolling:{clip:'os2',dur:.7,st:14,dmg:1,poise:22,hit:[.44,.76],cancel:.66,track:.25},
  riposte:{clip:'gs_heavy2',dur:1.3,dmg:4.4,poise:0,hit:[.52,.74],cancel:.8,track:.4},w:6,hands:1},
 hatchet:{name:'Cinder Hatchet',cat:'Axe',desc:'A woodsman\'s axe with a coal set in the steel. Light, quick, and its edge burns.',mesh:'hatchet',ar:26,scale:{str:.55,dex:.45},req:{str:9},elem:{kind:'fire',part:.3,stat:'fai'},guard:{absorb:.5,stab:1.25},clips:SS_CLIPS,
  light:[{clip:'os1',dur:.62,st:11,dmg:1,poise:14,hit:[.46,.7],combo:.7,cancel:.72,track:.3},{clip:'os3',dur:.66,st:12,dmg:1.1,poise:16,hit:[.42,.74],combo:.74,cancel:.74,track:.22},{clip:'gs_heavy2',dur:.85,st:15,dmg:1.25,poise:22,hit:[.48,.7],combo:.8,cancel:.76,track:.3}],
  heavy:{clip:'ss_slash',dur:1.0,st:22,dmg:1.6,poise:30,hit:[.28,.5],cancel:.68,track:.3,hyper:12,burn:true},
  running:{clip:'ss_jump',dur:.8,st:16,dmg:1.3,poise:24,hit:[.55,.95],cancel:.9,track:.3},rolling:{clip:'os2',dur:.6,st:11,dmg:1,poise:14,hit:[.44,.76],cancel:.6,track:.25},
  riposte:{clip:'gs_heavy2',dur:1.3,dmg:4.4,poise:0,hit:[.52,.74],cancel:.8,track:.4},w:4,hands:1},
 dagger:{name:'Twin Fang',cat:'Dagger',desc:'A short, serrated knife. Four-cut chains, cheap on stamina, it opens wounds (bleed) and its ripostes are lethal. Short reach.',mesh:'dagger',ar:20,scale:{dex:1.05,arc:.25},req:{dex:10},bleed:14,crit:1.5,guard:{absorb:.4,stab:1.5},clips:SS_CLIPS,
  light:[{clip:'os1',dur:.48,st:8,dmg:1,poise:8,hit:[.46,.7],combo:.66,cancel:.66,track:.35},{clip:'os2',dur:.48,st:8,dmg:1,poise:8,hit:[.44,.76],combo:.66,cancel:.66,track:.3},
   {clip:'os3',dur:.52,st:9,dmg:1.05,poise:10,hit:[.42,.74],combo:.7,cancel:.7,track:.25},{clip:'gs_heavy2',dur:.7,st:11,dmg:1.3,poise:14,hit:[.48,.7],combo:.8,cancel:.74,track:.25}],
  heavy:{clip:'gs_heavy2',dur:.8,st:15,dmg:1.5,poise:18,hit:[.48,.7],cancel:.7,track:.35},
  running:{clip:'ss_jump',dur:.7,st:12,dmg:1.3,poise:14,hit:[.55,.95],cancel:.85,track:.3},rolling:{clip:'os2',dur:.46,st:8,dmg:1.1,poise:8,hit:[.44,.76],cancel:.5,track:.25},
  riposte:{clip:'gs_heavy2',dur:1.2,dmg:6.2,poise:0,hit:[.52,.74],cancel:.8,track:.4},w:2,hands:1,parryBonus:.04},
 saber:{name:'Glintsaber',cat:'Curved sword',desc:'A slim blade forged with a sliver of glintstone. Part of every cut is arcane, and it grows with Intelligence.',mesh:'saber',ar:25,scale:{dex:.75,int:.35},req:{dex:10,int:10},elem:{kind:'magic',part:.3,stat:'int'},guard:{absorb:.5,stab:1.2},clips:SS_CLIPS,
  light:[{clip:'os1',dur:.56,st:10,dmg:1,poise:12,hit:[.46,.7],combo:.7,cancel:.72,track:.3},{clip:'os2',dur:.56,st:10,dmg:1,poise:12,hit:[.44,.76],combo:.7,cancel:.72,track:.25},
   {clip:'os3',dur:.62,st:12,dmg:1.15,poise:16,hit:[.42,.74],combo:.76,cancel:.74,track:.2},{clip:'tc2',dur:.78,st:14,dmg:1.3,poise:20,hit:[.34,.68],combo:.74,cancel:.62,track:.15}],
  heavy:{clip:'ss_slash',dur:.95,st:20,dmg:1.55,poise:28,hit:[.28,.5],cancel:.66,track:.3,hyper:10},
  running:{clip:'ss_jump',dur:.78,st:15,dmg:1.3,poise:22,hit:[.55,.95],cancel:.9,track:.3},rolling:{clip:'os2',dur:.56,st:10,dmg:1,poise:12,hit:[.44,.76],cancel:.56,track:.25},
  riposte:{clip:'gs_heavy2',dur:1.25,dmg:4.8,poise:0,hit:[.52,.74],cancel:.8,track:.4},w:4,hands:1},
 thunderhook:{name:'Thunderhook',cat:'Curved sword',desc:'A hooked short blade that hums. Fast three-cut chains; part of each cut is lightning, which armour does not stop.',mesh:'thunderhook',ar:23,scale:{dex:.85,fai:.3},req:{dex:11},elem:{kind:'lightning',part:.3,stat:'fai'},guard:{absorb:.45,stab:1.3},clips:SS_CLIPS,
  light:[{clip:'os1',dur:.5,st:9,dmg:1,poise:10,hit:[.46,.7],combo:.66,cancel:.66,track:.35},{clip:'os3',dur:.54,st:10,dmg:1.05,poise:12,hit:[.42,.74],combo:.7,cancel:.7,track:.3},{clip:'tc2',dur:.7,st:12,dmg:1.25,poise:16,hit:[.34,.68],combo:.74,cancel:.6,track:.2}],
  heavy:{clip:'ss_jump',dur:.85,st:18,dmg:1.5,poise:22,hit:[.55,.95],cancel:.85,track:.3,rm:1.2},
  running:{clip:'ss_jump',dur:.72,st:13,dmg:1.3,poise:16,hit:[.55,.95],cancel:.85,track:.3},rolling:{clip:'os2',dur:.5,st:9,dmg:1.05,poise:10,hit:[.44,.76],cancel:.5,track:.25},
  riposte:{clip:'gs_heavy2',dur:1.2,dmg:5.2,poise:0,hit:[.52,.74],cancel:.8,track:.4},w:3.5,hands:1},
 // ---- two-handed ----
 hemoblade:{name:'Hemoblade',cat:'Curved greatsword',desc:'A serrated, rust-red greatblade. Wide spinning arcs that open deep wounds (heavy bleed). Scales with Arcana.',mesh:'hemoblade',ar:32,scale:{str:.5,dex:.45,arc:.5},req:{str:12,arc:10},bleed:24,guard:{absorb:.65,stab:1.25},clips:GS_CLIPS,
  light:[{clip:'tc1',dur:.84,st:16,dmg:1,poise:20,hit:[.46,.8],combo:.74,cancel:.78,track:.38},{clip:'tc2',dur:.86,st:16,dmg:1.05,poise:20,hit:[.34,.68],combo:.66,cancel:.7,track:.26},
   {clip:'tc3',dur:1.05,st:21,dmg:1.3,poise:30,hit:[.2,.48],combo:.75,cancel:.62,track:.16,hyper:18}],
  heavy:{clip:'gs_spin',dur:1.45,st:30,dmg:1.75,poise:42,hit:[.22,.62],cancel:.76,track:.25,hyper:28},
  running:{clip:'leap',dur:1.5,st:24,dmg:1.45,poise:40,hit:[.54,.68],cancel:.8,track:.3,hyper:22,rm:1.1},rolling:{clip:'tc2',dur:.8,st:16,dmg:1,poise:20,hit:[.34,.68],cancel:.7,track:.3},
  riposte:{clip:'gs_heavy2',dur:1.3,dmg:4.4,poise:0,hit:[.52,.74],cancel:.8,track:.4},w:9,hands:2},
 rimeblade:{name:'Rimeblade',cat:'Greatsword',desc:'A greatsword of never-melting ice. Heavy cleaves that build frost; three hits and most things freeze.',mesh:'rimeblade',ar:33,scale:{str:.75,int:.4},req:{str:13,int:10},frost:22,guard:{absorb:.7,stab:1.2},clips:GS_CLIPS,
  light:[{clip:'gs_slashA',dur:1.0,st:20,dmg:1,poise:32,hit:[.46,.68],combo:.7,cancel:.74,track:.3,hyper:18},{clip:'gs_slashB',dur:.86,st:20,dmg:1.05,poise:32,hit:[.24,.5],combo:.68,cancel:.7,track:.2,hyper:18},
   {clip:'gs_slashC',dur:.96,st:24,dmg:1.3,poise:42,hit:[.08,.38],combo:.8,cancel:.7,track:.2,hyper:24}],
  heavy:{clip:'jump_atk',dur:1.25,st:32,dmg:2,poise:65,hit:[.06,.42],cancel:.74,track:.3,hyper:34},
  running:{clip:'leap',dur:1.6,st:28,dmg:1.7,poise:55,hit:[.54,.68],cancel:.8,track:.35,hyper:28,rm:1.2},rolling:{clip:'gs_slashB',dur:.86,st:20,dmg:1,poise:32,hit:[.24,.5],cancel:.7,track:.25},
  riposte:{clip:'gs_heavy2',dur:1.3,dmg:4.4,poise:0,hit:[.52,.74],cancel:.8,track:.4},w:11,hands:2},
 sextonstaff:{name:'Sexton\'s Crook',cat:'Staff',desc:'A gravedigger\'s crook with a violet stone. Its bolts are shadow: slow, but they curse what they touch. Scales with Intelligence and Arcana.',mesh:'sextonstaff',caster:true,ar:28,scale:{int:.6,arc:.7},req:{int:10,arc:10},guard:{absorb:.5,stab:1.5},clips:ST_CLIPS,boltColor:'shade',
  light:[{clip:'m_bolt',dur:.7,st:12,dmg:1,cast:.3,bolts:1,combo:.6,cancel:.62,track:.6}],
  heavy:{clip:'m_heavy',dur:1.15,st:24,dmg:.8,cast:.65,bolts:3,spread:.2,cancel:.75,track:.55},
  running:{clip:'m_quick',dur:.9,st:14,dmg:1.1,cast:.3,bolts:1,cancel:.65,track:.45},rolling:{clip:'m_bolt',dur:.7,st:12,dmg:1,cast:.3,bolts:1,cancel:.55,track:.6},
  riposte:{clip:'m_lance',dur:1.3,dmg:4,cast:.58,lance:true,cancel:.85,track:.4},w:3,hands:2},

};
export const LEN={greatsword:1.75,longsword:1.18,oathkeeper:1.3,cleaver:1.9,staff:1.2,gravestaff:1.2,mace:.86,hatchet:.78,dagger:.56,hemoblade:1.55,saber:1.18,thunderhook:.92,rimeblade:1.7,sextonstaff:1.2};
// attach a weapon to an actor's right hand (and a shield to the left forearm); returns the blade line in hand space
export const SWORD={p:[0,.08,.03],r:[0,0,-Math.PI/2]};
/* ---------- off-hand items ----------
   Shields replace the weapon's own guard. Catalysts let you cast: wands and staves cast sorceries (arcane, frost, gravity,
   shadow), seals cast incantations (fire, holy, lightning, blood). Catalysts carry their own scaling and school bonuses. */
export const OFFHANDS={
 kite:{name:'Kite Shield',kind:'shield',desc:'Turns almost any blow. Heavy.',guard:{absorb:.96,stab:.65},w:4},
 buckler:{name:'Parrying Buckler',kind:'shield',desc:'A small round shield: weaker guard, but parries come easier.',guard:{absorb:.72,stab:.95},parryBonus:.08,w:1.5},
 glintwand:{name:'Glint Wand',kind:'catalyst',family:'sorcery',desc:'A wand tipped with glintstone. Sorceries; arcane and frost +10%.',ar:28,scale:{int:1},boost:{magic:1.1,frost:1.1},w:1,color:'#8ab4ff'},
 umbralwand:{name:'Umbral Wand',kind:'catalyst',family:'sorcery',desc:'Blackened wood and a dead star. Sorceries; shadow +15%. Scales with Arcana too.',ar:26,scale:{int:.5,arc:.65},boost:{shadow:1.15},w:1,color:'#b070ff'},
 pyreseal:{name:'Pyre Seal',kind:'catalyst',family:'incantation',desc:'A seal of the ember priests. Incantations; fire +15%.',ar:28,scale:{fai:1},boost:{fire:1.15},w:1,color:'#ff9a40'},
 sacredseal:{name:'Sacred Seal',kind:'catalyst',family:'incantation',desc:'A pilgrim\'s seal. Incantations; holy +15%, healing +10%.',ar:28,scale:{fai:1.05},boost:{holy:1.15,heal:1.1},w:1,color:'#ffe6a0'},
 stormseal:{name:'Storm Seal',kind:'catalyst',family:'incantation',desc:'Cold iron that remembers lightning. Incantations; lightning +15%. Scales with Dexterity too.',ar:26,scale:{fai:.75,dex:.35},boost:{lightning:1.15},w:1,color:'#ffe680'},
 bloodseal:{name:'Bloodfang Seal',kind:'catalyst',family:'incantation',desc:'A seal carved from a fang. Incantations; blood +20%. Scales mostly with Arcana.',ar:26,scale:{fai:.35,arc:.8},boost:{blood:1.2},w:1,color:'#ff3a2a'},
};
// the catalyst a staff counts as when it is the main weapon
export const STAFF_CAT={staff:{family:'sorcery',boost:{magic:1.05,fire:1.1}},gravestaff:{family:'sorcery',boost:{frost:1.15}},sextonstaff:{family:'sorcery',boost:{shadow:1.15}}};

// attach a weapon to the right hand, and an off-hand item (shield on the forearm, catalyst in the left hand)
export function equipWeapon(a,id,off=null){for(const k of['weapon','shield','offItem'])if(a[k]){a[k].parent?.remove(a[k]);a[k]=null}
 const W=WEAPONS[id];const m=MESH[W.mesh]();a.hand.add(m);m.position.set(...SWORD.p);m.rotation.set(...SWORD.r);a.weapon=m;
 const len=LEN[W.mesh];a.blade={base:new THREE.Vector3(0,.15,0),tip:new THREE.Vector3(0,len,0),r:W.mesh==='cleaver'||W.mesh==='mace'?.14:W.mesh==='dagger'?.07:.09};
 const O=off&&OFFHANDS[off];
 if(O&&O.kind==='shield'&&W.hands===1&&a.lfore&&a.lhand){const s=MESH[off==='buckler'?'buckler':'shield']();a.lfore.add(s);
  // measured: forearm bone local +Y runs to the hand, -X points up when guarding, -Z faces outward
  const ws=new THREE.Vector3();a.lfore.getWorldScale(ws);const k=1/(ws.x||1);
  s.matrix.makeBasis(new THREE.Vector3(0,-1,0),new THREE.Vector3(-1,0,0),new THREE.Vector3(0,0,-1));s.quaternion.setFromRotationMatrix(s.matrix);
  s.position.set(-.04*k,a.lhand.position.length()*.55,-.07*k);s.scale.setScalar(k);a.shield=s}
 else if(O&&O.kind==='catalyst'&&a.lhand){const c=O.family==='sorcery'?MESH.wand(O.color):MESH.seal(O.color);const ws=new THREE.Vector3();a.lhand.getWorldScale(ws);c.scale.setScalar(1/(ws.x||1));
  if(O.family==='sorcery'){c.position.set(0,.06/(ws.x||1),.02/(ws.x||1));c.rotation.set(0,0,Math.PI/2)}else{c.position.set(0,.09/(ws.x||1),-.05/(ws.x||1))}
  a.lhand.add(c);a.offItem=c}
 return m}
export function enemyWeapon(a,kind,scale=1){const m=MESH[kind]();m.scale.setScalar(scale);a.hand.add(m);m.position.set(...SWORD.p);m.rotation.set(...SWORD.r);a.weapon=m;
 const len=LEN[kind];a.blade={base:new THREE.Vector3(0,.15,0),tip:new THREE.Vector3(0,len,0),r:.1}; // local units: the mesh scale applies through matrixWorld
 m.traverse(o=>{if(o.isMesh&&o.material===M.steel){o.material=M.darkSteel}});return m}
// world-space blade endpoints (into p0/p1)
export function bladeLine(a,p0,p1){if(!a.weapon)return false;a.weapon.updateWorldMatrix(true,false);p0.copy(a.blade.base).applyMatrix4(a.weapon.matrixWorld);p1.copy(a.blade.tip).applyMatrix4(a.weapon.matrixWorld);return true}
export {MESH};
