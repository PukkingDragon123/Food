"""The light of the flat with nothing in it: where a thing is taken away, the wall and the floor behind it get this light instead of the shadow it left.
python3 scripts/art/bare.py <room with _THG.glb from things.py> <day|night> [--size 2048 --samples 96] -> art/bare_<day|night>.webp"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__)); from kit import *; import numpy as np, json, lamps, time, bmesh
from PIL import Image
arg = lambda k, d: type(d)(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
N, SPP, WHEN = arg('--size', 2048), arg('--samples', 96), sys.argv[2]; fresh(); S = scene(1240, 550, 40, False, look='None', view='Standard'); T0 = time.time(); bpy.ops.import_scene.gltf(filepath=sys.argv[1]); room = next(o for o in S.objects if o.type == 'MESH' and o.name.startswith('room')); [bpy.data.objects.remove(o) for o in list(S.objects) if o.type == 'MESH' and o != room]
parts = [p['id'] for p in json.load(open(os.path.join(ROOT, 'shared/parts.json')))]; stay = {parts.index(k) + 1 for k in ('lamp1', 'lamp2', 'fairy')}
def only(o, f):
    b = bmesh.new(); b.from_mesh(o.data); l = b.verts.layers.float['_THG']; bmesh.ops.delete(b, geom=[v for v in b.verts if not f(round(v[l]))], context='VERTS'); b.to_mesh(o.data); b.free()
lit = room.copy(); lit.data = room.data.copy(); S.collection.objects.link(lit); only(lit, lambda t: t in stay); only(room, lambda t: t == 0); print('shell', len(room.data.polygons), 'lamps', len(lit.data.polygons), [u.name for u in room.data.uv_layers])
im = bpy.data.images.new('light', N, N, float_buffer=True, alpha=False); room.data.uv_layers.active = room.data.uv_layers[1]
for m in {q for o in (room, lit) for q in o.data.materials if q}:
    t = m.node_tree
    for p in [n for n in t.nodes if n.type == 'BSDF_PRINCIPLED']:
        for k in ('Metallic', 'Transmission Weight', 'Coat Weight', 'Sheen Weight', 'Subsurface Weight'): q = p.inputs[k]; [t.links.remove(l) for l in list(q.links)]; q.default_value = 0
        if not p.inputs['Alpha'].is_linked: p.inputs['Alpha'].default_value = 1
    n = t.nodes.new('ShaderNodeTexImage'); n.image = im; [setattr(x, 'select', False) for x in t.nodes]; n.select = True; t.nodes.active = n
lamps.lights(S, WHEN == 'night')
S.cycles.samples = SPP; S.cycles.use_denoising = False; S.render.bake.use_pass_direct = S.render.bake.use_pass_indirect = True; S.render.bake.use_pass_color = False; S.render.bake.margin = 0; bpy.ops.object.select_all(action='DESELECT'); room.select_set(True); bpy.context.view_layer.objects.active = room; bpy.ops.object.bake(type='DIFFUSE', use_clear=True); print('baked', round(time.time() - T0), 's', flush=True)
a = np.empty(N * N * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(N, N, 4)[::-1, :, :3]
def denoise(a):
    """The same cleaning as in flat.py: bleeds the light past the seams, then takes the grain out."""
    import cv2, oidn
    m = a.sum(2) > 0; k = np.ones((3, 3), np.uint8); f = a.astype(np.float32).copy()
    for _ in range(8): b = cv2.blur(np.where(m[..., None], f, 0), (3, 3)); w = cv2.blur(m.astype(np.float32), (3, 3)); f = np.where(m[..., None], f, b / np.maximum(w, 1e-4)[..., None]); m = cv2.dilate(m.astype(np.uint8), k) > 0
    f = np.ascontiguousarray(f, np.float32); out = np.zeros_like(f); d = oidn.NewDevice(); oidn.CommitDevice(d); t = oidn.NewFilter(d, 'RTLightmap'); oidn.SetSharedFilterImage(t, 'color', f, oidn.FORMAT_FLOAT3, f.shape[1], f.shape[0]); oidn.SetSharedFilterImage(t, 'output', out, oidn.FORMAT_FLOAT3, f.shape[1], f.shape[0]); oidn.CommitFilter(t); oidn.ExecuteFilter(t); oidn.ReleaseFilter(t); oidn.ReleaseDevice(d); return out if out.mean() > 0 else f
raw = a.sum(2) > 0; a = denoise(a); v = np.clip(a / 4, 0, 1); v = np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055); v = (v * 255 + .5).astype(np.uint8); Image.fromarray(v).save(os.path.join(ROOT, 'art', f'bare_{WHEN}.webp'), quality=90, method=5)
old = np.asarray(Image.open(os.path.join(ROOT, 'art', f'light_{WHEN}.webp')).convert('RGB').resize((N, N), Image.BOX), float); r = v[raw].astype(float) / np.maximum(old[raw], 1); print(WHEN, 'covered', round(raw.mean(), 3), 'new/old, middle half', np.percentile(r, [10, 25, 50, 75, 90]).round(2), flush=True)
