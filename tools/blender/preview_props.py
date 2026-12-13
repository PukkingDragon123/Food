"""Studio preview of the props gallery: blender -b assets_src/props.blend --python tools/blender/preview_props.py -- name:x,y,z:tx,ty,tz:lens ..."""
import bpy, os, sys, os, math
from mathutils import Vector
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
shots = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
for _n in filter(None, os.environ.get('HIDE', '').split(',')):   # HIDE=Eggs_Lid,Eggs_Label
    if _n in bpy.data.objects:
        bpy.data.objects[_n].hide_render = True
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
sc.cycles.samples = int(os.environ.get('SAMPLES', 32)); sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = int(os.environ.get('RW', 1100)), int(os.environ.get('RH', 620))
sc.view_settings.view_transform = 'AgX'
w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
env = w.node_tree.nodes.new('ShaderNodeTexEnvironment')
env.image = bpy.data.images.load(os.path.join(ROOT, 'public/assets/hdri/comfy_cafe_2k.hdr'))
w.node_tree.links.new(env.outputs['Color'], w.node_tree.nodes['Background'].inputs['Color'])
w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8
bpy.ops.mesh.primitive_plane_add(size=8, location=(1.2, 0.4, 0))
gm = bpy.data.materials.new('Table'); gm.use_nodes = True
b = gm.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0.55, 0.42, 0.3, 1); b.inputs['Roughness'].default_value = 0.6
bpy.context.object.data.materials.append(gm)
l = bpy.data.lights.new('Key', 'AREA'); l.size = 1.2; l.energy = 260; l.color = (1, 0.93, 0.84)
o = bpy.data.objects.new('Key', l); o.location = (0.4, -1.4, 1.6); o.rotation_euler = (math.radians(50), 0, math.radians(-15)); sc.collection.objects.link(o)
cam_d = bpy.data.cameras.new('Cam'); cam = bpy.data.objects.new('Cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
cam_d.dof.use_dof = False; cam_d.clip_start = 0.002
OUT = os.environ.get('OUTDIR', '/tmp')
for s in shots:
    n, p, t, lens = s.split(':')
    cam.location = Vector(map(float, p.split(','))); cam_d.lens = float(lens)
    d = Vector(map(float, t.split(','))) - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(OUT, f'props_{n}.png')
    bpy.ops.render.render(write_still=True)
    print('rendered', sc.render.filepath)
