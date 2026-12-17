// Optimises Mixamo .glb exports: strips embedded animations, dedups, converts textures to WebP; strips scale and non-hip translation tracks from clips.
// Usage: MIXAMO_DIR=mixamo OUT_DIR=mdl node tools/build-models.mjs <clip names...>   (expects mixamo/char/*.glb and mixamo/anim/*.glb)
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {prune,dedup,resample,textureCompress} from '@gltf-transform/functions';import sharp from 'sharp';import fs from 'fs';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);const SRC=process.env.MIXAMO_DIR||'mixamo',OUT=process.env.OUT_DIR||'mdl';fs.mkdirSync(OUT+'/anim',{recursive:true});
const CH={Maria_J_J_Ong:['vanguard',1024],Nightshade_J_Friedrich:['witch',1024],Paladin_WProp_J_Nordstrom:['knight',512],'Heraklios_By_A._Dizon':['warden',1024],
 Warzombie_F_Pedroso:['hollow1',512],Skeletonzombie_T_Avelange:['hollow2',512],Zombiegirl_W_Kurniawan:['hollow3',512],Parasite_L_Starkie:['ravager',512],
 Erika_Archer_With_BowArrow:['isolde',512],Survivor_A_Lusth:['odric',512],Knight_D_Pelegrini:['calder',512],Kachujin_G_Rosales:['wren',512],Prisoner_B_Styperek:['varn',512],
 Maw_J_Laygo:['antler',1024],Warrok_W_Kurniawan:['brute',512],Castle_Guard_01:['guard',512],Ganfaul_M_Aure:['acolyte',512],Vampire_A_Lusth:['vael',1024],Demon_T_Wiezzorek:['oriel',1024]};
const ONLY=process.env.ONLY?process.env.ONLY.split(','):null;
for(const [src,[name,res]] of Object.entries(CH)){if(ONLY&&!ONLY.includes(name))continue;const d=await io.read(`${SRC}/char/${src}.glb`);const r=d.getRoot();
 r.listAnimations().forEach(a=>a.dispose());
 await d.transform(prune(),dedup(),textureCompress({encoder:sharp,targetFormat:'webp',resize:[res,res],quality:80}));
 await io.write(`${OUT}/${name}.glb`,d);console.log(name,(fs.statSync(`${OUT}/${name}.glb`).size/1e6).toFixed(2)+'MB',r.listTextures().map(t=>t.getMimeType()+':'+t.getSize()).join(' '))}
const AN=process.argv.slice(2);
for(const a of AN){const d=await io.read(`${SRC}/anim/${a}.glb`);const r=d.getRoot();
 for(const an of r.listAnimations())for(const c of an.listChannels()){const p=c.getTargetPath(),n=c.getTargetNode()?.getName()||'';if(p==='scale'||(p==='translation'&&!/Hips$/.test(n))){c.getSampler().dispose();c.dispose()}}
 await d.transform(resample({tolerance:1e-4}),prune());await io.write(`${OUT}/anim/${a}.glb`,d)}
console.log('anims',AN.length,(fs.readdirSync(OUT+'/anim').reduce((s,f)=>s+fs.statSync(OUT+'/anim/'+f).size,0)/1e6).toFixed(2)+'MB')
