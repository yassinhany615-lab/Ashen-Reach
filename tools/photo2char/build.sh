#!/bin/bash
# Turns the pictures listed in custom/characters.json into rigged, animated game characters and packs them into pak/custom.png.
#   custom/characters.json: [{"id":"rhea","name":"Rhea","image":"rhea.png","height":1.72}]
# Run tools/photo2char/setup.sh once first. Takes about a minute per character on a 4-core CPU.
# Best input: one character, full body, facing the camera, arms straight out to the sides (T-pose), plain background.
set -e
ROOT=$(cd "$(dirname "$0")/../.." && pwd);P2C=${P2C:-$HOME/.photo2char};OUT=$ROOT/mdl/custom;mkdir -p "$OUT"
[ -d "$ROOT/node_modules" ] || (cd "$ROOT" && npm install --no-audit --no-fund -q)
. "$P2C/venv/bin/activate"
cd "$ROOT"
ONLY=$1   # optional: rebuild just this id
python - "$ONLY" > "$OUT/list.txt" <<'PY'
import json,sys
for c in json.load(open('custom/characters.json')):
    if not sys.argv[1] or c['id']==sys.argv[1]: print(c['id'], c['image'], c.get('height',1.7))
PY
while read -r id img h; do
  echo "== $id ($img, ${h} m)"
  rm -rf "$OUT/tsr_$id"
  python "$P2C/TripoSR/run.py" "custom/$img" --device cpu --output-dir "$OUT/tsr_$id" --mc-resolution 256 --target-faces 24000 --bake-texture --texture-resolution 1024 2>&1 | grep -E "finished|Error" || true
  python tools/photo2char/prep.py "$OUT/tsr_$id/0/mesh.obj" "$OUT/${id}_static.glb" "$OUT/tsr_$id/0/texture.png" "$OUT/tsr_$id/0/input.png" "$OUT/tsr_$id/0/input_rgba.png"
  node tools/photo2char/rig.mjs "$OUT/${id}_static.glb" tools/photo2char/skeleton.json "$OUT/$id.glb" "$h"
done < "$OUT/list.txt"
cp custom/characters.json "$OUT/custom.json"
python - > "$OUT/files.txt" <<'PY'
import json
print(' '.join('mdl/custom/%s.glb'%c['id'] for c in json.load(open('custom/characters.json'))))
PY
mkdir -p pak && node tools/pack-png.mjs pak/custom.png $(cat "$OUT/files.txt") "$OUT/custom.json"
