"""The three shopkeepers, thinned out and packed -> public/assets/models/keeper_<who>.glb   (sculpt: tools/make_keepers.py; +y up, +z forward)
  Head, Arms: hair on skin.  _FUR length / 0.16, _COMB direction (w: open to the sky), _PAL + _PAM markings (pink, shade / 2, wet), _RIG
  Cloth: _CLO (layer / 8, open to the sky, distance to its edge, dust), _WEV thread directions / 2 m, _RIG      Lids: _SHUT, _LID     Bits: _RIG, _CLO.x = which
  the scene's extras: where he bends
Blender thins the meshes (much at the back, little in the face); the file is written here, with small numbers where small numbers will do.
run: blender -b --factory-startup --python tools/blender/build_keepers.py [-- rabbit bear monkey]
"""
import bpy, os, sys, json, struct
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); S = os.path.join(ROOT, 'assets_src/keepers/'); f32 = np.float32
TRIS = dict(rabbit=dict(head=50000, arms=17000, cloth=44000, lids=3840, bits=5000), bear=dict(head=44000, arms=12000, cloth=52000, lids=3840, bits=8000), monkey=dict(head=56000, arms=22000, cloth=38000, lids=3840, bits=3000))

def thin(d, tris, care):
    """fewer triangles, the same shape; every number on a point goes along. care: 0 (let go) .. 1 (keep)"""
    v, f = d['v'], d['f']; a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; f = f if np.mean(np.sum(np.cross(b - a, c - a) * d['n'][f[:, 0]], -1)) > 0 else f[:, ::-1]
    if tris >= len(f): return dict(d, f=f)
    me = bpy.data.meshes.new('m'); me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype(f32).ravel()); me.loops.add(f.size); me.loops.foreach_set('vertex_index', f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start', np.arange(0, f.size, 3, dtype=np.int32)); me.update(calc_edges=True); names = {}
    for k, x in d.items():
        if k in 'vf': continue
        x = x.reshape(len(v), -1).astype(f32); names[k] = (x.shape[1], d[k].ndim)
        for i in range(x.shape[1]): me.attributes.new(f'{k}{i}', 'FLOAT', 'POINT').data.foreach_set('value', np.ascontiguousarray(x[:, i]))
    o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o; g = o.vertex_groups.new(name='w'); q = np.round(np.clip(1.0 - care, 0.02, 1) * 20).astype(int)
    for k in np.unique(q): g.add(np.where(q == k)[0].tolist(), max(k, 0.4) / 20, 'REPLACE')
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = tris / len(f); m.vertex_group = 'w'; m.vertex_group_factor = 1.0; m.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d'); me = o.data; me.calc_loop_triangles(); n = len(me.vertices); r = {}; b = np.zeros(n * 3, f32); me.vertices.foreach_get('co', b); r['v'] = b.reshape(-1, 3).copy(); t = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', t); r['f'] = t.reshape(-1, 3)
    for k, (w, nd) in names.items():
        x = np.zeros((n, w), f32)
        for i in range(w): b = np.zeros(n, f32); me.attributes[f'{k}{i}'].data.foreach_get('value', b); x[:, i] = b
        r[k] = x[:, 0] if nd == 1 else x
    bpy.data.objects.remove(o); r['n'] /= np.maximum(np.linalg.norm(r['n'], axis=-1, keepdims=True), 1e-6); return r

class Glb:
    def __init__(s): s.j = dict(asset=dict(version='2.0', generator='build_keepers.py'), extensionsUsed=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[{}]); s.b = bytearray()
    def view(s, x, ctype, kind, norm=False, target=34962, stride=None, **k):
        s.b += b'\0' * (-len(s.b) % 4); s.j['bufferViews'].append(dict(buffer=0, byteOffset=len(s.b), byteLength=x.nbytes, target=target, **(dict(byteStride=stride) if stride else {}))); s.b += np.ascontiguousarray(x).tobytes(); s.j['accessors'].append(dict(bufferView=len(s.j['bufferViews']) - 1, componentType=ctype, count=x.size if kind == 'SCALAR' else len(x), type=kind, **(dict(normalized=True) if norm else {}), **k)); return len(s.j['accessors']) - 1
    def mesh(s, name, d):
        i8 = lambda x: np.round(np.clip(x, -1, 1) * 127).astype(np.int8); u8 = lambda x: np.round(np.clip(x, 0, 1) * 255).astype(np.uint8); n = len(d['v']); pad = lambda x, w=0: np.c_[x, np.full(n, w, f32)]; z = np.zeros(n, f32); V = d['v'].astype('<f4'); A = dict(POSITION=s.view(V, 5126, 'VEC3', min=V.min(0).tolist(), max=V.max(0).tolist()), NORMAL=s.view(i8(pad(d['n'])), 5120, 'VEC3', True, stride=4))
        if 'fur' in d: A |= dict(_FUR=s.view(np.round(np.clip(np.c_[d['fur'] / 0.16, d.get('bare', z)], 0, 1) * 65535).astype('<u2'), 5123, 'VEC2', True), _COMB=s.view(i8(np.c_[d['comb'], d['ao']]), 5120, 'VEC4', True), _PAL=s.view(u8(d['c'][:, :4]), 5121, 'VEC4', True), _PAM=s.view(u8(np.c_[d['c'][:, 4], d['c'][:, 5] / 2, d['wet'], z]), 5121, 'VEC4', True))
        if 'rig' in d: A['_RIG'] = s.view(u8(d['rig']), 5121, 'VEC4', True)
        if 'wev' in d: A |= dict(_CLO=s.view(u8(np.c_[d['k'] / 8, d['ao'], d['edge'], d['dust']]), 5121, 'VEC4', True), _WEV=s.view(np.round(np.clip(d['wev'] / 2, -1, 1) * 32767).astype('<i2'), 5122, 'VEC2', True))
        elif 'k' in d: A['_CLO'] = s.view(u8(np.c_[d['k'] / 8, z, z, z]), 5121, 'VEC4', True)
        if 'shut' in d: A |= dict(_SHUT=s.view(d['shut'].astype('<f4'), 5126, 'VEC3'), _LID=s.view(u8(d['lid']), 5121, 'VEC4', True))
        f = d['f'].astype('<u2' if n < 65535 else '<u4'); ix = s.view(f.ravel(), 5123 if n < 65535 else 5125, 'SCALAR', target=34963); s.j['meshes'].append(dict(name=name, primitives=[dict(attributes=A, indices=ix)])); s.j['nodes'].append(dict(name=name, mesh=len(s.j['meshes']) - 1)); s.j['scenes'][0]['nodes'].append(len(s.j['nodes']) - 1)
    def write(s, path, extras):
        s.b += b'\0' * (-len(s.b) % 4); s.j['scenes'][0]['extras'] = extras; s.j['buffers'][0]['byteLength'] = len(s.b); j = json.dumps(s.j, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
        open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(s.b)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(s.b), b'BIN\0') + bytes(s.b)); return os.path.getsize(path)

A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for who in A or TRIS:
    g, tot, R = Glb(), 0, json.load(open(S + who + '.json'))
    for part, tris in TRIS[who].items():
        d = dict(np.load(f'{S}{who}_{part}.npz')); v = d['v']; sm = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1); care = 0.30 + 0.35 * sm(d['n'][:, 2], -0.3, 0.4)
        if part == 'head': e = np.array(R['eye']); care = 0.15 + 0.80 * sm(v[:, 2] - R['neck'][2], 0.02, 0.10) * sm(v[:, 1], R['neck'][1] - 0.05, R['neck'][1])
        if part == 'lids': care = 0 * care + 1
        d = thin(d, tris, care); tot += len(d['f']); g.mesh(part.capitalize(), d); print(who, part, len(d['f']), flush=True)
    print('KEEPER', who, tot, 'triangles', g.write(os.path.join(ROOT, f'public/assets/models/keeper_{who}.glb'), R) // 1024, 'KB', flush=True)
