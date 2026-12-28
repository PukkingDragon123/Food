"""What worn things are made of, and baking them into pictures. Used by build_soldier3.py and build_dog.py"""
import bpy, os, numpy as np
from bakekit import *
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); TEX = f'{ROOT}/assets_src/market/tex1k'
class M(N):
    """N with the usual maps at hand: ao (dirt), edge (wear), three sizes of noise, z"""
    def __init__(n, m, ao=.030, seed=0):
        super().__init__(m); n.m = m; n.co = n.add('TexCoord').outputs['Object']; n.co = n.add('Mapping', i={0: n.co, 1: (seed * .7, seed * .3, 0)}).outputs[0]; a = n.add('AmbientOcclusion', samples=10, i={'Distance': ao}).outputs['AO']; n.dirt = n.ramp(a, .88, .40); n.edge = n.ramp(n.add('NewGeometry').outputs['Pointiness'], .512, .56); n.big_, n.mid, n.fine = n.noise(6, 7, .65, .6), n.noise(26, 7, .7), n.noise(150, 4, .7); n.z = n.add('SeparateXYZ', i={0: n.add('TexCoord').outputs['Object']}).outputs[2]
    def photo(n, name, scale): return n.add('RGBToBW', i={0: n.img(f'{TEX}/{name}/diff.jpg', scale, False)}).outputs[0]
    def times(n, c, g, lo, hi, a=.10, b=.62, k=.9): return n.add('MixRGB', blend_type='MULTIPLY', i={0: k, 1: c, 2: n.add('MixRGB', i={0: n.ramp(g, a, b), 1: (lo, lo, lo, 1), 2: (hi, hi, hi, 1)}).outputs[0]}).outputs[0]
    def bump(n, h, d=.0012, s=.6, on=None): i = {'Strength': s, 'Distance': d, 'Height': h}; i.update({'Normal': on} if on is not None else {}); return n.add('Bump', i=i).outputs[0]
    def sum(n, a, b): return n.add('Math', operation='ADD', i={0: a, 1: b}).outputs[0]
def cloth(n, a, b, weave, scale, lo=.55, hi=1.2, soil=(.055, .040, .026), soiled=.75, d=.0012):
    g = n.photo(weave, scale); c = n.times(n.mix(n.ramp(n.big_, .30, .72), a, b), g, lo, hi); c = n.mix(n.mul(n.ramp(n.noise(9, 8, .72, 1.2), .56, .68), .45), c, tuple(x * .55 for x in a)); c = n.mix(n.mul(n.edge, .35), c, tuple(min(1, x * 1.35) for x in b)); c = n.mix(n.mul(n.dirt, soiled), c, soil); return c, .92, 0., n.bump(g, d)
def metal(n, a, b, dark, shine, ro=(.26, .55), rust=None):
    c = n.mix(n.ramp(n.big_, .3, .72), a, b); c = n.mix(n.mul(n.ramp(n.mid, .52, .74), .55), c, dark); c = n.mix(n.mul(n.dirt, .85), c, tuple(x * .35 for x in dark)); c = n.mix(n.mul(n.edge, .75), c, shine); r = n.f(n.big(n.dirt, n.ramp(n.mid, .45, .8)), *ro); m = n.f(n.dirt, 1., .7)
    if rust: k = n.mul(n.ramp(n.noise(13, 9, .74, .9), .56, .66), rust); c = n.mix(k, c, n.mix(n.ramp(n.fine, .3, .7), (.115, .042, .016), (.27, .105, .036))); r = n.f(k, r, .9); m = n.f(k, m, .05)
    return c, r, m, n.bump(n.mid, .0006, .4)
def leather(n, a, b, worn, mud=.8):
    v = n.add('TexVoronoi', feature='DISTANCE_TO_EDGE', i={'Vector': n.co, 'Scale': 210.}).outputs[0]; c = n.mix(n.ramp(n.big_, .3, .72), a, b); c = n.mix(n.mul(n.edge, .65), c, worn); c = n.mix(n.mul(n.ramp(n.mid, .52, .74), .5), c, a); c = n.mix(n.mul(n.dirt, mud), c, tuple(x * .3 for x in a)); return c, n.f(n.ramp(n.mid, .3, .7), .50, .78), 0., n.bump(n.ramp(v, 0, .12), .0004, .5)
def oldbone(n, clean=False):                                                      # old, clean, kept by somebody
    c = n.mix(n.ramp(n.big_, .28, .74), (.545, .420, .255), (.780, .675, .490)); c = n.mix(n.mul(n.ramp(n.noise(11, 8, .7, 1.2), .52, .68), .55), c, (.400, .255, .125)); c = n.mix(n.mul(n.edge, .55), c, (.90, .84, .70)); crack = n.add('TexVoronoi', feature='DISTANCE_TO_EDGE', i={'Vector': n.add('Mapping', i={0: n.co, 3: (1, .35, .35)}).outputs[0], 'Scale': 60.}).outputs[0]; cr = n.mul(n.ramp(crack, .035, 0.), n.ramp(n.noise(15, 6), .50, .62)); c = n.mix(n.mul(cr, .8), c, (.115, .066, .030)); pit = n.ramp(n.noise(230, 3, .6), .60, .72); c = n.mix(n.mul(pit, .5), c, (.27, .175, .090)); c = n.mix(n.mul(n.dirt, .86), c, (.105, .063, .030))
    up = n.ramp(n.add('SeparateXYZ', i={0: n.add('NewGeometry').outputs['Normal']}).outputs[2], .15, .75); mo = n.mul(n.mul(n.ramp(n.noise(12, 9, .74, .7), .575, .625), up), n.ramp(n.fine, .28, .52)); mo = n.mul(mo, 0.) if clean else mo; c = n.mix(mo, c, n.mix(n.ramp(n.fine, .35, .7), (.070, .115, .018), (.205, .265, .050))); soil = n.mul(n.ramp(n.sum(n.z, n.mul(n.mid, .10)), .125, .055), .75); c = c if clean else n.mix(soil, c, (.120, .078, .042))
    if clean: dk = n.add('Attribute', attribute_name='dk').outputs['Fac']; c = n.mix(dk, c, (.150, .088, .042))
    return c, n.f(mo, n.f(n.ramp(n.mid, .3, .7), .55, .76), .96), 0., n.bump(n.sum(n.sum(n.mul(cr, -1.2), n.mul(pit, -.5)), n.sum(n.mul(mo, 2.), n.mul(n.mid, .3))), .0011, .7)
def bake(objs, name, size, setups, work, samples=10, say=print):
    """setups(kind)->(colour, roughness, metal, normal socket or None); each object's materials are called T_<kind>. All of it lands in one set of pictures `name`"""
    S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.render.bake.margin = min(8, max(3, S.render.bake.margin)) if S.render.bake.margin != 16 else 8; res = {t: bpy.data.images.new(f'{name}_{t}', size, size, alpha=False) for t in ('base', 'orm', 'nor')}; [setattr(res[t].colorspace_settings, 'name', 'sRGB' if t == 'base' else 'Non-Color') for t in res]; ms = {s.material for o in objs for s in o.material_slots}; W = []
    for m in ms:
        c, ro, me, nor = setups(m); n = N(m); out = next(x for x in n.n if x.type == 'OUTPUT_MATERIAL'); em = [n.add('Emission', i={0: x if hasattr(x, 'links') else (*x, 1.)}) for x in (c, n.add('CombineColor', i={0: 1., 1: ro, 2: me}).outputs[0])]; b = n.add('BsdfDiffuse'); nor is not None and n.link(nor, b.inputs['Normal']); W.append((n, out, dict(base=em[0], orm=em[1], nor=b)))
    for o in S.objects: o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    for t in res:
        for n, out, k in W: n.link(k[t].outputs[0], out.inputs[0]); im = n.add('TexImage', image=res[t]); n.n.active = im
        S.cycles.samples = 3 if t == 'nor' else samples; bpy.ops.object.bake(type='NORMAL' if t == 'nor' else 'EMIT', use_clear=True); res[t].filepath_raw = f'{work}/{name}_{t}.png'; res[t].file_format = 'PNG'; res[t].save(); say('baked', name, t)
    f = bpy.data.materials.new(name); f.use_nodes = True; q = N(f); bs = f.node_tree.nodes['Principled BSDF']; q.link(q.add('TexImage', image=res['base']).outputs[0], bs.inputs['Base Color']); sp = q.add('SeparateColor', i={0: q.add('TexImage', image=res['orm']).outputs[0]}); q.link(sp.outputs[1], bs.inputs['Roughness']); q.link(sp.outputs[2], bs.inputs['Metallic']); q.link(q.add('NormalMap', i={'Color': q.add('TexImage', image=res['nor']).outputs[0]}).outputs[0], bs.inputs['Normal'])
    for o in objs: o.data.materials.clear(); o.data.materials.append(f)
    return f
def plain(name, col, ro=.8, me=0, a=1):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = ro; b.inputs['Metallic'].default_value = me
    if a < 1: b.inputs['Alpha'].default_value = a; m.surface_render_method = 'BLENDED'
    return m
def rig(name, order, parent, J):                                                 # bones straight up, none turned: in the game a bone's quaternion IS its turn
    A = bpy.data.objects.new(name, bpy.data.armatures.new(name)); bpy.context.scene.collection.objects.link(A); bpy.context.view_layer.objects.active = A; bpy.ops.object.mode_set(mode='EDIT')
    for k in order: b = A.data.edit_bones.new(k); b.head = Vector(J[k]); b.tail = b.head + Vector((0, .04, 0)); b.roll = 0; b.parent = A.data.edit_bones[parent[k]] if parent[k] else None
    bpy.ops.object.mode_set(mode='OBJECT'); return A
def skin(o, W, names):                                                           # W: verts x bones
    o.vertex_groups.clear(); W = np.asarray(W, float); t = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, t, 1); w[w < .012] = 0; w /= w.sum(1, keepdims=True); G = {}
    for j in np.unique(t[w > 0]):
        g = G[j] = o.vertex_groups.new(name=names[j]); r, c = np.where((t == j) & (w > 0))
        for i, v in zip(r, w[r, c]): g.add([int(i)], float(v), 'REPLACE')
def out(path, extras=False): bpy.ops.export_scene.gltf(filepath=path, export_extras=extras, export_format='GLB', export_apply=False, export_animations=False, export_image_format='WEBP', export_image_quality=88, export_yup=True, export_skins=True, export_tangents=False, export_all_influences=False, export_def_bones=False, export_rest_position_armature=True); print('WROTE', path, os.path.getsize(path) // 1024, 'KB')
