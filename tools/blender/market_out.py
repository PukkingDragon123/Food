# (run inside build_market.py) light it, photograph it, bake it, write it
bpy.context.view_layer.update(); tri = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH' and not o.get('src')); print('PIECES', len(ALL), 'TRIS', tri); from collections import Counter; ct = Counter(); [ct.update({o.name.split('.')[0]: sum(len(p.vertices) - 2 for p in o.data.polygons)}) for o in bpy.data.objects if o.type == 'MESH' and not o.get('src')]; print('TOP', ct.most_common(26))
SC = bpy.context.scene; SC.render.engine = 'CYCLES'; SC.cycles.device = 'CPU'; SC.cycles.max_bounces = 5; SC.cycles.diffuse_bounces = 3; SC.cycles.sample_clamp_indirect = 6; SC.cycles.use_denoising = True
W = bpy.data.worlds.new('Dusk'); SC.world = W; W.use_nodes = True; nt = W.node_tree; bg = nt.nodes['Background']; tc = nt.nodes.new('ShaderNodeTexCoord'); sep = nt.nodes.new('ShaderNodeSeparateXYZ'); rmp = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(tc.outputs['Generated'], sep.inputs[0]); nt.links.new(sep.outputs['Z'], rmp.inputs[0]); nt.links.new(rmp.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .62      # rose at the roofs, blue above
for i, (p, c) in enumerate(((0.0, (.95, .46, .30)), (.13, (.86, .50, .46)), (.34, (.42, .40, .66)), (.75, (.13, .19, .44)))):
    e = rmp.color_ramp.elements[i] if i < 2 else rmp.color_ramp.elements.new(p); e.position = p; e.color = (*c, 1)
for x, y, z, r in LAMPS:
    l = bpy.data.lights.new('L', 'POINT'); l.energy = (30 if abs(x) < 2.3 else 46) * (r / .13) ** 2; l.color = (1, .70, .42); l.shadow_soft_size = r * .8; o = bpy.data.objects.new('L', l); o.location = (x, y, z); link(o)
for o in ALL:
    if o.get('lamp'): o.visible_shadow = False
CAMS = dict(street=(0, .9, 1.5, 0, 9, 1.45, 62), flour=(-.55, 2.9, 1.42, -2.4, 2.9, .95, 58), eggs=(.55, 5.0, 1.42, 2.4, 5.0, 1.0, 58), fruit=(-.55, 9.0, 1.42, -2.4, 9.0, .95, 58), back=(.2, 13.5, 1.5, 0, 2, 1.5, 62), up=(.4, 5.6, 1.5, -1.9, 9.6, 3.2, 60), goods1=(-1.25, 3.0, 1.22, -1.95, 3.0, .72, 52), goods2=(1.15, 5.0, 1.30, 1.95, 5.1, .75, 62), goods3=(-1.05, 9.0, 1.28, -1.95, 9.0, .75, 62))
if WALLS: CAMS = CAMS_W
if A[:1] == ['shot']:                                                       # shot outdir name name ..
    cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); link(co); SC.camera = co; cam.clip_start = .02; SC.render.resolution_x, SC.render.resolution_y = int(os.environ.get('RW', 960)), int(os.environ.get('RW', 960)) * 9 // 16; SC.cycles.samples = int(os.environ.get('SPP', 24)); SC.view_settings.view_transform = 'AgX'; SC.view_settings.exposure = .55; SC.render.image_settings.file_format = 'JPEG'
    for k in A[2:] or CAMS: v = CAMS[k]; co.location = v[:3]; co.rotation_euler = (V(v[3:6]) - V(v[:3])).to_track_quat('-Z', 'Y').to_euler(); cam.angle = math.radians(v[6]); SC.render.filepath = os.path.join(os.path.abspath(A[1]), k + '.jpg'); bpy.ops.render.render(write_still=True)
if A[:1] == ['bake']:
    import numpy as np, time
    t0 = time.time(); SPP = int(os.environ.get('SPP', 256))
    for o in [o for o in bpy.data.objects if o.get('src')]: bpy.data.objects.remove(o)
    live = [o for o in bpy.data.objects if o.type == 'MESH' and not o.get('shell')]; keep = {}; groups = {}
    for o in live:
        me = o.data
        if me.users > 1: o.data = me = me.copy()
        if me.uv_layers: me.uv_layers[0].name = 'UVMap'
        p = o.parent; root = p.name if p is not None and p.name.startswith('Sell_') else o.name if o.get('cloth') else 'Zone_' + ('bear' if o.matrix_world.translation.x + sum(V(c).x for c in o.bound_box) / 8 > 0 else 'rabbit' if o.matrix_world.translation.y + sum(V(c).y for c in o.bound_box) / 8 < 6 else 'monkey') if WALLS else 'Mk'; m = me.materials[0].name if me.materials else 'none'; groups.setdefault((root, m), []).append(o)
    bpy.context.view_layer.update(); turned = 0                              # (things placed last still carry a stale matrix)
    for o in live:                                                           # a wall or a heap made of one sheet is baked on the side its lamps are on
        m = o.data.materials[0].name if o.data.materials else ''
        if m not in ('Mk_Clay', 'Mk_Plaster', 'Mk_Food', 'Mk_Ground', 'Mk_Old', 'Mk_Plank') or o.get('cloth') or o.modifiers: continue
        bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world); sheet = any(e.is_boundary for e in bm.edges); k = 0
        if sheet:
            for f in bm.faces:
                c = f.calc_center_median(); k += f.calc_area() * sum(min(40, (V(l[:3]) - c).dot(f.normal) / max(1e-3, (V(l[:3]) - c).length ** 3.4)) for l in LAMPS)
        bm.free()
        if k < 0: o.data.flip_normals(); turned += 1
    print('TURNED', turned)
    out = []
    for (root, m), obs in groups.items():
        for o in obs: apply_mods(o); mw = o.matrix_world.copy(); o.parent = None; o.data.transform(mw); o.matrix_world = Matrix(); (o.data.flip_normals() if mw.determinant() < 0 else None)
        o = join(obs, (root + '__' + m.split('.')[0]) if root != 'Mk' else m.split('.')[0]) if len(obs) > 1 else obs[0]; o['root'] = root; out.append(o)
        if len(obs) == 1 and root == 'Mk': o.name = m.split('.')[0]
        elif len(obs) == 1 and root.startswith(('Sell_', 'Zone_')): o.name = root + '__' + m.split('.')[0]
    print('GROUPS', len(out), sum(len(o.data.vertices) for o in out), 'verts', round(time.time() - t0)); lit = [o for o in out if o.data.materials and o.data.materials[0].name not in ('Mk_Paper', 'Mk_Shoji', 'Mk_Moon')]
    SC.cycles.samples = SPP; SC.cycles.use_denoising = False; SC.render.bake.target = 'VERTEX_COLORS'; SC.render.bake.use_pass_direct = SC.render.bake.use_pass_indirect = True; SC.render.bake.use_pass_color = False; lampsL = [o for o in bpy.data.objects if o.type == 'LIGHT']; ems = [bpy.data.materials[n].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'] for n in ('Mk_Paper', 'Mk_Shoji', 'Mk_Honey', 'Mk_Moon') if n in bpy.data.materials]; e0 = [e.default_value for e in ems]; sky0 = bg.inputs[1].default_value
    for layer in ('Lamp', 'Sky'):
        for l in lampsL: l.hide_render = layer == 'Sky'
        for e, v in zip(ems, e0): e.default_value = v if layer == 'Lamp' else 0
        bg.inputs[1].default_value = sky0 if layer == 'Sky' else 0
        for o in lit:
            ca = o.data.color_attributes.new('Bake' + layer, 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = ca
        bpy.ops.object.select_all(action='DESELECT')
        for o in lit: o.select_set(True)
        bpy.context.view_layer.objects.active = lit[0]; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS', use_clear=True); print('BAKED', layer, round(time.time() - t0))
    for o in lit:
        me = o.data; n = len(me.vertices); E = np.zeros(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', E); E = E.reshape(-1, 2); co = np.zeros(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); near = np.linalg.norm(co[E[:, 0]] - co[E[:, 1]], axis=1) < .12; E = E[near]; got = {}
        for layer in ('Lamp', 'Sky'):
            a = np.zeros(n * 4, np.float32); me.color_attributes['Bake' + layer].data.foreach_get('color', a); a = a.reshape(-1, 4)[:, :3].copy(); a = np.minimum(a, 12)
            for _ in range(2): s = a.copy(); w = np.ones(n, np.float32); np.add.at(s, E[:, 0], a[E[:, 1]]); np.add.at(s, E[:, 1], a[E[:, 0]]); np.add.at(w, E[:, 0], 1); np.add.at(w, E[:, 1], 1); a = s / w[:, None]
            got[layer] = a
        L, S = got['Lamp'], got['Sky']; print(o.name, n, 'lamp', L.mean(0).round(3), 'sky', S.mean(0).round(3), 'p99', np.percentile(L, 99).round(2)) if n > 6000 else None
        me.attributes.new('_LIT', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.sqrt(np.clip(L / 6, 0, 1)).ravel()); me.attributes.new('_SKY', 'FLOAT', 'POINT').data.foreach_set('value', np.sqrt(np.clip(S @ np.array([.3, .5, .2], np.float32) / 2, 0, 1)))
        for layer in ('Lamp', 'Sky'): me.color_attributes.remove(me.color_attributes['Bake' + layer])
        if 'Color' in me.color_attributes: me.color_attributes.active_color = me.color_attributes['Color']; me.color_attributes.render_color_index = list(me.color_attributes.keys()).index('Color')
    # which lamp a paper belongs to, so each can flicker by itself
    for o in out:
        if o.data.materials[0].name == 'Mk_Paper':
            C = np.array([l[:3] for l in LAMPS], np.float32); H = np.array([l[3] for l in LAMPS], np.float32); co = np.zeros(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3); i = ((co[:, None] - C[None]) ** 2).sum(-1).argmin(1); h = np.clip((co[:, 2] - C[i, 2]) / (H[i] * 2.6) + .5, 0, 1); o.data.attributes.new('_LAMP', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.stack([i / len(C), h, H[i]], -1).astype(np.float32).ravel())
    roots = {}
    for o in list(out):
        r = o['root']
        if r == 'Mk': continue
        if r.startswith('Sell_'):
            e = roots.get(r) or next(x for x in bpy.data.objects if x.name == r and x.type == 'EMPTY'); roots[r] = e; mw = o.matrix_world.copy(); o.parent = e; o.matrix_parent_inverse = e.matrix_world.inverted(); o.matrix_world = mw
    json_l = [[round(v, 3) for v in l] for l in LAMPS]; e = empty('Market_Lamps'); e['lamps'] = [v for l in json_l for v in l]; e['drips'] = [round(v, 3) for l in (DRIPS if WALLS else []) for v in l]; e['cells'] = [round(v, 3) for l in (CELLS if WALLS else []) for v in l]; T0 = empty('Market_Eye')
    for m in bpy.data.materials:                                             # our own surfaces are made in the game from shared scans; only the names travel
        if m.name.startswith('Mk_') or m.name.startswith('noren'):
            nt = m.node_tree; b = nt.nodes['Principled BSDF']; [nt.nodes.remove(n) for n in list(nt.nodes) if n.type not in ('BSDF_PRINCIPLED', 'OUTPUT_MATERIAL')]
            if m.name not in ('Mk_Paper', 'Mk_Shoji') and not m.name.startswith('noren'): ca = nt.nodes.new('ShaderNodeVertexColor'); ca.layer_name = 'Color'; nt.links.new(ca.outputs['Color'], b.inputs['Base Color'])
    for l in lampsL: bpy.data.objects.remove(l)
    for o in [o for o in bpy.data.objects if o.get('shell')]: bpy.data.objects.remove(o)
    for im in bpy.data.images:
        if im.size[0] > 512: im.scale(512, 512)
    dst = os.path.join(SRC, 'walls_raw.glb' if WALLS else 'market_raw.glb'); export_glb(dst, export_attributes=True, export_vertex_color='ACTIVE'); print('WROTE', os.path.getsize(dst) / 1e6, 'MB', round(time.time() - t0))
