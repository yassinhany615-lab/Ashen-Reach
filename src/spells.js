// Spell data: schools and the spell library. Pure data; casting lives in magic.js.
//
// Two families, as with the catalysts that cast them:
//   sorceries (wand or staff):   arcane · frost · gravity · shadow      — Intelligence (shadow: Arcana)
//   incantations (sacred seal):  fire · holy · lightning · blood        — Faith (blood: Arcana)
// A spell's damage = catalyst power × spell multiplier × the school's attribute bonus × talisman and catalyst bonuses.
// Requirements gate casting. Tier 3 spells are rare: bosses and hidden places. Some spells can be empowered once
// (an Ember Core) — the empowered form adds a behaviour, not just numbers.

export const SCHOOLS={
 arcane:{name:'Arcane',family:'sorcery',stat:'int',kind:'magic',color:[1.4,2.2,4.6],css:'#8ab4ff',icon:'✧',
  blurb:'Versatile glintstone magic: seeking bolts, charged volleys, enchanted blades.'},
 frost:{name:'Frost',family:'sorcery',stat:'int',kind:'frost',color:[1.5,3,4.6],css:'#9fe3ff',icon:'❄',
  blurb:'Builds frostbite (a burst of damage; the frozen take more), slows foes, walls off space.'},
 gravity:{name:'Gravity',family:'sorcery',stat:'int',kind:'gravity',color:[2.3,1,4.2],css:'#b38bff',icon:'◉',
  blurb:'Pulls, crushes and throws. Breaks guards and poise; controls groups. Strength adds to it.'},
 shadow:{name:'Shadow',family:'sorcery',stat:'arc',kind:'shadow',color:[1.3,.35,2],css:'#a070e0',icon:'☾',
  blurb:'Curses that weaken, life drained from foes, deception and close-range strikes, the risen dead.'},
 fire:{name:'Fire',family:'incantation',stat:'fai',kind:'fire',color:[5,1.9,.5],css:'#ff9a40',icon:'🜂',
  blurb:'Burning damage over time, explosions, traps and ground that keeps burning.'},
 holy:{name:'Holy',family:'incantation',stat:'fai',kind:'holy',color:[4,3.4,2],css:'#ffe6a0',icon:'✠',
  blurb:'Healing, protective sanctuaries and radiant strikes that sear the undead.'},
 lightning:{name:'Lightning',family:'incantation',stat:'fai',kind:'lightning',color:[3,3.4,5],css:'#ffe680',icon:'ϟ',
  blurb:'Fast bolts that chain between foes, ignore armour, and lightning-quick movement. Dexterity casts it faster.'},
 blood:{name:'Blood',family:'incantation',stat:'arc',kind:'blood',color:[3,.25,.18],css:'#ff3a2a',icon:'❦',
  blurb:'Paid for in your own health. Bleed buildup (a burst of damage), lifesteal, frenzy.'},
};

// clip: cast animation · dur: seconds · at: release point (fraction) · fp: focus · hp: share of max health spent ·
// cd: seconds before it can be cast again (most spells have none — focus is the limit) · mult: damage multiplier ·
// charge: hold the button to strengthen · channel: hold to keep it going (costs focus per second) · emp: empowered form
export const SPELLS={
 // ---------- arcane ----------
 glintdart:{school:'arcane',tier:1,name:'Glint Dart',icon:'✧',clip:'m_quick',dur:.72,at:.36,fp:6,mult:1,req:{int:10},
  desc:'A fast, cheap seeking dart. The bread of every sorcerer.',emp:'Fires two darts.'},
 arcanevolley:{school:'arcane',tier:2,name:'Arcane Volley',icon:'⁂',clip:'m_channel',dur:1.0,at:.2,fp:6,mult:.85,req:{int:16},charge:{max:1.8,per:.36,cap:5},
  desc:'Hold to gather up to five orbs (6 focus each); release to loose them at your target.'},
 spectraledge:{school:'arcane',tier:1,name:'Spectral Edge',icon:'⚔',clip:'ss_cast',dur:1.1,at:.5,fp:14,buff:25,req:{int:12},
  desc:'Your weapon glows: every hit adds arcane damage (a share of your spell power) for 25 s.'},
 mirrorveil:{school:'arcane',tier:2,name:'Mirror Veil',icon:'◇',clip:'parry',dur:.9,at:.05,fp:12,cd:6,req:{int:15},
  desc:'Counter-spell. For a moment any blow passes through you, and the attacker is struck by an arcane burst.'},
 starfall:{school:'arcane',tier:3,name:'Starfall',icon:'☄',clip:'m_bloom',dur:1.6,at:.4,fp:40,cd:20,mult:1.25,req:{int:30},
  desc:'Mark the ground; a heartbeat later seven fragments of a dead star fall around the mark.'},
 // ---------- frost ----------
 rimeshard:{school:'frost',tier:1,name:'Rime Shard',icon:'❄',clip:'m_bolt',dur:.8,at:.36,fp:9,mult:1.1,frost:34,req:{int:10},
  desc:'A shard of ice that pierces every foe in a line and builds frostbite.',emp:'Frostbitten foes hit by the shard shatter in a burst of ice.'},
 frostnova:{school:'frost',tier:1,name:'Frost Nova',icon:'✻',clip:'m_ward',dur:.9,at:.45,fp:16,cd:8,mult:.8,frost:60,req:{int:12},
  desc:'A ring of cold bursts from you: damage, heavy frost buildup, foes pushed back.',emp:'Foes caught are frozen in place for a moment.'},
 glacialwall:{school:'frost',tier:2,name:'Glacial Wall',icon:'▥',clip:'m_heavy',dur:1.1,at:.6,fp:20,cd:14,mult:.9,frost:40,req:{int:16},
  desc:'Raise a wall of ice ahead. It cuts whatever it rises through and blocks foes for 8 s.'},
 wintersheart:{school:'frost',tier:3,name:'Winter\'s Heart',icon:'❅',clip:'m_channel',dur:1.4,at:.5,fp:38,cd:25,mult:.3,frost:18,req:{int:28},
  desc:'Become the eye of a blizzard for 9 s: everything near you is slowed, cut and frozen.'},
 // ---------- gravity ----------
 collapse:{school:'gravity',tier:1,name:'Collapse',icon:'⊙',clip:'m_heavy',dur:1.0,at:.5,fp:14,mult:1.4,req:{int:11,str:10},
  desc:'Crush one foe in place: breaks guards and poise. Strength adds to the force.',emp:'The crush also hits everything within 2.5 m.'},
 repulse:{school:'gravity',tier:1,name:'Repulse',icon:'⊚',clip:'m_ward',dur:.7,at:.35,fp:12,cd:5,mult:.4,req:{int:12},
  desc:'Throw everything near you away and onto its back. A way out when surrounded.'},
 gravitywell:{school:'gravity',tier:2,name:'Gravity Well',icon:'⊛',clip:'m_bloom',dur:1.5,at:.4,fp:22,cd:10,mult:1.6,req:{int:18},
  desc:'Open a well at your target: lesser foes are dragged in for two seconds, then crushed together.'},
 eventhorizon:{school:'gravity',tier:3,name:'Event Horizon',icon:'●',clip:'m_bloom',dur:1.7,at:.45,fp:45,cd:30,mult:.35,req:{int:30,str:14},
  desc:'A small black star for four seconds. It drags in even the largest things, grinds them, and collapses.'},
 // ---------- shadow ----------
 umbrallash:{school:'shadow',tier:1,name:'Umbral Lash',icon:'☾',clip:'ss_slash',dur:.95,at:.32,fp:10,mult:1.3,curse:6,req:{arc:10},
  desc:'A close-range sweep of shadow in front of you. Curses what it cuts.'},
 hex:{school:'shadow',tier:1,name:'Hex of Ruin',icon:'⛧',clip:'m_quick',dur:.8,at:.4,fp:12,curse:12,mult:.3,req:{arc:11},
  desc:'A slow mote that curses its target for 12 s: it takes 25% more damage and deals 20% less.',emp:'When a hexed foe dies, the hex leaps to the nearest foe.'},
 soulsiphon:{school:'shadow',tier:2,name:'Soul Siphon',icon:'≈',clip:'m_channel',dur:3,at:.1,fp:4,mult:.32,channel:{max:3,fpPerS:8},req:{arc:16},
  desc:'Hold to draw life out of a foe within 10 m: steady shadow damage, and you heal 40% of it.'},
 shadowstep:{school:'shadow',tier:1,name:'Shadowstep',icon:'⇝',clip:'dodge',dur:.42,at:0,fp:10,cd:3,req:{arc:10},
  desc:'Vanish and reappear behind your target (or ahead of you). Your next strike within 2 s is an ambush: +40% damage.',emp:'A shadow-burst is left where you stood.'},
 gravecall:{school:'shadow',tier:2,name:'Gravecall',icon:'☠',clip:'inspect',dur:1.6,at:.6,fp:30,cd:30,req:{arc:14,int:10},
  desc:'Call two shades of the dead up from the ground to fight for you for 25 s. Foes turn on them.',emp:'Three shades.'},
 // ---------- fire ----------
 flametoss:{school:'fire',tier:1,name:'Flame Toss',icon:'🜂',clip:'m_cast1',dur:.85,at:.42,fp:7,mult:1.1,req:{fai:10},
  desc:'Lob a ball of fire that bursts where it lands and sets foes burning.',emp:'Three balls, fanned.'},
 cinderbreath:{school:'fire',tier:2,name:'Cinder Breath',icon:'♨',clip:'m_channel',dur:2.5,at:.08,fp:3,mult:.3,channel:{max:2.5,fpPerS:9},req:{fai:15},
  desc:'Hold to breathe a cone of fire: steady damage and burning to everything in front of you.'},
 embermine:{school:'fire',tier:1,name:'Ember Snare',icon:'✹',clip:'inspect',dur:.8,at:.55,fp:12,mult:1.5,req:{fai:12},
  desc:'Set a coal in the ground (up to three). It bursts when a foe steps near: area damage and burning.',emp:'Up to five, and each bursts twice.'},
 pyrenova:{school:'fire',tier:3,name:'Pyre Nova',icon:'☀',clip:'gs_power',dur:1.9,at:.6,fp:42,cd:25,mult:3.6,req:{fai:28},
  desc:'Draw the heat in, then let it go: a huge blast around you that leaves the ground burning.'},
 // ---------- holy ----------
 mending:{school:'holy',tier:1,name:'Mending Light',icon:'✚',clip:'pray',dur:1.5,at:.55,fp:18,req:{fai:10},
  desc:'Heal a quarter of your health at once, more over four seconds. Faith heals more.',emp:'Also cures burning and frost, and the regeneration lasts twice as long.'},
 radiantspear:{school:'holy',tier:1,name:'Radiant Spear',icon:'↟',clip:'m_lance',dur:1.05,at:.5,fp:11,mult:1.25,req:{fai:11},
  desc:'Hurl a spear of light that pierces. The undead (hollows, the drowned) take far more.'},
 sanctuary:{school:'holy',tier:2,name:'Sanctuary',icon:'⛨',clip:'m_ward',dur:1.2,at:.5,fp:26,cd:20,req:{fai:16},
  desc:'A dome of light for 10 s where you stand: inside it you take 40% less damage and slowly heal; the undead inside burn.'},
 judgment:{school:'holy',tier:3,name:'Judgment',icon:'⚚',clip:'m_bloom',dur:1.7,at:.38,fp:40,cd:22,mult:1.05,req:{fai:30},
  desc:'Five pillars of light fall in turn around your target; the last is the heaviest.'},
 // ---------- lightning ----------
 arcbolt:{school:'lightning',tier:1,name:'Arc Bolt',icon:'ϟ',clip:'m_quick',dur:.62,at:.3,fp:8,mult:1,req:{fai:10},
  desc:'A very fast bolt that leaps on to two more foes nearby. Armour does not stop lightning.',emp:'Leaps to four foes.'},
 thunderstep:{school:'lightning',tier:1,name:'Thunderstep',icon:'⇶',clip:'evade',dur:.4,at:0,fp:12,cd:2.5,mult:.9,req:{fai:11,dex:12},
  desc:'Become lightning for a moment: dash 7 m, untouchable, striking everything you pass through.'},
 stormcall:{school:'lightning',tier:2,name:'Stormcall',icon:'⛈',clip:'m_channel',dur:1.0,at:.2,fp:8,mult:1.15,req:{fai:18},charge:{max:2,per:.4,cap:5},
  desc:'Hold to gather the storm (8 focus per strike, up to five); release and the strikes fall on and around your target.'},
 staticblade:{school:'lightning',tier:2,name:'Static Blade',icon:'↯',clip:'ss_cast',dur:1.1,at:.5,fp:16,buff:25,req:{fai:15},
  desc:'Charge your weapon for 25 s: hits add lightning damage, and sparks jump to one more foe.'},
 // ---------- blood ----------
 bloodlash:{school:'blood',tier:1,name:'Blood Lash',icon:'❦',clip:'os3',dur:.8,at:.42,fp:4,hp:.06,mult:1.4,bleed:45,req:{arc:10},
  desc:'Spend a little blood: a long whip-cut in front of you that builds heavy bleed.',emp:'A second lash on the way back.'},
 crimsonpact:{school:'blood',tier:1,name:'Crimson Pact',icon:'♥',clip:'ss_power',dur:1.3,at:.45,fp:0,hp:.15,buff:18,req:{arc:12},
  desc:'Pay 15% of your health: for 18 s you deal 25% more damage and every hit heals you a little.'},
 hemorrhage:{school:'blood',tier:2,name:'Hemorrhage',icon:'✺',clip:'gs_power',dur:1.2,at:.5,fp:8,hp:.08,req:{arc:16},
  desc:'Every foe within 10 m that is already bleeding (any buildup) bursts at once.'},
 crimsonrite:{school:'blood',tier:3,name:'Sanguine Rite',icon:'✠',clip:'m_bloom',dur:1.6,at:.45,fp:20,hp:.2,cd:20,mult:1,bleed:30,req:{arc:28},
  desc:'Six blades of your blood circle you, then hunt down up to six foes.'},
};
export const SPELL_UP=1; // Ember Cores to empower a spell
