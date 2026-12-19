# Ashen Reach

A small third-person dark-fantasy action RPG that runs in a phone or desktop browser. You pick one of eleven classes, fight through five connected regions with weapons, eight attributes, eight skills and 34 spells from eight schools of magic, and face four bosses with two phases each. NPCs are voice-acted.

It is built with three.js 0.160 (from jsDelivr) as plain ES modules, with no build step.

## Run it

```
python3 -m http.server 8765    # from the repository root
```

Open http://localhost:8765. The characters also need the `pak/` files, which are **not in this repository** (see [Characters](#characters-not-included)).

## Graphics and performance

Settings → **Graphics** cycles four presets. The first launch picks one: **Ultra** when the browser reports a dedicated graphics card (NVIDIA, AMD Radeon RX/Pro, Intel Arc), **High** on other computers, **Medium** on phones and tablets.

| Preset | Resolution | Anti-aliasing | Sun shadows | Bloom buffer | Grass | Post-processing |
|---|---|---|---|---|---|---|
| Ultra | screen's own, at least 1.5× (supersampled on ordinary monitors), at most 2× | 4× MSAA | 4096, ±40 m | 3/4 of the screen | all | yes |
| High | screen's own, at most 2× | none | 2048, ±26 m | 1/2 | all | yes |
| Medium | at most 1.25× | none | 1024 | 0.35 | 60% | yes |
| Low | 1× | none | off | – | off | off |

**Adaptive resolution** (on by default) watches the real frame rate in half-second windows while you play. Below about 50 fps it lowers the render resolution, down to half; once frames arrive on time it raises it again in 5% steps, waiting longer each time a raise has to be taken back. If half resolution still can't hold 40 fps for 6 seconds, it moves to the next preset down once, saves that, and tells you. **Frame-rate counter** shows fps, preset and current resolution at the top of the screen.

Chrome and Edge report the graphics card; Safari reports only "Apple GPU" and Firefox may hide it, so those start on High and rely on adaptive resolution.


| Action | Touch | PS5 controller (DualSense) | Keyboard |
|---|---|---|---|
| Move | left-thumb stick | left stick | WASD (hold Ctrl to walk) |
| Camera | drag on the right half | right stick | arrows, or the mouse after a click |
| Attack / heavy | Strike / Heavy | R1 / R2 | J / K |
| Roll (hold to sprint) | roll button | ○ | Space (Shift sprints) |
| Guard (tap just before a hit to parry) | shield button | L1 | L |
| Skills 1 / 2 (with a catalyst: 1 casts the selected spell, 2 uses the selected skill; hold to charge or channel) | skill buttons | L2 / △ | 1 / 2 |
| Next spell / next skill | ▲ / ▼ buttons | D-pad up / down | Z / X |
| Flask | flask button | □ | F |
| Lock on / switch target | lock button | R3 / flick the right stick | Q / Tab |
| Talk, pick up, rest | prompt button | ✕ | E |
| Pause / equipment | ☰ | Options / Create | Esc / M |

In menus, the controller's D-pad moves the selection, ✕ chooses and ○ goes back. Other controllers work with the same button positions.

## The game

- **Eleven classes**, chosen on a class screen that shows each one's attributes, gear, starting abilities, strengths and weaknesses:
  - Vanguard (greatsword);
  - Knight (sword and shield);
  - Ashen Witch (arcane and frost sorcery);
  - Pyromancer (fire, hatchet);
  - Paladin (holy, mace);
  - Assassin (dagger, shadow);
  - Blood Reaver (blood magic paid in health);
  - Spellblade (sword plus wand hybrid);
  - Rimewarden (frost and heavy blade);
  - Stormcaller (lightning skirmisher);
  - Gravekeeper (shadow summoner).

  Any class can grow into any build.
- **Attributes:** Vigor, Mind, Endurance, Strength, Dexterity, Intelligence, Faith and Arcane. They feed health, focus, stamina, equip load, weapon scaling and spell power. The level-up screen previews the measured effect of each point.
- **Magic:** 34 spells in eight schools:
  - Arcane, Frost, Gravity and Shadow are sorceries (from staffs and wands);
  - Fire, Holy, Lightning and Blood are incantations (from seals).

  The spells are fast bolts, charged volleys, channelled beams, traps, walls, teleports, counters, heals, sanctuaries, weapon enchantments, summoned shades, and one tier-3 spell per school with a cooldown.

  - Each spell has a cost (focus, or health for blood), a cast time, its own procedural effect and sound, and the school's status effect: burn, frostbite, bleed, curse or stagger.
  - Spells are found in the world, bought, or won from bosses. They are attuned at beacons (slots grow with Mind) and empowered with Ember Cores.
  - Catalysts and talismans change cast speed, power and cost.
- **Equipment:**
  - 14 weapons in several categories, with stat scaling and damage types;
  - 8 off-hands (shields and catalysts); two-handed weapons drop the off-hand;
  - 8 armour sets with per-element absorption, poise and weight. Equip load sets the roll speed: light, medium, heavy or overloaded;
  - 14 talismans.
- **Combat:**
  - Movesets per weapon: light chains, heavy, running and rolling attacks.
  - Rolls with invulnerability frames.
  - Guard, parry and riposte; critical hits on staggered enemies.
  - Poise and hyper-armour, including while casting.
  - Lock-on with target switching. Stamina gates every action.
  - Hits are found by sweeping the blade between frames, and every attack is telegraphed.
  - Enemies have per-element resistances and weaknesses, and elite variants.
- **Skills ("arts"):** eight skills with three ranks each; higher ranks change what a skill does.
- **World:** Ashfall Hollow → the Warden's Bridge → the Sunken Graves; west through Scorched Pass to the Cinder Keep; and a hidden crypt.
  - Six beacons for rest and fast travel.
  - 37 pickups, including hidden spell scrolls and gear.
  - An illusory wall and a shop.
- **Bosses:**
  - Haldric, the Hollow Warden;
  - Brannoch, the Drowned Antler;
  - Vael, Choir of Cinders;
  - Oriel, the Pale Oath (optional).

  Each has two phases. Each one rewards a weapon or catalyst, a skill or a rare tier-3 spell, gear and an Ember Core.

## What's in the repository

| Path | What |
|---|---|
| `index.html` | Page, HUD markup and CSS, import map |
| `src/` | The game as modules. `main.js` handles boot and the frame loop; `state.js` holds shared state. The other modules cover input, the player, combat, enemies, bosses, arts, progression, weapons, terrain, world data, props, lights, fx, audio and UI. Each file starts with a comment saying what it owns. |
| `sky_rgbe.png` | HDR sky panorama stored as RGBE in a PNG |
| `tex/` | Scanned PBR textures from Poly Haven (CC0) |
| `sfx/` | Sound effects, ambience and three music loops generated with ElevenLabs (see Credits) |
| `voice/` | Voice lines generated with ElevenLabs |
| `tools/build-models.mjs`, `tools/pack-png.mjs` | Optimise Mixamo exports and wrap `.glb` files in PNGs (the original host only served images) |
| `tools/photo2char/` | Turns a picture into a rigged playable character (below) |
| `tools/test/` | Automated browser tests (below) |
| `docs/AUDIT.md` | The audit written before the overhaul, and what was done about each finding |

## Tests

Install with `npm install`. The tests use Playwright's Chromium in headless mode with software WebGL; each suite serves the repository itself.

| Command | Checks |
|---|---|
| `npm test` | Runs every suite below |
| `node tools/test/combat.test.js` | Movesets, hit detection, i-frames, stamina, guard, parry, stagger, lock-on, enemy telegraphs and AI (32) |
| `node tools/test/world.test.js` | Ground heights; each boss engages, attacks, reaches phase 2 and pays out; the illusory wall; every pickup; every beacon; the difficulty curve; NPC quests (24) |
| `node tools/test/progression.test.js` | All arts at rank 1 and 3, upgrades, shop, talismans, levelling (30) |
| `node tools/test/ui.test.js` | No overlapping or off-screen HUD and menus at 390×844, 844×390, 667×375 and 1280×720 (20); screenshots go to `tools/test/out/` |
| `node tools/test/audio.test.js` | Effects decode, ambience and music play, the overlap cap, every voice line has a file (7) |
| `node tools/test/magic.test.js` | Every spell casts, pays its cost, does its job (damage, heal, buff, summon, wall, teleport) and ends; gating, scaling, resistances (111) |
| `node tools/test/classes.test.js` | All eleven classes start, attack, use their starting ability and reload from a save; equip load, hybrids, melee reach of every move, save migration (49) |
| `node tools/test/input.test.js` | Keyboard, a simulated controller and real touch events drive movement, attacks, roll, guard, camera and menus (17) |
| `node tools/test/idle.test.js` | With nothing touched nothing moves: a controller without the standard mapping (triggers resting at −1), a worn stick resting off-centre, keys held when the window loses focus, the touch stick when the app is backgrounded (11) |
| `node tools/test/graphics.test.js` | Each preset sets its resolution, MSAA, shadow map, bloom size, grass share and post-processing and draws without a WebGL error; the menu cycles all four; the frame-rate governor lowers and restores resolution, waits after slow frames, steps the preset down only at the floor, ignores pauses; the fps counter (21) |
| `npm run perf` | Simulation ms per step and draw calls / triangles per frame at nine locations, against mid-range-phone budgets |

The headless browser draws on the CPU, at about 1–2 frames per second, so tests measure in game time rather than wall-clock time, and the perf probe does not report fps.

## Characters (not included)

Characters and animations are from [Adobe Mixamo](https://www.mixamo.com). Adobe's terms allow using them in games but not redistributing the files on their own, so they are excluded here. To rebuild them:

1. Download them from mixamo.com (free Adobe account) as glTF/GLB, into `mixamo/char/` and `mixamo/anim/`. The models and clips used are listed in `src/assets.js`, in the `CL` table and the model list.
2. Run `npm install`, then `node tools/build-models.mjs <clip names>`. This writes `mdl/`.
3. Pack them:
   - `node tools/pack-png.mjs pak/anim.png mdl/anim/*.glb`;
   - `node tools/pack-png.mjs pak/<name>.png mdl/<name>.glb` for each character.

## Your own characters from pictures (tools/photo2char)

You can turn a picture of a character you made into a playable body. It shows up under **Appearance** on the title screen and works with both classes.

1. Put the picture in `custom/` and add an entry to `custom/characters.json`:
   `{"id":"mira","name":"Mira","image":"mira.png","height":1.72}` (height in metres).
2. Once per machine, run `bash tools/photo2char/setup.sh`.
   - It installs TripoSR, PyTorch for CPU and a few Python packages into `~/.photo2char`.
   - It needs Linux with apt and about 3 GB.
3. Run `bash tools/photo2char/build.sh` (or `build.sh mira` for one character).
   - It takes about 1–2 minutes per character on a 4-core CPU.
   - It writes `pak/custom.png`, which the game loads.

**How it works:**
- TripoSR rebuilds a textured 3D mesh from the single picture.
- `prep.py` cleans the mesh, fixes the colours and projects the picture back onto the front for sharpness.
- `rig.mjs` fits the mesh to the Mixamo skeleton the stock characters use and skins it automatically, so every existing animation plays on it.

**Best input:** a full body facing the camera, arms out (T-pose) or slightly down, a plain light background, nothing cropped. A character sheet's front view is ideal.

**Honest limits:**
- The back and sides are guessed by the model, so they are blurrier than the front.
- Faces and hands are rough at gameplay distance and worse up close.
- Fingers do not bend separately.
- Long cloaks and skirts move as one sheet with the hips.
- Very loose poses (arms at the sides, crossed legs) rig badly.

It is good enough for a recognisable silhouette, outfit and colours, not for close-up cutscenes.

`custom/sellsword.png` is an example image made for this repository.

## Credits

- Engine: [three.js](https://threejs.org) (MIT).
- Textures and sky: [Poly Haven](https://polyhaven.com) (CC0).
- Characters and motion capture: Adobe Mixamo.
- Voices, sound effects (including the eight spell-school sounds) and music: generated with [ElevenLabs](https://elevenlabs.io) on the owner's paid (Starter) plan. Read ElevenLabs' current terms of service on commercial use of generated audio before releasing or selling the game.
- Fonts: IM Fell English SC and Alegreya Sans (Google Fonts, OFL).
- Picture-to-3D: [TripoSR](https://github.com/VAST-AI-Research/TripoSR) by Tripo AI and Stability AI (MIT).
