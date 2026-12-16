// Usage: node tools/pack-png.mjs pak/anim.png mdl/anim/*.glb   |   node tools/pack-png.mjs pak/vanguard.png mdl/vanguard.glb
// Packs files into an 8-bit greyscale PNG (filter 0 on every row) so the artifact server serves them as images.
import fs from 'fs';import zlib from 'zlib';import path from 'path';
const crcT=new Int32Array(256).map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c});
const crc=b=>{let c=-1;for(const x of b)c=crcT[(c^x)&255]^(c>>>8);return (c^-1)>>>0};
const chunk=(t,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([l,td,c])};
function png(data,W=2048){const H=Math.ceil(data.length/W);const raw=Buffer.alloc(H*(W+1));for(let y=0;y<H;y++){raw[y*(W+1)]=0;data.copy(raw,y*(W+1)+1,y*W,Math.min(data.length,(y+1)*W))}
 const ih=Buffer.alloc(13);ih.writeUInt32BE(W,0);ih.writeUInt32BE(H,4);ih[8]=8;ih[9]=0;ih[10]=0;ih[11]=0;ih[12]=0;
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',zlib.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))])}
function bundle(files){const parts=[];const hdr=Buffer.alloc(8);hdr.write('AR1\0');hdr.writeUInt32LE(files.length,4);parts.push(hdr);
 for(const f of files){const nm=Buffer.from(path.basename(f,'.glb'));const d=fs.readFileSync(f);const h=Buffer.alloc(8);h.writeUInt32LE(nm.length,0);h.writeUInt32LE(d.length,4);parts.push(h,nm,d)}
 return Buffer.concat(parts)}
const [out,...files]=process.argv.slice(2);const p=png(bundle(files));fs.writeFileSync(out,p);
console.log(out,files.length,'files',(p.length/1e6).toFixed(2),'MB');
