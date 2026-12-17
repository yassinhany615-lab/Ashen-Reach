# Turns TripoSR's mesh.obj (with the CPU marching-cubes patch) into a Y-up, +Z-facing GLB with vertex colours.
# Usage: python prep.py mesh.obj out.glb [texture.png [input.png [input_rgba.png]]]
#   texture.png: TripoSR's baked atlas (--bake-texture); input.png: TripoSR's cleaned input, used to restore the picture's colours;
#   input_rgba.png: the cut-out picture, projected straight onto the surfaces that face the camera (sharp face and clothes)
import sys, numpy as np, trimesh
from PIL import Image


def project_picture(m, rgb, filled, path):
    """Paint the original picture onto the texels that the picture's camera can see, blended by how squarely they face it."""
    H, W = rgb.shape[:2]
    pic = np.asarray(Image.open(path).convert('RGBA')).astype(np.float32) / 255
    PH, PW = pic.shape[:2]
    V, F, UV = m.vertices, m.faces, m.visual.uv
    fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
    # 1. texel -> surface point: rasterise every triangle in UV space
    pos = np.zeros((H, W, 3), np.float32); nrm = np.zeros((H, W, 3), np.float32); hit = np.zeros((H, W), bool)
    tuv = np.stack([UV[F][..., 0] * W - .5, (1 - UV[F][..., 1]) * H - .5], -1)   # (faces, 3, 2) in pixel coords
    for f in range(len(F)):
        t = tuv[f]; x0, y0 = np.floor(t.min(0)).astype(int); x1, y1 = np.ceil(t.max(0)).astype(int)
        x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, W - 1), min(y1, H - 1)
        if x1 < x0 or y1 < y0: continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        d = (t[1, 1] - t[2, 1]) * (t[0, 0] - t[2, 0]) + (t[2, 0] - t[1, 0]) * (t[0, 1] - t[2, 1])
        if abs(d) < 1e-12: continue
        l0 = ((t[1, 1] - t[2, 1]) * (gx - t[2, 0]) + (t[2, 0] - t[1, 0]) * (gy - t[2, 1])) / d
        l1 = ((t[2, 1] - t[0, 1]) * (gx - t[2, 0]) + (t[0, 0] - t[2, 0]) * (gy - t[2, 1])) / d
        l2 = 1 - l0 - l1; ins = (l0 >= -.01) & (l1 >= -.01) & (l2 >= -.01)
        if not ins.any(): continue
        p = l0[ins, None] * V[F[f, 0]] + l1[ins, None] * V[F[f, 1]] + l2[ins, None] * V[F[f, 2]]
        pos[gy[ins], gx[ins]] = p; nrm[gy[ins], gx[ins]] = fn[f]; hit[gy[ins], gx[ins]] = True
    P, N = pos[hit], nrm[hit]
    alpha = pic[..., 3] > .5
    ys, xs = np.nonzero(alpha); abox = np.array([xs.min(), xs.max(), ys.min(), ys.max()], float)
    # 2. find the picture's camera: try each axis and mirror, keep the one whose silhouette matches the cut-out best
    cands = []
    for ax in range(3):
        for sgn in (1, -1):
            for up in [k for k in range(3) if k != ax]:
                rt = 3 - ax - up
                for mir in (1, -1):
                    dep = 1.9 - sgn * P[:, ax]
                    u = mir * P[:, rt] / dep; v = -P[:, up] / dep
                    # fit the projected box onto the cut-out's box (uniform scale by height)
                    sc = (abox[3] - abox[2]) / (v.max() - v.min())
                    px = (u - (u.min() + u.max()) / 2) * sc + (abox[0] + abox[1]) / 2
                    py = (v - v.min()) * sc + abox[2]
                    ix = np.clip(px.astype(int), 0, PW - 1); iy = np.clip(py.astype(int), 0, PH - 1)
                    sil = np.zeros((PH, PW), bool); sil[iy, ix] = True
                    iou = (sil & alpha).sum() / (sil | alpha).sum()
                    cands.append((iou, ax, sgn, up, rt, mir, px, py, dep))

    def weights(c):
        iou, ax, sgn, up, rt, mir, px, py, dep = c
        ix = np.clip(px.astype(int), 0, PW - 1); iy = np.clip(py.astype(int), 0, PH - 1)
        # visibility: nearest surface per picture pixel (z-buffer from the texel points, spread one pixel to close gaps)
        zb = np.full((PH, PW), np.inf, np.float32); np.minimum.at(zb, (iy, ix), dep)
        zz = zb.copy()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)): zz = np.minimum(zz, np.roll(zb, (dy, dx), (0, 1)))
        vis = dep <= zz[iy, ix] + .02
        view = np.zeros(3); view[ax] = sgn
        facing = np.abs(N @ view)
        return np.clip((facing - .25) / .45, 0, 1) * vis * alpha[iy, ix], ix, iy

    # front/back and left/right give the same silhouette for a symmetric pose: among the near-ties, trust colour agreement
    top = max(c[0] for c in cands)
    if top < .5:
        print('picture camera not found (silhouette match %.2f), skipping projection' % top); return rgb
    scored = []
    for c in cands:
        if c[0] < top - .03: continue
        w, ix, iy = weights(c); k = w > .5
        diff = np.abs(rgb[hit][k] - pic[iy[k], ix[k], :3]).mean() if k.any() else 9
        scored.append((diff, c))
    diff, c = min(scored, key=lambda x: x[0])
    iou, ax, sgn = c[0], c[1], c[2]
    print('picture camera: axis', ax, 'sign', sgn, 'mirror', c[5], 'silhouette match %.2f' % iou, 'colour difference %.3f' % diff, 'of', len(scored), 'candidates')
    w, ix, iy = weights(c)
    out = rgb[hit]
    out = out * (1 - w[:, None]) + pic[iy, ix, :3] * w[:, None]
    rgb = rgb.copy(); rgb[hit] = out
    print('  projected onto %.0f%% of the texture' % (100 * (w > .5).mean()))
    return rgb


m = trimesh.load(sys.argv[1], process=False)
if len(sys.argv) > 3:
    t = np.asarray(Image.open(sys.argv[3]).convert('RGBA')).astype(np.float32) / 255
    rgb, a = t[..., :3], t[..., 3] > 0
    # TripoSR's colours behave as linear light; glTF textures are sRGB, so encode them (otherwise everything is ~2.5x too dark)
    rgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * np.power(np.clip(rgb, 0, 1), 1 / 2.4) - .055)
    if len(sys.argv) > 4:
        # TripoSR washes colours out: match the texture's colour statistics to the character in the picture
        inp = np.asarray(Image.open(sys.argv[4]).convert('RGB')).astype(np.float32) / 255
        fg = np.abs(inp - .5).max(-1) > .03          # TripoSR composites the cut-out onto 50% grey
        src, ref = rgb[a], inp[fg]
        if len(ref) > 1000:
            out = (src - src.mean(0)) / (src.std(0) + 1e-4) * ref.std(0) + ref.mean(0)
            rgb[a] = np.clip(.25 * src + .75 * out, 0, 1)
    if len(sys.argv) > 5:
        rgb = project_picture(m, rgb, a, sys.argv[5])
    # pad each UV island outwards so filtering and mipmaps never pull in the empty black texels (dark seams)
    for _ in range(12):
        grown = a.copy(); acc = np.zeros_like(rgb); n = np.zeros(a.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sa = np.roll(a, (dy, dx), (0, 1)); sr = np.roll(rgb, (dy, dx), (0, 1))
            acc += sr * sa[..., None]; n += sa
        new = (~a) & (n > 0)
        rgb[new] = acc[new] / n[new][:, None]; a = a | new
    img = Image.fromarray((np.clip(rgb, 0, 1) * 255 + .5).astype(np.uint8), 'RGB')
    m.visual = trimesh.visual.TextureVisuals(uv=m.visual.uv, image=img)
v = m.vertices.copy()
m.vertices = np.stack([v[:, 1], v[:, 2], v[:, 0]], 1)   # TripoSR grid axes -> glTF (Y up, facing +Z like Mixamo)
# keep only the biggest connected piece (drops floating specks from the background)
# (connectivity is judged on a copy welded by position, so UV seams do not split the body into pieces)
w = trimesh.Trimesh(m.vertices.copy(), m.faces.copy(), process=False)
w.merge_vertices(merge_tex=True, merge_norm=True)
lab = trimesh.graph.connected_component_labels(w.face_adjacency, node_count=len(w.faces))
keep = lab == np.bincount(lab).argmax()
m.update_faces(keep)
m.remove_unreferenced_vertices()
# orient faces outward, judged once for the whole welded body (per-piece fixing flips UV islands inward)
w = trimesh.Trimesh(m.vertices.copy(), m.faces.copy(), process=False)
w.merge_vertices(merge_tex=True, merge_norm=True)
if w.volume < 0:
    m.invert()
print('faces', len(m.faces), 'vertices', len(m.vertices))
m.export(sys.argv[2])
