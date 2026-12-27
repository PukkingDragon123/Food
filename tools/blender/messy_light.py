# (run inside build_messy.py) the heap again out of light furniture, the light in it, and everything the game wants to know about it
import bmesh
LM, DENS, SHELL_PX, HOT = 4096, 98., 1500, 5.0                                                # lightmap: size, texels a metre, the room's own square, brightest value
def atlas_mat():
    m = bpy.data.materials.new('A_Atlas'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; uv = t.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'AT'; pic = {}
    for q in 'cnr': i = pic[q] = t.nodes.new('ShaderNodeTexImage'); i.image = bpy.data.images.load(f'{OUT}/atlas_{q}.png'); i.image.colorspace_settings.name = 'sRGB' if q == 'c' else 'Non-Color'; t.links.new(uv.outputs[0], i.inputs[0])
    t.links.new(pic['c'].outputs[0], b.inputs['Base Color']); s = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(pic['r'].outputs[0], s.inputs[0]); t.links.new(s.outputs[1], b.inputs['Roughness'])
    if WHAT == 'look': t.links.new(s.outputs[2], b.inputs['Metallic'])
    n = t.nodes.new('ShaderNodeNormalMap'); n.uv_map = 'AT'; t.links.new(pic['n'].outputs[0], n.inputs[1]); t.links.new(n.outputs[0], b.inputs['Normal']); return m
def small_scene():
    """one object for the whole heap (AT: the furniture's picture, LM: its place in the light), one for the room"""
    order = json.load(open(f'{OUT}/order.json')); put = [(d['id'], np.array(d['m']).reshape(4, 4)) for d in json.load(open(f'{OUT}/heap.json'))]; Z = {i: dict(np.load(f'{OUT}/low/{i}.npz')) for i in {i for i, _ in put}}; info = {}
    for i, z in Z.items(): p, u = z['p'], z['uv']; A = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1).sum() / 2; d, e = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]; info[i] = (A, max(.05, float(np.abs(d[:, 0] * e[:, 1] - d[:, 1] * e[:, 0]).sum() / 2)))
    size = [int(np.clip(math.sqrt(info[i][0] / info[i][1]) * DENS, 128, 440)) for i, _ in put]; rect = [None] * len(put); x, y, row = SHELL_PX, 0, 0                          # shelves, biggest first, round the room's square
    for k in sorted(range(len(put)), key=lambda k: -size[k]):
        s = size[k]
        if x + s > LM: y += row; row = 0; x = SHELL_PX if y < SHELL_PX else 0
        rect[k] = (x, y, s); x += s; row = max(row, s)
    say('light squares', len(put), 'filled to', y + row, 'of', LM); assert y + row <= LM
    P, AT, LU, own = [], [], [], []
    for k, (i, m) in enumerate(put): z = Z[i]; qx, qy, qs = order[i]; P.append(z['p'] @ m[:3, :3].T + m[:3, 3]); u = z['uv']; AT.append(np.stack([qx + u[..., 0] * qs, 1 - (qy + (1 - u[..., 1]) * qs)], -1)); a, b, s = rect[k]; LU.append(np.stack([(a + 1 + u[..., 0] * (s - 2)) / LM, (b + 1 + u[..., 1] * (s - 2)) / LM], -1)); own.append(np.full(len(z['p']), k))
    P, AT, LU, own = map(np.concatenate, (P, AT, LU, own)); me = bpy.data.meshes.new('Heap'); n = len(P); me.vertices.add(n * 3); me.vertices.foreach_set('co', P.astype('f4').ravel()); me.loops.add(n * 3); me.loops.foreach_set('vertex_index', np.arange(n * 3, dtype='i4')); me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * 3, 3, dtype='i4')); me.update(calc_edges=True)
    for nm, u in (('AT', AT), ('LM', LU)): me.uv_layers.new(name=nm).data.foreach_set('uv', u.astype('f4').ravel())
    N = np.concatenate([Z[i]['n'] @ np.linalg.inv(m[:3, :3]) for i, m in put]); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-9; me.normals_split_custom_set(N.reshape(-1, 3).tolist()); me.materials.append(atlas_mat()); H = bpy.data.objects.new('Heap', me); bpy.context.scene.collection.objects.link(H)
    global load; load = lambda ids: None; O = {i: Z[i]['p'].reshape(-1, 3) for i in Z}; shell(); lamps = lights_small(put, O)
    dg = bpy.context.evaluated_depsgraph_get(); bpy.ops.object.select_all(action='DESELECT')
    for o in SHELL: o.select_set(True)
    bpy.context.view_layer.objects.active = SHELL[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); R_ = bpy.context.view_layer.objects.active; R_.name = 'Room'; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); l = R_.data.uv_layers.new(name='LM'); R_.data.uv_layers.active = l; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.0, island_margin=.0022); bpy.ops.object.mode_set(mode='OBJECT'); l = R_.data.uv_layers['LM']; u = np.empty(len(l.data) * 2, 'f4'); l.data.foreach_get('uv', u); u = (u.reshape(-1, 2) * (SHELL_PX - 4) + 2) / LM; l.data.foreach_set('uv', u.ravel()); R_.data.uv_layers['UVMap'].active_render = True
    S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.use_denoising = True; S.cycles.max_bounces = 6; S.cycles.diffuse_bounces = 5; S.view_settings.view_transform = 'AgX'; S.view_settings.exposure = .3; say('scene', n, 'triangles'); return put, lamps, dict(heap=H, room=R_, own=own, rect=rect, order=order, Z=Z)
def lights_small(put, O):
    for i, p in O.items():                                                                    # lights() measures the lamps on their meshes
        if i in LAMPS: me = bpy.data.meshes.new('L'); me.from_pydata([tuple(v) for v in p[::7]], [], []); bpy.data.objects.new('I_' + i, me)
    return lights([(i, Matrix(m.tolist())) for i, m in put])
def seen_from_the_way(X):
    """for each piece: can one see it from the way through, and where would its price hang? rays from where eyes will be"""
    from mathutils.bvhtree import BVHTree
    me = X['heap'].data; v = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3); T = BVHTree.FromPolygons([tuple(p) for p in v], [(k, k + 1, k + 2) for k in range(0, len(v), 3)]); best = {}; r = np.random.default_rng(1)
    for y in np.linspace(.75, 6.1, 14):
        for hz in (1.36, 1.0):
            e = Vector((way(y), y, hz))
            for _ in range(5200):
                a = r.uniform(0, 2 * math.pi); d = Vector((math.cos(a), math.sin(a), r.uniform(-.75, .85))).normalized(); p, n, f, t = T.ray_cast(e, d, 4.5)
                if p is None or t < .25: continue
                k = int(X['own'][f]); c = best.setdefault(k, [0, []]); c[0] += 1; n = n if n.dot(d) < 0 else -n; c[1].append((*p, *n, t))
    out = {}
    for k, (n, h) in best.items():
        if n < 25: continue
        h = np.array(h); up = h[:, 2] >= np.quantile(h[:, 2], .55); face = -np.abs(h[:, 5]) * .6; mid = -np.linalg.norm(h[:, :2] - np.median(h[:, :2], 0), axis=1) * .8; near = -h[:, 6] * .05; q = np.argmax(np.where(up, face + mid + near, -9)); out[k] = [n, [round(float(c), 4) for c in h[q, :6]]]
    say('one can see', len(out), 'pieces of', len(X['rect'])); return out
def bake_light(X, spp):
    S = bpy.context.scene; S.cycles.samples = spp; S.cycles.use_adaptive_sampling = False; im = bpy.data.images.new('LM', LM, LM, float_buffer=True, alpha=True); im.colorspace_settings.name = 'Non-Color'
    for o in (X['room'],) if 'room' in A else (X['room'], X['heap']):
        for s in o.material_slots:
            t = s.material.node_tree; q = t.nodes.get('BAKE') or t.nodes.new('ShaderNodeTexImage'); q.name = 'BAKE'; q.image = im; t.nodes.active = q
        o.data.uv_layers.active = o.data.uv_layers['LM']; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=5, margin_type='EXTEND', use_clear=o is X['room']); say('lit', o.name)
    a = np.empty(LM * LM * 4, 'f4'); im.pixels.foreach_get(a); return a.reshape(LM, LM, 4)
if WHAT == 'light':
    put, lamps, X = small_scene(); see = seen_from_the_way(X); R_ = X['room'].data; R_.calc_loop_triangles(); T = np.array([t.loops[:] for t in R_.loop_triangles]); mi = np.array([t.material_index for t in R_.loop_triangles]); names = [s.material.name for s in X['room'].material_slots]; vi = np.array([l.vertex_index for l in R_.loops]); V = np.array([v.co[:] for v in R_.vertices]); nn = np.array([c.vector[:] for c in R_.corner_normals]); u0 = np.empty(len(vi) * 2, 'f4'); R_.uv_layers['UVMap'].data.foreach_get('uv', u0); u1 = np.empty(len(vi) * 2, 'f4'); R_.uv_layers['LM'].data.foreach_get('uv', u1)
    np.savez_compressed(f'{OUT}/room.npz', p=V[vi][T].astype('f4'), n=nn[T].astype('f4'), uv=u0.reshape(-1, 2)[T], lm=u1.reshape(-1, 2)[T], m=mi, names=np.array(names))
    json.dump(dict(pieces=[dict(id=i, m=[round(float(v), 5) for v in m.ravel()], lm=[int(c) for c in X['rect'][k]], see=see.get(k, [0])[0], tag=see[k][1] if k in see else None) for k, (i, m) in enumerate(put)], lamps=lamps, LM=LM, HOT=HOT, order=X['order'], spots=json.load(open(f'{OUT}/spots.json')), hatch=HATCH, size=[HX, LEN, WALL, TOP, FLAT]), open(f'{OUT}/messy.json', 'w'))
    a = bake_light(X, int(A[1]) if len(A) > 1 else 48).astype('f2')
    if 'room' in A: b = np.load(f'{OUT}/light.npy'); b[:SHELL_PX, :SHELL_PX] = a[:SHELL_PX, :SHELL_PX]; a = b
    np.save(f'{OUT}/light.npy', a); say('done')
