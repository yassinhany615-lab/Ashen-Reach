// Small shared helpers: math, noise, seeded random.
export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const lerp=(a,b,t)=>a+(b-a)*t;
export const sstep=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
export const angDiff=(a,b)=>{let d=b-a;while(d>Math.PI)d-=Math.PI*2;while(d<-Math.PI)d+=Math.PI*2;return d};
export const dist2=(ax,az,bx,bz)=>Math.hypot(ax-bx,az-bz);
export const $=id=>document.getElementById(id);
export const isTouch=matchMedia('(pointer:coarse)').matches||'ontouchstart' in window;

// value noise and fractal noise (deterministic, used by terrain and props)
export const hash=(x,z)=>{const s=Math.sin(x*127.1+z*311.7)*43758.5453;return s-Math.floor(s)};
export function vn(x,z,P){const xi=Math.floor(x),zi=Math.floor(z),xf=x-xi,zf=z-zi,u=xf*xf*(3-2*xf),v=zf*zf*(3-2*zf);
 const w=a=>P?((a%P)+P)%P:a;const a=hash(w(xi),w(zi)),b=hash(w(xi+1),w(zi)),c=hash(w(xi),w(zi+1)),d=hash(w(xi+1),w(zi+1));
 return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v}
export function fbm(x,z,o=5,P=0){let t=0,a=1,n=0,f=1;for(let i=0;i<o;i++){t+=vn(x*f,z*f,P?P*f:0)*a;n+=a;a*=.5;f*=2}return t/n}

// seeded random so the world is laid out the same every time
export function seeded(seed){let s=seed;return()=>(s=(s*16807)%2147483647)/2147483647}
export const rand=seeded(1337);

// distance from point p to segment ab, in 3D; returns {d,t}
export function segPointDist(ax,ay,az,bx,by,bz,px,py,pz){const abx=bx-ax,aby=by-ay,abz=bz-az;const l=abx*abx+aby*aby+abz*abz||1e-9;
 const t=clamp(((px-ax)*abx+(py-ay)*aby+(pz-az)*abz)/l,0,1);return {d:Math.hypot(ax+abx*t-px,ay+aby*t-py,az+abz*t-pz),t}}
// closest distance between segment p0p1 and a vertical segment (x,y0..y1,z): used for blade-vs-capsule hits
export function segToVertical(p0,p1,x,y0,y1,z){let best=1e9,bt=0,by=0;
 for(let i=0;i<=8;i++){const t=i/8,px=p0.x+(p1.x-p0.x)*t,py=p0.y+(p1.y-p0.y)*t,pz=p0.z+(p1.z-p0.z)*t;
  const cy=clamp(py,y0,y1),d=Math.hypot(px-x,py-cy,pz-z);if(d<best){best=d;bt=t;by=cy}}
 return {d:best,t:bt,y:by}}
