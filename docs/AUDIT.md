# Ashen Reach: audit and redesign plan

Written before the overhaul. It records what was wrong, what is kept, and what replaces the rest.

## 1. Architecture as found

- One file, `index.html`: about 1,000 very dense lines of HTML, CSS and one ES module. That covers rendering, terrain, props, characters, combat, AI, the boss, audio, input, UI and saving.
- three.js 0.160 comes from a CDN. Characters and animations are Mixamo `.glb` files, packed into PNGs because the host only serves images.
- **State:** one `pl` object for the player, an `enemies` array and one `boss` object. Logic runs in `update(dt)`; rendering in `frame()`.
- **Saving:** a single `save` object in `localStorage`.

**Problem:** nothing is modular. Combat values, AI, animation names and UI are interleaved, so every change risks breaking something unrelated. This is why fixes kept introducing new problems.

## 2. Root causes found

| Symptom | Cause (verified) |
|---|---|
| Feet slide; attacks "move the sword slightly forward" | Every clip's hip travel is deleted, then the body is pushed by hand-tuned numbers that don't match the motion. Measured travel: Running_Dive_Roll 4.9 m, Great_Sword_Slash 3.2 m, Two_Hand_Sword_Combo 1.9 m, spin attack 2.4 m. Walk speed is off by ~30%. |
| Hits feel random | Damage is a distance-and-angle test against the player's facing during a time window. The blade's actual path is never used, so a swing can hit something behind the sword arc and miss something the blade visibly passes through. |
| Unresponsive combat | Actions can't be cancelled. The buffer is global, there are no recovery or cancel windows, and stamina never gates anything meaningfully (it only needs > 5 to act). |
| Hollows "walk in place" when idle | Their idle clip is `Zombie_Transition`, a walk (1.5 m of travel) with the travel stripped. |
| Vanguard's idle holds the sword wrong | Her idle is `Neutral_Idle`, an unarmed pose. |
| Death animations look odd | Fall-back deaths have 1–1.6 m of travel stripped, so bodies fold in place. |
| Touch controls dead (fixed the day before) | A full-screen overlay swallowed touches. |
| Squashed or stretched picture on phones | Size only updates on `window.resize`, which some mobile browsers fire before the new size applies (orientation change, fullscreen, the address bar hiding). The canvas then keeps the old aspect ratio. |
| Cramped UI in portrait | Touch buttons are laid out for landscape and cover most of a portrait screen. The health bar width is forced to a viewport percentage every frame. |
| No progression | Only three shop purchases and two quest rewards. No levels, attributes, weapons or upgrades. |
| One encounter | One path and one boss. Enemies come in three types with one or two moves each. |
| Thin audio | All effects are synthesized noise bursts and beeps. There is no music. |

## 3. What is kept

- Terrain shader, photographed PBR materials (Poly Haven, CC0), HDR sky, grading and bloom. They look good; they get extended for new regions.
- Mixamo characters and animations, plus the clip-windowing code (it fixed bones freezing).
- Voice lines and NPC quests (Isolde, Odric, Calder, Wren and the lantern, Varn).
- Gamepad (PS5 labels), the touch stick fix, keyboard controls.
- Custom characters from pictures (`tools/photo2char`).
- The PNG asset packing.

## 4. Technical limits that shape the design

- **Browser and phone GPU:** draw calls and skinned meshes are the cost. Only nearby enemies animate. Regions stream by distance (hidden, not rebuilt).
- **Assets:** 87 Mixamo clips and 38 Mixamo characters are available locally. New weapon models are procedural (meshes built in code). Real sound effects and music come from ElevenLabs (about 32,500 credits available).
- **No physics engine:** collisions stay circle-based. Hit detection becomes swept blade segments against capsules, which is accurate enough for melee.
- **Retargeting:** all characters share the Mixamo skeleton, so every clip plays on every body.

## 5. Redesign plan

1. **Foundations.** Split the code into `src/` modules. Size the canvas from its real on-screen size every frame. Build the HUD responsively for portrait and landscape. Use root motion from the animation data, with locomotion speed matched to the clip's natural stride. Use proper idle and death clips.
2. **Combat.** Data-driven movesets per weapon: light chain, heavy, running attack, rolling attack, backstep, guard, parry and riposte, and critical attacks on staggered enemies.
   - Each move has startup, active and recovery phases, plus a cancel window.
   - Stamina gates everything.
   - Swept blade-segment hit detection.
   - Poise and stance on both sides.
   - Lock-on with target switching.
   - Enemy telegraphs: a glint before an attack, red for unblockable ones.
3. **Progression.** Embers act as both experience and currency. Level up at beacons into five attributes (Vigor, Endurance, Strength, Dexterity, Arcana) that drive health, stamina, focus, equip load and damage scaling.
   - Weapons have upgrade levels, using Smithing Shards found in the world.
   - Arts are abilities in three categories (offence, defence, utility), each with a cost, a cooldown and three ranks; ranks change behaviour, not just numbers.
   - Equipment and status screens.
4. **World.** Four regions, each with its own palette, fog, light, props and enemies:
   - Ashfall Hollow;
   - the Warden's Bridge;
   - the Sunken Graves (marsh);
   - the Cinder Keep (burnt ruins).
   - There will be more beacons, secrets, optional fights, item pickups, and gates that open after bosses.
5. **Enemies and bosses.** Six enemy archetypes with distinct behaviour, an attack-token system so groups take turns, and four bosses with phases, telegraphed attacks and unique rewards.
6. **Presentation.** Blade trails, directional impact sparks, hit flashes, damage numbers, camera punch, boss intro cards and letterboxing. Recorded-style sound effects and music, region ambience, and footsteps.
7. **Testing.** Automated playthrough tests for each system, plus touch, gamepad and keyboard tests and screenshots at phone and desktop sizes.

## 6. Outcome (after the overhaul)

### What happened to each finding

| Finding | What was done | How it is checked |
|---|---|---|
| Feet slide; attacks barely move | Root motion is taken from each clip's hip track. Looping clips play at ground speed ÷ the clip's natural speed. | combat.test.js measures travel per move. |
| Hits feel random | The blade (or a claw, forearm to hand) is swept between frames and tested against capsules, once per target per swing. | combat.test.js: hits land inside the window and miss outside it. |
| Unresponsive combat | The player is a state machine with buffered inputs. Moves have startup, active, recovery and cancel windows, and stamina gates every action. | combat.test.js, input.test.js. |
| Wrong idles, folding deaths | Armed idles per weapon; deaths keep their travel. Static Mixamo clips were replaced. | Contact-sheet screenshots, reviewed by eye. |
| Squashed picture, cramped UI | The canvas is sized from its on-screen box every frame. The HUD is rebuilt for portrait and landscape, and centred text sits in one column so items can't overlap. | ui.test.js at four screen sizes. |
| No progression | Attributes, levelling, weapon upgrades, eight arts with three ranks, talismans, shop and quests. | progression.test.js. |
| One encounter | Five regions, seven enemy types, four bosses, six beacons, 17 pickups and a secret wall. | world.test.js plays every boss to phase 2 and the reward. |
| Thin audio | Recorded effects and ambience, three music loops, 17 voice lines normalised to about −18 LUFS, positional panning and an overlap cap. | audio.test.js. |

### Found and fixed during the final test pass

- **The keep's chasm cut through Vael's arena.** It sat below the kill plane, so the player died on arrival.
- **Haldric never attacked.** He strafed just out of range.
- **Vael's echoes crashed the game.**
- **The shield lay flat at the waist.**
- **The HDR sun bloomed into a full-screen white haze.**
- **Leaping Sunder did 0 damage to shielded knights.** A guard break now deals half damage.
- **Overlapping centre text and a landscape boss bar over the health bars.**
- **Static scenery used one draw call per piece.**
  - The fix: 388 boxes and 95 cylinders are merged per material and per 40 m cell.
  - Scattered trees, rocks and grass are now split into 128 m cells, so they can be frustum-culled.
  - Measured per frame, shadows and post-processing included: about 330 → 200 draw calls on the Hollow road, and 150–300 across the map.

### Not verified, and known limits

- **Frame rate on a real phone was not measured.** The tests run a CPU-rendered browser, so `npm run perf` reports proxies instead: simulation time per step (0.3–1.6 ms on this machine) and draw calls and triangles per frame (≤ 300 calls, ≤ 0.66 M triangles), against mid-range budgets.
- **The witch's staff is held horizontally at idle.** The Mixamo idle has no staff pose.
- **Strafe animation direction** is set from the movement sign; it was not checked frame by frame.
- **New voice lines were not transcribed** to confirm their wording.
- **Characters made from pictures are never frustum-culled.** This is deliberate, because their bounds are unreliable. It costs a little with several on screen.

## 7. Magic, classes and progression overhaul

**What was added:**
- Eleven classes and eight attributes.
- 34 spells in eight schools (src/spells.js holds the data; src/magic.js holds the behaviour).
- Catalysts and off-hands, eight armour sets with per-element absorption and weight-based roll classes, and 14 talismans.
- Per-element enemy resistances, plus status effects: burn, frostbite, bleed, curse and chill.
- 20 new pickups (spell scrolls and gear), a larger shop, and boss rewards that include tier-3 spells.
- Eight new school sounds, generated with ElevenLabs (about 64 credits).
- Two new suites: magic (111 checks) and classes (49 checks).

**Found and fixed along the way:**
- **The `Great_Sword_Attack` clip swings behind the character on every model.** It was used by the cleaver/rimeblade heavy, the greatsword/hemoblade running attack and two Warden moves, so those moves could not hit anything in front. They now use the jump-attack and leap clips. A regression check measures how far forward every melee move reaches.
- **A one-handed weapon with no shield blocked as well as a shield.** It now has a weak guard (at most 55% absorption).
- **Six weapon entries lost their closing brace in an edit.** That broke the module load. Syntax checks now run in module mode (`node --input-type=module --check`).

**Known limits (honest):**
- **No new animations.**
  - Mixamo needs an Adobe login, which this environment does not have, so spells reuse the existing 69 clips: cast, throw, kick and leap.
  - The effects are procedural meshes, particles and lights. They are not authored VFX.
- **Class bodies are existing NPC and enemy models with a colour tint.** The Gravekeeper is a re-tinted Witch.
- **Armour does not change how the character looks.**
- **Bosses ignore summoned shades.** Only regular enemies retarget to them.
- **The Warden's two leap moves now look alike.**
- **The dagger, hatchet and mace have short reach (0.55–0.9 m) by design.**
- **Spell balance was checked by measurement, not by playtesting.**
  - The magic suite logs per-cast damage against a single dummy with every attribute at 40.
  - Basic and charged spells deal 13–17 damage per focus point.
  - Tier-3 spells deal 420–615 per cast, against 92 for Glint Dart.
  - The balance pass fixed three outliers:
    - Sanguine Rite dealt 844 for 20 focus, because six homing blades each added heavy bleed. It is now 515.
    - Judgment dealt 117, because its outer pillars missed a single target and shields blocked the pillars. It is now 614.
    - Ember Snare's blast was blocked by shields. Spell blasts from below or above now ignore a raised shield; melee area blows can still be blocked.
- **Frame rate on a real phone with several spell effects active was not measured.**

## 8. "The character keeps moving without input"

- **Reproduced in tests, not on the owner's device.** With no input source at all, every class stands perfectly still, measured over 6 s of game time per class. The movement came from input that stayed active:
  - **Controllers the browser does not map as "standard" (the cause most likely to match the report).** Some browsers report a DualSense this way, over Bluetooth for example. The game fell back to such a pad and read axes 0–3 as the two sticks. On those pads the L2/R2 triggers are axes resting at −1, so the camera turned by itself every frame. On other layouts the character would also walk. Now the axes are read at rest when the pad is first seen; any axis resting away from centre (triggers, the d-pad hat) is ignored, and the rest pair up as the left and right sticks.
  - **Worn sticks.** The dead zone was 0.16 per axis, so a stick resting at 0.17 leaked through as slow drift. It is now a radial dead zone of 0.22 per stick.
  - **Keys held when the window loses focus.** A key released while the game was in the background stayed held, so the character kept walking or turning. All keys and buttons are now released on blur.
  - **The touch stick when the app is backgrounded.** It also stayed held, because no finger-up event ever arrived. It is now released when the page is hidden or loses pointer capture.
- **The new suite tools/test/idle.test.js covers all four cases.** It failed 9 of 11 checks before the fix and passes all 11 after it.

## 9. Floating enemies, roll delay, early damage

- **Idle Hollows floated about a metre in the air.** Measured on all 28 Hollows and Hollow Soldiers; every other enemy type stood within 6 cm of the ground.
  - Cause: their idle animation (`Injured_Idle`) is a lying-down pose that keeps a standing hip height, so the body lay flat in mid-air until the Hollow noticed the player and switched to walking. Summoned shades used the same clip.
  - Fix: they now use the hunched `Mutant_Idle`.
  - The idle suite now scans every animation on two body types and fails if the feet never touch the ground. It flags the old clip at 1.07 m.
- **The roll waited for the button to be released.**
  - Causes:
    - A tap only rolled on release, and holding for 0.28 s or longer turned into a sprint with no roll at all.
    - The last 40% of the roll is a get-up that could not be cancelled.
  - Fix: the roll fires on the press, and holding the button flows into a sprint. From 60% of the roll (85% of its travel is done by then), moving or guarding ends it.
  - The combat suite checks all three: the roll starts on the first frame, a held roll flows into a sprint, and moving cancels the get-up.
- **Early enemies died too fast.**
  - Measured with a real first light attack from each class at level 1: Hollows died in 2–3 hits, Hollow Soldiers in 3–4, Fallen Knights in 6–10.
  - Fix: ordinary enemies have 1.6× health (`ENEMY_HP` in enemies.js). Hollows now take 3–5 hits and Hollow Soldiers 4–6, depending on the weapon.
  - Bosses are unchanged: the Warden takes about 34 light hits from a new Vanguard.

## 10. PC version: presets and adaptive resolution

- **Request:** run smoothly on a MacBook and look better on a gaming PC, with no paid tools or fees.
- **Found:**
  - The bloom pass ignored its configured resolution. three.js 0.160's `UnrealBloomPass.setSize` always uses half the drawing buffer, so at 2× pixel ratio on a Retina screen bloom ran at the full CSS resolution. Fixed by wrapping `setSize` with a per-preset share.
  - The renderer's `antialias` flag did nothing on any preset with post-processing, because the composer draws into its own render targets, which had no MSAA.
  - Nothing reacted to a slow machine: the only lever was the manual High/Medium/Low switch.
- **Changes:**
  - An Ultra preset (supersampling to at least 1.5×, 4× MSAA on the composer targets, a 4096 shadow map over ±40 m, a larger bloom buffer).
  - Presets now also set bloom size and grass density. Medium draws 60% of the tufts, which works because tufts are placed in random order.
  - The starting preset follows the reported graphics chip.
  - A frame-rate governor (main.js `gov`) and an optional fps counter.
- **Not verified:** real frame rates on any Mac or Windows machine. Headless Chromium renders on the CPU, so the graphics suite feeds the governor frame times directly. Whether a given MacBook holds 60 fps, and at what resolution, has to be read from the in-game counter.
- **Desktop install:** service workers are blocked in the artifact frame, so this is not an installable web app (PWA). The artifact host offers installing an artifact from Claude as a Mac, Windows or Linux app at no cost.
