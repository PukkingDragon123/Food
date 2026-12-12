"""Quick Cycles preview of the apartment from station cameras.
blender -b assets_src/apartment.blend --python tools/blender/preview_render.py -- Overview Prep
"""
import bpy, sys, os, math
from mathutils import Vector
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['Overview']
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = int(os.environ.get('SAMPLES', 24))
sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = int(os.environ.get('RW', 960)), int(os.environ.get('RH', 540))
sc.view_settings.view_transform = 'AgX'
# world: overcast HDRI
w = bpy.data.worlds.new('W'); sc.world = w
w.use_nodes = True
nt = w.node_tree
env = nt.nodes.new('ShaderNodeTexEnvironment')
env.image = bpy.data.images.load(os.path.join(ROOT, 'public/assets/hdri/residential_garden_2k.hdr'))
nt.links.new(env.outputs['Color'], nt.nodes['Background'].inputs['Color'])
nt.nodes['Background'].inputs['Strength'].default_value = 1.2
# window portals / lights
def area(name, loc, rot, size, energy, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, 'AREA'); l.size = size[0]; l.shape = 'RECTANGLE'; l.size_y = size[1]
    l.energy = energy; l.color = color
    o = bpy.data.objects.new(name, l); o.location = loc; o.rotation_euler = rot
    sc.collection.objects.link(o)
area('BalconyWin', (6.95, 1.6, 1.05), (0, math.radians(-90), 0), (2.3, 1.9), 900, (0.85, 0.9, 1.0))
area('KitchenWin', (0.7, 3.15, 1.57), (math.radians(90), 0, 0), (0.65, 0.6), 120, (0.85, 0.9, 1.0))
p = bpy.data.lights.new('Pendant', 'POINT'); p.energy = 60; p.color = (1, 0.78, 0.52); p.shadow_soft_size = 0.08
po = bpy.data.objects.new('Pendant', p); po.location = (1.6, 1.3, 1.42); sc.collection.objects.link(po)
# hide glass for preview
for o in bpy.data.objects:
    if o.name.startswith('RainGlass') or o.name.startswith('OvenGlass'):
        o.hide_render = True
cam_d = bpy.data.cameras.new('Cam'); cam_d.lens = 22
cam = bpy.data.objects.new('Cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
OUTDIR = os.environ.get('OUTDIR', '/tmp')
for n in names:
    if ':' in n:
        # custom shot  name:x,y,z:tx,ty,tz:lens
        nm, a, b, lens = n.split(':')
        loc = Vector([float(v) for v in a.split(',')]); look = Vector([float(v) for v in b.split(',')])
        cam_d.lens = float(lens)
    else:
        nm = n
        st = bpy.data.objects.get('Station_' + n)
        loc, look = st.location.copy(), Vector(st['look'])
        cam_d.lens = 22
    cam.location = loc
    cam.rotation_euler = (look - loc).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(OUTDIR, f'preview_{nm}.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', nm)
