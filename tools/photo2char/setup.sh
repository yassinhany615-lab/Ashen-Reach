#!/bin/bash
# One-time setup for turning character pictures into game characters (CPU only, no GPU or Mixamo account needed).
# Installs into $P2C (default ~/.photo2char): a Python venv with PyTorch, TripoSR (MIT licence, Tripo AI and Stability AI)
# patched to run on CPU, and Mesa's software OpenGL for texture baking. About 4 GB of downloads.
set -e
P2C=${P2C:-$HOME/.photo2char};mkdir -p "$P2C";cd "$P2C"
command -v apt-get >/dev/null && (apt-get install -y -q libegl1 libegl-mesa0 libgl1-mesa-dri >/dev/null 2>&1 || (apt-get update -q >/dev/null && apt-get install -y -q libegl1 libegl-mesa0 libgl1-mesa-dri >/dev/null)) || true
[ -d venv ] || python3 -m venv venv
. venv/bin/activate
pip install -q --upgrade pip
pip install -q torch torchvision omegaconf einops "transformers<4.46" trimesh "rembg[cpu]" onnxruntime huggingface-hub scikit-image xatlas pillow moderngl imageio fast_simplification
[ -d TripoSR ] || git clone -q https://github.com/VAST-AI-Research/TripoSR.git
cd TripoSR
# CPU marching cubes (torchmcubes needs a compiler toolchain and CUDA for speed) and headless OpenGL for baking
python - <<'PY'
p='tsr/models/isosurface.py';s=open(p).read()
if 'skimage' not in s:
    s=s.replace("from torchmcubes import marching_cubes","from skimage import measure\n\n\ndef marching_cubes(vol, level):\n    v, f, _, _ = measure.marching_cubes(vol.cpu().numpy(), level)\n    return torch.from_numpy(v.copy()).float(), torch.from_numpy(f.astype('int64').copy())")
    s=s.replace('''        try:
            v_pos, t_pos_idx = self.mc_func(level.detach(), 0.0)
        except AttributeError:
            print("torchmcubes was not compiled with CUDA support, use CPU version instead.")
            v_pos, t_pos_idx = self.mc_func(level.detach().cpu(), 0.0)
        v_pos = v_pos[..., [2, 1, 0]]''','''        v_pos, t_pos_idx = self.mc_func(level.detach().cpu(), 0.0)''')
    open(p,'w').write(s)
p='run.py';s=open(p).read()
if 'target_faces' not in s:
    s=s.replace('''    meshes = model.extract_mesh(scene_codes, not args.bake_texture, resolution=args.mc_resolution)''','''    meshes = model.extract_mesh(scene_codes, not args.bake_texture, resolution=args.mc_resolution)
    if args.target_faces and len(meshes[0].faces) > args.target_faces:
        meshes[0] = meshes[0].simplify_quadric_decimation(face_count=args.target_faces)''')
    s=s.replace('''parser.add_argument(
    "--bake-texture",''','''parser.add_argument("--target-faces", default=0, type=int)
parser.add_argument(
    "--bake-texture",''')
    open(p,'w').write(s)
if 'input_rgba' not in s:
    s=s.replace('''        image = resize_foreground(image, args.foreground_ratio)
        image = np.array(image).astype(np.float32) / 255.0''','''        image = resize_foreground(image, args.foreground_ratio)
        os.makedirs(os.path.join(output_dir, str(i)), exist_ok=True)
        image.save(os.path.join(output_dir, str(i), "input_rgba.png"))
        image = np.array(image).astype(np.float32) / 255.0''')
    open('run.py','w').write(s)
p='tsr/bake_texture.py';s=open(p).read()
s=s.replace("moderngl.create_context(standalone=True)","moderngl.create_context(standalone=True, backend='egl')")
open(p,'w').write(s)
PY
python -c "import tsr.system, moderngl; moderngl.create_context(standalone=True, backend='egl'); print('photo2char ready in $P2C')"
