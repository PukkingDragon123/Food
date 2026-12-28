"""Rowan's things -> public/assets/models/dirt.glb
  Prop_RationTin  open box, paint worn off its corners; inside w x d x h in the tags. The lid is a sheet the game curls round the key (src/game/dirt.js)
  Prop_TinKey     bent wire with a slot; origin in the middle of the slot, the shaft lies along x
  Prop_TinMug     chipped enamel; origin under the foot, tags r (inside), floor, rim
  Hardtack, Shard_0..8 (one biscuit in pieces, each around its own middle, tag `at`), Crumb_0..4
run: blender -b --factory-startup --python tools/blender/build_dirt.py [-- quick] [look out.png]"""
import sys, os, bmesh, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from bakery import *
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; Q = 'quick' in A; WORK = f'{ROOT}/assets_src/dirt'; bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; rng = np.random.default_rng(3); random.seed(5)
W, D, H, T = .118, .084, .037, .0011
def loop(w, d, r, n=9):                                                         # corners first, so that every ring has the same count
    P = []
    for cx, cy, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        for i in range(n): a = math.radians(a0 + 90 * i / (n - 1)); P.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        nx = P[-1]; e = {0: (-w / 2 + r, d / 2), 90: (-w / 2, -d / 2 + r), 180: (w / 2 - r, -d / 2), 270: (w / 2, d / 2 - r)}[a0]
        for k in range(1, 8): P.append((nx[0] + (e[0] - nx[0]) * k / 8, nx[1] + (e[1] - nx[1]) * k / 8))
    return np.array(P)
def rings(name, prof): return grid(name, np.array([np.column_stack([loop(W - 2 * i, D - 2 * i, max(.0015, .0135 - i)), np.full(4 * 16, z)]) for i, z in prof]), True)
def named(m): return bpy.data.materials.new('T_' + m)
MAT = {k: named(k) for k in ('paint', 'bare', 'enamel', 'green', 'wire', 'bread')}
def put(o, m): o.data.materials.clear(); o.data.materials.append(MAT[m]); return o
flat = lambda i: (max(W, D) / 2 - .0002) if i is None else i
o1 = rings('t1', [(.040, .0004), (.012, .0004), (.0036, 0), (.0012, .0008), (0, .0026), (0, .0040), (.0004, .0052), (.0004, .0100), (0, .0112), (0, .0122), (.0004, .0134), (.0004, H - .0062), (0, H - .0050), (-.0009, H - .0034), (-.0011, H - .0016), (-.0006, H - .0003), (.0002, H)])
o2 = rings('t2', [(.0002, H), (T, H - .0008), (T + .0002, H - .0060), (T + .0002, .0040), (T + .0016, .0018), (.012, .0014), (.040, .0014)])
def cap(o, i0):                                                                  # close the floor
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table(); bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary and all((v.co.z < .003) for v in e.verts)], sides=0); bm.to_mesh(o.data); bm.free(); return o
v = co(o1); d = .00055 * lump(v, 22, 3) * S_(v[:, 2], .004, .012); n = v.copy(); n[:, 2] = 0; n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9
for o in (o1, o2):                                                               # it has been dropped
    p = co(o); q = p.copy(); q[:, 2] = 0; q /= np.linalg.norm(q, axis=1, keepdims=True) + 1e-9; k = (.0009 * lump(p, 17, 3) - .0024 * np.exp(-((p[:, 0] - .040) ** 2 + (p[:, 1] + .042) ** 2 + (p[:, 2] - .021) ** 2) / .00012)) * S_(p[:, 2], .003, .012) * (1 - S_(p[:, 2], H - .010, H - .004)); o.data.vertices.foreach_set('co', (p + q * k[:, None]).ravel().astype(f32))
tin = join('Tin_Body', [put(cap(o1, 0), 'paint'), put(cap(o2, 0), 'bare')])
# the key: a loop of wire, a shaft, a slot at the end
a = np.linspace(0, 2 * math.pi, 28); ring = [(.034 + .0085 * math.cos(t), .0085 * math.sin(t), 0) for t in a]; k1 = tube('k1', ring, .00135, 8, cap=False); k2 = tube('k2', [(.0256, 0, 0), (.020, 0, 0), (.004, 0, 0), (-.026, 0, 0)], .00150, 10); key = join('Key', [put(k1, 'wire'), put(k2, 'wire')])
# the mug
RI, RIM = .0355, .0640; prof = [(.0002, .0013), (.026, .0013), (.0315, .0002), (.0345, .0008), (.0364, .0030), (.0371, .0070), (.0374, .020), (.0376, .045), (.0379, .0590), (.0391, .0622), (.0399, .0636), (.0398, .0648), (.0388, .0652), (.0376, .0644), (.0366, .0618), (RI + .0004, .0560), (RI, .030), (RI - .0002, .0085), (RI - .0022, .0042), (RI - .0060, .0028), (.012, .0026), (.0002, .0026)]
m1 = lathe('m1', prof, 72); fz = np.array([sum(p[1] for p in (m1.data.vertices[i].co.zz for i in f.vertices)) / len(f.vertices) if 0 else np.mean([m1.data.vertices[i].co.z for i in f.vertices]) for f in m1.data.polygons]); m1.data.materials.append(MAT['enamel']); m1.data.materials.append(MAT['green']); [setattr(f, 'material_index', int(z > .0612)) for f, z in zip(m1.data.polygons, fz)]
hp = [(.0365, 0, .0520), (.0440, 0, .0545), (.0530, 0, .0530), (.0588, 0, .0460), (.0596, 0, .0350), (.0560, 0, .0245), (.0480, 0, .0170), (.0400, 0, .0130), (.0366, 0, .0118)]; hp = np.array([[np.interp(t, range(len(hp)), [p[c] for p in hp]) for c in range(3)] for t in np.linspace(0, len(hp) - 1, 40)]); hp = np.array([hp[max(0, i - 2):i + 3].mean(0) if 1 < i < 38 else hp[i] for i in range(40)]); m2 = tube('m2', hp, .0021, 14, 2.5); put(m2, 'green'); mug = join('Mug', [m1, m2])
# hardtack: a small tile with a crimped edge and sixteen holes
BW, BD, BH = .0500, .0340, .0076
def biscuit():
    nx, ny = 101, 69; x, y = np.meshgrid(np.linspace(-1, 1, nx), np.linspace(-1, 1, ny)); ed = np.maximum(abs(x) ** 9, abs(y) ** 7); sq = lambda s: np.sqrt(np.clip(1 - s, 0, 1)); cr = 1 + .012 * np.sin(np.arctan2(y, x) * 0 + (x + y) * 34) * S_(np.maximum(abs(x), abs(y)), .86, 1); hx = np.abs(((x * .5 + .5) * 4) % 1 - .5) * 2 * BW / 8; hy = np.abs(((y * .5 + .5) * 3) % 1 - .5) * 2 * BD / 6; hole = np.exp(-(((1 - 0) * (hx)) ** 2 + hy ** 2) / .0000016)
    P = np.stack([x * BW / 2 * cr, y * BD / 2 * cr, np.zeros_like(x)], -1); b = .00055 * lump(P.reshape(-1, 3), 60, 2).reshape(x.shape); top = BH / 2 * (.62 + .38 * sq(ed)) + b * (1 - S_(ed, .7, 1)) - hole * .0042 - .0012 * S_(np.maximum(abs(x), abs(y)), .90, .94) * (1 - S_(np.maximum(abs(x), abs(y)), .94, .98)); bot = -BH / 2 * (.70 + .30 * sq(ed)) + b * .5 + hole * .0016
    U = P.copy(); U[..., 2] = top; L = P.copy(); L[..., 2] = bot; n = nx * ny; f = []
    for j in range(ny - 1):
        for i in range(nx - 1): q = j * nx + i; f += [(q, q + 1, q + nx + 1, q + nx), (n + q, n + q + nx, n + q + nx + 1, n + q + 1)]
    rim = [i for i in range(nx)] + [j * nx + nx - 1 for j in range(1, ny)] + [(ny - 1) * nx + i for i in range(nx - 2, -1, -1)] + [j * nx for j in range(ny - 2, 0, -1)]
    f += [(rim[i], n + rim[i], n + rim[(i + 1) % len(rim)], rim[(i + 1) % len(rim)]) for i in range(len(rim))]; return make('Hardtack', np.vstack([U.reshape(-1, 3), L.reshape(-1, 3)]), f)
def outward(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o
bis = put(outward(biscuit()), 'bread')
# one biscuit in nine pieces: cut by the planes half way between nine points, the cuts rough
seeds = np.array([[-.018, -.010], [-.017, .009], [-.006, -.002], [-.004, .013], [.004, -.012], [.007, .004], [.016, -.007], [.019, .010], [-.010, -.015]]) + rng.normal(size=(9, 2)) * .0014; shards = []
for i, s in enumerate(seeds):
    bm = bmesh.new(); bm.from_mesh(bis.data)
    for j, t in enumerate(seeds):
        if j == i: continue
        nrm = Vector((t[0] - s[0], t[1] - s[1], (rng.random() - .5) * .006)).normalized(); mid = Vector(((s[0] + t[0]) / 2, (s[1] + t[1]) / 2, 0)); r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=mid, plane_no=nrm, clear_outer=True); eg = [e for e in bm.edges if e.is_boundary]
        if eg: g = bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=eg)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(f'Shard_{i}'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(f'Shard_{i}', me); S.collection.objects.link(o)
    if len(me.vertices) < 8: print('EMPTY', i); continue
    mod(o, 'DECIMATE', ratio=.16); p = co(o); c = p.mean(0); o.data.vertices.foreach_set('co', (p - c).ravel().astype(f32)); o['at'] = [float(c[0]), float(c[2]), float(-c[1])]; put(o, 'bread'); shards.append(o)
mod(bis, 'DECIMATE', ratio=.20)
crumbs = []
for i in range(5):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1); o = bpy.context.object; o.name = f'Crumb_{i}'; p = co(o); q = p * (1 + .55 * lump(p, .42, i + 1) + .25 * lump(p, 1.1, i + 9))[:, None]; q *= np.array([1, .82 + .2 * rng.random(), .62 + .25 * rng.random()]); o.data.vertices.foreach_set('co', (q * .5).ravel().astype(f32)); mod(o, 'DECIMATE', ratio=.55); put(o, 'bread'); crumbs.append(o)
for o in S.objects:
    for f in o.data.polygons: f.use_smooth = True
def unwrap(L, m=.004):
    bpy.ops.object.select_all(action='DESELECT')
    for o in L: o.select_set(True); [o.data.uv_layers.remove(l) for l in list(o.data.uv_layers)]; o.data.uv_layers.new(name='a')
    bpy.context.view_layer.objects.active = L[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.1, island_margin=m, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
def setup(mat):
    k = mat.name[2:].split('.')[0]; n = M(mat, ao=.007)
    if k in ('paint', 'bare', 'wire'):
        steel = metal(n, (.30, .285, .25), (.46, .44, .40), (.13, .09, .055), (.66, .64, .58), (.36, .62), .55 if k != 'bare' else .22)
        if k != 'paint': return steel
        c = n.mix(n.ramp(n.big_, .3, .72), (.082, .092, .034), (.118, .127, .050)); c = n.times(c, n.mid, .8, 1.15); xyz = n.add('SeparateXYZ', i={0: n.co}); u = n.add('MapRange', i={0: xyz.outputs[0], 1: -.046, 2: .046, 3: 0., 4: 1.}).outputs[0]; v = n.add('MapRange', i={0: xyz.outputs[2], 1: .0135, 2: .0320, 3: 0., 4: 1.}).outputs[0]
        im = bpy.data.images.load(f'{WORK}/side.png', check_existing=True); im.colorspace_settings.name = 'Non-Color'; t = n.add('TexImage', image=im, extension='CLIP', i={'Vector': n.add('CombineXYZ', i={0: u, 1: v}).outputs[0]}).outputs[0]; front = n.ramp(n.add('SeparateXYZ', i={0: n.add('NewGeometry').outputs['Normal']}).outputs[1], -.55, -.8); ink = n.mul(n.mul(n.add('RGBToBW', i={0: t}).outputs[0], front), n.ramp(n.fine, .30, .44)); c = n.mix(n.mul(ink, .9), c, (.60, .52, .30))
        chip = n.big(n.mul(n.edge, n.ramp(n.mid, .34, .52)), n.ramp(n.noise(34, 8, .72, .8), .655, .685)); return n.mix(chip, c, steel[0]), n.f(chip, .66, steel[1]), n.f(chip, 0., steel[2]), n.bump(n.sum(n.mul(chip, -1.2), n.mul(n.fine, .2)), .0004, .6)
    if k in ('enamel', 'green'):
        a, b = ((.720, .680, .560), (.800, .765, .650)) if k == 'enamel' else ((.030, .072, .052), (.044, .098, .070)); c = n.mix(n.ramp(n.big_, .3, .7), a, b); c = n.mix(n.mul(n.dirt, .55), c, tuple(x * .55 for x in a)); sp = n.ramp(n.noise(210, 2, .5), .70, .74); c = n.mix(n.mul(sp, .5), c, (.20, .19, .17))
        w = n.noise(48, 7, .7, .6); ch = n.big(n.ramp(w, .672, .682), n.mul(n.edge, n.ramp(w, .54, .57))); halo = n.big(n.ramp(w, .650, .680), n.mul(n.edge, n.ramp(w, .50, .57))); c = n.mix(n.mul(halo, .55), c, (.30, .15, .065)); c = n.mix(ch, c, n.mix(n.ramp(n.fine, .3, .7), (.028, .022, .020), (.085, .048, .030))); return c, n.f(ch, .34, .82), 0., n.bump(n.sum(n.mul(ch, -1.), n.mul(n.big_, .25)), .0006, .7)
    c = n.mix(n.ramp(n.big_, .3, .72), (.560, .335, .130), (.700, .455, .200)); c = n.times(c, n.noise(90, 6, .7), .72, 1.2); c = n.mix(n.mul(n.ramp(n.noise(160, 5, .7), .56, .66), .7), c, (.330, .160, .050)); c = n.mix(n.mul(n.edge, .55), c, (.400, .205, .070)); c = n.mix(n.mul(n.dirt, .75), c, (.250, .115, .036)); return c, .9, 0., n.bump(n.sum(n.mul(n.noise(120, 6, .75), 1.), n.mul(n.fine, .5)), .0006, .8)
L1 = [tin, key, mug]; L2 = [bis, *shards, *crumbs]
for i, o in enumerate(L2): o.location = (.3 + .06 * (i % 5), .06 * (i // 5), 0) if i < 10 else (.3 + 2.2 * (i - 9), 3, 0)
mug.location = (.2, 0, 0); key.location = (0, .2, 0); bpy.context.view_layer.update()
unwrap(L1); unwrap(L2, .006); m1 = bake(L1, 'DIRT', 512 if Q else 1536, setup, WORK, 4 if Q else 14); m2 = bake(L2, 'BREAD', 512 if Q else 1024, setup, WORK, 4 if Q else 10)
for t, c in (('base', (.60, .38, .16)), ('orm', (1, .9, 0)), ('nor', (.5, .5, 1))):                     # slivers thinner than a texel never got baked: bread, not black
    im = bpy.data.images[f'BREAD_{t}']; a = np.empty(len(im.pixels), f32); im.pixels.foreach_get(a); a = a.reshape(-1, 4); bad = a[:, :3].max(1) < .02 if t != 'orm' else a[:, 1] < .5; a[bad, :3] = c; im.pixels.foreach_set(a.ravel()); im.update(); im.save()
for o in S.objects: o.location = (0, 0, 0)
def prop(name, ch, **t):
    r = bpy.data.objects.new('Prop_' + name, None); S.collection.objects.link(r); ch.parent = r
    for k, v in t.items(): r[k] = v
prop('RationTin', tin, w=W - 2 * T, d=D - 2 * T, h=H, floor=.0014); prop('TinKey', key); prop('TinMug', mug, r=RI, floor=.0027, rim=RIM); print('SHARDS', len(shards), 'TRIS', {o.name: len(o.data.polygons) for o in S.objects if o.type == 'MESH'})
out(f'{ROOT}/public/assets/models/dirt.glb', True)
if 'look' in A:
    pth = A[A.index('look') + 1]; mug.parent.location = (.115, .01, 0); key.parent.location = (.03, -.085, .001); bis.location = (.0, 0, .036)
    for i, o in enumerate(shards): o.location = (-.12 + o['at'][0] * 1.5, -.02 - o['at'][2] * 1.5, .004)
    for i, o in enumerate(crumbs): o.scale = (.008,) * 3; o.location = (-.13 + .016 * i, -.07, .003)
    bpy.ops.mesh.primitive_plane_add(size=2); bpy.context.object.data.materials.append(plain('fl', (.30, .22, .15))); w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .60, .72, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
    l = bpy.data.lights.new('k', 'AREA'); l.energy = 6; l.size = .3; l.color = (1, .86, .68); lo = bpy.data.objects.new('k', l); S.collection.objects.link(lo); lo.location = (-.4, -.3, .5); lo.rotation_euler = (Vector((0, 0, 0)) - lo.location).to_track_quat('-Z', 'Y').to_euler(); c = bpy.data.cameras.new('c'); c.lens = 50; ca = bpy.data.objects.new('c', c); S.collection.objects.link(ca); ca.location = (.06, -.42, .30); ca.rotation_euler = (Vector((.01, -.01, .012)) - ca.location).to_track_quat('-Z', 'Y').to_euler(); S.camera = ca
    S.render.resolution_x, S.render.resolution_y = 1200, 750; S.cycles.samples = 40; S.cycles.use_denoising = True; S.view_settings.view_transform = 'AgX'; S.render.filepath = pth; bpy.ops.render.render(write_still=True)
