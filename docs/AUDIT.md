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
