# Ashen Reach

A small third-person dark-fantasy action RPG that runs in a mobile or desktop browser. You explore a hazy wasteland, talk to voice-acted characters, fight the walking dead, ravagers and knights, rest at beacons and face a boss beyond a stone bridge.

Single-page game: everything is in `index.html` (three.js 0.160 from jsDelivr, no build step).

## Run it

```
python3 -m http.server 8765    # from the repository root
```
Open http://localhost:8765. The characters also need the `pak/` files, which are **not in this repository** (see below).

Controls: touch joystick and buttons on phones. PS5 controller (DualSense): left stick move, right stick camera, R1 attack, R2 heavy, L2 and △ skills, ○ roll, L1 guard, □ flask, R3 lock on, ✕ talk, Options pause; in menus the D-pad moves, ✕ chooses and ○ backs out. Other controllers work with the same button positions. Keyboard: WASD move, arrows or drag to turn, J attack, K heavy, 1 and 2 skills, Space roll, L guard, F flask, Q lock on, E talk.

## What's in the repository

| Path | What |
|---|---|
| `index.html` | The whole game: terrain, materials, characters and animation, combat, classes and skills, dialogue, HUD and touch controls |
| `sky_rgbe.png` | HDR sky panorama stored as RGBE in a PNG (decoded in the page) |
| `tex/` | Scanned PBR textures from Poly Haven (CC0) |
| `voice/` | Voice lines generated with ElevenLabs |
| `tools/build-models.mjs` | Optimises Mixamo exports (WebP textures, trimmed animation tracks) |
| `tools/pack-png.mjs` | Wraps `.glb` files in greyscale PNGs, because the hosting used only serves image types; `index.html` unpacks them with `DecompressionStream` |
| `tools/test/` | Playwright checks: gameplay regression for both classes, simulated-controller test, screenshots, draw calls |
| `tools/preview/` | Dev pages for filmstrips of clips and for fitting a sword to a hand bone (they expect three.js at `/three/` and the models at `/mdl/` and `/mx/`) |

## Characters (not included)

Characters and animations are from [Adobe Mixamo](https://www.mixamo.com). Adobe's terms allow them in games but not redistribution of the files on their own, so they are excluded here. To rebuild them:

1. Download from mixamo.com (free Adobe account), as glTF/GLB, into `mixamo/char/` and `mixamo/anim/`.
   - Characters: Maria WProp (vanguard), Arissa (witch), Paladin WProp (knight), Heraklios (warden), Warzombie, Skeletonzombie, Zombiegirl (hollows), Parasite (ravager), Erika Archer (isolde), Survivor (odric), Knight D Pelegrini (calder), Kachujin (wren), Prisoner (varn).
   - Clips: see the `CL` table in `index.html`.
2. `npm install`, then `node tools/build-models.mjs <clip names>`, writing `mdl/`.
3. Pack: `node tools/pack-png.mjs pak/anim.png mdl/anim/*.glb`, and `node tools/pack-png.mjs pak/<name>.png mdl/<name>.glb` for each character.

## Your own characters from pictures (tools/photo2char)

You can turn a picture of a character you made into a playable body. It shows up under **Appearance** on the title screen and works with both classes (Vanguard gets a greatsword, the Witch casts as usual).

1. Put the picture in `custom/` and add an entry to `custom/characters.json`:
   `{"id":"mira","name":"Mira","image":"mira.png","height":1.72}` (height in metres).
2. Once per machine: `bash tools/photo2char/setup.sh` (installs TripoSR, PyTorch for CPU and a few Python packages into `~/.photo2char`; needs Linux with apt; about 3 GB).
3. `bash tools/photo2char/build.sh` (or `build.sh mira` for one). About 1–2 minutes per character on a 4-core CPU. It writes `pak/custom.png`, which the game loads.

How it works: TripoSR rebuilds a textured 3D mesh from the single picture; `prep.py` cleans it, fixes the colours and projects the picture back onto the front for sharpness; `rig.mjs` fits it to the Mixamo skeleton the stock characters use and skins it automatically, so every existing animation plays on it.

**Best input:** full body, facing the camera, arms out (T-pose) or slightly down, plain light background, nothing cropped. A character sheet front view is ideal.

**Honest limits:** the back and sides are guessed by the model, so they are blurrier than the front; faces and hands are rough at gameplay distance and worse up close; fingers do not bend separately; long cloaks and skirts move as one sheet with the hips; very loose poses (arms at the sides, crossed legs) rig badly. It is good enough for a recognisable silhouette, outfit and colours, not for close-up cutscenes.

`custom/sellsword.png` is an example image made for this repository.

## Credits
- Engine: [three.js](https://threejs.org) (MIT)
- Textures and sky: [Poly Haven](https://polyhaven.com) (CC0)
- Characters and motion capture: Adobe Mixamo
- Voices: ElevenLabs
- Fonts: IM Fell English SC, Alegreya Sans (Google Fonts, OFL)
- Picture-to-3D: [TripoSR](https://github.com/VAST-AI-Research/TripoSR) by Tripo AI and Stability AI (MIT)
