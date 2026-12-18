// Sound: recorded effects (sfx/*.mp3) with synthesized fallbacks, region ambience, music with crossfades,
// voice lines with subtitles. Effects are panned and attenuated by where they happen relative to the camera.
import {$} from './util.js';
export let AC=null;let master,sfxBus,musicBus,ambBus,voiceBus,NOISE=null;
export const audioState={voice:true,music:.55,sfx:1};
const BUF={};const FILES=['frost','zap','holy','shade','blood','gravity','summon','breath','swing_light','swing_heavy','hit_flesh','hit_heavy','hit_armor','block','parry','roll','step','step_water','roar_beast','roar_boss','cast',
 'explode','heal','levelup','beacon','death','groan','pickup','crumble','bolt','gate','grab','growl','wind','marsh','fire'];
// music is streamed through a media element rather than decoded: three 3-minute stereo tracks would be ~190 MB of PCM on a phone
const STREAMED=new Set(['music_explore','music_boss','music_keep']);
export function initAudio(){if(AC)return;try{
 if(navigator.audioSession)try{navigator.audioSession.type='playback'}catch(e){}
 AC=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});master=AC.createGain();master.gain.value=.85;
 const lim=AC.createDynamicsCompressor();lim.threshold.value=-8;lim.knee.value=6;lim.ratio.value=8;lim.attack.value=.003;lim.release.value=.15;master.connect(lim);lim.connect(AC.destination);
 sfxBus=AC.createGain();musicBus=AC.createGain();ambBus=AC.createGain();voiceBus=AC.createGain();sfxBus.connect(master);musicBus.connect(master);ambBus.connect(master);voiceBus.connect(master);
 musicBus.gain.value=audioState.music;ambBus.gain.value=.5;
 NOISE=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate);{const n=NOISE.getChannelData(0);for(let i=0;i<n.length;i++)n[i]=Math.random()*2-1}
 for(const f of FILES)fetch('sfx/'+f+'.mp3').then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(b=>AC.decodeAudioData(b)).then(d=>{BUF[f]=d;if(f===wantAmb||f===wantMusic)refreshLoops()}).catch(()=>{});
 startSynthWind();setTimeout(preloadVoices,1500)}catch(e){AC=null}}
const ok=()=>AC&&AC.state==='running';
['pointerdown','keydown','touchend'].forEach(ev=>addEventListener(ev,()=>{if(AC&&AC.state!=='running')AC.resume()},{passive:true}));

/* ---------- positional helper: listener = camera ---------- */
export const listener={x:0,z:0,yaw:0};
function place(node,pos){if(!pos)return node;const dx=pos.x-listener.x,dz=pos.z-listener.z,d=Math.hypot(dx,dz);
 const g=AC.createGain();g.gain.value=Math.max(0,Math.min(1,1.6/(1+d*.12)))*(d>45?0:1);
 const p=AC.createStereoPanner();const a=Math.atan2(dx,dz)-listener.yaw;p.pan.value=Math.max(-.85,Math.min(.85,-Math.sin(a)*Math.min(1,d/3)));node.connect(g);g.connect(p);return p}
// a cap on copies of one sound, so a crowd of hits or steps doesn't pile into a harsh smear
const LIVE={},LAST={};
function playBuf(name,{vol=1,rate=1,pos,detune=.06,bus=sfxBus}={}){const b=BUF[name];if(!b)return false;
 const now=AC.currentTime;if((LIVE[name]||0)>=4||now-(LAST[name]??-1)<.035)return true;LAST[name]=now;LIVE[name]=(LIVE[name]||0)+1;
 const s=AC.createBufferSource();s.onended=()=>{LIVE[name]--};s.buffer=b;s.playbackRate.value=rate*(1+(Math.random()-.5)*detune*2);
 const g=AC.createGain();g.gain.value=vol*audioState.sfx;s.connect(g);place(g,pos).connect(bus);s.start();return true}
function noiseBurst(dur,freq,type,vol,sweep,pos){const t=AC.currentTime;const s=AC.createBufferSource();s.buffer=NOISE;const f=AC.createBiquadFilter();f.type=type;f.frequency.setValueAtTime(freq,t);if(sweep)f.frequency.exponentialRampToValueAtTime(sweep,t+dur);f.Q.value=1.2;
 const g=AC.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol*audioState.sfx,t+.004);g.gain.exponentialRampToValueAtTime(.001,t+dur);s.connect(f);f.connect(g);place(g,pos).connect(sfxBus);s.start(t,Math.random()*1.4,dur+.02)}
function tone(f0,f1,dur,vol,type='sine',pos){const t=AC.currentTime,o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur);
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol*audioState.sfx,t+.004);g.gain.exponentialRampToValueAtTime(.001,t+dur);o.connect(g);place(g,pos).connect(sfxBus);o.start();o.stop(t+dur)}
// every effect: recorded file if present, otherwise a synthesized stand-in
const SYN={swing_light:p=>noiseBurst(.2,700,'bandpass',.45,2800,p),swing_heavy:p=>noiseBurst(.38,280,'bandpass',.6,1700,p),
 hit_flesh:p=>{noiseBurst(.12,900,'lowpass',.7,0,p);tone(140,50,.18,.5,'triangle',p)},hit_heavy:p=>{noiseBurst(.2,600,'lowpass',.9,0,p);tone(90,35,.3,.7,'triangle',p)},
 hit_armor:p=>{tone(900,500,.2,.15,'square',p);noiseBurst(.12,2400,'bandpass',.5,0,p)},block:p=>{tone(1200,900,.25,.18,'square',p);noiseBurst(.1,3000,'highpass',.3,0,p)},
 parry:p=>{tone(1800,1500,.6,.22,'triangle',p);tone(2700,2400,.5,.12,'sine',p);noiseBurst(.08,4000,'highpass',.4,0,p)},roll:p=>noiseBurst(.32,250,'lowpass',.4,0,p),
 step:p=>noiseBurst(.07,420,'lowpass',.18,0,p),step_water:p=>noiseBurst(.14,900,'bandpass',.22,300,p),roar_beast:p=>{tone(160,60,1,.5,'sawtooth',p);noiseBurst(.9,300,'lowpass',.6,0,p)},
 roar_boss:p=>{tone(110,40,1.6,.6,'sawtooth',p);noiseBurst(1.4,240,'lowpass',.7,0,p)},cast:p=>{tone(170,430,.55,.12,'triangle',p);noiseBurst(.45,380,'lowpass',.32,1700,p)},
 explode:p=>{tone(80,30,.7,.8,'triangle',p);noiseBurst(.6,200,'lowpass',.9,0,p)},heal:p=>{tone(520,780,.6,.12);tone(780,1040,.7,.08)},levelup:()=>{tone(392,392,.9,.12);setTimeout(()=>tone(587,587,1.2,.1),180);setTimeout(()=>tone(784,784,1.6,.08),360)},
 beacon:()=>{tone(392,392,1.2,.1);tone(587,587,1.6,.07)},death:()=>tone(110,40,2.5,.4,'sawtooth'),groan:p=>tone(180,90,.7,.25,'sawtooth',p),pickup:()=>{tone(660,990,.25,.1);tone(990,1320,.35,.06)},
 crumble:p=>{noiseBurst(1.2,300,'lowpass',.8,80,p);tone(60,30,1,.5,'triangle',p)},bolt:p=>{noiseBurst(.28,1500,'bandpass',.32,420,p);tone(320,110,.28,.12,'sawtooth',p)},
 gate:p=>{tone(70,50,1.4,.4,'triangle',p);noiseBurst(1,200,'lowpass',.5,0,p)},grab:p=>{noiseBurst(.4,500,'lowpass',.9,0,p);tone(120,50,.5,.6,'sawtooth',p)},growl:p=>{tone(120,80,.8,.25,'sawtooth',p)}};
export function sfx(name,o={}){if(!ok())return;if(!playBuf(name,o))SYN[name]?.(o.pos)}

/* ---------- loops: region ambience and music ---------- */
let wantAmb='wind',wantMusic=null;const loops={};
function startSynthWind(){const F=Math.floor(AC.sampleRate*.5),len=AC.sampleRate*6,tmp=new Float32Array(len+F),buf=AC.createBuffer(1,len,AC.sampleRate),d=buf.getChannelData(0);let last=0;
 for(let i=0;i<len+F;i++){last=(last+.02*(Math.random()*2-1))/1.02;tmp[i]=last*3.5}for(let i=0;i<len;i++)d[i]=tmp[i];for(let i=0;i<F;i++){const w=i/F;d[i]=tmp[i]*w+tmp[len+i]*(1-w)}
 BUF._synthwind=buf;refreshLoops()}
function streamNode(name,bus,vol){const el=new Audio('sfx/'+name+'.mp3');el.loop=true;el.preload='auto';let src;try{src=AC.createMediaElementSource(el)}catch(e){return null}
 const g=AC.createGain();g.gain.value=0;src.connect(g);g.connect(bus);const n={s:{stop(){el.pause();el.removeAttribute('src');el.load()}},g,name};
 el.play().then(()=>g.gain.linearRampToValueAtTime(vol,AC.currentTime+2.5)).catch(()=>{});el.onerror=()=>{if(loops.music===n)loops.music=null};return n}
function loopNode(name,bus,vol){if(STREAMED.has(name))return streamNode(name,bus,vol);const b=BUF[name]||(name==='wind'?BUF._synthwind:null);if(!b)return null;const s=AC.createBufferSource();s.buffer=b;s.loop=true;const g=AC.createGain();g.gain.value=0;
 if(name==='wind'&&!BUF.wind){const f=AC.createBiquadFilter();f.type='lowpass';f.frequency.value=420;s.connect(f);f.connect(g)}else s.connect(g);g.connect(bus);s.start();g.gain.linearRampToValueAtTime(vol,AC.currentTime+2.5);return {s,g,name}}
function fadeOut(l){if(!l)return;const t=AC.currentTime;l.g.gain.cancelScheduledValues(t);l.g.gain.setValueAtTime(l.g.gain.value,t);l.g.gain.linearRampToValueAtTime(0,t+2.5);setTimeout(()=>{try{l.s.stop()}catch(e){}},2700)}
function refreshLoops(){if(!AC)return;
 if(loops.amb?.name!==wantAmb){const n=loopNode(wantAmb,ambBus,wantAmb==='wind'&&!BUF.wind?.6:.9);if(n||!wantAmb){fadeOut(loops.amb);loops.amb=n}}
 if(loops.music?.name!==wantMusic){const n=wantMusic?loopNode(wantMusic,musicBus,1):null;if(n||!wantMusic){fadeOut(loops.music);loops.music=n}}}
export function setAmbience(name){if(wantAmb===name)return;wantAmb=name;refreshLoops()}
export function setMusic(name){if(wantMusic===name)return;wantMusic=name;refreshLoops()}
export function setMusicVolume(v){audioState.music=v;if(musicBus)musicBus.gain.value=v}

/* ---------- voice + subtitles ---------- */
export const LINES={};
let voiceSrc=null,subTimer=0;const VBUF={};
function loadVoice(f){if(!VBUF[f])VBUF[f]=fetch(f).then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(b=>new Promise((y,n)=>AC.decodeAudioData(b,y,n)));return VBUF[f]}
export function stopVoice(){if(voiceSrc){voiceSrc.onended=null;try{voiceSrc.stop()}catch(e){}voiceSrc=null}}
export function say(id,onEnd){const L=LINES[id];if(!L){onEnd?.();return}$('subn').textContent=L.who;$('subt').textContent=L.text;$('sub').style.opacity=1;clearTimeout(subTimer);
 const fallback=Math.max(3500,L.text.length*65);const done=()=>{clearTimeout(subTimer);subTimer=setTimeout(()=>{$('sub').style.opacity=0;onEnd&&onEnd()},400)};
 stopVoice();say.cur={};const mine=say.cur;
 if(!audioState.voice||!AC||!L.file){subTimer=setTimeout(done,fallback);return}
 subTimer=setTimeout(done,fallback+9000);if(AC.state!=='running')AC.resume();
 // duck the music under speech
 if(musicBus){musicBus.gain.setTargetAtTime(audioState.music*.35,AC.currentTime,.3)}
 loadVoice(L.file).then(b=>{if(say.cur!==mine||!audioState.voice)return;const src=AC.createBufferSource(),g=AC.createGain();g.gain.value=1.15;src.buffer=b;src.connect(g);g.connect(voiceBus);
  src.onended=()=>{if(voiceSrc===src){voiceSrc=null;musicBus?.gain.setTargetAtTime(audioState.music,AC.currentTime,.6);done()}};voiceSrc=src;src.start()})
 .catch(()=>{subTimer=setTimeout(done,fallback)})}
function preloadVoices(){if(AC)Object.values(LINES).forEach(L=>L.file&&loadVoice(L.file).catch(()=>{}))}
// for the test suite: what decoded, what loops are running, how many copies of each sound are live
export const audioDebug=()=>({state:AC?.state,decoded:Object.keys(BUF).filter(k=>!k.startsWith('_')),amb:loops.amb?.name||null,music:loops.music?.name||null,live:{...LIVE}});
