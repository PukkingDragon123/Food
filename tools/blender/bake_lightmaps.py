"""Bake GI lightmaps for the apartment (Cycles CPU) and re-export the GLB with TEXCOORD_1.
Layers:  A = sky (world through windows), direct+indirect diffuse irradiance, no albedo
         B = pendant lamp, indirect-only bounce (direct lamp light stays realtime)
blender -b assets_src/apartment.blend --python tools/blender/bake_lightmaps.py
env: LM_RES (2048), LM_SAMPLES_A (160), LM_SAMPLES_B (96), LM_ATLASES (2)
"""
import bpy, bmesh, os, sys, math, time
sys.path.insert(0, os.path.dirname(__file__))
from mathutils import Vector
from blib import ROOT, export_glb

RES = int(os.environ.get('LM_RES', 2048))
SA = int(os.environ.get('LM_SAMPLES_A', 160))
SB = int(os.environ.get('LM_SAMPLES_B', 96))
NAT = int(os.environ.get('LM_ATLASES', 2))
OUTDIR = os.path.join(ROOT, 'public', 'assets', 'lightmaps')
os.makedirs(OUTDIR, exist_ok=True)
sc = bpy.context.scene
t0 = time.time()


def is_dynamic(o):
    p = o
    while p is not None:
        if 'hinge' in p.keys() or 'interact' in p.keys() and p.get('interact') in ('oven', 'drawer', 'faucet', 'stove_knob', 'dial', 'mailbox'):
            return True
        if p.name.startswith(('Drawer_', 'Faucet_Lever', 'ToasterOven', 'Oven_', 'Stove_Knob')):
            return True
        p = p.parent
    return False


def area(o):
    me = o.data
    s = 0.0
    mw = o.matrix_world
    for poly in me.polygons:
        vs = [mw @ me.vertices[i].co for i in poly.vertices]
        for i in range(1, len(vs) - 1):
            s += (vs[i] - vs[0]).cross(vs[i + 1] - vs[0]).length * 0.5
    return s


# ---------------------------------------------------------------- choose objects
for o in list(bpy.data.objects):
    if o.type == 'MESH' and o.modifiers:
        bpy.context.view_layer.objects.active = o
        for m in list(o.modifiers):
            try:
                bpy.ops.object.modifier_apply(modifier=m.name)
            except Exception as e:
                print('mod', o.name, e)

hidden = []
static = []
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    mats = [m for m in o.data.materials if m]
    nm = o.name
    glassy = any(('Glass' in m.name or 'Pocket' in m.name or 'Crisper' in m.name) for m in mats) or nm.startswith('RainGlass')
    if glassy or is_dynamic(o):
        o.hide_render = True
        hidden.append(o)
        continue
    if nm.startswith(('Pendant_', 'Curtain_', 'Towel_')) or any(m.name in ('BulbWarm', 'OvenElement', 'LCD') for m in mats):
        continue
    a = area(o)
    if a < 0.015:
        continue
    static.append((o, a))
print('static', len(static), 'hidden', len(hidden))

# split into atlases balancing area; architecture first so walls/floors get the most texels
static.sort(key=lambda t: -t[1])
groups = [[] for _ in range(NAT)]
gsum = [0.0] * NAT
for o, a in static:
    k = gsum.index(min(gsum))
    groups[k].append(o)
    gsum[k] += a
print('atlas areas', [round(x, 2) for x in gsum])

# ---------------------------------------------------------------- lightmap UVs
for k, objs in enumerate(groups):
    for o in objs:
        me = o.data
        if 'LMUV' not in me.uv_layers:
            if not me.uv_layers:
                me.uv_layers.new(name='UVMap')
            me.uv_layers.new(name='LMUV')
        me.uv_layers.active = me.uv_layers['LMUV']
        o['lm'] = k
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, margin_method='FRACTION', margin=0.0035)
    bpy.ops.object.mode_set(mode='OBJECT')
    print('uv atlas', k, len(objs), round(time.time() - t0), 's')

# ---------------------------------------------------------------- render settings
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.use_denoising = False
sc.cycles.max_bounces = 6
sc.cycles.diffuse_bounces = 4
sc.cycles.glossy_bounces = 1
sc.cycles.transmission_bounces = 4
sc.cycles.sample_clamp_indirect = 8.0
sc.render.bake.margin = 6
sc.render.bake.use_clear = True
sc.render.bake.use_selected_to_active = False
sc.render.bake.target = 'IMAGE_TEXTURES'

world = bpy.data.worlds.new('BakeWorld'); sc.world = world
world.use_nodes = True
wn = world.node_tree
env = wn.nodes.new('ShaderNodeTexEnvironment')
env.image = bpy.data.images.load(os.path.join(ROOT, 'public/assets/hdri/residential_garden_2k.hdr'))
mapn = wn.nodes.new('ShaderNodeMapping'); coord = wn.nodes.new('ShaderNodeTexCoord')
wn.links.new(coord.outputs['Generated'], mapn.inputs['Vector']); wn.links.new(mapn.outputs['Vector'], env.inputs['Vector'])
bgn = wn.nodes['Background']
wn.links.new(env.outputs['Color'], bgn.inputs['Color'])


def portal(name, loc, rot, sx, sy):
    l = bpy.data.lights.new(name, 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy
    l.cycles.is_portal = True
    o = bpy.data.objects.new(name, l); o.location = loc; o.rotation_euler = rot
    sc.collection.objects.link(o)
    return o


portal('PortalBalcony', (7.06, 1.6, 1.02), (0, math.radians(-90), 0), 2.4, 2.05)
portal('PortalKitchen', (0.7, 3.26, 1.57), (math.radians(90), 0, 0), 0.7, 0.65)

pl = bpy.data.lights.new('PendantBake', 'POINT'); pl.energy = 70; pl.color = (1.0, 0.79, 0.54); pl.shadow_soft_size = 0.06
plo = bpy.data.objects.new('PendantBake', pl); plo.location = (1.6, 1.3, 1.36); sc.collection.objects.link(plo)

# washi shade lets light through (translucent paper), bulb mesh emission off
for m in bpy.data.materials:
    if not m.node_tree:
        continue
    b = m.node_tree.nodes.get('Principled BSDF')
    if m.name.startswith('Washi') and b:
        b.inputs['Transmission Weight'].default_value = 0.9
        b.inputs['Roughness'].default_value = 1.0
    if b and m.name in ('BulbWarm', 'HoodLens', 'Acrylic', 'OvenElement'):
        b.inputs['Emission Strength'].default_value = 0.0

images = {}


def prep_images(layer):
    for k in range(NAT):
        nm = f'lm{layer}{k}'
        im = bpy.data.images.get(nm) or bpy.data.images.new(nm, RES, RES, alpha=False, float_buffer=True)
        images[(layer, k)] = im


def assign(layer, k):
    im = images[(layer, k)]
    for o in groups[k]:
        for m in o.data.materials:
            if not m or not m.node_tree:
                continue
            nt = m.node_tree
            n = nt.nodes.get('LM_BAKE') or nt.nodes.new('ShaderNodeTexImage')
            n.name = 'LM_BAKE'; n.image = im; n.location = (600, 600)
            nt.nodes.active = n
            n.select = True


def denoise(im, rad=3):
    """Edge-aware (bilateral) smoothing of a baked atlas, restricted to covered texels."""
    import numpy as np
    w, h = im.size
    px = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(px)
    a = px.reshape(h, w, 4)
    rgb = a[..., :3].copy()
    lum = rgb.mean(-1)
    cov = (lum > 1e-6).astype(np.float32)
    acc = np.zeros_like(rgb); wsum = np.zeros((h, w), np.float32)
    sr = 0.12 * lum + 0.004
    for dy in range(-rad, rad + 1):
        for dx in range(-rad, rad + 1):
            ws = np.exp(-(dx * dx + dy * dy) / (2.0 * (rad * 0.6) ** 2))
            sh = np.roll(np.roll(rgb, dy, 0), dx, 1)
            sl = np.roll(np.roll(lum, dy, 0), dx, 1)
            sc_ = np.roll(np.roll(cov, dy, 0), dx, 1)
            wt = ws * sc_ * np.exp(-((sl - lum) ** 2) / (2.0 * sr * sr))
            acc += sh * wt[..., None]; wsum += wt
    out = np.where(wsum[..., None] > 1e-6, acc / np.maximum(wsum, 1e-6)[..., None], rgb)
    a[..., :3] = out * cov[..., None] + rgb * (1 - cov[..., None])
    im.pixels.foreach_set(a.ravel())


def bake(layer, samples, direct, indirect):
    sc.cycles.samples = samples
    sc.render.bake.use_pass_direct = direct
    sc.render.bake.use_pass_indirect = indirect
    sc.render.bake.use_pass_color = False
    prep_images(layer)
    for k in range(NAT):
        assign(layer, k)
        bpy.ops.object.select_all(action='DESELECT')
        for o in groups[k]:
            o.select_set(True)
        bpy.context.view_layer.objects.active = groups[k][0]
        tb = time.time()
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'} if direct and indirect else ({'INDIRECT'} if indirect else {'DIRECT'}), margin=6, use_clear=True)
        im = images[(layer, k)]
        denoise(im)
        im.filepath_raw = os.path.join(OUTDIR, f'lm{layer}{k}.hdr')
        im.file_format = 'HDR'
        im.save()
        print(f'baked {layer}{k} in {time.time() - tb:.0f}s', flush=True)


# Layer A: sky only
bgn.inputs['Strength'].default_value = 1.0
pl.energy = 0.0
bake('A', SA, True, True)
# Layer B: lamp bounce only
bgn.inputs['Strength'].default_value = 0.0
pl.energy = 70.0
bake('B', SB, False, True)

# restore: LM nodes removed, UVMap active for export
for o, a in static:
    for m in o.data.materials:
        if m and m.node_tree and m.node_tree.nodes.get('LM_BAKE'):
            m.node_tree.nodes.remove(m.node_tree.nodes['LM_BAKE'])
    me = o.data
    if 'UVMap' in me.uv_layers:
        me.uv_layers.active = me.uv_layers['UVMap']
        me.uv_layers['UVMap'].active_render = True
for o in hidden:
    o.hide_render = False
for nm in ('PortalBalcony', 'PortalKitchen', 'PendantBake'):
    bpy.data.objects.remove(bpy.data.objects[nm])
# restore materials altered for bake (reload not needed: GLB export ignores transmission on washi via three overrides)
export_glb(os.path.join(ROOT, 'public', 'assets', 'models', 'apartment.glb'))
print('DONE in', round(time.time() - t0), 's')
