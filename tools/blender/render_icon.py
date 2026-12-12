"""App icon: a studio render of the café's strawberry cake (Poly Haven, CC0) on a transparent background.
    blender -b assets_src/cafe.blend --python tools/blender/render_icon.py -- desktop/icon_src.png
"""
import bpy, sys, math
from mathutils import Vector
out = sys.argv[sys.argv.index('--') + 1]
sc = bpy.context.scene
cake = [o for o in sc.objects if o.type == 'MESH' and 'strawberry_chocolate_cake' in o.name]
plate = [o for o in sc.objects if o.type == 'MESH' and 'plate_large_circular' in o.name]
keep = set(cake + plate)
for o in sc.objects:
    if o.type in ('MESH', 'CURVE') and o not in keep: o.hide_render = True
    if o.type == 'LIGHT': o.hide_render = True
# frame the cake
pts = [o.matrix_world @ Vector(c) for o in cake for c in o.bound_box]
c = sum(pts, Vector()) / len(pts)
r = max((p - c).length for p in pts)
cam_d = bpy.data.cameras.new('IconCam'); cam_d.lens = 85
cam = bpy.data.objects.new('IconCam', cam_d); sc.collection.objects.link(cam)
d = Vector((0.0, -1.0, 0.62)).normalized() * r * 4.6
cam.location = c + d
cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
sc.camera = cam
# soft warm key from the window side, cool fill, rim
def area(name, loc, energy, size, color):
    L = bpy.data.lights.new(name, 'AREA'); L.energy = energy; L.size = size; L.color = color
    o = bpy.data.objects.new(name, L); sc.collection.objects.link(o); o.location = loc
    o.rotation_euler = (c - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
area('Key', c + Vector((-0.5, -0.3, 0.6)), 22, 0.5, (1.0, 0.88, 0.74))
area('Fill', c + Vector((0.6, -0.5, 0.25)), 5, 0.8, (0.85, 0.9, 1.0))
area('Rim', c + Vector((0.2, 0.6, 0.45)), 16, 0.3, (1.0, 0.9, 0.8))
sc.world = sc.world or bpy.data.worlds.new('W')
sc.world.use_nodes = True
bg = sc.world.node_tree.nodes.get('Background'); bg.inputs[0].default_value = (0.9, 0.85, 0.8, 1); bg.inputs[1].default_value = 0.12
sc.render.engine = 'CYCLES'; sc.cycles.samples = 96; sc.cycles.use_denoising = True
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = 512
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
sc.view_settings.view_transform = 'AgX'
sc.render.filepath = out
bpy.ops.render.render(write_still=True)
print('ICON', out)
