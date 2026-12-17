// Shared game state. Modules read and write through G so they don't import each other in circles.
export const G={
 T:0,            // game time (s)
 playing:false,  // past the title screen
 paused:false,   // a menu is open (the world stops)
 pl:null,        // the player body (player.js)
 enemies:[],     // every live or dead regular enemy (enemies.js)
 bosses:{},      // id → boss body (bosses.js)
 activeBoss:null,
 save:null,      // the persistent save (progression.js)
 hitstop:0,      // remaining freeze time after a heavy hit
 shake:0,        // camera shake amount
 cam:{yaw:Math.PI,pitch:.32,dist:5.4},
 region:'hollow',
 hooks:{},       // late-bound functions other modules provide (note, toast, onKill, ...)
};
// every body that can be hit by the player's attacks
export function hostiles(){const out=[];for(const e of G.enemies)if(!e.dead&&e.active)out.push(e);if(G.activeBoss&&!G.activeBoss.dead&&G.activeBoss.engaged)out.push(G.activeBoss);
 for(const b of Object.values(G.bosses))for(const m of b.minions||[])if(!m.dead)out.push(m);return out}
export const note=(t,ms)=>G.hooks.note?.(t,ms);
export const toast=(t,red,ms)=>G.hooks.toast?.(t,red,ms);
// run fn after t seconds of game time (stops while paused or in hitstop)
const timers=[];export function later(t,fn){timers.push({t,fn})}
export function updateTimers(dt){for(let i=timers.length-1;i>=0;i--){const x=timers[i];x.t-=dt;if(x.t<=0){timers.splice(i,1);try{x.fn()}catch(e){console.error(e)}}}}
export function clearTimers(){timers.length=0}
